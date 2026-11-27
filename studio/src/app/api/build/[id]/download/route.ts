import { connection } from "next/server";

import { BuildError, ID_RE, artifactUrl, builderConfig, errorResponse } from "@/lib/server/builder";

/**
 * APK artifact ni yuklab olish: GitHub ning qisqa muddatli imzolangan
 * havolasiga yo'naltiradi (fayl Vercel orqali o'tmaydi — hajm limiti yo'q).
 * Kirish kaliti query orqali (`?key=`) — oddiy havola bilan ishlashi uchun.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/build/[id]/download">) {
  await connection();
  try {
    const cfg = builderConfig();
    if (!cfg) throw new BuildError("Bulutli yig'ish sozlanmagan", 503);
    if (cfg.accessKey && new URL(req.url).searchParams.get("key") !== cfg.accessKey) {
      throw new BuildError("Kirish kaliti noto'g'ri", 401);
    }
    const { id } = await ctx.params;
    if (!ID_RE.test(id)) throw new BuildError("Noto'g'ri id");
    return Response.redirect(await artifactUrl(cfg, id), 302);
  } catch (e) {
    return errorResponse(e);
  }
}
