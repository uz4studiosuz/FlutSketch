import { connection } from "next/server";

import { liveStore, validLiveId } from "@/lib/server/live";

/** The phone sends its console lines: [{text, error}]. */
export async function POST(req: Request, ctx: RouteContext<"/api/live/[id]/log">) {
  await connection();
  const id = (await ctx.params).id.toUpperCase();
  const store = liveStore();
  if (!validLiveId(id) || !(await store.get(`live:${id}:v`))) return Response.json({ error: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as unknown;
  if (!Array.isArray(body)) return Response.json({ error: "Bad request" }, { status: 400 });
  const lines = body
    .slice(0, 100)
    .map((x) => (x && typeof x === "object" ? x : {}) as { text?: unknown; error?: unknown })
    .map((x) => JSON.stringify({ text: String(x.text ?? "").slice(0, 2000), error: x.error === true }));
  await store.push(`live:${id}:log`, lines);
  return Response.json({ ok: true });
}

/** The studio reads (and clears) the phone console (header x-live-token). */
export async function GET(req: Request, ctx: RouteContext<"/api/live/[id]/log">) {
  await connection();
  const id = (await ctx.params).id.toUpperCase();
  const store = liveStore();
  if (!validLiveId(id) || req.headers.get("x-live-token") !== (await store.get(`live:${id}:tok`))) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const lines = (await store.drain(`live:${id}:log`)).map((l: string) => {
    try {
      return JSON.parse(l) as { text: string; error: boolean };
    } catch {
      return { text: l, error: false };
    }
  });
  return Response.json({ lines });
}
