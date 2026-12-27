import { evictDurableObject, runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { CLOSE_CODES, MAX_UPCOMING, PING, PONG } from "@karaoke/shared";
import { beforeEach, expect, test, vi } from "vitest";
import { Search } from "../src/search";
import { connect, join, openRoom, post, search, singers, titles, type Device } from "./client";
import { fakeYouTube } from "./youtube";

const SONG_A = "song-aaaaaa";
const SONG_B = "song-bbbbbb";
const SONG_C = "song-cccccc";

beforeEach(() => {
  fakeYouTube([SONG_A, SONG_B, SONG_C].map((id) => ({ id, title: id, channel: "Karaoke" })));
  return () => vi.restoreAllMocks();
});

const add = (device: Device, videoId: string) => device.run({ type: "add", videoId });
const rename = (device: Device, name: string) => device.run({ type: "rename", name });
const skip = (device: Device, entryId: string) => device.run({ type: "finish", entryId, reason: "skipped" });
const remove = (device: Device, entryId: string) => device.run({ type: "remove", entryId });

async function party() {
  const { code, hostToken } = await openRoom();
  const host = await connect(code, "host", hostToken);
  const guest1 = await join(code, "Lan");
  const guest2 = await join(code, "Minh");
  expect((await search(code, guest1.token, "song")).status).toBe(200);
  return { code, hostToken, host, guest1, guest2 };
}

/** Lets the next look at a video wait, so that other things can happen while a song is being added. */
function holdNextLookup() {
  const { find } = Search.prototype;
  const gate = Promise.withResolvers<void>();
  const lookup = vi.spyOn(Search.prototype, "find").mockImplementationOnce(function (this: Search, videoId) {
    return gate.promise.then(() => find.call(this, videoId)) as never;
  });
  return { release: gate.resolve, started: () => vi.waitFor(() => expect(lookup).toHaveBeenCalled()) };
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
    expect(singers(device)).toEqual(["Lan", "Minh", "Lan"]);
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

test("a guest removes their own waiting song, and every device sees the new queue", async () => {
  const { host, guest1, guest2 } = await party();
  await add(guest1, SONG_A);
  await add(guest2, SONG_B);
  await add(guest1, SONG_C);
  expect(await rename(guest2, "Minh Anh")).toBeNull();

  const { id } = guest2.state!.upcoming[0];
  expect(await remove(guest2, id)).toBeNull();
  for (const device of [host, guest1, guest2]) {
    await vi.waitFor(() => expect(titles(device)).toEqual([SONG_A, SONG_C]));
  }
  expect(await remove(guest2, id)).toBeNull();
  expect(titles(host)).toEqual([SONG_A, SONG_C]);
});

test("a guest cannot remove the song of someone else, or their own while it plays", async () => {
  const { code, host, guest1, guest2 } = await party();
  await add(guest1, SONG_A);
  await add(guest1, SONG_B);
  const nameless = await connect(code, "guest");
  expect(await remove(guest2, guest2.state!.upcoming[0].id)).toBe("not_allowed");
  expect(await remove(nameless, nameless.state!.upcoming[0].id)).toBe("not_allowed");
  expect(await remove(guest1, guest1.state!.current!.id)).toBeNull();
  expect(titles(host)).toEqual([SONG_A, SONG_B]);
});

test("guests cannot finish, and the host cannot add or rename", async () => {
  const { code, host, guest1 } = await party();
  await add(guest1, SONG_A);
  await add(guest1, SONG_B);
  expect(await skip(guest1, guest1.state!.current!.id)).toBe("not_allowed");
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
  await vi.waitFor(() => expect(guest1.replies.length).toBe(3));
  await add(guest1, SONG_C);
  expect(guest1.replies).toEqual([
    { type: "reply", id: 1, error: null },
    { type: "reply", id: 50, error: "invalid_command" },
    { type: "reply", id: 51, error: null },
    { type: "reply", id: 2, error: null },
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

test("a new guest has no name and adds nothing until giving one", async () => {
  const { code, host } = await party();
  const guest = await connect(code, "guest");
  expect(guest.name).toBeNull();
  expect(await add(guest, SONG_A)).toBe("not_allowed");
  expect(await rename(guest, "Bích")).toBeNull();
  expect(guest.name).toBe("Bích");
  expect(await add(guest, SONG_A)).toBeNull();
  await vi.waitFor(() => expect(singers(host)).toEqual(["Bích"]));
});

test("a guest keeps the name after a refresh", async () => {
  const { code } = await openRoom();
  const before = await join(code, "Lan");
  before.socket.close();
  expect((await connect(code, "guest", before.token)).name).toBe("Lan");
});

test("names are unique in the room", async () => {
  const { code, guest1, guest2 } = await party();
  expect(await rename(guest1, "Bích")).toBeNull();
  expect(await rename(guest2, "bÍCH")).toBe("name_taken");
  expect(await rename(guest2, "Bích".normalize("NFD"))).toBe("name_taken");
  expect(guest2.name).toBe("Minh");
  expect(await rename(guest1, "Bích")).toBeNull();
  expect(await rename(guest1, "BÍCH")).toBeNull();
  expect(guest1.name).toBe("BÍCH");

  const guest3 = await connect(code, "guest");
  expect(await rename(guest3, "minh")).toBe("name_taken");
  expect(guest3.name).toBeNull();
});

test("a new name shows on queued songs and on every tab of that guest", async () => {
  const { code, host, guest2 } = await party();
  const phone = await join(code, "Bích");
  const tab = await connect(code, "guest", phone.token);
  await add(phone, SONG_A);
  await add(guest2, SONG_B);
  await add(phone, SONG_C);
  expect(await rename(phone, "Chị Bích")).toBeNull();
  await vi.waitFor(() => expect(singers(host)).toEqual(["Chị Bích", "Minh", "Chị Bích"]));
  await vi.waitFor(() => expect(tab.name).toBe("Chị Bích"));
  expect(guest2.name).toBe("Minh");
});

test("a rename while a song is being added counts for that song", async () => {
  const { guest1 } = await party();
  const lookup = holdNextLookup();
  const added = add(guest1, SONG_A);
  await lookup.started();
  expect(await rename(guest1, "Chị Lan")).toBeNull();
  lookup.release();
  expect(await added).toBeNull();
  expect(singers(guest1)).toEqual(["Chị Lan"]);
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

test("a song that is still being added when the room closes does not bring the room back", async () => {
  const { code, hostToken, guest1 } = await party();
  const lookup = holdNextLookup();
  guest1.socket.send(JSON.stringify({ id: 1, command: { type: "add", videoId: SONG_A } }));
  await lookup.started();
  await post(`/api/rooms/${code}/replace`, { headers: { authorization: `Bearer ${hostToken}` } });
  lookup.release();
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
  await add(guest1, SONG_A);
  await add(guest2, SONG_B);
  await evictDurableObject(env.ROOM.getByName(code));

  expect(await add(guest1, SONG_C)).toBeNull();
  await vi.waitFor(() => expect(titles(host)).toEqual([SONG_A, SONG_B, SONG_C]));
  expect(singers(host)).toEqual(["Lan", "Minh", "Lan"]);
  expect(await skip(host, host.state!.current!.id)).toBeNull();
  await vi.waitFor(() => expect(titles(guest2)).toEqual([SONG_B, SONG_C]));
});

test("a song that no search has found cannot be added", async () => {
  const { guest1 } = await party();
  expect(await add(guest1, "unknown-vid")).toBe("video_not_found");
  expect(titles(guest1)).toEqual([]);
});

test("a full queue takes no more songs, also when the last place goes while a song is being added", async () => {
  const { guest1, guest2 } = await party();
  for (let i = 0; i < MAX_UPCOMING; i++) expect(await add(guest1, SONG_A)).toBeNull();
  const lookup = holdNextLookup();
  const late = add(guest2, SONG_B);
  await lookup.started();
  expect(await add(guest1, SONG_C)).toBeNull();
  lookup.release();
  expect(await late).toBe("queue_full");
  expect(await add(guest1, SONG_A)).toBe("queue_full");
  expect(titles(guest1).length).toBe(MAX_UPCOMING + 1);
});
