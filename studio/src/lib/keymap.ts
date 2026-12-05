// Keyboard shortcuts: every studio action has a stable id; default keys live here and the user's
// own bindings (Keyboard shortcuts window) override them, saved in localStorage.
import { create } from "zustand";

const KEY = "fs.keymap";

/** Default keys per action id. Actions without an entry have no key until the user sets one. */
export const KEY_DEFAULTS: Record<string, string[]> = {
  palette: ["Mod+K", "Mod+Shift+P", "F1"],
  goto: ["Mod+P"],
  restart: ["F5"],
  run: ["Alt+R"],
  undo: ["Mod+Z"],
  redo: ["Mod+Shift+Z", "Mod+Y"],
  delete: ["Delete", "Backspace"],
  duplicate: ["Mod+D"],
  escape: ["Escape"],
  agent: ["Mod+I"],
  shortcuts: ["Mod+/"],
  "tab:design": ["Alt+1"],
  "tab:logic": ["Alt+2"],
  "tab:code": ["Alt+3"],
  "tab:map": ["Alt+4"],
  "tab:data": ["Alt+5"],
  "tab:settings": ["Alt+6"],
};

type Overrides = Record<string, string[]>;

function load(): Overrides {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as unknown;
    return v && typeof v === "object" ? (v as Overrides) : {};
  } catch {
    return {};
  }
}

export const useKeymap = create<{
  overrides: Overrides;
  /** True while the shortcuts window waits for a key: the studio's own shortcuts stay quiet. */
  recording: boolean;
  setKeys: (id: string, keys: string[]) => void;
  reset: (id?: string) => void;
  setRecording: (v: boolean) => void;
}>((set, get) => ({
  overrides: typeof window === "undefined" ? {} : load(),
  recording: false,
  setKeys: (id, keys) => {
    const overrides = { ...get().overrides, [id]: keys };
    // A key belongs to one action: take it away from the others.
    for (const k of keys)
      for (const other of new Set([...Object.keys(KEY_DEFAULTS), ...Object.keys(overrides)]))
        if (other !== id && keysOf(other, overrides).includes(k)) overrides[other] = keysOf(other, overrides).filter((x) => x !== k);
    save(overrides);
    set({ overrides });
  },
  reset: (id) => {
    const overrides = id ? Object.fromEntries(Object.entries(get().overrides).filter(([k]) => k !== id)) : {};
    save(overrides);
    set({ overrides });
  },
  setRecording: (recording) => set({ recording }),
}));

function save(o: Overrides) {
  try {
    localStorage.setItem(KEY, JSON.stringify(o));
  } catch {}
}

const keysOf = (id: string, o: Overrides) => o[id] ?? KEY_DEFAULTS[id] ?? [];
export const keysFor = (id: string) => keysOf(id, useKeymap.getState().overrides);
export const isCustom = (id: string) => id in useKeymap.getState().overrides;

const MODS = new Set(["Control", "Meta", "Shift", "Alt", "AltGraph", "CapsLock", "Fn"]);

/** "Mod+Shift+P", "F5", "Alt+1" … for a key press; null for a lone modifier. Letters and digits come
 * from the physical key so Alt / Shift combos read the same on every layout. */
export function comboOf(e: KeyboardEvent): string | null {
  if (MODS.has(e.key)) return null;
  let k = e.key;
  if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3);
  else if (/^Digit\d$/.test(e.code)) k = e.code.slice(5);
  else if (e.code === "Slash") k = "/";
  else if (e.code === "Period") k = ".";
  else if (e.code === "Comma") k = ",";
  else if (k === " ") k = "Space";
  else if (k.length === 1) k = k.toUpperCase();
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Mod");
  if (e.altKey) parts.push("Alt");
  if (e.shiftKey) parts.push("Shift");
  parts.push(k);
  return parts.join("+");
}

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** A combo as the keys printed on the keyboard: "Ctrl K", "⌘K". */
export function formatCombo(c: string): string {
  const mac = isMac();
  return c
    .split("+")
    .map((p) => (p === "Mod" ? (mac ? "⌘" : "Ctrl") : p === "Alt" ? (mac ? "⌥" : "Alt") : p === "Shift" ? (mac ? "⇧" : "Shift") : p === "Escape" ? "Esc" : p === "Backspace" ? "⌫" : p))
    .join(mac ? "" : " ");
}
