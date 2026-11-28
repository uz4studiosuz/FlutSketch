import { connection } from "next/server";

/**
 * Figma REST proxy for "Import from Figma". Only two read-only endpoints are
 * allowed; the user's personal access token is forwarded, never stored or logged.
 *   GET /api/figma?path=files/<key>&depth=2          (pages + top-level frames)
 *   GET /api/figma?path=files/<key>/nodes&ids=1:2     (selected frames)
 *   GET /api/figma?path=images/<key>&ids=1:2,3:4      (PNG renders)
 */
export async function GET(req: Request) {
  await connection();
  const url = new URL(req.url);
  const path = url.searchParams.get("path") ?? "";
  const token = req.headers.get("x-figma-token") ?? "";
  if (!/^(files\/[A-Za-z0-9]{10,64}(\/nodes)?|images\/[A-Za-z0-9]{10,64})$/.test(path)) return Response.json({ error: "Invalid path" }, { status: 400 });
  if (!/^[\w-]{20,200}$/.test(token)) return Response.json({ error: "Invalid Figma token" }, { status: 400 });
  const q = new URLSearchParams();
  const ids = url.searchParams.get("ids");
  if (ids) {
    if (!/^[\d:;,I-]{1,4000}$/.test(ids)) return Response.json({ error: "Invalid ids" }, { status: 400 });
    q.set("ids", ids);
    if (path.startsWith("images/")) {
      q.set("format", "png");
      q.set("scale", "2");
    }
  }
  const depth = url.searchParams.get("depth");
  if (depth && /^[1-4]$/.test(depth)) q.set("depth", depth);
  try {
    const res = await fetch(`https://api.figma.com/v1/${path}${q.size ? `?${q}` : ""}`, {
      headers: { "X-Figma-Token": token },
      signal: AbortSignal.timeout(30000),
    });
    const body = await res.text();
    return new Response(body, { status: res.status, headers: { "content-type": "application/json" } });
  } catch {
    return Response.json({ error: "Could not reach Figma" }, { status: 502 });
  }
}
