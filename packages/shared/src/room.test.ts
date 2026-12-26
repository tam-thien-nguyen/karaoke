import { expect, test } from "vitest";
import { finish, type Entry, type RoomState } from "./room";

const song = (id: string): Entry => ({ id, videoId: `video-${id}`, title: id, singer: "Khách 1" });
const room: RoomState = { version: 7, current: song("a"), upcoming: [song("b"), song("c")] };

test("finishing the current song plays the one added next", () => {
  const next = finish(room, "a");
  expect(next.current?.id).toBe("b");
  expect(next.upcoming.map((entry) => entry.id)).toEqual(["c"]);
  expect(next.version).toBe(8);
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
