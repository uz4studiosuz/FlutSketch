import "server-only";

import { kv } from "./kv";

/**
 * Live sessions for the FlutSketch Player app: the studio pushes the project,
 * the phone polls a small version key and downloads the project only when it changed.
 * Uses the KV store when configured; otherwise an in-memory map (a single local server).
 */
type Mem = Map<string, { v: string; exp: number }>;
const g = globalThis as unknown as { __fsLive?: Mem; __fsLiveLogs?: Map<string, string[]> };
const mem: Mem = (g.__fsLive ??= new Map());
const memLogs: Map<string, string[]> = (g.__fsLiveLogs ??= new Map());

export const LIVE_TTL = 60 * 60 * 12;

export function liveStore() {
  const store = kv();
  if (store) return { ...store, shared: true };
  return {
    shared: false,
    set: async (key: string, value: string, ttl: number) => {
      mem.set(key, { v: value, exp: Date.now() + ttl * 1000 });
      return true;
    },
    get: async (key: string) => {
      const e = mem.get(key);
      if (!e) return null;
      if (e.exp < Date.now()) {
        mem.delete(key);
        return null;
      }
      return e.v;
    },
    push: async (key: string, values: string[]) => {
      const l = memLogs.get(key) ?? [];
      l.push(...values);
      memLogs.set(key, l.slice(-300));
      return true;
    },
    drain: async (key: string) => {
      const l = memLogs.get(key) ?? [];
      memLogs.delete(key);
      return l;
    },
  };
}

export const validLiveId = (id: string) => /^[A-Z2-9]{6}$/.test(id);
