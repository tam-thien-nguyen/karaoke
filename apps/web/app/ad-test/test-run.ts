import { finish, type Entry, type FinishReason, type RoomState } from "@karaoke/shared";

export type SongLog = { outcome?: FinishReason; adsAt: number[] };
export type TestRun = { room: RoomState; log: Record<string, SongLog> };
export type TestAction =
  | { type: "start"; songs: Entry[] }
  | { type: "finish"; entryId: string; reason: FinishReason }
  | { type: "ad"; entryId: string; seconds: number };

export const emptyRun: TestRun = {
  room: { version: 0, current: null, upcoming: [] },
  log: {},
};

export function testRun(run: TestRun, action: TestAction): TestRun {
  if (action.type === "start") {
    const [current = null, ...upcoming] = action.songs;
    return { room: { version: 1, current, upcoming }, log: {} };
  }
  if (run.room.current?.id !== action.entryId) return run;
  const song = run.log[action.entryId] ?? { adsAt: [] };
  if (action.type === "ad") {
    const adsAt = [...song.adsAt, action.seconds];
    return { ...run, log: { ...run.log, [action.entryId]: { ...song, adsAt } } };
  }
  return {
    room: finish(run.room, action.entryId),
    log: { ...run.log, [action.entryId]: { ...song, outcome: action.reason } },
  };
}

export function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

const OUTCOMES: Record<FinishReason, string> = {
  ended: "hết bài",
  skipped: "bỏ qua",
  unplayable: "không phát được",
};

export function describeSong({ outcome, adsAt }: SongLog) {
  const ads = adsAt.length ? `quảng cáo lúc ${adsAt.map(clock).join(", ")}` : "không có quảng cáo";
  if (outcome === "unplayable") return OUTCOMES.unplayable;
  return outcome ? `${OUTCOMES[outcome]}, ${ads}` : ads;
}

export function report(songs: Entry[], log: TestRun["log"]) {
  const seen = songs.filter((song) => log[song.id]);
  const played = seen.filter((song) => log[song.id].outcome !== "unplayable");
  const withAds = played.filter((song) => log[song.id].adsAt.length > 0);
  return [
    `${withAds.length}/${played.length} bài có quảng cáo`,
    ...seen.map((song) => `${song.title}: ${describeSong(log[song.id])}`),
  ].join("\n");
}
