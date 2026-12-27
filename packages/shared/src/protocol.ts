import type { FinishReason, RoomState } from "./room";

export type Command =
  | { type: "add"; videoId: string }
  | { type: "rename"; name: string } // also gives a new guest the first name
  | { type: "remove"; entryId: string } // a waiting song, for guests only their own
  | { type: "finish"; entryId: string; reason: FinishReason }; // host only

export type ErrorCode =
  | "invalid_command"
  | "not_allowed"
  | "name_taken"
  | "queue_full"
  | "video_not_found"
  | "video_blocked"
  | "search_failed"
  | "room_search_limit"
  | "daily_search_limit"
  | "youtube_key_invalid"
  | "wrong_password"
  | "password_not_set"
  | "too_many_attempts";

/** `offline` comes from the web app itself, when there is no connection to send on. */
export type FailureCode = ErrorCode | "offline";

/** `POST /api/rooms` with `{ password }`, or `POST /api/rooms/:code/replace` with the host token as bearer. */
export type HostSession = { code: string; hostToken: string };
export type ApiError = { error: ErrorCode };

/** A karaoke video that a guest can choose. */
export type Song = { videoId: string; title: string; channel: string; seconds: number };

/** `GET /api/rooms/:code/search?q=…` with the guest's device token as bearer. */
export type SongResults = { songs: Song[] };

/**
 * `GET /api/rooms/:code/socket?as=host|guest`. The device token travels as the second
 * WebSocket subprotocol, because browsers cannot set headers and URLs end up in logs.
 * A device token has 16 to 128 letters, digits, `_` or `-`.
 */
export type Role = "host" | "guest";
export const SOCKET_PROTOCOL = "karaoke";

export type ClientMessage = { id: number; command: Command };

export type ServerMessage =
  | { type: "state"; state: RoomState }
  | { type: "you"; name: string | null } // guests only, null until they have a name
  | { type: "reply"; id: number; error: ErrorCode | null };

/** Close codes after which the client must not reconnect on its own. */
export const CLOSE_CODES = {
  host_replaced: 4001,
  not_host: 4003,
  room_closed: 4004,
} as const;
export type CloseReason = keyof typeof CLOSE_CODES;

/** Sent as plain text. The server answers without waking the room. */
export const PING = "ping";
export const PONG = "pong";

export const MAX_NAME_LENGTH = 30;
export const MAX_QUERY_LENGTH = 100;

const VIDEO_ID = /^[\w-]{11}$/;

const FINISH_REASONS: readonly unknown[] = ["ended", "skipped", "unplayable"] satisfies FinishReason[];

/** Reads a message from the network. Returns null when it is not a valid message. */
export function parseClientMessage(text: string): ClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(data) || typeof data.id !== "number") return null;
  const command = parseCommand(data.command);
  return command && { id: data.id, command };
}

function parseCommand(data: unknown): Command | null {
  if (!isRecord(data)) return null;
  const { type, videoId, entryId, reason } = data;
  switch (type) {
    case "add":
      return typeof videoId === "string" && VIDEO_ID.test(videoId) ? { type, videoId } : null;
    case "rename": {
      const name = typeof data.name === "string" ? data.name.trim().replace(/\s+/g, " ") : "";
      return name && name.length <= MAX_NAME_LENGTH ? { type, name } : null;
    }
    case "remove":
      return typeof entryId === "string" ? { type, entryId } : null;
    case "finish":
      return typeof entryId === "string" && FINISH_REASONS.includes(reason)
        ? { type, entryId, reason: reason as FinishReason }
        : null;
    default:
      return null;
  }
}

function isRecord(data: unknown): data is Record<string, unknown> {
  return typeof data === "object" && data !== null;
}
