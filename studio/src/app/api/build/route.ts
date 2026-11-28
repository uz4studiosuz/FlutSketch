import { connection } from "next/server";

import { BuildError, builderConfig, checkAccess, errorResponse, startBuild, validateRequest } from "@/lib/server/builder";

/** Bulutli yig'ish sozlanganmi (kirish kaliti kerakmi). */
export async function GET() {
  await connection();
  const cfg = builderConfig();
  return Response.json({ enabled: !!cfg, needsKey: !!cfg?.accessKey });
}

/** Yangi yig'ishni boshlash: {packageId, appName, files} -> {id} */
export async function POST(req: Request) {
  try {
    const cfg = builderConfig();
    if (!cfg) throw new BuildError("Cloud build is not configured", 503);
    checkAccess(cfg, req);
    const body = validateRequest(await req.json().catch(() => null));
    const id = await startBuild(cfg, body);
    return Response.json({ id });
  } catch (e) {
    return errorResponse(e);
  }
}
