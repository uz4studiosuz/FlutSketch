import { connection } from "next/server";

import { BuildError, errorResponse } from "@/lib/server/builder";
import { LOCAL_ID_RE, assertLocal, getJob } from "@/lib/server/localBuild";

export async function GET(req: Request, ctx: RouteContext<"/api/local-build/[id]">) {
  await connection();
  try {
    assertLocal(req);
    const { id } = await ctx.params;
    const job = LOCAL_ID_RE.test(id) ? getJob(id) : undefined;
    if (!job) throw new BuildError("Build not found", 404);
    return Response.json({
      state: job.state,
      step: job.step,
      log: job.log.slice(-60),
      apk: !!job.apk,
      outputs: Object.keys(job.outputs),
      dir: job.dir,
      elapsed: Date.now() - job.startedAt,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
