"use client";

import { create } from "zustand";

import { DEVICES } from "./devices";
import { SCREEN_INIT, clone, findNode, normalizeProject, screenById, walk, type Breakpoint, type Project, type ScreenModel } from "./model";
import { saveProject } from "./storage";
import { saveSnapshot } from "./history";
import * as tree from "./tree";

export type Tab = "design" | "logic" | "code" | "map" | "settings" | "tasks" | "data" | "system" | "schema";
/** Device key from `lib/devices.ts`. */
export type Device = string;

const UI_KEY = "fs.ui.preview";
function loadUi(): { device: Device; frameless: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(UI_KEY) ?? "{}");
    return { device: typeof v.device === "string" ? v.device : "phone", frameless: v.frameless === true };
  } catch {
    return { device: "phone", frameless: false };
  }
}
function saveUi(device: Device, frameless: boolean) {
  try {
    localStorage.setItem(UI_KEY, JSON.stringify({ device, frameless }));
  } catch {}
}

export interface ConsoleLine {
  text: string;
  error: boolean;
  time: number;
}

interface EditorState {
  project: Project | null;
  screenId: string;
  /** Screen to return to after closing temporary component editing. */
  returnScreenId: string | null;
  selectedId: string | null;
  /** Extra selected widgets (Shift + click). */
  multi: string[];
  eventKey: string;
  tab: Tab;
  running: boolean;
  runKey: number;
  previewEpoch: number;
  device: Device;
  /** Design without the device frame (screen only). */
  frameless: boolean;
  /** Simulated soft keyboard over the preview. */
  keyboard: boolean;
  /** Phone / tablet turned sideways in the preview. */
  landscape: boolean;
  /** Preview theme override: null — the project's own light / dark setting. */
  previewDark: boolean | null;
  /** Design canvas: lists show sample collection rows (false — the empty state). */
  sampleData: boolean;
  console: ConsoleLine[];
  /** Palitradan sudralayotgan widget turi (preview ustida overlay chiqadi). */
  dragType: string | null;
  /** Daraxtdan sudralayotgan mavjud widget. */
  dragMoveId: string | null;
  /** O'ng tugma menyusi (sahifa koordinatalarida). */
  menu: { nodeId: string; x: number; y: number } | null;
  saved: boolean;
  /** openEvent har chaqirilganda oshadi (telefonda bloklar muharririni ochish uchun). */
  eventOpenSeq: number;
  undoStack: Project[];
  redoStack: Project[];

  load(p: Project): void;
  /** Loyihani o'zgartirish: undo surati olinadi, avtomatik saqlanadi. */
  mutate(fn: (p: Project, s: ScreenModel) => void, coalesce?: string): void;
  undo(): void;
  redo(): void;
  select(id: string | null): void;
  /** Shift + click: add / remove a widget from the multi-selection. */
  toggleMulti(id: string): void;
  setTab(t: Tab): void;
  setRunning(v: boolean): void;
  restart(): void;
  reloadPreview(): void;
  setDevice(d: Device): void;
  /** Responsive editing target (phone = base props). */
  bp: Breakpoint;
  setBp(bp: Breakpoint): void;
  setFrameless(v: boolean): void;
  setKeyboard(v: boolean): void;
  setLandscape(v: boolean): void;
  setPreviewDark(v: boolean | null): void;
  setSampleData(v: boolean): void;
  openScreen(id: string): void;
  editComponent(id: string): void;
  closeComponent(): void;
  openEvent(key: string): void;
  log(text: string, error?: boolean): void;
  clearConsole(): void;
  setDragType(t: string | null): void;
  setDragMoveId(id: string | null): void;
  openMenu(nodeId: string, x: number, y: number): void;
  closeMenu(): void;
  applyDrop(targetId: string, payload: tree.DropPayload, pos?: tree.DropPos): void;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saveSeq = 0;
let lastCoalesce: string | undefined;
let lastAt = 0;

export const useEditor = create<EditorState>((set, get) => {
  const scheduleSave = () => {
    const seq = ++saveSeq;
    set({ saved: false });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const p = get().project;
      if (!p) return;
      void saveProject(p).then((ok) => {
        if (seq === saveSeq) set({ saved: ok });
        if (ok) {
          // Har 10 daqiqada avtomatik versiya (Versiyalar tarixi).
          saveSnapshot(p, "Automatic", true);
        }
      });
    }, 500);
  };

