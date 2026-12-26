import type { Entry } from "@karaoke/shared";
import { beforeEach, expect, test, vi } from "vitest";
import { connectPlayer } from "./youtube";

const song = (id: string): Entry => ({ id, videoId: `video-${id}`, title: id, singer: "Khách 1" });

let youtube: Required<YT.Events>;
const loadVideoById = vi.fn();
const onFinished = vi.fn();

class FakePlayer {
  loadVideoById = loadVideoById;
  constructor(_: HTMLElement, options: YT.PlayerOptions) {
    youtube = options.events as Required<YT.Events>;
  }
}

const ready = () => youtube.onReady({} as YT.PlayerEvent);
const state = (data: number) => youtube.onStateChange({ data } as YT.OnStateChangeEvent);
const error = (data: number) => youtube.onError({ data } as YT.OnErrorEvent);
const connect = () =>
  connectPlayer(FakePlayer as unknown as typeof YT.Player, {} as HTMLElement, onFinished);

beforeEach(() => vi.clearAllMocks());

test("a song chosen before the player is ready starts once it is ready", () => {
  connect().play(song("a"));
  expect(loadVideoById).not.toHaveBeenCalled();
  ready();
  expect(loadVideoById).toHaveBeenCalledExactlyOnceWith("video-a");
});

test("a song that plays to the end is reported as ended", () => {
  const player = connect();
  ready();
  player.play(song("a"));
  state(1);
  state(0);
  expect(onFinished).toHaveBeenCalledExactlyOnceWith("a", "ended");
});

test("a late end from the previous song does not end the new song", () => {
  const player = connect();
  ready();
  player.play(song("a"));
  state(1);
  player.play(song("b"));
  state(0);
  expect(onFinished).not.toHaveBeenCalled();
});

test.each([100, 101, 150])("error %i reports the song as unplayable", (code) => {
  const player = connect();
  ready();
  player.play(song("a"));
  error(code);
  expect(onFinished).toHaveBeenCalledExactlyOnceWith("a", "unplayable");
});

test("a broken stream passes over the song without calling the video unplayable", () => {
  const player = connect();
  ready();
  player.play(song("a"));
  error(5);
  expect(onFinished).toHaveBeenCalledExactlyOnceWith("a", "skipped");
});

test("a fault of the page does not blame the song", () => {
  const player = connect();
  ready();
  player.play(song("a"));
  error(153);
  expect(onFinished).not.toHaveBeenCalled();
});
