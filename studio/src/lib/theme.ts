"use client";

import { useSyncExternalStore } from "react";

/** Studio appearance: follow the OS, or force light / dark. */
export type ThemePref = "system" | "light" | "dark";

const KEY = "fs.theme";
const listeners = new Set<() => void>();

export function themePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

function systemDark() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Whether the studio is currently dark. */
export function isDark() {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

function apply() {
  const p = themePref();
  const dark = p === "dark" || (p === "system" && systemDark());
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0e0e11" : "#f5f5f7");
  listeners.forEach((l) => l());
}

export function setThemePref(p: ThemePref) {
  try {
    if (p === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, p);
  } catch {}
  apply();
}

let watching = false;
function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!watching && typeof window !== "undefined") {
    watching = true;
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (themePref() === "system") apply();
    });
  }
  return () => listeners.delete(cb);
}

/** Re-renders when the effective theme changes. */
export function useDark() {
  return useSyncExternalStore(subscribe, isDark, () => false);
}

export function useThemePref() {
  return useSyncExternalStore(subscribe, themePref, () => "system" as ThemePref);
}
