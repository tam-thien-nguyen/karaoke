import { expect, test } from "vitest";
import { parseClientMessage } from "./protocol";

const parse = (command: unknown) => parseClientMessage(JSON.stringify({ id: 1, command }))?.command ?? null;

test("valid commands pass through", () => {
  const add = { type: "add", videoId: "W8GnkMoWFlY" };
  const finish = { type: "finish", entryId: "e1", reason: "skipped" };
  expect(parse(add)).toEqual(add);
  expect(parse(finish)).toEqual(finish);
  expect(parse({ type: "remove", entryId: "e1" })).toEqual({ type: "remove", entryId: "e1" });
});

test("a name loses its extra spaces", () => {
  expect(parse({ type: "rename", name: "  Chị   Lan " })).toEqual({ type: "rename", name: "Chị Lan" });
});

test.each([
  ["an unknown command", { type: "clear" }],
  ["a video id that is not one", { type: "add", videoId: "../../etc" }],
  ["a blank name", { type: "rename", name: "   " }],
  ["a name that is too long", { type: "rename", name: "a".repeat(31) }],
  ["an unknown finish reason", { type: "finish", entryId: "e1", reason: "bored" }],
  ["no command", undefined],
])("%s is rejected", (_, command) => {
  expect(parse(command)).toBeNull();
});

test("text that is not a message is rejected", () => {
  expect(parseClientMessage("{")).toBeNull();
  expect(parseClientMessage("null")).toBeNull();
  expect(parseClientMessage('{"command":{"type":"remove","entryId":"e1"}}')).toBeNull();
});
