import { reset, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { MAX_QUERY_LENGTH, type Song } from "@karaoke/shared";
import { beforeEach, expect, test, vi } from "vitest";
import { DAILY_SEARCHES, ROOM_SEARCHES } from "../src/search";
import { connect, join, openRoom, search, titles } from "./client";
import { fakeYouTube, refusal } from "./youtube";

const SONG_A = "song-aaaaaa";
const SONG_B = "song-bbbbbb";
const DAY = 24 * 60 * 60 * 1000;

let youtube: ReturnType<typeof fakeYouTube>;

beforeEach(async () => {
  await reset();
  youtube = fakeYouTube([{ id: SONG_A }, { id: SONG_B }]);
  return () => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  };
});

async function party(country?: string) {
  const { code, hostToken } = await openRoom();
  const host = await connect(code, "host", hostToken, country);
  const guest = await join(code, "Lan");
  /** Resolves with the ids of the songs found, or with the error. */
  const find = async (songName: string) => {
    const response = await search(code, guest.token, songName);
    const body = await response.json<{ songs: Song[] } | { error: string }>();
    return "error" in body ? [response.status, body.error] : body.songs.map((song) => song.videoId);
  };
  return { code, hostToken, host, guest, find };
}

const stored = (table: string) =>
  runInDurableObject(env.SEARCH.getByName("search"), (_, { storage }) =>
    storage.sql.exec(`SELECT * FROM ${table}`).toArray(),
  );

function travelTo(time: number) {
  vi.useFakeTimers({ toFake: ["Date"], now: time });
}

test("a guest finds songs by name, in the order YouTube gives them", async () => {
  youtube.videos = [
    { id: SONG_B, title: "Em Gái Mưa - Karaoke Tone Nam", channel: "Male Karaoke Channel", duration: "PT5M22S" },
    { id: SONG_A, title: "[KARAOKE] Em gái mưa & \"beat\"", channel: "Hot Music", duration: "P1DT1H2M3S" },
  ];
  const { code, guest } = await party();
  const response = await search(code, guest.token, "em gái mưa");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    songs: [
      { videoId: SONG_B, title: "Em Gái Mưa - Karaoke Tone Nam", channel: "Male Karaoke Channel", seconds: 322 },
      { videoId: SONG_A, title: "[KARAOKE] Em gái mưa & \"beat\"", channel: "Hot Music", seconds: 90_123 },
    ],
  });
});

test.each([
  ["em gái mưa", "em gái mưa karaoke"],
  ["  Über   den Wolken ", "Über den Wolken karaoke"],
  ["99 Luftballons KARAOKE", "99 Luftballons KARAOKE"],
  ["Karaoke Yesterday", "Karaoke Yesterday"],
])("%j is sent to YouTube as %j", async (songName, sent) => {
  await (await party()).find(songName);
  expect(youtube.searches).toEqual([sent]);
});

test("YouTube gets the API key in a header, because URLs end up in logs", async () => {
  await (await party()).find("yesterday");
  expect(youtube.requests).toHaveLength(2);
  for (const request of youtube.requests) {
    expect(request.headers.get("x-goog-api-key")).toBe("test-key");
    expect(request.url).not.toContain("test-key");
  }
});

test.each([
  ["with karaoke only in the channel name", { title: "Yesterday", channel: "Sing KARAOKE" }],
  ["with karaoke in styled letters", { title: "𝗞𝗔𝗥𝗔𝗢𝗞𝗘 Yesterday" }],
  ["that lasts three hours", { duration: "PT3H" }],
  ["allowed in the host's country", { regionRestriction: { allowed: ["AT", "DE"] } }],
  ["blocked only elsewhere", { regionRestriction: { blocked: ["VN"] } }],
  ["blocked nowhere", { regionRestriction: { blocked: [] } }],
])("a video %s is found", async (_, video) => {
  youtube.videos = [{ id: SONG_A, ...video }];
  expect(await (await party("DE")).find("yesterday")).toEqual([SONG_A]);
});

