import { readFile } from "node:fs/promises";
import path from "node:path";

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
    const url = new URL(req.url);
    const name = url.searchParams.get("name")?.replace(/[^a-z0-9_]/gi, "") || "app";
    const abi = url.searchParams.get("abi") ?? "";
    const file = job.outputs[abi] ?? job.apk;
    const data = await readFile(file);
    const aab = file.endsWith(".aab");
    const zipped = file.endsWith(".zip");
    const suffix = abi && abi !== "app" && job.outputs[abi] ? `-${abi}` : "";
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": aab || zipped ? "application/octet-stream" : "application/vnd.android.package-archive",
        "Content-Disposition": zipped ? `attachment; filename="${path.basename(file)}"` : `attachment; filename="${name}${suffix}-release.${aab ? "aab" : "apk"}"`,
        "Content-Length": String(data.length),
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
