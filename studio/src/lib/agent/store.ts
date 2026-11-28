"use client";

// SketchAgent holati: suhbat (loyiha bo'yicha saqlanadi), ish jarayoni va xatolar.
// Panel yopilsa ham ish davom etadi.
import { create } from "zustand";

import { loadConfig, type Msg, type RunStats } from "./providers";
import { runAgent, type Step } from "./run";

import { t } from "@/lib/i18n";
interface AgentState {
  projectId: string | null;
  msgs: Msg[];
  steps: Record<string, Step>;
  busy: boolean;
  error: string | null;
  /** Oxirgi ish loyihani o'zgartirdimi (undo taklifi uchun). */
  changed: boolean;
  /** Live tokens / time of the running task. */
  live: RunStats | null;
  open(projectId: string): void;
  send(text: string, images?: string[]): Promise<void>;
  stop(): void;
  reset(): void;
}

const key = (id: string) => `fs.agent.chat.${id}`;
let controller: AbortController | null = null;

function persist(id: string | null, msgs: Msg[], steps: Record<string, Step>) {
  if (!id) return;
  try {
    // Rasmlar brauzer xotirasini to'ldirmasin — saqlashda olib tashlanadi.
    const slim = msgs.slice(-60).map((m) => (m.role === "user" && m.images?.length ? { ...m, images: undefined, text: `${m.text}\n[image]` } : m));
    localStorage.setItem(key(id), JSON.stringify({ msgs: slim, steps }));
  } catch {}
}

/** To'xtatilgan ishdan keyin javobsiz qolgan asbob chaqiruvlarini yopadi (aks holda API xato beradi). */
function closeDangling(msgs: Msg[]): Msg[] {
  const last = msgs.at(-1);
  if (last?.role === "assistant" && last.calls.length) {
    return [
      ...msgs,
      { role: "tool", results: last.calls.map((c) => ({ id: c.id, name: c.name, result: '{"ok":false,"error":"Foydalanuvchi to\'xtatdi"}' })) },
    ];
  }
  return msgs;
}

export const useAgent = create<AgentState>((set, get) => ({
  live: null,
  projectId: null,
  msgs: [],
  steps: {},
  busy: false,
  error: null,
  changed: false,

  open: (projectId) => {
    if (get().projectId === projectId) return;
    let saved: { msgs?: Msg[]; steps?: Record<string, Step> } = {};
    try {
      saved = JSON.parse(localStorage.getItem(key(projectId)) ?? "{}");
    } catch {}
    set({ projectId, msgs: closeDangling(saved.msgs ?? []), steps: saved.steps ?? {}, error: null, changed: false });
  },

  send: async (text, images) => {
    const msg = text.trim() || (images?.length ? t("Build the screen shown in this image") : "");
    if (!msg || get().busy) return;
    controller = new AbortController();
    set({ busy: true, error: null, changed: false, live: null });
    let startMsgs = closeDangling(get().msgs);
    // Oldingi so'rov javobsiz (xato) qolgan bo'lsa — uni tashlaymiz (ketma-ket ikki "user" bo'lmasin).
    if (startMsgs.at(-1)?.role === "user") startMsgs = startMsgs.slice(0, -1);
    // Eski rasmlar qayta yuborilmaydi (so'rov hajmi) — faqat belgi qoladi.
    startMsgs = startMsgs.map((m) => (m.role === "user" && m.images?.length ? { role: "user", text: `${m.text}\n[images: ${m.images.length}]` } : m));
    let latest = startMsgs;
    try {
      latest = await runAgent({
        cfg: loadConfig(),
        history: startMsgs,
        text: msg,
        images,
        signal: controller.signal,
        onMessages: (m) => {
          latest = m;
          set({ msgs: m });
        },
        onStats: (s) => set({ live: s }),
        onStep: (s) => set((st) => ({ steps: { ...st.steps, [s.callId]: s }, changed: st.changed || (s.ok && !s.summary.startsWith("Loyiha o'qildi")) })),
      });
    } catch (e) {
      const aborted = e instanceof DOMException && e.name === "AbortError";
      latest = closeDangling(latest);
      set({ msgs: latest, error: aborted ? null : e instanceof Error ? e.message : String(e) });
    } finally {
      controller = null;
      set({ busy: false });
      persist(get().projectId, get().msgs, get().steps);
    }
  },

  stop: () => controller?.abort(),

  reset: () => {
    controller?.abort();
    set({ msgs: [], steps: {}, error: null, changed: false });
    persist(get().projectId, [], {});
  },
}));
