// SketchAgent: AI provayderlar. Ichki (neytral) xabar formati har bir
// provayderning tool-calling formatiga o'giriladi. API kaliti faqat
// foydalanuvchi brauzerida saqlanadi; so'rovlar CORS sababli bizning
// `/api/agent` proksimiz orqali o'tadi (kalit saqlanmaydi, yozilmaydi).

import { splitDataUrl } from "../image";

import { t } from "@/lib/i18n";
export type ProviderId = "openai" | "anthropic" | "gemini" | "deepseek" | "openrouter" | "groq" | "custom";

export interface ProviderInfo {
  id: ProviderId;
  label: string;
  /** Standart model (foydalanuvchi o'zgartirishi mumkin). */
  model: string;
  models: string[];
  keyUrl: string;
  keyHint: string;
}

export const PROVIDERS: ProviderInfo[] = [
  {
    id: "anthropic",
    label: "Claude (Anthropic)",
    model: "claude-sonnet-5-5",
    models: ["claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5"],
    keyUrl: "https://console.anthropic.com/settings/keys",
    keyHint: "sk-ant-…",
  },
  {
    id: "openai",
    label: "ChatGPT (OpenAI)",
    model: "gpt-4o-mini",
    models: ["gpt-4o-mini", "gpt-4o", "gpt-4.1", "gpt-4.1-mini"],
    keyUrl: "https://platform.openai.com/api-keys",
    keyHint: "sk-…",
  },
  {
    id: "gemini",
    label: "Gemini (Google)",
    model: "gemini-2.5-flash",
    models: ["gemini-2.5-flash", "gemini-2.5-pro"],
    keyUrl: "https://aistudio.google.com/app/apikey",
    keyHint: "AIza…",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    model: "deepseek-chat",
    models: ["deepseek-chat"],
    keyUrl: "https://platform.deepseek.com/api_keys",
    keyHint: "sk-…",
  },
  {
    id: "openrouter",
    label: t("OpenRouter (any model)"),
    model: "openai/gpt-4o-mini",
    models: ["openai/gpt-4o-mini", "anthropic/claude-sonnet-5-5", "google/gemini-2.5-flash", "deepseek/deepseek-chat"],
    keyUrl: "https://openrouter.ai/keys",
    keyHint: "sk-or-…",
  },
  {
    id: "groq",
    label: "Groq",
    model: "llama-3.3-70b-versatile",
    models: ["llama-3.3-70b-versatile"],
    keyUrl: "https://console.groq.com/keys",
    keyHint: "gsk_…",
  },
  {
    id: "custom",
    label: t("Other (OpenAI-compatible, Ollama…)"),
    model: "qwen2.5:7b",
    models: [],
    keyUrl: "",
    keyHint: "ixtiyoriy",
  },
];

export const providerInfo = (id: ProviderId) => PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];

export interface AgentConfig {
  provider: ProviderId;
  model: string;
  key: string;
  /** custom: masalan http://localhost:11434/v1 (brauzerdan to'g'ridan-to'g'ri). */
  baseUrl: string;
}

const CONFIG_KEY = "fs.agent.config";

export function loadConfig(): AgentConfig {
  try {
    const c = JSON.parse(localStorage.getItem(CONFIG_KEY) ?? "null") as Partial<AgentConfig> | null;
    if (c?.provider) {
      return { provider: c.provider, model: c.model || providerInfo(c.provider).model, key: c.key ?? "", baseUrl: c.baseUrl ?? "" };
    }
  } catch {}
  return { provider: "anthropic", model: providerInfo("anthropic").model, key: "", baseUrl: "http://localhost:11434/v1" };
}

const PER_PROVIDER_KEY = "fs.agent.providers";

/** Saved model / key / URL of every provider (switching provider keeps the others). */
function savedProviders(): Partial<Record<ProviderId, Omit<AgentConfig, "provider">>> {
  try {
    return JSON.parse(localStorage.getItem(PER_PROVIDER_KEY) ?? "{}") as Partial<Record<ProviderId, Omit<AgentConfig, "provider">>>;
  } catch {
    return {};
  }
}

/** The saved settings of one provider (its default model when nothing is saved). */
export function configFor(provider: ProviderId): AgentConfig {
  const s = savedProviders()[provider];
  return { provider, model: s?.model || providerInfo(provider).model, key: s?.key ?? "", baseUrl: s?.baseUrl ?? (provider === "custom" ? "http://localhost:11434/v1" : "") };
}

export function saveConfig(c: AgentConfig) {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(c));
    const all = savedProviders();
    all[c.provider] = { model: c.model, key: c.key, baseUrl: c.baseUrl };
    localStorage.setItem(PER_PROVIDER_KEY, JSON.stringify(all));
  } catch {}
}

// ---------------------------------------------------------------- neytral format