  return {
    project: null,
    screenId: "",
    returnScreenId: null,
    selectedId: null,
    multi: [],
    eventKey: SCREEN_INIT,
    tab: "design",
    running: false,
    runKey: 0,
    previewEpoch: 0,
    ...(typeof window === "undefined" ? { device: "phone", frameless: false } : loadUi()),
    keyboard: false,
    landscape: false,
    previewDark: null,
    sampleData: true,
    console: [],
    dragType: null,
    dragMoveId: null,
    menu: null,
    saved: true,
    eventOpenSeq: 0,
    undoStack: [],
    redoStack: [],

    load: (p) =>
      set({
        project: normalizeProject(p),
        screenId: p.screens[0].id,
        selectedId: null,
        eventKey: SCREEN_INIT,
        undoStack: [],
        redoStack: [],
        console: [],
        running: false,
        tab: "design",
      }),

    mutate: (fn, coalesce) => {
      const { project, screenId, undoStack } = get();
      if (!project) return;
      const now = Date.now();
      // `agent:` — bitta agent ishi vaqtidan qat'i nazar bitta undo qadami.
      const merge =
        coalesce !== undefined && coalesce === lastCoalesce && (now - lastAt < 1500 || coalesce.startsWith("agent:"));
      const next = clone(project);
      const screen = screenById(next, screenId) ?? next.screens[0];
      // fn xato bersa loyiha o'zgarmaydi va birlashtirish holati ham saqlanadi.
      fn(next, screen);
      lastCoalesce = coalesce;
      lastAt = now;
      set({
        project: next,
        undoStack: merge ? undoStack : [...undoStack.slice(-99), project],
        redoStack: [],
      });
      scheduleSave();
    },

    undo: () => {
      const { undoStack, project, redoStack } = get();
      const prev = undoStack.at(-1);
      if (!prev || !project) return;
      lastCoalesce = undefined;
      set({ project: prev, undoStack: undoStack.slice(0, -1), redoStack: [...redoStack, project] });
      get().select(get().selectedId);
      scheduleSave();
    },

    redo: () => {
      const { undoStack, project, redoStack } = get();
      const next = redoStack.at(-1);
      if (!next || !project) return;
      lastCoalesce = undefined;
      set({ project: next, redoStack: redoStack.slice(0, -1), undoStack: [...undoStack, project] });
      scheduleSave();
    },

    select: (id) => {
      const { project, screenId } = get();
      const s = project && screenById(project, screenId);
      const valid = Boolean(id && s && (id.startsWith("__") || findNode(s, id)));
      set({ selectedId: valid ? id : null, multi: [] });
    },
    toggleMulti: (id) =>
      set((st) => {
        if (!st.selectedId) return { selectedId: id, multi: [] };
        if (id === st.selectedId) return st.multi.length ? { selectedId: st.multi[0], multi: st.multi.slice(1) } : { selectedId: null };
        return { multi: st.multi.includes(id) ? st.multi.filter((x) => x !== id) : [...st.multi, id] };
      }),

    setTab: (tab) => set({ tab }),
    setRunning: (running) => set((st) => ({ running, runKey: st.runKey + 1, console: running ? [] : st.console })),
    restart: () => set((st) => ({ runKey: st.runKey + 1, console: [] })),
    reloadPreview: () => set((st) => ({ previewEpoch: st.previewEpoch + 1 })),
    bp: "phone",
    setBp: (bp) => {
      set({ bp });
      // Show the size being edited.
      const d = bp === "phone" ? "phone" : bp === "tablet" ? "tablet" : (DEVICES.find((x) => x.group === "desktop")?.key ?? "tablet");
      get().setDevice(d as Device);
    },
    setDevice: (device) => {
      saveUi(device, get().frameless);
      set({ device });
    },
    setFrameless: (frameless) => {
      saveUi(get().device, frameless);
      set({ frameless });
    },
    setKeyboard: (keyboard) => set({ keyboard }),
    setLandscape: (landscape) => set({ landscape }),
    setPreviewDark: (previewDark) => set({ previewDark }),
    setSampleData: (sampleData) => set({ sampleData }),
    openScreen: (id) => set({ screenId: id, selectedId: null, multi: [], eventKey: SCREEN_INIT }),
    editComponent: (id) =>
      set((st) => {
        const cur = st.project?.screens.find((s) => s.id === st.screenId);
        const ret = cur && cur.kind !== "component" ? cur.id : st.returnScreenId;
        return { screenId: id, returnScreenId: ret, selectedId: null, multi: [], eventKey: SCREEN_INIT, running: false, tab: "design" };
      }),
    closeComponent: () =>
      set((st) => {
        const screens = st.project?.screens ?? [];
        const back =
          (st.returnScreenId && screens.find((s) => s.id === st.returnScreenId)?.id) ??
          screens.find((s) => s.kind !== "component")?.id ??
          screens[0]?.id ??
          st.screenId;
        return { screenId: back, returnScreenId: null, selectedId: null, multi: [], eventKey: SCREEN_INIT };
      }),
    openEvent: (key) => set((st) => ({ eventKey: key, tab: "logic", eventOpenSeq: st.eventOpenSeq + 1 })),
    log: (text, error = false) =>
      set((st) => ({ console: [...st.console.slice(-299), { text, error, time: Date.now() }] })),
    clearConsole: () => set({ console: [] }),
    setDragType: (dragType) => set({ dragType }),
    setDragMoveId: (dragMoveId) => set({ dragMoveId }),
    openMenu: (nodeId, x, y) => set({ menu: { nodeId, x, y }, selectedId: nodeId }),
    closeMenu: () => set({ menu: null }),

    applyDrop: (targetId, payload, pos = "inside") => {
      const { selectedId, multi } = get();
      const selSet = new Set([selectedId, ...multi].filter((x): x is string => Boolean(x)));
      const moveMulti = Boolean("moveId" in payload && multi.length > 0 && selSet.has(payload.moveId));
      let newId: string | null = null;
      get().mutate((_, s) => {
        if (!moveMulti) {
          newId = tree.drop(s, targetId, payload, pos);
          return;
        }
        // Keep document order and skip nodes that are descendants of another selected node.
        const ordered: string[] = [];
        const covered = new Set<string>();
        for (const n of walk(s.root)) {
          if (!selSet.has(n.id) || covered.has(n.id)) continue;
          ordered.push(n.id);
          for (const d of walk(n)) covered.add(d.id);
        }
        if (ordered.length === 0 || covered.has(targetId)) return;
        let anchor = targetId;
        let curPos: tree.DropPos = pos;
        for (const id of ordered) {
          const moved = tree.drop(s, anchor, { moveId: id }, curPos);
          if (moved) {
            newId ??= moved;
            anchor = moved;
            curPos = "after";
          }
        }
      });
      if (newId && !moveMulti) set({ selectedId: newId });
    },
  };
});

/** Joriy ekran (project yuklangan bo'lishi shart). */
export function useScreen(): ScreenModel {
  return useEditor((st) => {
    const p = st.project!;
    return screenById(p, st.screenId) ?? p.screens[0];
  });
}
