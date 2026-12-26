import { expect, test } from "vitest";
import { formatDuration } from "./duration";

test.each([
  [9, "0:09"],
  [324, "5:24"],
  [600, "10:00"],
  [3724, "1:02:04"],
  [36_000, "10:00:00"],
])("%i seconds reads %s", (seconds, text) => {
  expect(formatDuration(seconds)).toBe(text);
});
