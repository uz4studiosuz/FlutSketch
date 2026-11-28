import "server-only";

/**
 * Minimal Redis REST client for short share links. Works with Upstash or
 * Vercel KV — set KV_REST_API_URL + KV_REST_API_TOKEN (or the UPSTASH_REDIS_REST_* pair).
 * Without them short links are simply disabled and the long #-links are used.
 */
export function kv() {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").replace(/\/$/, "");
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  if (!url || !token) return null;
  const call = async (args: string[], body?: string) => {
    const r = await fetch(`${url}/${args.map(encodeURIComponent).join("/")}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${token}` },
      body,
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return null;
    return ((await r.json()) as { result?: unknown }).result ?? null;
  };
  return {
    set: async (key: string, value: string, ttlSeconds: number) => (await call(["set", key, "EX", String(ttlSeconds)], value)) === "OK",
    get: async (key: string) => {
      const v = await call(["get", key]);
      return typeof v === "string" ? v : null;
    },
  };
}
