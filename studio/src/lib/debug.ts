"use client";

import { create } from "zustand";

import { bridge } from "./bridge";

/** Block debugger + live variables (fed by the Flutter preview). */
interface DebugState {
  enabled: boolean;
  step: boolean;
  breakpoints: string[];
  /** Block currently paused on (null — running). */
  paused: string | null;
  /** Last executed block (for highlighting). */
  trace: string | null;
  /** Live variables of the running screen. */
  vars: Record<string, unknown>;
  varsScreen: string;
  setEnabled(v: boolean): void;
  setStep(v: boolean): void;
  toggleBreakpoint(id: string): void;
  clearBreakpoints(): void;
  resume(how: "continue" | "step"): void;
  /** Re-send settings (after the preview reloads). */
  push(): void;
}

export const useDebug = create<DebugState>((set, get) => ({
  enabled: false,
  step: false,
  breakpoints: [],
  paused: null,
  trace: null,
  vars: {},
  varsScreen: "",
  setEnabled: (enabled) => {
    set({ enabled, paused: enabled ? get().paused : null, trace: null });
    get().push();
  },
  setStep: (step) => {
    set({ step, enabled: step || get().enabled });
    get().push();
  },
  toggleBreakpoint: (id) => {
    const b = get().breakpoints;
    set({ breakpoints: b.includes(id) ? b.filter((x) => x !== id) : [...b, id], enabled: true });
    get().push();
  },
  clearBreakpoints: () => {
    set({ breakpoints: [] });
    get().push();
  },
  resume: (how) => {
    set({ paused: null });
    bridge.send({ type: "debugContinue", how });
  },
  push: () => {
    const s = get();
    bridge.send({ type: "debug", enabled: s.enabled || s.breakpoints.length > 0, step: s.step, breakpoints: s.breakpoints });
  },
}));

/** Handles preview → studio debugger messages. Returns true when handled. */
export function handleDebugMessage(m: Record<string, unknown>): boolean {
  const st = useDebug.setState;
  switch (m.type) {
    case "vars":
      st({ vars: (m.vars as Record<string, unknown>) ?? {}, varsScreen: String(m.screenId ?? "") });
      return true;
    case "trace":
      st({ trace: String(m.blockId) });
      return true;
    case "paused":
      st({ paused: String(m.blockId), trace: String(m.blockId) });
      return true;
    case "resumed":
      st({ paused: null });
      return true;
  }
  return false;
}
