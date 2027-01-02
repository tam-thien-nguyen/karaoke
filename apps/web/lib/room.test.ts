import { CLOSE_CODES, type RoomState, type ServerMessage } from "@karaoke/shared";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createRoomConnection } from "./room";

let sockets: FakeSocket[];

class FakeSocket {
  sent: string[] = [];
  closed = false;
  onmessage: (event: { data: string }) => void = () => {};
  onclose: (event: { code: number }) => void = () => {};
  constructor(
    readonly url: string,
    readonly protocols: string[],
  ) {
    sockets.push(this);
  }
  send(text: string) {
    this.sent.push(text);
  }
  close() {
    this.closed = true;
  }
  receive(message: ServerMessage | "pong") {
    this.onmessage({ data: typeof message === "string" ? message : JSON.stringify(message) });
  }
  drop(code = 1006) {
    this.onclose({ code });
  }
}

const roomWith = (title: string): RoomState => ({
  version: 1,
  current: { id: title, videoId: "video", title, singer: "Khách 1" },
  upcoming: [],
});
const latest = () => sockets[sockets.length - 1];
const add = { type: "add", videoId: "W8GnkMoWFlY" } as const;

function openRoom() {
  const room = createRoomConnection("AB12", "guest", "secret");
  const leave = room.subscribe(() => {});
  latest().receive({ type: "you", name: "Khách 1" });
  latest().receive({ type: "state", state: roomWith("a") });
  return { ...room, leave };
}