export interface ToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export type Msg =
  | {
      role: "user";
      text: string;
      images?: string[];
      /** Sent by the studio (self-check), not shown as a user bubble. */
      auto?: boolean;
      /** What the user typed when `text` is an expanded "/" command. */
      shown?: string;
    }
  | { role: "assistant"; text: string; calls: ToolCall[]; raw?: unknown; stats?: RunStats }
  | { role: "tool"; results: { id: string; name: string; result: string }[] };

export interface ToolDef {
  name: string;
  description: string;
  /** JSON Schema (oddiy: string/number/boolean xususiyatlar). */
  parameters: { type: "object"; properties: Record<string, unknown>; required?: string[] };
}

/** Tokens and time a task used (shown under the agent's answer). */
export interface RunStats {
  input: number;
  output: number;
  requests: number;
  ms: number;
}

export interface ModelReply {
  text: string;
  calls: ToolCall[];
  /** Tokens reported by the provider for this request. */
  usage?: { input: number; output: number };
  /** Provayderning xom javobi (Gemini: thoughtSignature bilan qismlar). */
  raw?: unknown;
}

let seq = 0;
const callId = () => `call_${Date.now().toString(36)}_${seq++}`;

/**
 * Fixes bracket mistakes some models make in long nested JSON (DeepSeek adds a stray "}" or
 * drops one). Returns null when the text looks cut off (unclosed string / brackets at the end).
 */
export function repairJson(text: string): string | null {
  let out = "";
  const stack: string[] = [];
  let inStr = false;
  let esc = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
    } else if (ch === "{" || ch === "[") {
      stack.push(ch === "{" ? "}" : "]");
      out += ch;
    } else if (ch === "}" || ch === "]") {
      const at = stack.lastIndexOf(ch);
      if (at < 0) continue; // stray closer — drop it
      if (at !== stack.length - 1) {
        // Mismatch: a stray closer if the current container simply goes on (",") or ends next.
        const next = text.slice(i + 1).match(/\S/)?.[0];
        if (next === "," || next === stack[stack.length - 1]) continue;
      }
      // Missing closers before this one — add them.
      while (stack.length - 1 > at) out = out.replace(/,\s*$/, "") + stack.pop();
      stack.pop();
      out = out.replace(/,\s*$/, "") + ch;
    } else out += ch;
  }
  if (inStr || stack.length) return null;
  return out;
}

/**
 * Second repair pass for deeply nested blocks (seen with DeepSeek): a run of closing brackets
 * has too many / too few closers. The text after the run tells where we must be:
 * `, {` → inside the nearest array (next list item), `, "` → inside the nearest object (next key).
 * The run is rewritten with exactly the closers needed.
 */
export function repairClosingRuns(text: string): string | null {
  let out = "";
  const stack: string[] = [];
  let inStr = false;
  let esc = false;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      i++;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      i++;
    } else if (ch === "{" || ch === "[") {
      stack.push(ch === "{" ? "}" : "]");
      out += ch;
      i++;
    } else if (ch === "}" || ch === "]") {
      // Read the whole run of closers.
      let j = i;
      while (j < text.length && /[\]}\s]/.test(text[j])) j++;
      const rest = text.slice(j).trimStart();
      out = out.replace(/,\s*$/, "");
      const closers = text.slice(i, j).replace(/\s/g, "");
      const after = rest.startsWith(",") ? rest.slice(1).trimStart()[0] : "";
      if (after === "{" || after === "[") {
        // Next item of a list: we must end up inside the nearest array.
        const target = stack.lastIndexOf("]");
        const original = [...stack];
        let consistent = true;
        for (const c of closers) {
          if (original[original.length - 1] === c) original.pop();
          else consistent = false;
        }
        if (consistent && original.length && original[original.length - 1] === "]") {
          for (let k = 0; k < closers.length; k++) out += stack.pop();
        } else if (target >= 0) {
          while (stack.length - 1 > target) out += stack.pop();
        } else {
          for (const c of closers) if (stack[stack.length - 1] === c) out += stack.pop();
        }
      } else if (!rest) {
        while (stack.length) out += stack.pop();
      } else {
        // Keep the closers that match; drop stray ones.
        for (const c of closers) if (stack[stack.length - 1] === c) out += stack.pop();
      }
      i = j;
    } else {
      out += ch;
      i++;
    }
  }
  if (inStr || stack.length) return null;
  return out;
}

function parseArgs(v: unknown): Record<string, unknown> {
  if (v && typeof v === "object") return v as Record<string, unknown>;
  if (typeof v === "string" && v.trim()) {
    try {
      return JSON.parse(v) as Record<string, unknown>;
    } catch {
      for (const fixed of [repairJson(v), repairClosingRuns(v)]) {
        if (!fixed) continue;
        try {
          return { ...(JSON.parse(fixed) as Record<string, unknown>), _repaired: true };
        } catch {
          // try the next repair
        }
      }
      // Broken / cut-off JSON: keep only a short head so the history stays small.
      return { _raw: v.length > 240 ? `${v.slice(0, 240)}…` : v, _rawLength: v.length };
    }
  }
  return {};
}

