import { connection } from "next/server";

import { LIVE_TTL, liveStore, validLiveId } from "@/lib/server/live";

const CODE = /^2\.[A-Za-z0-9_-]{10,4000000}$/;

/** Player poll: `?v=<last version>` → {v} when nothing changed, else {v, code}. */
export async function GET(req: Request, ctx: RouteContext<"/api/live/[id]">) {
  await connection();
  const id = (await ctx.params).id.toUpperCase();
  if (!validLiveId(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const store = liveStore();
  const v = await store.get(`live:${id}:v`);
  if (!v) return Response.json({ error: "Not found" }, { status: 404 });
  const known = new URL(req.url).searchParams.get("v");
  if (known === v) return Response.json({ v }, { headers: { "cache-control": "no-store" } });
  const code = await store.get(`live:${id}:code`);
  return Response.json({ v, code }, { headers: { "cache-control": "no-store" } });
}

/** Studio pushes a new version (header x-live-token). Body: the encoded project, or empty to restart. */
export async function PUT(req: Request, ctx: RouteContext<"/api/live/[id]">) {
  await connection();
  const id = (await ctx.params).id.toUpperCase();
  const store = liveStore();
  if (!validLiveId(id) || req.headers.get("x-live-token") !== (await store.get(`live:${id}:tok`))) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = await req.text();
  if (body && !CODE.test(body)) return Response.json({ error: "Invalid project" }, { status: body.length > 4000000 ? 413 : 400 });
  const token = req.headers.get("x-live-token")!;
  if (body && !(await store.set(`live:${id}:code`, body, LIVE_TTL))) return Response.json({ error: "Could not save" }, { status: 502 });
  const v = Date.now().toString(36);
  await store.set(`live:${id}:v`, v, LIVE_TTL);
  await store.set(`live:${id}:tok`, token, LIVE_TTL);
  return Response.json({ v });
}
