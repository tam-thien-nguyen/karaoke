import type { Entry } from "@karaoke/shared";
import { expect, test } from "vitest";
import { emptyRun, report, testRun, type TestAction } from "./test-run";

const songs: Entry[] = ["A", "B", "C"].map((title) => ({
  id: title,
  videoId: title,
  title,
  singer: "Khách 1",
}));

const play = (...actions: TestAction[]) =>
  actions.reduce(testRun, testRun(emptyRun, { type: "start", songs }));

test("the report counts ads per played song and leaves out broken videos", () => {
  const run = play(
    { type: "ad", entryId: "A", seconds: 0 },
    { type: "ad", entryId: "A", seconds: 133.7 },
    { type: "finish", entryId: "A", reason: "ended" },
    { type: "finish", entryId: "B", reason: "unplayable" },
    { type: "finish", entryId: "C", reason: "skipped" },
  );
  expect(run.room.current).toBeNull();
  expect(report(songs, run.log)).toBe(
    [
      "1/2 bài có quảng cáo",
      "A: hết bài, quảng cáo lúc 0:00, 2:13",
      "B: không phát được",
      "C: bỏ qua, không có quảng cáo",
    ].join("\n"),
  );
});

test("a repeated finish keeps the first outcome and the next song", () => {
  const run = play(
    { type: "finish", entryId: "A", reason: "ended" },
    { type: "finish", entryId: "A", reason: "skipped" },
  );
  expect(run.room.current?.id).toBe("B");
  expect(run.log.A.outcome).toBe("ended");
});
