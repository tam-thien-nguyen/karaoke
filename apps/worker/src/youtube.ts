import type { Song } from "@karaoke/shared";

const API = "https://www.googleapis.com/youtube/v3";
const TIMEOUT_MS = 8000;
const VIDEO_FIELDS =
  "items(id,snippet(title,channelTitle),status/embeddable," +
  "contentDetails(duration,regionRestriction,contentRating/ytRating))";

/** The parts of https://developers.google.com/youtube/v3/docs/videos that `VIDEO_FIELDS` asks for. */
type Video = {
  id: string;
  snippet: { title: string; channelTitle: string };
  status: { embeddable: boolean };
  contentDetails: {
    duration?: string;
    regionRestriction?: { allowed?: string[]; blocked?: string[] };
    contentRating?: { ytRating?: string };
  };
};

export type YouTubeError = "search_failed" | "daily_search_limit" | "youtube_key_invalid";

/** Costs one of the daily searches. Search results do not say where a video may play, so a second call asks that. */
export async function searchYouTube(
  query: string,
  country: string,
  key: string,
): Promise<{ songs: Song[] } | { error: YouTubeError }> {
  // Not AbortSignal.timeout: its timer cannot be cleared, and it keeps the object awake after the answer.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  async function request<Item>(path: string, params: Record<string, string>): Promise<Item[]> {
    const response = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, {
      headers: { "x-goog-api-key": key },
      signal: controller.signal,
    });
    if (!response.ok) throw new RefusedRequest(response.status, await response.text());
    const { items } = await response.json<{ items?: Item[] }>();
    return items ?? [];
  }

  try {
    const found = await request<{ id: { videoId: string } }>("search", {
      part: "id",
      type: "video",
      videoEmbeddable: "true",
      videoSyndicated: "true",
      maxResults: "50",
      fields: "items/id/videoId",
      q: query,
      ...(country && { regionCode: country }),
    });
    if (found.length === 0) return { songs: [] };
    const videos = await request<Video>("videos", {
      part: "snippet,contentDetails,status",
      id: found.map(({ id }) => id.videoId).join(","),
      fields: VIDEO_FIELDS,
    });
    return { songs: videos.filter((video) => isKaraoke(video) && canPlay(video, country)).map(toSong) };
  } catch (error) {
    console.error("YouTube search failed.", String(error));
    return { error: error instanceof RefusedRequest ? error.code : "search_failed" };
  } finally {
    clearTimeout(timer);
  }
}

class RefusedRequest extends Error {
  readonly code: YouTubeError;

  constructor(status: number, body: string) {
    const [, reason = "unknown"] = body.match(/"reason":\s*"(\w+)"/) ?? [];
    // Only the reason, because the message of some answers repeats the API key.
    super(`${status} ${reason}`);
    if (reason === "quotaExceeded") this.code = "daily_search_limit";
    else if (reason === "rateLimitExceeded" || status >= 500) this.code = "search_failed";
    else this.code = "youtube_key_invalid";
  }
}

/** Compares without case and accents, and reads styled letters such as 𝗞𝗔𝗥𝗔𝗢𝗞𝗘 as plain ones. */
export function saysKaraoke(text: string): boolean {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .includes("karaoke");
}

function isKaraoke({ snippet }: Video): boolean {
  return saysKaraoke(snippet.title) || saysKaraoke(snippet.channelTitle);
}

function canPlay({ status, contentDetails }: Video, country: string): boolean {
  const { allowed, blocked } = contentDetails.regionRestriction ?? {};
  if (country && allowed && !allowed.includes(country)) return false;
  if (country && blocked?.includes(country)) return false;
  // YouTube asks for an age check that embedded players cannot do.
  if (contentDetails.contentRating?.ytRating === "ytAgeRestricted") return false;
  // Live streams and premieres have no length. They would never end, or have not started.
  return status.embeddable && secondsOf(contentDetails.duration) > 0;
}

function toSong({ id, snippet, contentDetails }: Video): Song {
  return {
    videoId: id,
    title: snippet.title,
    channel: snippet.channelTitle,
    seconds: secondsOf(contentDetails.duration),
  };
}

/** Reads an ISO 8601 duration such as `PT5M24S`. */
function secondsOf(duration = ""): number {
  const parts = duration.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/) ?? [];
  const [days, hours, minutes, seconds] = [1, 2, 3, 4].map((index) => Number(parts[index] ?? 0));
  return ((days * 24 + hours) * 60 + minutes) * 60 + seconds;
}
