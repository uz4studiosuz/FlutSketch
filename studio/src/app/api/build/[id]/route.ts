import { connection } from "next/server";

import { BuildError, ID_RE, builderConfig, buildStatus, checkAccess, errorResponse } from "@/lib/server/builder";

export async function GET(req: Request, ctx: RouteContext<"/api/build/[id]">) {
  await connection();
  try {
    const cfg = builderConfig();
    if (!cfg) throw new BuildError("Bulutli yig'ish sozlanmagan", 503);
    checkAccess(cfg, req);
    const { id } = await ctx.params;
    if (!ID_RE.test(id)) throw new BuildError("Noto'g'ri id");
    return Response.json(await buildStatus(cfg, id));
  } catch (e) {
    return errorResponse(e);
  }
}
