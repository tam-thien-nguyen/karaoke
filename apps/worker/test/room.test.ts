import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { CLOSE_CODES, MAX_UPCOMING, PING, PONG } from "@karaoke/shared";
import { beforeEach, expect, test, vi } from "vitest";
import { connect, openRoom, post, singers, titles, type Device } from "./client";

const SONG_A = "song-aaaaaa";
const SONG_B = "song-bbbbbb";
const SONG_C = "song-cccccc";

/** Answers for the outgoing request to YouTube, by video id. Other videos exist and use their id as title. */
let youtube: Record<string, (signal: AbortSignal) => Response | Promise<Response>>;

beforeEach(() => {
  youtube = {};
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    expect(url.origin + url.pathname).toBe("https://www.youtube.com/oembed");
    const videoId = new URL(url.searchParams.get("url")!).searchParams.get("v")!;
    return youtube[videoId]?.(init!.signal!) ?? Response.json({ title: videoId });
  });
  return () => vi.restoreAllMocks();
});

const add = (device: Device, videoId: string) => device.run({ type: "add", videoId });
const rename = (device: Device, name: string) => device.run({ type: "rename", name });
const skip = (device: Device, entryId: string) => device.run({ type: "finish", entryId, reason: "skipped" });
const remove = (device: Device, entryId: string) => device.run({ type: "remove", entryId });

async function party() {
  const { code, hostToken } = await openRoom();
  const host = await connect(code, "host", hostToken);
  const guest1 = await connect(code, "guest");
  const guest2 = await connect(code, "guest");
  return { code, hostToken, host, guest1, guest2 };
}

async function storedKeys(code: string): Promise<string[]> {
  return runInDurableObject(env.ROOM.getByName(code), async (_, { storage }) => [...(await storage.list()).keys()]);
}

test("songs from two guests play in the order they were added, and everyone sees them", async () => {
  const { host, guest1, guest2 } = await party();
  expect(await add(guest1, SONG_A)).toBeNull();
  expect(await add(guest2, SONG_B)).toBeNull();
  expect(await add(guest1, SONG_C)).toBeNull();

  for (const device of [host, guest1, guest2]) {
    await vi.waitFor(() => expect(titles(device)).toEqual([SONG_A, SONG_B, SONG_C]));
    expect(singers(device)).toEqual(["Khách 1", "Khách 2", "Khách 1"]);
  }

  expect(await skip(host, host.state!.current!.id)).toBeNull();
  for (const device of [host, guest1, guest2]) {
    await vi.waitFor(() => expect(titles(device)).toEqual([SONG_B, SONG_C]));
  }
});

test("a repeated finish succeeds without losing a song or telling anyone", async () => {
  const { host, guest1 } = await party();
  await add(guest1, SONG_A);
  await add(guest1, SONG_B);
  await add(guest1, SONG_C);
  const first = host.state!.current!.id;
  expect(await skip(host, first)).toBeNull();
  const { updates } = host;
  expect(await skip(host, first)).toBeNull();
  expect(titles(host)).toEqual([SONG_B, SONG_C]);
  expect(host.updates).toBe(updates);
});

test("the host removes a waiting song", async () => {
  const { host, guest1, guest2 } = await party();
  for (const song of [SONG_A, SONG_B, SONG_C]) await add(guest1, song);
  expect(await remove(host, host.state!.upcoming[0].id)).toBeNull();
  await vi.waitFor(() => expect(titles(guest2)).toEqual([SONG_A, SONG_C]));
});

test("guests cannot remove or finish, and the host cannot add or rename", async () => {
  const { code, host, guest1 } = await party();
  await add(guest1, SONG_A);
  await add(guest1, SONG_B);
  expect(await skip(guest1, guest1.state!.current!.id)).toBe("not_allowed");
  expect(await remove(guest1, guest1.state!.upcoming[0].id)).toBe("not_allowed");
  expect(await add(host, SONG_C)).toBe("not_allowed");
  expect(await rename(host, "TV")).toBe("not_allowed");
  expect(titles(await connect(code, "guest"))).toEqual([SONG_A, SONG_B]);
});

test("every message with an id gets one reply, also when its command is invalid", async () => {
  const { guest1 } = await party();
  guest1.socket.send("not a message");
  guest1.socket.send(JSON.stringify({ command: { type: "add", videoId: SONG_A } }));
  guest1.socket.send(JSON.stringify({ id: 50, command: { type: "clear" } }));
  guest1.socket.send(JSON.stringify({ id: 51, command: { type: "add", videoId: SONG_B } }));
  await vi.waitFor(() => expect(guest1.replies.length).toBe(2));
  await add(guest1, SONG_C);
  expect(guest1.replies).toEqual([
    { type: "reply", id: 50, error: "invalid_command" },
    { type: "reply", id: 51, error: null },
    { type: "reply", id: 1, error: null },
  ]);
  expect(titles(guest1)).toEqual([SONG_B, SONG_C]);
});

