import { connection } from "next/server";

import { kv } from "@/lib/server/kv";

/** Returns the encoded project for a short link. */
export async function GET(_req: Request, ctx: RouteContext<"/api/share/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const store = kv();
  if (!store || !/^[A-Za-z0-9_-]{6,16}$/.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const code = await store.get(`share:${id}`);
  return code ? Response.json({ code }) : Response.json({ error: "Not found" }, { status: 404 });
}
