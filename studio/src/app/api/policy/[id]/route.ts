import { connection } from "next/server";

import { kv } from "@/lib/server/kv";

/** A published privacy policy (JSON). */
export async function GET(_req: Request, ctx: RouteContext<"/api/policy/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const store = kv();
  if (!store || !/^[A-Za-z0-9_-]{6,16}$/.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const v = await store.get(`policy:${id}`);
  return v ? new Response(v, { headers: { "content-type": "application/json" } }) : Response.json({ error: "Not found" }, { status: 404 });
}
