import type { ApiError, FailureCode, HostSession, SongResults } from "@karaoke/shared";

type Failure = { error: FailureCode };

export const createRoom = (password: string) =>
  request<HostSession>("/api/rooms", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password }),
  });

/** Closes the room and opens a new one, so that old links stop working. */
export const replaceRoom = ({ code, hostToken }: HostSession) =>
  request<HostSession>(`/api/rooms/${encodeURIComponent(code)}/replace`, {
    method: "POST",
    headers: { authorization: `Bearer ${hostToken}` },
  });

export const searchSongs = (code: string, guestToken: string, songName: string) =>
  request<SongResults>(`/api/rooms/${encodeURIComponent(code)}/search?${new URLSearchParams({ q: songName })}`, {
    headers: { authorization: `Bearer ${guestToken}` },
  });

async function request<Result>(path: string, init: RequestInit): Promise<Result | Failure> {
  try {
    const response = await fetch(path, init);
    return (await response.json()) as Result | ApiError;
  } catch {
    // Either no answer at all, or one that did not come from the app.
    return { error: "offline" };
  }
}
