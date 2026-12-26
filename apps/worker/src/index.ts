import type { ApiError, ErrorCode, HostSession } from "@karaoke/shared";
import { randomText, sameSecret } from "./secrets";

export { Room } from "./room";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const isPost = request.method === "POST";
    if (isPost && pathname === "/api/rooms") return openRoom(request, env);

    const [, code, action] = pathname.match(/^\/api\/rooms\/([^/]+)\/(replace|socket)$/) ?? [];
    if (isPost && action === "replace") return replaceRoom(request, env, code);
    if (action === "socket") return roomStub(env, code).fetch(request);
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;

async function openRoom(request: Request, env: Env): Promise<Response> {
  const { success } = await env.PASSWORD_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") ?? "" });
  if (!success) return failure(429, "too_many_attempts");
  if (!env.HOST_PASSWORD) return failure(500, "password_not_set");

  const body = await request.json<{ password?: unknown } | null>().catch(() => null);
  const password = body?.password;
  if (typeof password !== "string" || !(await sameSecret(password, env.HOST_PASSWORD))) {
    return failure(403, "wrong_password");
  }
  return Response.json(await createRoom(env));
}

async function replaceRoom(request: Request, env: Env, code: string): Promise<Response> {
  const [, hostToken] = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i) ?? [];
  const oldRoom = roomStub(env, code);
  if (!hostToken || !(await oldRoom.isHost(hostToken))) return failure(403, "not_allowed");

  const session = await createRoom(env);
  await oldRoom.close();
  return Response.json(session);
}

async function createRoom(env: Env): Promise<HostSession> {
  const session = { code: randomText(8), hostToken: randomText(40) };
  await roomStub(env, session.code).create(session.hostToken);
  return session;
}

function roomStub(env: Env, code: string) {
  return env.ROOM.getByName(code.toUpperCase());
}

function failure(status: number, error: ErrorCode): Response {
  return Response.json({ error } satisfies ApiError, { status });
}
