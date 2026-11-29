import "server-only";

/**
 * Minimal Redis REST client for short share links. Works with Upstash or
 * Vercel KV — set KV_REST_API_URL + KV_REST_API_TOKEN (or the UPSTASH_REDIS_REST_* pair).
 * Without them short links are simply disabled and the long #-links are used.
 */
export function kv() {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "").trim().replace(/\/$/, "");
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  if (!url || !token) return null;
  // The whole command as a JSON array — safe for large values and any characters.
  const cmd = async (args: (string | number)[]) => {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(10000),
        cache: "no-store",
      });
      const j = (await r.json().catch(() => ({}))) as { result?: unknown; error?: string };
      if (!r.ok || j.error) {
        console.error("KV error", r.status, j.error);
        return null;
      }
      return j.result ?? null;
    } catch (e) {
      console.error("KV unreachable", e);
      return null;
    }
  };
  return {
    set: async (key: string, value: string, ttlSeconds: number) => (await cmd(["SET", key, value, "EX", ttlSeconds])) === "OK",
    get: async (key: string) => {
      const v = await cmd(["GET", key]);
      return typeof v === "string" ? v : null;
    },
    /** Appends to a capped list (live phone console). */
    push: async (key: string, values: string[]) => {
      if (!values.length) return true;
      const ok = (await cmd(["RPUSH", key, ...values])) !== null;
      await cmd(["LTRIM", key, -300, -1]);
      await cmd(["EXPIRE", key, 3600]);
      return ok;
    },
    /** Takes everything from a list. */
    drain: async (key: string) => {
      const v = await cmd(["LPOP", key, 300]);
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    },
  };
}
