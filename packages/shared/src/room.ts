export type Entry = {
  id: string;
  videoId: string;
  title: string;
  singer: string;
};

export type RoomState = {
  version: number;
  current: Entry | null;
  upcoming: Entry[];
};

export type FinishReason = "ended" | "skipped" | "unplayable";

export const MAX_UPCOMING = 100;

export const emptyRoom: RoomState = { version: 0, current: null, upcoming: [] };

// Each function returns the same object when nothing changes, so callers can skip the broadcast.

export function addEntry(state: RoomState, entry: Entry): RoomState {
  const version = state.version + 1;
  if (!state.current) return { ...state, version, current: entry };
  return { ...state, version, upcoming: [...state.upcoming, entry] };
}

/** Removes a waiting song. The current song leaves through `finish`. */
export function removeEntry(state: RoomState, entryId: string): RoomState {
  const upcoming = state.upcoming.filter((entry) => entry.id !== entryId);
  if (upcoming.length === state.upcoming.length) return state;
  return { ...state, version: state.version + 1, upcoming };
}

/** Ignores an entry that is not playing, so a repeated finish never drops the next song. */
export function finish(state: RoomState, entryId: string): RoomState {
  if (state.current?.id !== entryId) return state;
  const [current = null, ...upcoming] = state.upcoming;
  return { version: state.version + 1, current, upcoming };
}

export function renameSinger(state: RoomState, from: string, to: string): RoomState {
  const rename = (entry: Entry) => (entry.singer === from ? { ...entry, singer: to } : entry);
  const current = state.current && rename(state.current);
  const upcoming = state.upcoming.map(rename);
  const changed = current !== state.current || upcoming.some((entry, i) => entry !== state.upcoming[i]);
  return changed ? { version: state.version + 1, current, upcoming } : state;
}

/** Songs before this singer's next turn. 0 means the singer is on now, null means nothing is queued. */
export function songsUntil(state: RoomState, singer: string): number | null {
  const queue = state.current ? [state.current, ...state.upcoming] : [];
  const index = queue.findIndex((entry) => entry.singer === singer);
  return index === -1 ? null : index;
}