test.each([
  ["without karaoke in its title or channel", { title: "Yesterday (Official Video)" }],
  ["that may not be embedded", { embeddable: false }],
  ["blocked in the host's country", { regionRestriction: { blocked: ["DE"] } }],
  ["allowed only elsewhere", { regionRestriction: { allowed: ["VN"] } }],
  ["allowed nowhere", { regionRestriction: { allowed: [] } }],
  ["with an age limit", { ytRating: "ytAgeRestricted" }],
  ["that is a live stream", { duration: "P0D" }],
  ["that has not started", { duration: null }],
])("a video %s is left out", async (_, video) => {
  youtube.videos = [{ id: SONG_A, ...video }, { id: SONG_B }];
  expect(await (await party("DE")).find("yesterday")).toEqual([SONG_B]);
});

test("a country that Cloudflare does not know is not sent to YouTube", async () => {
  youtube.videos = [{ id: SONG_A, regionRestriction: { allowed: ["VN"] } }];
  expect(await (await party("T1")).find("yesterday")).toEqual([SONG_A]);
  expect(new URL(youtube.requests[0].url).searchParams.has("regionCode")).toBe(false);
});

test("a name that was searched before does not reach YouTube again, also from another room", async () => {
  const first = await party();
  const second = await party();
  expect(await first.find("Em gái mưa")).toEqual([SONG_A, SONG_B]);
  expect(await first.find(" em GÁI  mưa")).toEqual([SONG_A, SONG_B]);
  expect(await second.find("em gái mưa karaoke".normalize("NFD"))).toEqual([SONG_A, SONG_B]);
  expect(youtube.searches).toEqual(["Em gái mưa karaoke"]);
});

test("a host in another country gets its own results", async () => {
  youtube.videos = [{ id: SONG_A, regionRestriction: { blocked: ["DE"] } }];
  expect(await (await party("DE")).find("yesterday")).toEqual([]);
  expect(await (await party("VN")).find("yesterday")).toEqual([SONG_A]);
});

test("a name without any result is remembered too", async () => {
  youtube.videos = [];
  const { find } = await party();
  expect(await find("asdfgh")).toEqual([]);
  expect(await find("asdfgh")).toEqual([]);
  expect(youtube.requests).toHaveLength(1);
});

test("a video that fails on the host disappears from saved and new results", async () => {
  const { host, guest, find } = await party();
  await find("yesterday");
  expect(await guest.run({ type: "add", videoId: SONG_A })).toBeNull();
  const entryId = host.state!.current!.id;
  expect(await host.run({ type: "finish", entryId, reason: "unplayable" })).toBeNull();

  expect(await find("yesterday")).toEqual([SONG_B]);
  expect(await find("let it be")).toEqual([SONG_B]);
  expect(await guest.run({ type: "add", videoId: SONG_A })).toBe("video_blocked");
  expect(titles(guest)).toEqual([]);
});

test("a late report about a song that is not playing hides nothing", async () => {
  const { host, guest, find } = await party();
  await find("yesterday");
  await guest.run({ type: "add", videoId: SONG_A });
  await guest.run({ type: "add", videoId: SONG_B });
  const entryId = host.state!.current!.id;
  expect(await host.run({ type: "finish", entryId, reason: "skipped" })).toBeNull();
  expect(await host.run({ type: "finish", entryId, reason: "unplayable" })).toBeNull();
  expect(await find("yesterday")).toEqual([SONG_A, SONG_B]);
});

test("a room has a daily number of searches, and saved names stay free", async () => {
  const { find } = await party();
  for (let i = 0; i < ROOM_SEARCHES; i++) expect(await find(`song ${i}`)).toEqual([SONG_A, SONG_B]);
  expect(await find("one more")).toEqual([429, "room_search_limit"]);
  expect(await find("song 0")).toEqual([SONG_A, SONG_B]);
  expect(await (await party()).find("one more")).toEqual([SONG_A, SONG_B]);
});

test("all rooms share the daily searches, which come back at midnight Pacific Time", async () => {
  travelTo(Date.parse("2026-12-26T12:00:00-08:00"));
  const [first, second] = [await party(), await party()];
  for (let i = 0; i < DAILY_SEARCHES; i++) await (i % 2 ? first : second).find(`song ${i}`);
  expect(youtube.searches).toHaveLength(DAILY_SEARCHES);
  expect(await first.find("one more")).toEqual([429, "daily_search_limit"]);
  expect(await second.find("song 1")).toEqual([SONG_A, SONG_B]);

  travelTo(Date.parse("2026-12-26T23:59:00-08:00"));
  expect(await first.find("one more")).toEqual([429, "daily_search_limit"]);
  travelTo(Date.parse("2026-12-27T00:01:00-08:00"));
  expect(await first.find("one more")).toEqual([SONG_A, SONG_B]);
});

