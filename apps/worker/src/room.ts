import { DurableObject } from "cloudflare:workers";
import {
  addEntry,
  CLOSE_CODES,
  emptyRoom,
  finish,
  MAX_UPCOMING,
  parseClientMessage,
  PING,
  PONG,
  removeEntry,
  renameSinger,
  SOCKET_PROTOCOL,
  type CloseReason,
  type Command,
  type ErrorCode,
  type FinishReason,
  type RoomState,
  type ServerMessage,
} from "@karaoke/shared";
import type { Search, SearchResult } from "./search";
import { sameSecret } from "./secrets";

const DEVICE_TOKEN = /^[\w-]{16,128}$/;

/** Guest token to name, for guests who have given one. They are never forgotten, so a refresh keeps the name. */
type Guests = Map<string, string>;

/**
 * One karaoke room. It exists while `state` is in storage.
 * Sockets are tagged `["host"]` or `["guest", token]`.
 */
export class Room extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  create(hostToken: string): void {
    if (this.state) throw new Error("This room already exists");
    this.kv.put("hostToken", hostToken);
    this.kv.put("state", emptyRoom);
  }

  async isHost(token: string): Promise<boolean> {
    const hostToken = this.kv.get<string>("hostToken");
    return hostToken !== undefined && sameSecret(token, hostToken);
  }

  async search(guestToken: string, query: string): Promise<SearchResult> {
    if (!this.guests.has(guestToken)) return { error: "not_allowed" };
    return this.songs.search(query, this.kv.get<string>("country") ?? "", this.ctx.id.toString());
  }

  async close(): Promise<void> {
    await this.ctx.storage.deleteAll();
    for (const socket of this.ctx.getWebSockets()) closeSocket(socket, "room_closed");
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }
    const role = new URL(request.url).searchParams.get("as");
    const [protocol, token = ""] = (request.headers.get("sec-websocket-protocol") ?? "").split(/\s*,\s*/);
    if ((role !== "host" && role !== "guest") || protocol !== SOCKET_PROTOCOL || !DEVICE_TOKEN.test(token)) {
      return new Response("Bad request", { status: 400 });
    }

    const isHost = role === "host" && (await this.isHost(token));
    const { 0: client, 1: server } = new WebSocketPair();
    if (!this.state) refuse(server, "room_closed");
    else if (role === "guest") this.connectGuest(server, token);
    else if (isHost) this.connectHost(server, countryOf(request));
    else refuse(server, "not_host");
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "sec-websocket-protocol": SOCKET_PROTOCOL },
    });
  }

  async webSocketMessage(socket: WebSocket, data: string | ArrayBuffer): Promise<void> {
    // A closed socket can still deliver what its device sent before it noticed.
    if (socket.readyState !== WebSocket.OPEN || typeof data !== "string") return;
    const message = parseClientMessage(data);
    const id = message?.id ?? readId(data);
    if (id === null) return;
    const error = message ? await this.run(socket, message.command) : "invalid_command";
    send(socket, { type: "reply", id, error });
  }

  /** The runtime does not finish the close handshake of a hibernated socket on its own. */
  webSocketClose(socket: WebSocket): void {
    socket.close();
  }

  /** Videos play on the host, so its country decides which ones can be found. */
  private connectHost(socket: WebSocket, country: string): void {
    this.kv.put("country", country);
    for (const older of this.ctx.getWebSockets("host")) closeSocket(older, "host_replaced");
    this.ctx.acceptWebSocket(socket, ["host"]);
    this.sendState([socket]);
  }

  private connectGuest(socket: WebSocket, token: string): void {
    this.ctx.acceptWebSocket(socket, ["guest", token]);
    send(socket, { type: "you", name: this.guests.get(token) ?? null });
    this.sendState([socket]);
  }

  private async run(socket: WebSocket, command: Command): Promise<ErrorCode | null> {
    const [role, token] = this.ctx.getTags(socket);
    const isHost = role === "host";
    if (command.type !== "remove" && (command.type === "finish") !== isHost) return "not_allowed";

    switch (command.type) {
      case "add":
        return this.add(token, command.videoId);
      case "rename":
        return this.rename(token, command.name);
      case "remove":
        return this.remove(command.entryId, isHost ? null : this.guests.get(token));
      case "finish":
        return this.finish(command.entryId, command.reason);
    }
  }

  private async add(token: string, videoId: string): Promise<ErrorCode | null> {
    if (this.isFull()) return "queue_full";
    const video = await this.songs.find(videoId);
    if ("error" in video) return video.error;

    // Meanwhile the queue may have filled up, the guest may have a new name,
    // and the room may have closed.
    const singer = this.guests.get(token);
    if (!singer) return "not_allowed";
    if (this.isFull()) return "queue_full";
    this.update((state) => addEntry(state, { id: crypto.randomUUID(), videoId, title: video.title, singer }));
    return null;
  }

  /** `singer` is null for the host, who may remove any waiting song. A song that is already gone is no error. */
  private remove(entryId: string, singer: string | null | undefined): ErrorCode | null {
    const entry = this.state?.upcoming.find(({ id }) => id === entryId);
    if (entry && singer !== null && entry.singer !== singer) return "not_allowed";
    this.update((state) => removeEntry(state, entryId));
    return null;
  }

  private async finish(entryId: string, reason: FinishReason): Promise<null> {
    const current = this.state?.current;
    this.update((state) => finish(state, entryId));
    if (reason === "unplayable" && current?.id === entryId) await this.songs.hide(current.videoId);
    return null;
  }

  private rename(token: string, name: string): ErrorCode | null {
    const guests = this.guests;
    const oldName = guests.get(token);
    if (name === oldName) return null;
    const others = [...guests].filter(([other]) => other !== token).map(([, taken]) => taken);
    if (isTaken(name, others)) return "name_taken";

    this.kv.put("guests", guests.set(token, name));
    if (oldName) this.update((state) => renameSinger(state, oldName, name));
    for (const socket of this.ctx.getWebSockets(token)) send(socket, { type: "you", name });
    return null;
  }

  private update(change: (state: RoomState) => RoomState): void {
    const state = this.state;
    if (!state) return;
    const next = change(state);
    if (next === state) return;
    this.kv.put("state", next);
    this.sendState(this.ctx.getWebSockets());
  }

  private sendState(sockets: WebSocket[]): void {
    const state = this.state;
    if (!state) return;
    for (const socket of sockets) send(socket, { type: "state", state });
  }

  private isFull(): boolean {
    return (this.state?.upcoming.length ?? 0) >= MAX_UPCOMING;
  }

  private get state(): RoomState | undefined {
    return this.kv.get<RoomState>("state");
  }

  private get guests(): Guests {
    return this.kv.get<Guests>("guests") ?? new Map();
  }

  private get songs(): DurableObjectStub<Search> {
    return this.env.SEARCH.getByName("search");
  }

  private get kv(): SyncKvStorage {
    return this.ctx.storage.kv;
  }
}

/** Empty when Cloudflare does not know the country. Its code for Tor, `T1`, means nothing to YouTube. */
function countryOf(request: Request): string {
  const country = request.cf?.country;
  return typeof country === "string" && /^[A-Z]{2}$/.test(country) ? country : "";
}

/** Vietnamese keyboards may send the same letter as one character or as a letter plus accents. */
function isTaken(name: string, names: string[]): boolean {
  const key = (text: string) => text.normalize("NFC").toLowerCase();
  return names.some((other) => key(other) === key(name));
}

/** Browsers cannot read the status of a failed upgrade, so a refusal is an accepted socket that closes. */
function refuse(socket: WebSocket, reason: CloseReason): void {
  socket.accept();
  closeSocket(socket, reason);
}

function closeSocket(socket: WebSocket, reason: CloseReason): void {
  if (socket.readyState === WebSocket.OPEN) socket.close(CLOSE_CODES[reason], reason);
}

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

/** The id of a message whose command is invalid. */
function readId(text: string): number | null {
  try {
    const id = JSON.parse(text)?.id;
    return typeof id === "number" ? id : null;
  } catch {
    return null;
  }
}
