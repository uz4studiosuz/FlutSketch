import { readFile } from "node:fs/promises";

import { connection } from "next/server";

import { BuildError, errorResponse } from "@/lib/server/builder";
import { LOCAL_ID_RE, assertLocal, getJob } from "@/lib/server/localBuild";

/** Tayyor APK ni yuklab berish. */
export async function GET(req: Request, ctx: RouteContext<"/api/local-build/[id]/apk">) {
  await connection();
  try {
    assertLocal(req);
    const { id } = await ctx.params;
    const job = LOCAL_ID_RE.test(id) ? getJob(id) : undefined;
    if (!job?.apk) throw new BuildError("APK is not ready", 404);
    const name = new URL(req.url).searchParams.get("name")?.replace(/[^a-z0-9_]/gi, "") || "app";
    const data = await readFile(job.apk);
    const aab = job.apk.endsWith(".aab");
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": aab ? "application/octet-stream" : "application/vnd.android.package-archive",
        "Content-Disposition": `attachment; filename="${name}-release.${aab ? "aab" : "apk"}"`,
        "Content-Length": String(data.length),
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
