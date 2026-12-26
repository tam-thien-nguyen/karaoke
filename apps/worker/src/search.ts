import { DurableObject } from "cloudflare:workers";
import { MAX_QUERY_LENGTH, type Song, type SongResults } from "@karaoke/shared";
import { saysKaraoke, searchYouTube, type YouTubeError } from "./youtube";

/** What YouTube gives a project by default. It resets at midnight Pacific Time. */
export const DAILY_SEARCHES = 100;
export const ROOM_SEARCHES = 60;

/** YouTube lets apps keep its data for at most 30 days. */
const MAX_AGE_MS = 28 * 24 * 60 * 60 * 1000;

export type SearchError = "not_allowed" | "invalid_command" | "room_search_limit" | YouTubeError;
export type SearchResult = SongResults | { error: SearchError };

/** One object for the whole app. It asks YouTube, remembers the answers and counts the searches. */
export class Search extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS searches (
        query TEXT, country TEXT, video_ids TEXT, saved_at INTEGER, PRIMARY KEY (query, country)
      );
      CREATE TABLE IF NOT EXISTS videos (
        id TEXT PRIMARY KEY, title TEXT, channel TEXT, seconds INTEGER, saved_at INTEGER
      );
      CREATE TABLE IF NOT EXISTS hidden (id TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS usage (day TEXT, room TEXT, searches INTEGER, PRIMARY KEY (day, room));
    `);
  }

  async search(text: string, country: string, room: string): Promise<SearchResult> {
    const name = text.normalize("NFC").trim().replace(/\s+/g, " ");
    if (!name || name.length > MAX_QUERY_LENGTH) return { error: "invalid_command" };
    const query = saysKaraoke(name) ? name : `${name} karaoke`;
    const key = query.toLowerCase();

    this.forgetOldData();
    const saved = this.savedSongs(key, country);
    if (saved) return { songs: saved };

    if (!this.env.YOUTUBE_API_KEY) return { error: "youtube_key_invalid" };
    const limit = this.countSearch(room);
    if (limit) return { error: limit };

    const result = await searchYouTube(query, country, this.env.YOUTUBE_API_KEY);
    if ("error" in result) return result;
    this.save(key, country, result.songs);
    return { songs: this.savedSongs(key, country) ?? [] };
  }

  /** Guests can add only what a search has found, so this never asks YouTube. */
  find(videoId: string): { title: string } | { error: "video_not_found" | "video_blocked" } {
    if (this.sql.exec("SELECT id FROM hidden WHERE id = ?", videoId).toArray().length) {
      return { error: "video_blocked" };
    }
    const [video] = this.sql.exec<{ title: string }>("SELECT title FROM videos WHERE id = ?", videoId);
    return video ?? { error: "video_not_found" };
  }

  /** Keeps a video that failed on a host out of every later search. */
  hide(videoId: string): void {
    this.sql.exec("INSERT OR IGNORE INTO hidden VALUES (?)", videoId);
  }

  alarm(): void {
    this.forgetOldData();
  }

  private savedSongs(query: string, country: string): Song[] | null {
    const [search] = this.sql.exec<{ video_ids: string }>(
      "SELECT video_ids FROM searches WHERE query = ? AND country = ?",
      query,
      country,
    );
    if (!search) return null;
    return this.sql
      .exec<Song>(
        `SELECT videos.id AS videoId, title, channel, seconds
         FROM json_each(?) AS found JOIN videos ON videos.id = found.value
         WHERE videos.id NOT IN (SELECT id FROM hidden)
         ORDER BY found.key`,
        search.video_ids,
      )
      .toArray();
  }

  private save(query: string, country: string, songs: Song[]): void {
    const now = Date.now();
    for (const { videoId, title, channel, seconds } of songs) {
      this.sql.exec("INSERT OR REPLACE INTO videos VALUES (?, ?, ?, ?, ?)", videoId, title, channel, seconds, now);
    }
    const videoIds = JSON.stringify(songs.map((song) => song.videoId));
    this.sql.exec("INSERT OR REPLACE INTO searches VALUES (?, ?, ?, ?)", query, country, videoIds, now);
    // Each save moves the alarm, so it only fires when nobody has searched for that long.
    void this.ctx.storage.setAlarm(now + MAX_AGE_MS);
  }

  /** Takes one search from today's budget, or says which budget is empty. */
  private countSearch(room: string): "room_search_limit" | "daily_search_limit" | null {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(Date.now());
    this.sql.exec("DELETE FROM usage WHERE day <> ?", day);
    const usage = this.sql.exec<{ room: string; searches: number }>("SELECT room, searches FROM usage").toArray();
    if (usage.reduce((sum, { searches }) => sum + searches, 0) >= DAILY_SEARCHES) return "daily_search_limit";
    if ((usage.find((row) => row.room === room)?.searches ?? 0) >= ROOM_SEARCHES) return "room_search_limit";
    this.sql.exec(
      "INSERT INTO usage VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET searches = searches + 1",
      day,
      room,
    );
    return null;
  }

  private forgetOldData(): void {
    const oldest = Date.now() - MAX_AGE_MS;
    this.sql.exec("DELETE FROM searches WHERE saved_at <= ?", oldest);
    this.sql.exec("DELETE FROM videos WHERE saved_at <= ?", oldest);
  }

  private get sql(): SqlStorage {
    return this.ctx.storage.sql;
  }
}