test("a ping gets a pong", async () => {
  const { guest1 } = await party();
  guest1.socket.send(PING);
  await vi.waitFor(() => expect(guest1.texts).toEqual([PONG]));
});

test("the server answers when a device closes its socket", async () => {
  const { guest1 } = await party();
  guest1.socket.close(1000);
  await vi.waitFor(() => expect(guest1.closeCode).not.toBeNull());
});

test("a guest keeps the name after a refresh, and a new guest gets the next one", async () => {
  const { code } = await openRoom();
  const token = crypto.randomUUID();
  const before = await connect(code, "guest", token);
  expect(before.name).toBe("Khách 1");
  before.socket.close();
  expect((await connect(code, "guest", token)).name).toBe("Khách 1");
  expect((await connect(code, "guest")).name).toBe("Khách 2");
});

test("names are unique in the room", async () => {
  const { code, guest1, guest2 } = await party();
  expect(await rename(guest1, "Bích")).toBeNull();
  expect(await rename(guest2, "bÍCH")).toBe("name_taken");
  expect(await rename(guest2, "Bích".normalize("NFD"))).toBe("name_taken");
  expect(guest2.name).toBe("Khách 2");
  expect(await rename(guest1, "Bích")).toBeNull();
  expect(await rename(guest1, "BÍCH")).toBeNull();
  expect(guest1.name).toBe("BÍCH");

  expect(await rename(guest1, "khách 3")).toBeNull();
  expect((await connect(code, "guest")).name).toBe("Khách 4");
});

test("a new name shows on queued songs and on every tab of that guest", async () => {
  const { code, host, guest2 } = await party();
  const token = crypto.randomUUID();
  const phone = await connect(code, "guest", token);
  const tab = await connect(code, "guest", token);
  await add(phone, SONG_A);
  await add(guest2, SONG_B);
  await add(phone, SONG_C);
  expect(await rename(phone, "Lan")).toBeNull();
  await vi.waitFor(() => expect(singers(host)).toEqual(["Lan", "Khách 2", "Lan"]));
  await vi.waitFor(() => expect(tab.name).toBe("Lan"));
  expect(guest2.name).toBe("Khách 2");
});

test("a rename during the video check counts for the new song", async () => {
  const { guest1 } = await party();
  const gate = Promise.withResolvers<void>();
  youtube[SONG_A] = () => gate.promise.then(() => Response.json({ title: "Song A" }));
  const added = add(guest1, SONG_A);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  expect(await rename(guest1, "Lan")).toBeNull();
  gate.resolve();
  expect(await added).toBeNull();
  expect(singers(guest1)).toEqual(["Lan"]);
});

test("the newest host replaces the one before", async () => {
  const { code, hostToken, host, guest1 } = await party();
  await add(guest1, SONG_A);
  await add(guest1, SONG_B);
  const first = guest1.state!.current!.id;
  const newHost = await connect(code, "host", hostToken);
  await vi.waitFor(() => expect(host.closeCode).toBe(CLOSE_CODES.host_replaced));
  expect(guest1.closeCode).toBeNull();
  expect(titles(newHost)).toEqual([SONG_A, SONG_B]);
  expect(await skip(newHost, first)).toBeNull();
  expect(titles(newHost)).toEqual([SONG_B]);
});

test("a wrong host token is turned away and leaves the real host alone", async () => {
  const { code, host, guest1 } = await party();
  expect((await connect(code, "host")).closeCode).toBe(CLOSE_CODES.not_host);
  await add(guest1, SONG_A);
  await vi.waitFor(() => expect(titles(host)).toEqual([SONG_A]));
});

test("replacing a room closes the old one for everybody", async () => {
  const { code, hostToken, host, guest1 } = await party();
  await add(guest1, SONG_A);
  const response = await post(`/api/rooms/${code}/replace`, { headers: { authorization: `Bearer ${hostToken}` } });
  expect(response.status).toBe(200);
  const next = await response.json<{ code: string; hostToken: string }>();

  for (const device of [host, guest1]) {
    await vi.waitFor(() => expect(device.closeCode).toBe(CLOSE_CODES.room_closed));
  }
  expect((await connect(code, "guest")).closeCode).toBe(CLOSE_CODES.room_closed);
  expect((await connect(code, "host", hostToken)).closeCode).toBe(CLOSE_CODES.room_closed);
  expect(await storedKeys(code)).toEqual([]);
  expect(titles(await connect(next.code, "host", next.hostToken))).toEqual([]);
});