beforeEach(() => {
  sockets = [];
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("location", { origin: "https://karaoke.example" });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("the token travels as a subprotocol and never in the address", () => {
  openRoom();
  expect(latest().url).toBe("wss://karaoke.example/api/rooms/AB12/socket?as=guest");
  expect(latest().protocols).toEqual(["karaoke", "secret"]);
});

test("the room opens with its first state", () => {
  const room = createRoomConnection("AB12", "guest", "secret");
  const onChange = vi.fn();
  room.subscribe(onChange);
  expect(room.getSnapshot()).toEqual({ status: "connecting", state: null, name: null });
  onChange.mockClear();
  latest().receive({ type: "you", name: "Khách 1" });
  latest().receive({ type: "state", state: roomWith("a") });
  expect(room.getSnapshot()).toEqual({ status: "open", state: roomWith("a"), name: "Khách 1" });
  expect(onChange).toHaveBeenCalledTimes(2);
});

test("each command gets its own answer, whatever the order", async () => {
  const { send } = openRoom();
  const answers = [send(add), send({ type: "rename", name: "Lan" })];
  const [first, second] = latest().sent.map((text) => JSON.parse(text));
  expect(first.command).toEqual(add);
  latest().receive({ type: "reply", id: second.id, error: "name_taken" });
  latest().receive({ type: "reply", id: first.id, error: null });
  expect(await Promise.all(answers)).toEqual([null, "name_taken"]);
});

test("a command fails as offline without a connection", async () => {
  const { send } = openRoom();
  latest().drop();
  expect(await send(add)).toBe("offline");
});

test("a command fails as offline when the connection drops before the answer", async () => {
  const { send } = openRoom();
  const answer = send(add);
  latest().drop();
  expect(await answer).toBe("offline");
});

test("after a drop the old state stays until the fresh one arrives", () => {
  const { getSnapshot } = openRoom();
  latest().drop();
  expect(getSnapshot()).toEqual({ status: "connecting", state: roomWith("a"), name: "Khách 1" });
  vi.advanceTimersByTime(1000);
  expect(sockets).toHaveLength(2);
  expect(getSnapshot().status).toBe("connecting");
  latest().receive({ type: "state", state: roomWith("b") });
  expect(getSnapshot()).toMatchObject({ status: "open", state: roomWith("b") });
});

test("retries slow down to at most 10 seconds and start fast again after a success", () => {
  vi.spyOn(Math, "random").mockReturnValue(1);
  openRoom();
  const waits = Array.from({ length: 7 }, () => {
    const count = sockets.length;
    const droppedAt = Date.now();
    latest().drop();
    while (sockets.length === count) vi.advanceTimersByTime(100);
    return Date.now() - droppedAt;
  });
  expect(waits).toEqual([500, 1000, 2000, 4000, 8000, 10_000, 10_000]);

  latest().receive({ type: "state", state: roomWith("a") });
  latest().drop();
  const count = sockets.length;
  vi.advanceTimersByTime(500);
  expect(sockets).toHaveLength(count + 1);
});

test("retries of different devices are spread out", () => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  openRoom();
  latest().drop();
  vi.advanceTimersByTime(250);
  expect(sockets).toHaveLength(2);
});

test("being online again reconnects at once", () => {
  openRoom();
  latest().drop();
  window.dispatchEvent(new Event("online"));
  expect(sockets).toHaveLength(2);
});

test("showing the page again reconnects at once, hiding it does not", () => {
  openRoom();
  latest().drop();
  Object.assign(document, { visibilityState: "hidden" });
  document.dispatchEvent(new Event("visibilitychange"));
  expect(sockets).toHaveLength(1);
  Object.assign(document, { visibilityState: "visible" });
  document.dispatchEvent(new Event("visibilitychange"));
  expect(sockets).toHaveLength(2);
});

test("showing the page again checks a connection that still looks open", () => {
  openRoom();
  document.dispatchEvent(new Event("visibilitychange"));
  expect(sockets).toHaveLength(1);
  expect(latest().sent).toEqual(["ping"]);
});

test("a connection that answers pings is kept", () => {
  openRoom();
  for (let i = 1; i <= 4; i++) {
    vi.advanceTimersByTime(25_000);
    expect(latest().sent).toHaveLength(i);
    latest().receive("pong");
  }
  expect(sockets).toHaveLength(1);
});

test("a connection without an answer to a ping is replaced", async () => {
  const { send, getSnapshot } = openRoom();
  const answer = send(add);
  vi.advanceTimersByTime(25_000);
  expect(latest().sent).toContain("ping");
  vi.advanceTimersByTime(10_000);
  expect(getSnapshot().status).toBe("connecting");
  expect(sockets[0].closed).toBe(true);
  expect(await answer).toBe("offline");
  vi.advanceTimersByTime(1000);
  expect(sockets).toHaveLength(2);
});

test("an attempt that never gets through is given up", () => {
  createRoomConnection("AB12", "guest", "secret").subscribe(() => {});
  vi.advanceTimersByTime(11_000);
  expect(sockets).toHaveLength(2);
});

test.each(["host_replaced", "not_host", "room_closed"] as const)("%s ends the connection for good", (reason) => {
  const { getSnapshot } = openRoom();
  latest().drop(CLOSE_CODES[reason]);
  expect(getSnapshot()).toMatchObject({ status: "closed", reason });
  window.dispatchEvent(new Event("online"));
  document.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(60_000);
  expect(sockets).toHaveLength(1);
});

test("a closed room can be entered again on request, without its old state", () => {
  const { connect, getSnapshot } = openRoom();
  latest().drop(CLOSE_CODES.host_replaced);
  connect();
  expect(sockets).toHaveLength(2);
  expect(getSnapshot()).toEqual({ status: "connecting", state: null, name: null });
});

test("leaving closes the connection and stops everything", () => {
  const { leave } = openRoom();
  leave();
  expect(latest().closed).toBe(true);
  latest().drop();
  window.dispatchEvent(new Event("online"));
  vi.advanceTimersByTime(60_000);
  expect(sockets).toHaveLength(1);
});

test("leaving also stops everything in a browser that ignores `signal`", () => {
  class OldEventTarget extends EventTarget {
    addEventListener(type: string, listener: EventListenerOrEventListenerObject | null) {
      super.addEventListener(type, listener);
    }
  }
  vi.stubGlobal("window", new OldEventTarget());
  vi.stubGlobal("document", Object.assign(new OldEventTarget(), { visibilityState: "visible" }));
  const { leave } = openRoom();
  leave();
  window.dispatchEvent(new Event("online"));
  document.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(60_000);
  expect(sockets).toHaveLength(1);
});
