import { randomBytes } from "node:crypto";

import { connection } from "next/server";

import { kv } from "@/lib/server/kv";

/** Publishes an app's privacy policy (Google Play needs a public URL) → {id}. */
export async function POST(req: Request) {
  await connection();
  const store = kv();
  if (!store) return Response.json({ error: "The link store is not configured" }, { status: 503 });
  const body = (await req.json().catch(() => null)) as { app?: unknown; text?: unknown } | null;
  const app = String(body?.app ?? "").slice(0, 80).trim();
  const text = String(body?.text ?? "").slice(0, 40000);
  if (!app || text.length < 50) return Response.json({ error: "Invalid policy" }, { status: 400 });
  const id = randomBytes(6).toString("base64url");
  const ok = await store.set(`policy:${id}`, JSON.stringify({ app, text, at: Date.now() }), 60 * 60 * 24 * 365 * 5);
  return ok ? Response.json({ id }) : Response.json({ error: "Could not save" }, { status: 502 });
}
