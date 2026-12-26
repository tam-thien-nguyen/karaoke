import { env } from "cloudflare:workers";
import { expect, test } from "vitest";
import worker from "../src/index";
import { connect, openRoom, post, upgrade } from "./client";

test("the right password opens a room", async () => {
  const { code, hostToken } = await openRoom();
  expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{8}$/);
  expect(hostToken.length).toBeGreaterThanOrEqual(32);
  const host = await connect(code, "host", hostToken);
  expect(host.state).toEqual({ version: 0, current: null, upcoming: [] });
});

test.each([
  ["a wrong password", JSON.stringify({ password: "guess" })],
  ["no password", "{}"],
  ["a password that is not text", JSON.stringify({ password: ["test-password"] })],
  ["a body that is not JSON", "test-password"],
])("%s is refused", async (_, body) => {
  const response = await post("/api/rooms", { body });
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: "wrong_password" });
});

test.each([[""], [undefined]])("nobody gets in while the host password is %j", async (HOST_PASSWORD) => {
  for (const password of ["", "undefined", undefined]) {
    const request = new Request<unknown, IncomingRequestCfProperties>("https://karaoke.test/api/rooms", {
      method: "POST",
      headers: { "cf-connecting-ip": crypto.randomUUID() },
      body: JSON.stringify({ password }),
    });
    const response = await worker.fetch(request, { ...env, HOST_PASSWORD } as Env);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "password_not_set" });
  }
});

test("one address gets a limited number of guesses", async () => {
  const guess = (address: string) =>
    post("/api/rooms", { headers: { "cf-connecting-ip": address }, body: JSON.stringify({ password: "guess" }) });
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) statuses.push((await guess("192.0.2.1")).status);
  expect(statuses).toEqual([...Array(10).fill(403), 429]);
  expect((await guess("192.0.2.2")).status).toBe(403);
});

test("the socket address answers a plain request with an error", async () => {
  const { code } = await openRoom();
  const url = `https://karaoke.test/api/rooms/${code}/socket?as=guest`;
  expect((await worker.fetch(new Request<unknown, IncomingRequestCfProperties>(url), env)).status).toBe(426);
});

test.each([
  ["an unknown role", "singer", `karaoke, ${"a".repeat(32)}`],
  ["no token", "guest", "karaoke"],
  ["a token that is too short", "guest", "karaoke, abc"],
  ["another protocol", "guest", `chat, ${"a".repeat(32)}`],
])("an upgrade with %s is refused", async (_, role, protocols) => {
  const { code } = await openRoom();
  expect((await upgrade(code, role, protocols)).status).toBe(400);
});

test("unknown paths are not found", async () => {
  expect((await post("/api/rooms/ABCDEFGH/delete")).status).toBe(404);
});
