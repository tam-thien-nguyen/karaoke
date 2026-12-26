import { expect, test } from "vitest";
import { videoIdFromLink } from "./video";

test.each([
  "https://www.youtube.com/watch?v=W8GnkMoWFlY",
  "https://m.youtube.com/watch?pp=abc&v=W8GnkMoWFlY&t=10s",
  "https://music.youtube.com/watch?v=W8GnkMoWFlY&list=RD1",
  "https://youtu.be/W8GnkMoWFlY?si=xyz",
  "https://www.youtube.com/shorts/W8GnkMoWFlY",
  "https://www.youtube.com/live/W8GnkMoWFlY",
  "  youtu.be/W8GnkMoWFlY ",
])("finds the video in %s", (link) => {
  expect(videoIdFromLink(link)).toBe("W8GnkMoWFlY");
});

test.each([
  "dancing queen",
  "",
  "https://www.youtube.com/@SingKing",
  "https://evil.example/watch?v=W8GnkMoWFlY",
  "https://youtu.be/short",
])("finds no video in %j", (text) => {
  expect(videoIdFromLink(text)).toBeNull();
});