test("only the host can replace a room", async () => {
  const { code, guest1 } = await party();
  const attempts = [
    post(`/api/rooms/${code}/replace`),
    post(`/api/rooms/${code}/replace`, { headers: { authorization: `Bearer ${crypto.randomUUID()}` } }),
    post("/api/rooms/NOSUCHRM/replace", { headers: { authorization: `Bearer ${crypto.randomUUID()}` } }),
  ];
  for (const response of await Promise.all(attempts)) {
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "not_allowed" });
  }
  expect(await add(guest1, SONG_A)).toBeNull();
});

test("a song whose video check ends after the room closed does not bring the room back", async () => {
  const { code, hostToken, guest1 } = await party();
  const gate = Promise.withResolvers<void>();
  youtube[SONG_A] = () => gate.promise.then(() => Response.json({ title: "Song A" }));
  guest1.socket.send(JSON.stringify({ id: 1, command: { type: "add", videoId: SONG_A } }));
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  await post(`/api/rooms/${code}/replace`, { headers: { authorization: `Bearer ${hostToken}` } });
  gate.resolve();
  await vi.waitFor(() => expect(guest1.closeCode).toBe(CLOSE_CODES.room_closed));
  expect((await connect(code, "guest")).closeCode).toBe(CLOSE_CODES.room_closed);
  expect(await storedKeys(code)).toEqual([]);
});

test("an unknown room closes at once and stores nothing", async () => {
  expect((await connect("NOSUCHRM", "guest")).closeCode).toBe(CLOSE_CODES.room_closed);
  expect((await connect("NOSUCHRM", "host")).closeCode).toBe(CLOSE_CODES.room_closed);
  expect(await storedKeys("NOSUCHRM")).toEqual([]);
});

test("a room code works in lower case", async () => {
  const { code, guest1 } = await party();
  await add(guest1, SONG_A);
  expect(titles(await connect(code.toLowerCase(), "guest"))).toEqual([SONG_A]);
});

test("the room and its sockets survive an eviction", async () => {
  const { code, host, guest1, guest2 } = await party();
  await rename(guest1, "Lan");
  await add(guest1, SONG_A);
  await add(guest2, SONG_B);
  await evictDurableObject(env.ROOM.getByName(code));

  expect(await add(guest1, SONG_C)).toBeNull();
  await vi.waitFor(() => expect(titles(host)).toEqual([SONG_A, SONG_B, SONG_C]));
  expect(singers(host)).toEqual(["Lan", "Khách 2", "Lan"]);
  expect(await skip(host, host.state!.current!.id)).toBeNull();
  await vi.waitFor(() => expect(titles(guest2)).toEqual([SONG_B, SONG_C]));
});

test.each([
  [400, "video_not_found"],
  [404, "video_not_found"],
  [401, "video_blocked"],
  [403, "video_blocked"],
  [500, "video_check_failed"],
])("a video that YouTube answers with %i gives %s", async (status, error) => {
  const { guest1 } = await party();
  youtube[SONG_A] = () => new Response("", { status });
  expect(await add(guest1, SONG_A)).toBe(error);
  expect(titles(guest1)).toEqual([]);
});

test.each([
  ["no connection", () => Promise.reject(new TypeError("Network connection lost"))],
  ["an answer that is not JSON", () => new Response("<html>")],
  ["an answer without a title", () => Response.json({})],
])("a video check with %s fails", async (_, answer) => {
  const { guest1 } = await party();
  youtube[SONG_A] = answer;
  expect(await add(guest1, SONG_A)).toBe("video_check_failed");
  expect(titles(guest1)).toEqual([]);
});

test("a video check that takes too long fails", { timeout: 10_000 }, async () => {
  const { guest1 } = await party();
  youtube[SONG_A] = (signal) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  expect(await add(guest1, SONG_A)).toBe("video_check_failed");
});

test("a full queue takes no more songs, also when the last place goes during a video check", async () => {
  const { guest1, guest2 } = await party();
  for (let i = 0; i < MAX_UPCOMING; i++) expect(await add(guest1, SONG_A)).toBeNull();
  const gate = Promise.withResolvers<void>();
  youtube[SONG_B] = () => gate.promise.then(() => Response.json({ title: "Song B" }));
  const late = add(guest2, SONG_B);
  await vi.waitFor(() => expect(fetch).toHaveBeenLastCalledWith(expect.stringContaining(SONG_B), expect.anything()));
  expect(await add(guest1, SONG_C)).toBeNull();
  gate.resolve();
  expect(await late).toBe("queue_full");

  const checks = vi.mocked(fetch).mock.calls.length;
  expect(await add(guest1, SONG_A)).toBe("queue_full");
  expect(vi.mocked(fetch).mock.calls.length).toBe(checks);
  expect(titles(guest1).length).toBe(MAX_UPCOMING + 1);
});
