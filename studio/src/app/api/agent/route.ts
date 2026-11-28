// SketchAgent proksisi: brauzer ko'pchilik AI API larga to'g'ridan-to'g'ri
// (CORS) murojaat qila olmaydi. Faqat ro'yxatdagi provayderlarga yuboriladi
// (ixtiyoriy manzil yo'q — SSRF himoyasi). API kaliti saqlanmaydi va yozilmaydi.

export const maxDuration = 60;

const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$/;
const MAX_BODY = 1_500_000;

type Target = { url: string; headers: Record<string, string> };

function target(provider: string, model: string, key: string): Target | null {
  const bearer = { Authorization: `Bearer ${key}` };
  switch (provider) {
    case "openai":
      return { url: "https://api.openai.com/v1/chat/completions", headers: bearer };
    case "deepseek":
      return { url: "https://api.deepseek.com/chat/completions", headers: bearer };
    case "openrouter":
      return {
        url: "https://openrouter.ai/api/v1/chat/completions",
        headers: { ...bearer, "HTTP-Referer": "https://flutsketch.vercel.app", "X-Title": "FlutterSketch" },
      };
    case "groq":
      return { url: "https://api.groq.com/openai/v1/chat/completions", headers: bearer };
    case "anthropic":
      return { url: "https://api.anthropic.com/v1/messages", headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } };
    case "gemini":
      if (model.includes("..") || model.includes("/")) return null;
      return {
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        headers: { "x-goog-api-key": key },
      };
  }
  return null;
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return Response.json({ error: "Request is too large" }, { status: 413 });
  let j: { provider?: unknown; model?: unknown; key?: unknown; body?: unknown };
  try {
    j = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const { provider, model, key, body } = j;
  if (typeof provider !== "string" || typeof model !== "string" || typeof key !== "string" || !body || typeof body !== "object") {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  if (!MODEL_RE.test(model)) return Response.json({ error: "Invalid model name" }, { status: 400 });
  if (!key || key.length > 400 || /[\r\n]/.test(key)) return Response.json({ error: "Invalid API key" }, { status: 400 });
  const t = target(provider, model, key);
  if (!t) return Response.json({ error: "Unknown provider" }, { status: 400 });

  try {
    const res = await fetch(t.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...t.headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(58_000),
      cache: "no-store",
    });
    const text = await res.text();
    return new Response(text, { status: res.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch (e) {
    const timeout = e instanceof Error && e.name === "TimeoutError";
    return Response.json({ error: timeout ? "The model did not respond (timed out)" : "Could not connect to the provider" }, { status: 502 });
  }
}
