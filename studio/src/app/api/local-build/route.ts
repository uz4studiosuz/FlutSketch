import { connection } from "next/server";

import { errorResponse, validateRequest } from "@/lib/server/builder";
import { assertLocal, flutterVersion, localBuildEnabled, startLocalBuild } from "@/lib/server/localBuild";

/** Lokal yig'ish mavjudmi: {enabled, flutter} */
export async function GET(req: Request) {
  await connection();
  if (!localBuildEnabled(req)) return Response.json({ enabled: false, flutter: null });
  return Response.json({ enabled: true, flutter: await flutterVersion() });
}

export async function POST(req: Request) {
  try {
    assertLocal(req);
    const body = validateRequest(await req.json().catch(() => null));
    return Response.json({ id: await startLocalBuild(body) });
  } catch (e) {
    return errorResponse(e);
  }
}
