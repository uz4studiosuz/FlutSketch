import { randomBytes } from "node:crypto";

import { connection } from "next/server";

import { kv } from "@/lib/server/kv";

/** Is the short-link store configured? */
export async function GET() {
  await connection();
  return Response.json({ enabled: !!kv() });
}

/** Stores an encoded project (from `encodeProject`) and returns a short id. */
export async function POST(req: Request) {
  await connection();
  const store = kv();
  if (!store) return Response.json({ error: "Short links are not configured" }, { status: 503 });
  const body = await req.text();
  if (!/^2\.[A-Za-z0-9_-]{10,600000}$/.test(body)) return Response.json({ error: "Invalid project" }, { status: 400 });
  const id = randomBytes(6).toString("base64url");
  const ok = await store.set(`share:${id}`, body, 60 * 60 * 24 * 365);
  return ok ? Response.json({ id }) : Response.json({ error: "Could not save the link" }, { status: 502 });
}
