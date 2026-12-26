import type { RoomState } from "@karaoke/shared";
import { expect, test } from "vitest";
import { hostPhase, isFinishDue, isIpAddress, joinLink } from "./host";

const song = { id: "a", videoId: "video", title: "a", singer: "Khách 1" };
const state: RoomState = { version: 1, current: song, upcoming: [] };
const room = { state, name: null, status: "open" } as const;
const finished = { entryId: "a", reason: "ended" } as const;

test("a song waits for its singer unless it has been started or follows a skip", () => {
  expect(hostPhase({ ...state, current: null }, ["a"])).toBe("empty");
  expect(hostPhase(state, [])).toBe("invite");
  expect(hostPhase(state, ["the song before"])).toBe("invite");
  expect(hostPhase(state, ["the song before", "a"])).toBe("playing");
});

test("a finish is due while the room is open and still on that song", () => {
  expect(isFinishDue(room, finished)).toBe(true);
  expect(isFinishDue(room, null)).toBe(false);
  expect(isFinishDue({ ...room, status: "connecting" }, finished)).toBe(false);
  expect(isFinishDue({ ...room, state: { ...state, current: { ...song, id: "b" } } }, finished)).toBe(false);
});

test("the QR link never sends a phone to localhost when the network address is known", () => {
  expect(joinLink("http://localhost:3000/host", "ABC", "192.168.1.20")).toBe("http://192.168.1.20:3000/join?room=ABC");
});

test("the QR link keeps the address the host was opened with", () => {
  expect(joinLink("https://karaoke.example/host", "ABC")).toBe("https://karaoke.example/join?room=ABC");
  expect(joinLink("http://192.168.1.7:3000/host", "ABC", "192.168.1.20")).toBe("http://192.168.1.7:3000/join?room=ABC");
});

test.each([
  ["http://192.168.1.20:3000/host", true],
  ["http://[::1]:3000/host", true],
  ["http://localhost:3000/host", false],
  ["https://karaoke.example.workers.dev/host", false],
  ["http://192.example.com/host", false],
])("%s is an IP address: %s", (url, expected) => {
  expect(isIpAddress(new URL(url).hostname)).toBe(expected);
});
