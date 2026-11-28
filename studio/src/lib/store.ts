"use client";

import { create } from "zustand";

import { SCREEN_INIT, clone, findNode, screenById, type Project, type ScreenModel } from "./model";
import { saveProject } from "./storage";
import { saveSnapshot } from "./history";
import * as tree from "./tree";

export type Tab = "design" | "logic" | "code";
export type Device = "phone" | "tablet";

export interface ConsoleLine {
  text: string;
  error: boolean;
  time: number;
}

interface EditorState {
  project: Project | null;
  screenId: string;
  selectedId: string | null;
  eventKey: string;
  tab: Tab;
  running: boolean;
  runKey: number;
  device: Device;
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
  setTab(t: Tab): void;
  setRunning(v: boolean): void;
  restart(): void;
  setDevice(d: Device): void;
  openScreen(id: string): void;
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
let lastCoalesce: string | undefined;
let lastAt = 0;

export const useEditor = create<EditorState>((set, get) => {
  const scheduleSave = () => {
    set({ saved: false });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const p = get().project;
      if (p) {
        set({ saved: saveProject(p) });
        // Har 10 daqiqada avtomatik versiya (Versiyalar tarixi).
        saveSnapshot(p, "Automatic", true);
      }
    }, 500);
  };

  return {
    project: null,
    screenId: "",
    selectedId: null,
    eventKey: SCREEN_INIT,
    tab: "design",
    running: false,
    runKey: 0,
    device: "phone",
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
        project: p,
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
      set({ selectedId: s && findNode(s, id) ? id : null });
    },

    setTab: (tab) => set({ tab }),
    setRunning: (running) => set((st) => ({ running, runKey: st.runKey + 1, console: running ? [] : st.console })),
    restart: () => set((st) => ({ runKey: st.runKey + 1, console: [] })),
    setDevice: (device) => set({ device }),
    openScreen: (id) => set({ screenId: id, selectedId: null, eventKey: SCREEN_INIT }),
    openEvent: (key) => set((st) => ({ eventKey: key, tab: "logic", eventOpenSeq: st.eventOpenSeq + 1 })),
    log: (text, error = false) =>
      set((st) => ({ console: [...st.console.slice(-299), { text, error, time: Date.now() }] })),
    clearConsole: () => set({ console: [] }),
    setDragType: (dragType) => set({ dragType }),
    setDragMoveId: (dragMoveId) => set({ dragMoveId }),
    openMenu: (nodeId, x, y) => set({ menu: { nodeId, x, y }, selectedId: nodeId }),
    closeMenu: () => set({ menu: null }),

    applyDrop: (targetId, payload, pos = "inside") => {
      let newId: string | null = null;
      get().mutate((_, s) => {
        newId = tree.drop(s, targetId, payload, pos);
      });
      if (newId) set({ selectedId: newId });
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
