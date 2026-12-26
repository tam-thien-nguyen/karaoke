import { exports } from "cloudflare:workers";
import {
  SOCKET_PROTOCOL,
  type Command,
  type ErrorCode,
  type HostSession,
  type Role,
  type RoomState,
  type ServerMessage,
} from "@karaoke/shared";
import { expect, onTestFinished, vi } from "vitest";

type Reply = Extract<ServerMessage, { type: "reply" }>;

/** A device in a room. It only knows what the server sent it. */
export type Device = {
  socket: WebSocket;
  token: string;
  name: string | null;
  state: RoomState | null;
  /** How many times the state arrived. */
  updates: number;
  replies: Reply[];
  texts: string[];
  closeCode: number | null;
  run(command: Command): Promise<ErrorCode | null>;
};

export function post(path: string, init: RequestInit = {}): Promise<Response> {
  return exports.default.fetch(`https://karaoke.test${path}`, {
    method: "POST",
    ...init,
    // A new address each time, so tests do not share a password limit.
    headers: { "cf-connecting-ip": crypto.randomUUID(), ...init.headers },
  });
}

export async function openRoom(): Promise<HostSession> {
  const response = await post("/api/rooms", { body: JSON.stringify({ password: "test-password" }) });
  expect(response.status).toBe(200);
  return response.json();
}

export function upgrade(code: string, as: string, protocols: string, country = "DE"): Promise<Response> {
  return exports.default.fetch(`https://karaoke.test/api/rooms/${code}/socket?as=${as}`, {
    headers: { upgrade: "websocket", "sec-websocket-protocol": protocols },
    cf: { country },
  });
}

/** Asks for songs the way the web app does. */
export function search(code: string, token: string, songName: string): Promise<Response> {
  const query = new URLSearchParams({ q: songName });
  return exports.default.fetch(`https://karaoke.test/api/rooms/${code}/search?${query}`, {
    headers: { authorization: `Bearer ${token}` },
  });
}

export async function connect(
  code: string,
  as: Role,
  token: string = crypto.randomUUID(),
  country?: string,
): Promise<Device> {
  const response = await upgrade(code, as, `${SOCKET_PROTOCOL}, ${token}`, country);
  expect(response.status).toBe(101);
  expect(response.headers.get("sec-websocket-protocol")).toBe(SOCKET_PROTOCOL);

  const socket = response.webSocket!;
  const waiting = new Map<number, (error: ErrorCode | null) => void>();
  let lastId = 0;
  const device: Device = {
    socket,
    token,
    name: null,
    state: null,
    updates: 0,
    replies: [],
    texts: [],
    closeCode: null,
    run(command) {
      const id = ++lastId;
      return new Promise((resolve) => {
        waiting.set(id, resolve);
        socket.send(JSON.stringify({ id, command }));
      });
    },
  };
  socket.addEventListener("message", ({ data }) => {
    if (typeof data !== "string") return;
    if (!data.startsWith("{")) return void device.texts.push(data);
    const message = JSON.parse(data) as ServerMessage;
    if (message.type === "reply") {
      device.replies.push(message);
      waiting.get(message.id)?.(message.error);
    }
    if (message.type === "you") device.name = message.name;
    if (message.type === "state") {
      device.state = message.state;
      device.updates++;
    }
  });
  socket.addEventListener("close", ({ code }) => {
    device.closeCode = code;
  });
  socket.accept();
  onTestFinished(() => {
    if (device.closeCode === null) socket.close();
  });
  await vi.waitFor(() => {
    if (!device.state && device.closeCode === null) throw new Error("The server sent nothing");
  });
  return device;
}

/** Connects a guest who gives a name first, as the web app asks for. */
export async function join(code: string, name: string, token?: string): Promise<Device> {
  const guest = await connect(code, "guest", token);
  expect(await guest.run({ type: "rename", name })).toBeNull();
  return guest;
}

/** Titles in playing order. */
export function titles({ state }: Device): string[] {
  return state?.current ? [state.current, ...state.upcoming].map((entry) => entry.title) : [];
}

export function singers({ state }: Device): string[] {
  return state?.current ? [state.current, ...state.upcoming].map((entry) => entry.singer) : [];
}
