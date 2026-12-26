import type { RoomState } from "@karaoke/shared";
import { expect, test } from "vitest";
import { hostPhase, isFinishDue } from "./host";

const song = { id: "a", videoId: "video", title: "a", singer: "Khách 1" };
const state: RoomState = { version: 1, current: song, upcoming: [] };
const room = { state, name: null, status: "open" } as const;
const finished = { entryId: "a", reason: "ended" } as const;

test("a song waits for its singer until this screen has started it", () => {
  expect(hostPhase({ ...state, current: null }, null)).toBe("empty");
  expect(hostPhase(state, null)).toBe("invite");
  expect(hostPhase(state, "the song before")).toBe("invite");
  expect(hostPhase(state, "a")).toBe("playing");
});

test("a finish is due while the room is open and still on that song", () => {
  expect(isFinishDue(room, finished)).toBe(true);
  expect(isFinishDue(room, null)).toBe(false);
  expect(isFinishDue({ ...room, status: "connecting" }, finished)).toBe(false);
  expect(isFinishDue({ ...room, state: { ...state, current: { ...song, id: "b" } } }, finished)).toBe(false);
});
