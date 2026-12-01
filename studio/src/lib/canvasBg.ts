"use client";
// The editor canvas (the dotted area around the device): its background color and dots.
// A per-viewer preference, kept in this browser.
import { useSyncExternalStore } from "react";

const KEY = "fs.canvas";

export interface CanvasPref {
  /** "" — the theme's default background. */
  color: string;
  dots: boolean;
}

const DEFAULT: CanvasPref = { color: "", dots: true };
let pref: CanvasPref = DEFAULT;
const listeners = new Set<() => void>();

function read(): CanvasPref {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<CanvasPref> | null;
    return { color: typeof v?.color === "string" ? v.color : "", dots: v?.dots !== false };
  } catch {
    return DEFAULT;
  }
}

/** Dark or light dots so they stay visible on any background. */
function dotFor(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "";
  const n = parseInt(m[1], 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.55 ? "rgb(0 0 0 / 0.14)" : "rgb(255 255 255 / 0.16)";
}

/** Applies the preference as CSS variables (used by `.dots` in globals.css). */
export function applyCanvasPref(p: CanvasPref = pref) {
  if (typeof document === "undefined") return;
  const s = document.documentElement.style;
  if (p.color) {
    s.setProperty("--canvas", p.color);
    s.setProperty("--canvas-dot", dotFor(p.color) || "var(--dot)");
  } else {
    s.removeProperty("--canvas");
    s.removeProperty("--canvas-dot");
  }
  s.setProperty("--canvas-dots", p.dots ? "1" : "0");
  document.documentElement.classList.toggle("no-canvas-dots", !p.dots);
}

export function setCanvasPref(patch: Partial<CanvasPref>) {
  pref = { ...pref, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(pref));
  } catch {}
  applyCanvasPref();
  listeners.forEach((l) => l());
}

let loaded = false;
function ensure() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  pref = read();
  applyCanvasPref();
}

export function useCanvasPref(): CanvasPref {
  ensure();
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pref,
    () => DEFAULT,
  );
}

/** Ready colors: default (theme), white, light grey, warm, blue grey, dark, black. */
export const CANVAS_COLORS = ["", "#FFFFFF", "#F1F2F4", "#F6F1E9", "#E6ECF2", "#1E1F24", "#0B0B0D"];