test.each([
  ["that the quota is used up", () => refusal(403, "quotaExceeded"), [429, "daily_search_limit"]],
  ["that requests come too fast", () => refusal(403, "rateLimitExceeded"), [502, "search_failed"]],
  ["that the key is wrong", () => refusal(400, "badRequest"), [500, "youtube_key_invalid"]],
  ["that the key may not be used", () => refusal(403, "forbidden"), [500, "youtube_key_invalid"]],
  ["with a server error", () => new Response("<html>", { status: 503 }), [502, "search_failed"]],
  ["with something that is not JSON", () => new Response("<html>"), [502, "search_failed"]],
  ["not at all", () => Promise.reject(new TypeError("Network connection lost")), [502, "search_failed"]],
])("when YouTube answers %s, the guest gets the reason and can try again", async (_, answer, failure) => {
  vi.spyOn(console, "error").mockReturnValue();
  const { find } = await party();
  youtube.answer = answer;
  expect(await find("yesterday")).toEqual(failure);
  youtube.answer = null;
  expect(await find("yesterday")).toEqual([SONG_A, SONG_B]);
});

test("a search that takes too long fails", { timeout: 15_000 }, async () => {
  vi.spyOn(console, "error").mockReturnValue();
  youtube.answer = ({ signal }) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  expect(await (await party()).find("yesterday")).toEqual([502, "search_failed"]);
});

test("the log of a refused search does not repeat the API key", async () => {
  const log = vi.spyOn(console, "error").mockReturnValue();
  youtube.answer = () => refusal(403, "forbidden", "Consumer 'api_key:test-key' has been suspended.");
  await (await party()).find("yesterday");
  expect(log).toHaveBeenCalledOnce();
  expect(log.mock.calls.flat().join(" ")).toContain("403 forbidden");
  expect(log.mock.calls.flat().join(" ")).not.toContain("test-key");
});

test("without an API key a guest reads that the server has none", async () => {
  const { find } = await party();
  await runInDurableObject(env.SEARCH.getByName("search"), (instance) => {
    Object.assign(instance, { env: { ...env, YOUTUBE_API_KEY: "" } });
  });
  expect(await find("yesterday")).toEqual([500, "youtube_key_invalid"]);
  expect(youtube.requests).toEqual([]);
});

test("only guests of the room who have a name can search", async () => {
  const { code, hostToken } = await party();
  const stranger = await join((await openRoom()).code, "Minh");
  const nameless = await connect(code, "guest");
  const attempts = [
    search(code, "", "yesterday"),
    search(code, hostToken, "yesterday"),
    search(code, stranger.token, "yesterday"),
    search(code, nameless.token, "yesterday"),
    search("NOSUCHRM", stranger.token, "yesterday"),
  ];
  for (const response of await Promise.all(attempts)) {
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "not_allowed" });
  }
  expect(youtube.requests).toEqual([]);
});

test.each([["nothing", "  "], ["too much text", "a".repeat(MAX_QUERY_LENGTH + 1)]])(
  "a search for %s is refused",
  async (_, songName) => {
    expect(await (await party()).find(songName)).toEqual([400, "invalid_command"]);
    expect(youtube.requests).toEqual([]);
  },
);

test("YouTube data is gone before it is 30 days old, but failed videos stay hidden", async () => {
  const start = Date.now();
  const { host, guest, find } = await party();
  await find("yesterday");
  await guest.run({ type: "add", videoId: SONG_A });
  await host.run({ type: "finish", entryId: host.state!.current!.id, reason: "unplayable" });

  travelTo(start + 29 * DAY);
  await find("let it be");
  expect(await stored("searches")).toHaveLength(1);
  expect(await find("yesterday")).toEqual([SONG_B]);
  expect(youtube.searches).toEqual(["yesterday karaoke", "let it be karaoke", "yesterday karaoke"]);

  // Nobody searches any more, so only the alarm can clean up.
  travelTo(start + 58 * DAY);
  expect(await runDurableObjectAlarm(env.SEARCH.getByName("search"))).toBe(true);
  expect(await stored("searches")).toEqual([]);
  expect(await stored("videos")).toEqual([]);
  expect(await stored("hidden")).toHaveLength(1);
});