// ---------------------------------------------------------------- OpenAI-mos

function toOpenAI(system: string, msgs: Msg[], tools: ToolDef[], model: string) {
  const messages: unknown[] = [{ role: "system", content: system }];
  for (const m of msgs) {
    if (m.role === "user")
      messages.push({
        role: "user",
        content: m.images?.length
          ? [{ type: "text", text: m.text }, ...m.images.map((url) => ({ type: "image_url", image_url: { url } }))]
          : m.text,
      });
    else if (m.role === "assistant")
      messages.push({
        role: "assistant",
        content: m.text || null,
        ...(m.calls.length
          ? { tool_calls: m.calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } })) }
          : {}),
      });
    else for (const r of m.results) messages.push({ role: "tool", tool_call_id: r.id, content: r.result });
  }
  return {
    model,
    messages,
    tools: tools.map((t) => ({ type: "function", function: t })),
    temperature: 0.2,
    // DeepSeek stops at 4K output tokens by default — big add_widget_tree / set_event_blocks calls got cut off.
    ...(/^deepseek/i.test(model) ? { max_tokens: 8192 } : {}),
  };
}

function fromOpenAI(j: {
  choices?: { finish_reason?: string; message?: { content?: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[] } }[];
}): ModelReply {
  const c0 = j.choices?.[0];
  const m = c0?.message;
  const cut = c0?.finish_reason === "length";
  return {
    text: m?.content ?? "",
    calls: (m?.tool_calls ?? []).map((c) => {
      const args = parseArgs(c.function.arguments);
      if (cut && "_raw" in args) args._truncated = true;
      return { id: c.id || callId(), name: c.function.name, args };
    }),
  };
}

// ---------------------------------------------------------------- Anthropic

function toAnthropic(system: string, msgs: Msg[], tools: ToolDef[], model: string) {
  const messages: unknown[] = [];
  for (const m of msgs) {
    if (m.role === "user")
      messages.push({
        role: "user",
        content: m.images?.length
          ? [
              ...m.images.map((url) => {
                const [media_type, data] = splitDataUrl(url);
                return { type: "image", source: { type: "base64", media_type, data } };
              }),
              { type: "text", text: m.text },
            ]
          : m.text,
      });
    else if (m.role === "assistant")
      messages.push({
        role: "assistant",
        content: [
          ...(m.text ? [{ type: "text", text: m.text }] : []),
          ...m.calls.map((c) => ({ type: "tool_use", id: c.id, name: c.name, input: c.args })),
        ],
      });
    else messages.push({ role: "user", content: m.results.map((r) => ({ type: "tool_result", tool_use_id: r.id, content: r.result })) });
  }
  return { model, max_tokens: 8192, system, messages, tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })) };
}

function fromAnthropic(j: { content?: { type: string; text?: string; id?: string; name?: string; input?: unknown }[] }): ModelReply {
  const c = j.content ?? [];
  return {
    text: c.filter((x) => x.type === "text").map((x) => x.text ?? "").join("\n"),
    calls: c.filter((x) => x.type === "tool_use").map((x) => ({ id: x.id || callId(), name: x.name ?? "", args: parseArgs(x.input) })),
  };
}

// ---------------------------------------------------------------- Gemini

function toGemini(system: string, msgs: Msg[], tools: ToolDef[]) {
  const contents: unknown[] = [];
  for (const m of msgs) {
    if (m.role === "user")
      contents.push({
        role: "user",
        parts: [
          ...(m.images ?? []).map((url) => {
            const [mime_type, data] = splitDataUrl(url);
            return { inline_data: { mime_type, data } };
          }),
          { text: m.text },
        ],
      });
    else if (m.role === "assistant")
      contents.push({
        role: "model",
        parts: Array.isArray(m.raw)
          ? m.raw
          : [...(m.text ? [{ text: m.text }] : []), ...m.calls.map((c) => ({ functionCall: { name: c.name, args: c.args } }))],
      });
    else contents.push({ role: "user", parts: m.results.map((r) => ({ functionResponse: { name: r.name, response: { result: r.result } } })) });
  }
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents,
    tools: [{ functionDeclarations: tools }],
    generationConfig: { temperature: 0.2 },
  };
}

function fromGemini(j: { candidates?: { content?: { parts?: { text?: string; functionCall?: { name: string; args?: unknown } }[] } }[] }): ModelReply {
  const parts = j.candidates?.[0]?.content?.parts ?? [];
  return {
    text: parts.map((p) => p.text ?? "").join(""),
    calls: parts.filter((p) => p.functionCall).map((p) => ({ id: callId(), name: p.functionCall!.name, args: parseArgs(p.functionCall!.args) })),
    raw: parts,
  };
}

