import { expect, test } from "vitest";
import {
  addEntry,
  emptyRoom,
  finish,
  removeEntry,
  renameSinger,
  songsUntil,
  type Entry,
  type RoomState,
} from "./room";

const song = (id: string, singer = "Khách 1"): Entry => ({ id, videoId: `video-${id}`, title: id, singer });
const room: RoomState = { version: 7, current: song("a"), upcoming: [song("b", "Khách 2"), song("c")] };
const order = (state: RoomState) => [state.current?.id, ...state.upcoming.map((entry) => entry.id)];

test("songs play in the order they were added", () => {
  let state = ["a", "b", "c"].map((id) => song(id)).reduce(addEntry, emptyRoom);
  expect(order(state)).toEqual(["a", "b", "c"]);
  expect(state.version).toBe(3);
  state = finish(state, "a");
  expect(order(state)).toEqual(["b", "c"]);
});

test("finishing the same song twice does not lose the next song", () => {
  expect(finish(finish(room, "a"), "a").current?.id).toBe("b");
});

test("finishing a song that is still waiting changes nothing", () => {
  expect(finish(room, "c")).toBe(room);
});

test("finishing the last song leaves the room empty", () => {
  const last: RoomState = { version: 1, current: song("a"), upcoming: [] };
  expect(finish(last, "a")).toEqual({ version: 2, current: null, upcoming: [] });
});

test("removing a waiting song keeps the others in order", () => {
  expect(order(removeEntry(room, "b"))).toEqual(["a", "c"]);
});

test("remove ignores the current song and unknown songs", () => {
  expect(removeEntry(room, "a")).toBe(room);
  expect(removeEntry(room, "gone")).toBe(room);
});

test("a new name shows on every song of that singer only", () => {
  const renamed = renameSinger(room, "Khách 1", "Tâm");
  expect([renamed.current, ...renamed.upcoming].map((entry) => entry?.singer)).toEqual(["Tâm", "Khách 2", "Tâm"]);
  expect(renameSinger(room, "Khách 9", "Tâm")).toBe(room);
});

test("a singer sees how many songs come before their next one", () => {
  expect(songsUntil(room, "Khách 1")).toBe(0);
  expect(songsUntil(room, "Khách 2")).toBe(1);
  expect(songsUntil(room, "Khách 9")).toBeNull();
});
