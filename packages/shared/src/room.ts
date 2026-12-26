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

/** Ignores an entry that is not playing, so a repeated finish never drops the next song. */
export function finish(state: RoomState, entryId: string): RoomState {
  if (state.current?.id !== entryId) return state;
  const [current = null, ...upcoming] = state.upcoming;
  return { version: state.version + 1, current, upcoming };
}
