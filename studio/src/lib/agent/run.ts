// SketchAgent sikli: model -> asboblar -> natijalar -> model ... yakuniy javobgacha.
import { useEditor } from "../store";
import { systemPrompt } from "./prompt";
import { checkProject, issuesText } from "./check";
import { expandCommand } from "./recipes";
import { callModel, type AgentConfig, type Msg, type RunStats } from "./providers";
import { TOOLS, execTool } from "./tools";

import { t } from "@/lib/i18n";
const MAX_STEPS = 60;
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
  if (i >= 0) return tail.slice(i);
  // One long task: keep its request, then continue from a model turn (never start with tool results).
  const lastUser = [...history].reverse().find((m) => m.role === "user");
  const from = tail.findIndex((m) => m.role === "assistant");
  const rest = from >= 0 ? tail.slice(from) : [];
  return lastUser ? [lastUser, ...rest] : rest;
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
  const expanded = expandCommand(opts.text, useEditor.getState().project);
  let msgs: Msg[] = [
    ...opts.history,
    { role: "user", text: expanded, ...(expanded !== opts.text ? { shown: opts.text } : {}), ...(opts.images?.length ? { images: opts.images } : {}) },
  ];
  opts.onMessages(msgs);

  // Loop guard: the same failing call again and again (e.g. a cut-off add_widget_tree) ends the run.
  const errors = new Map<string, number>();
  // The same call (same tool + same arguments) sent again and again — even if it "works".
  const seen = new Map<string, number>();
  let stuck = false;
  let reviewed = false;
  for (let i = 0; i < MAX_STEPS; i++) {
    if (opts.signal.aborted) break;
    const st = useEditor.getState();
    const p = st.project!;
    const s = p.screens.find((x) => x.id === st.screenId) ?? p.screens[0];
    const reply = await callModel(opts.cfg, systemPrompt(p, s, st.selectedId), trim(msgs), TOOLS, opts.signal, (sec) =>
      opts.onStep({ callId: `wait-${i}`, ok: true, summary: `⏳ ${t("Rate limit — waiting {s} s", { s: sec })}` }),
    );
    stats.requests++;
    stats.input += reply.usage?.input ?? 0;
    stats.output += reply.usage?.output ?? 0;
    stats.ms = Date.now() - started;
    opts.onStats?.({ ...stats });
    msgs = [...msgs, { role: "assistant", text: reply.text, calls: reply.calls, raw: reply.raw }];
    opts.onMessages(msgs);
    if (!reply.calls.length) {
      // Self-review once before finishing: if the project has logic that cannot work, let the model fix it.
      if (!reviewed && !opts.signal.aborted) {
        reviewed = true;
        const errs = checkProject(useEditor.getState().project!).filter((x) => x.level === "error");
        if (errs.length) {
          opts.onStep({ callId: "review", ok: true, summary: `🔎 ${t("Self-check: {n} problems — fixing", { n: errs.length })}` });
          msgs = [
            ...msgs,
            {
              role: "user",
              auto: true,
              text: `[AVTOMATIK TEKSHIRUV — foydalanuvchi yozmagan] Loyihada ishlamaydigan joylar topildi, tuzating (javobni qisqa yozing):
${issuesText(errs, 12)}`,
            },
          ];
          opts.onMessages(msgs);
          continue;
        }
      }
      msgs = finish(msgs);
      opts.onMessages(msgs);
      return msgs;
    }

    const results = reply.calls.map((c) => {
      const r = execTool(c.name, c.args, coalesce);
      let result = r.result;
      const same = c.name === "get_project" ? 0 : (seen.get(`${c.name}:${JSON.stringify(c.args)}`) ?? 0) + 1;
      if (same) seen.set(`${c.name}:${JSON.stringify(c.args)}`, same);
      if (same >= 3) stuck = true;
      else if (same === 2 && r.ok)
        result = `${r.result}
[NOTE: this call is IDENTICAL to one you already made — it changed nothing new. If the task is done, stop and answer. Otherwise make a DIFFERENT change (call get_project to see the current blocks).]`;
      if (!r.ok) {
        const sig = `${c.name}:${r.result.slice(0, 200)}`;
        const n = (errors.get(sig) ?? 0) + 1;
        errors.set(sig, n);
        if (n >= 4) stuck = true;
        else if (n >= 2)
          result = `${r.result}
[This exact error happened ${n} times. Do not repeat the same call — change the arguments (smaller pieces, other names) or a different tool.]`;
      }
      opts.onStep({ callId: c.id, ok: r.ok, summary: r.summary });
      return { id: c.id, name: c.name, result };
    });
    msgs = [...msgs, { role: "tool", results }];
    opts.onMessages(msgs);
    if (stuck) {
      msgs = finish([...msgs, { role: "assistant", text: t("I stopped because the same error kept repeating. Try a smaller request or rephrase it."), calls: [] }]);
      opts.onMessages(msgs);
      return msgs;
    }
  }
  msgs = finish([...msgs, { role: "assistant", text: t("I reached the step limit. Send another message to continue."), calls: [] }]);
  opts.onMessages(msgs);
  return msgs;
}