// ---------------------------------------------------------------- chaqiruv

function errorText(status: number, j: unknown): string {
  const e = (j as { error?: { message?: string } | string; message?: string } | null) ?? null;
  const msg = typeof e?.error === "string" ? e.error : (e?.error?.message ?? e?.message ?? "");
  if (status === 401 || status === 403) return t("Invalid API key or no access ({status}).", { status }) + ` ${msg}`;
  if (status === 429) return t("Rate limit reached or out of credit (429).") + ` ${msg}`;
  if (status === 402) return t("Your API account is out of credit (402). Top it up on the provider's site or switch to another provider in the agent settings (⚙).");
  if (status === 404) return t("Model not found (404). Check the model name.") + ` ${msg}`;
  return `${t("Error")} ${status}: ${msg || t("unknown")}`;
}

/** Tarmoq uzilishi va vaqtinchalik xatolarda (429, 5xx) 2 marta qayta urinadi. */
export async function callModel(
  cfg: AgentConfig,
  system: string,
  msgs: Msg[],
  tools: ToolDef[],
  signal?: AbortSignal,
  /** Called before waiting out a rate limit (seconds). */
  onWait?: (seconds: number) => void,
): Promise<ModelReply> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await callModelOnce(cfg, system, msgs, tools, signal);
    } catch (e) {
      const transient = e instanceof TypeError || (e instanceof Error && /^(Error 5\d\d|Xato 5\d\d|Rate limit|So'rovlar limiti|The model did not respond|Model javob bermadi|Could not connect|Provayderga ulanib)/.test(e.message));
      // Free tiers (e.g. Gemini: 15 requests / minute) say how long to wait: "retry in 35.5s".
      const wait = e instanceof Error ? /retry in ([\d.]+)\s*s/i.exec(e.message) : null;
      const max = wait ? 4 : 2;
      if (signal?.aborted || !transient || attempt >= max) {
        if (e instanceof TypeError) throw new Error(t("Network error. Check your connection and type \"continue\" — the agent will pick up where it left off."));
        throw e;
      }
      const ms = wait ? Math.min(65, Number(wait[1]) + 1) * 1000 : 1500 * (attempt + 1);
      onWait?.(Math.round(ms / 1000));
      await new Promise((r) => setTimeout(r, ms));
    }
  }
}

/** Rasmni tushunadigan provayderlar (DeepSeek va Groq dagi modellar rasm qabul qilmaydi). */
export const supportsImages = (p: ProviderId) => p === "anthropic" || p === "openai" || p === "gemini" || p === "openrouter" || p === "custom";

async function callModelOnce(cfg: AgentConfig, system: string, msgs: Msg[], tools: ToolDef[], signal?: AbortSignal): Promise<ModelReply> {
  if (!supportsImages(cfg.provider) && msgs.some((m) => m.role === "user" && m.images?.length)) {
    throw new Error(t("{name} does not accept images — choose Claude, ChatGPT or Gemini for images (settings ⚙).", { name: providerInfo(cfg.provider).label }));
  }
  const isAnthropic = cfg.provider === "anthropic";
  const isGemini = cfg.provider === "gemini";
  const body = isAnthropic ? toAnthropic(system, msgs, tools, cfg.model) : isGemini ? toGemini(system, msgs, tools) : toOpenAI(system, msgs, tools, cfg.model);

  let res: Response;
  if (cfg.provider === "custom") {
    // Lokal model (Ollama, LM Studio …) — server unga yeta olmaydi, brauzerdan to'g'ridan-to'g'ri.
    const base = cfg.baseUrl.replace(/\/+$/, "");
    if (!/^https?:\/\//.test(base)) throw new Error(t("The URL must start with http:// or https://"));
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", ...(cfg.key ? { Authorization: `Bearer ${cfg.key}` } : {}) },
      body: JSON.stringify(body),
    });
  } else {
    if (!cfg.key.trim()) throw new Error(t("Enter an API key in the settings first"));
    res = await fetch("/api/agent", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: cfg.provider, model: cfg.model, key: cfg.key.trim(), body }),
    });
  }
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new Error(errorText(res.status, j));
  const reply = isAnthropic ? fromAnthropic(j) : isGemini ? fromGemini(j) : fromOpenAI(j);
  const u = (j ?? {}) as {
    usage?: { input_tokens?: number; output_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  };
  reply.usage = {
    input: u.usage?.input_tokens ?? u.usage?.prompt_tokens ?? u.usageMetadata?.promptTokenCount ?? 0,
    output: u.usage?.output_tokens ?? u.usage?.completion_tokens ?? u.usageMetadata?.candidatesTokenCount ?? 0,
  };
  return reply;
}
