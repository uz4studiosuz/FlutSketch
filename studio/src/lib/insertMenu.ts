import { create } from "zustand";

/** Simple mode: the "+" menu opened from the canvas (where to insert, and where to show it). */
export const useInsertMenu = create<{
  at: { id: string; pos: "before" | "after"; x: number; y: number } | null;
  open: (at: { id: string; pos: "before" | "after"; x: number; y: number }) => void;
  close: () => void;
}>((set) => ({
  at: null,
  open: (at) => set({ at }),
  close: () => set({ at: null }),
}));

/** Simple mode tile being dragged: the drop (PreviewHost) builds the preset element through [place]. */
export const simpleDrag: {
  id: string | null;
  place: ((id: string, targetId: string, pos: "before" | "after" | "inside") => void) | null;
} = { id: null, place: null };
