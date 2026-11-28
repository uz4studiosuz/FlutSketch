// SketchAgent sikli: model -> asboblar -> natijalar -> model ... yakuniy javobgacha.
import { useEditor } from "../store";
import { systemPrompt } from "./prompt";
import { callModel, type AgentConfig, type Msg, type RunStats } from "./providers";
import { TOOLS, execTool } from "./tools";

import { t } from "@/lib/i18n";
const MAX_STEPS = 30;
/** Tarixdagi xabarlar chegarasi (kontekst o'smasin). */
const MAX_HISTORY = 40;

/** Chatda ko'rsatiladigan qadam (asbob natijasi). */
export interface Step {
  callId: string;
  ok: boolean;
  summary: string;
}

/** Tarixni foydalanuvchi xabaridan boshlanadigan qilib qisqartiradi (asbob juftlari buzilmasin). */
function trim(history: Msg[]): Msg[] {
  if (history.length <= MAX_HISTORY) return history;
  const tail = history.slice(-MAX_HISTORY);
  const i = tail.findIndex((m) => m.role === "user");
  return i >= 0 ? tail.slice(i) : tail;
}

export async function runAgent(opts: {
  cfg: AgentConfig;
  history: Msg[];
  text: string;
  images?: string[];
  signal: AbortSignal;
  onMessages: (m: Msg[]) => void;
  onStep: (s: Step) => void;
  /** Live totals while the task runs. */
  onStats?: (s: RunStats) => void;
}): Promise<Msg[]> {
  const started = Date.now();
  const stats: RunStats = { input: 0, output: 0, requests: 0, ms: 0 };
  const finish = (list: Msg[]): Msg[] => {
    stats.ms = Date.now() - started;
    opts.onStats?.({ ...stats });
    const last = list[list.length - 1];
    return last?.role === "assistant" ? [...list.slice(0, -1), { ...last, stats: { ...stats } }] : list;
  };
  const coalesce = `agent:${Date.now().toString(36)}`;
  let msgs: Msg[] = [...opts.history, { role: "user", text: opts.text, ...(opts.images?.length ? { images: opts.images } : {}) }];
  opts.onMessages(msgs);

  for (let i = 0; i < MAX_STEPS; i++) {
    if (opts.signal.aborted) break;
    const st = useEditor.getState();
    const p = st.project!;
    const s = p.screens.find((x) => x.id === st.screenId) ?? p.screens[0];
    const reply = await callModel(opts.cfg, systemPrompt(p, s, st.selectedId), trim(msgs), TOOLS, opts.signal);
    stats.requests++;
    stats.input += reply.usage?.input ?? 0;
    stats.output += reply.usage?.output ?? 0;
    stats.ms = Date.now() - started;
    opts.onStats?.({ ...stats });
    msgs = [...msgs, { role: "assistant", text: reply.text, calls: reply.calls, raw: reply.raw }];
    opts.onMessages(msgs);
    if (!reply.calls.length) {
      msgs = finish(msgs);
      opts.onMessages(msgs);
      return msgs;
    }

    const results = reply.calls.map((c) => {
      const r = execTool(c.name, c.args, coalesce);
      opts.onStep({ callId: c.id, ok: r.ok, summary: r.summary });
      return { id: c.id, name: c.name, result: r.result };
    });
    msgs = [...msgs, { role: "tool", results }];
    opts.onMessages(msgs);
  }
  msgs = finish([...msgs, { role: "assistant", text: t("I reached the step limit. Send another message to continue."), calls: [] }]);
  opts.onMessages(msgs);
  return msgs;
}
