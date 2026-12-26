import type { ApiError, FailureCode, HostSession } from "@karaoke/shared";

type SessionResult = HostSession | { error: FailureCode };

export const createRoom = (password: string) =>
  requestSession("/api/rooms", {
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });

/** Closes the room and opens a new one, so that old links stop working. */
export const replaceRoom = ({ code, hostToken }: HostSession) =>
  requestSession(`/api/rooms/${encodeURIComponent(code)}/replace`, {
    headers: { authorization: `Bearer ${hostToken}` },
  });

async function requestSession(path: string, init: RequestInit): Promise<SessionResult> {
  try {
    const response = await fetch(path, { method: "POST", ...init });
    return (await response.json()) as HostSession | ApiError;
  } catch {
    // Either no answer at all, or one that did not come from the app.
    return { error: "offline" };
  }
}
