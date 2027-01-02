import {
  CLOSE_CODES,
  PING,
  PONG,
  SOCKET_PROTOCOL,
  type ClientMessage,
  type CloseReason,
  type Command,
  type FailureCode,
  type Role,
  type RoomState,
  type ServerMessage,
} from "@karaoke/shared";
import { useMemo, useSyncExternalStore } from "react";

const PING_INTERVAL = 25_000;
const ANSWER_TIMEOUT = 10_000;
const FIRST_RETRY = 500;
const LONGEST_RETRY = 10_000;

/** `state` is the last one received, so it stays on screen while the status is `connecting`. */
export type RoomSnapshot = { state: RoomState | null; name: string | null } & (
  | { status: "connecting" | "open" }
  | { status: "closed"; reason: CloseReason }
);

const blank: RoomSnapshot = { state: null, name: null, status: "connecting" };

/**
 * A connection to one room, shaped for `useSyncExternalStore`: it opens on subscribe and closes
 * on unsubscribe. The status turns `open` with the first state, so commands never act on an old one.
 */
export function createRoomConnection(code: string, role: Role, token: string) {
  let snapshot = blank;
  let notify = () => {};
  let socket: WebSocket | null = null;
  let attempts = 0;
  let lastId = 0;
  const waiting = new Map<number, (error: FailureCode | null) => void>();
  // Only one thing is ever due: the next ping, giving up on an answer, or the next attempt.
  let timer: ReturnType<typeof setTimeout> | undefined;

  function schedule(delay: number, task: () => void) {
    clearTimeout(timer);
    timer = setTimeout(task, delay);
  }

  function update(next: RoomSnapshot) {
    snapshot = next;
    notify();
  }

  function dropSocket() {
    clearTimeout(timer);
    const dropped = socket;
    socket = null;
    dropped?.close();
    for (const resolve of waiting.values()) resolve("offline");
    waiting.clear();
  }

  function open() {
    dropSocket();
    update({ state: snapshot.state, name: snapshot.name, status: "connecting" });
    const origin = location.origin.replace(/^http/, "ws");
    const opened = new WebSocket(`${origin}/api/rooms/${encodeURIComponent(code)}/socket?as=${role}`, [
      SOCKET_PROTOCOL,
      token,
    ]);
    socket = opened;
    opened.onmessage = ({ data }) => {
      if (opened === socket) receive(data);
    };
    opened.onclose = (event) => {
      if (opened === socket) handleClose(event.code);
    };
    schedule(ANSWER_TIMEOUT, retry);
  }

  function retry() {
    dropSocket();
    update({ state: snapshot.state, name: snapshot.name, status: "connecting" });
    const delay = Math.min(LONGEST_RETRY, FIRST_RETRY * 2 ** attempts++);
    schedule(delay * (0.5 + Math.random() / 2), open);
  }

  function handleClose(closeCode: number) {
    const reason = (Object.keys(CLOSE_CODES) as CloseReason[]).find((key) => CLOSE_CODES[key] === closeCode);
    if (!reason) return retry();
    dropSocket();
    update({ state: snapshot.state, name: snapshot.name, status: "closed", reason });
  }

  function receive(data: string) {
    schedule(PING_INTERVAL, ping);
    if (data === PONG) return;
    const message = JSON.parse(data) as ServerMessage;
    switch (message.type) {
      case "state":
        attempts = 0;
        return update({ state: message.state, name: snapshot.name, status: "open" });
      case "you":
        return update({ ...snapshot, name: message.name });
      case "reply":
        waiting.get(message.id)?.(message.error);
        waiting.delete(message.id);
    }
  }

  function ping() {
    socket?.send(PING);
    schedule(ANSWER_TIMEOUT, retry);
  }

  /** The socket may have died unnoticed while the phone slept or changed networks. */
  function wake() {
    if (snapshot.status === "open") ping();
    else if (snapshot.status === "connecting") open();
  }

  function connect() {
    attempts = 0;
    snapshot = blank;
    open();
  }

  return {
    /** Starts over without the old state, also after the server has closed the connection for good. */
    connect,

    getSnapshot: () => snapshot,

    subscribe(listener: () => void) {
      const wakeWhenVisible = () => document.visibilityState === "visible" && wake();
      // Chromium 79 ignores `signal`, so the listeners are removed by hand.
      window.addEventListener("online", wake);
      document.addEventListener("visibilitychange", wakeWhenVisible);
      notify = listener;
      connect();
      return () => {
        window.removeEventListener("online", wake);
        document.removeEventListener("visibilitychange", wakeWhenVisible);
        notify = () => {};
        dropSocket();
      };
    },

    /** Resolves with null once the room has accepted the command. */
    send(command: Command): Promise<FailureCode | null> {
      if (!socket || snapshot.status !== "open") return Promise.resolve("offline");
      const id = ++lastId;
      socket.send(JSON.stringify({ id, command } satisfies ClientMessage));
      return new Promise((resolve) => waiting.set(id, resolve));
    },
  };
}

export function useRoom(code: string, role: Role, token: string) {
  const { connect, getSnapshot, send, subscribe } = useMemo(
    () => createRoomConnection(code, role, token),
    [code, role, token],
  );
  return { room: useSyncExternalStore(subscribe, getSnapshot), send, connect };
}
