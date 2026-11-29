"use client";
// Live test on a real phone: the studio keeps pushing the project to /api/live/<id>;
// the FlutSketch Player app (or the phone browser) polls it and restarts on every change.
import { create } from "zustand";

import { encodeProject } from "./share";
import { useEditor } from "./store";

import { SITE } from "@/lib/site";

export const PLAYER_APK_URL = `${SITE.repo}/releases/download/player/flutsketch-player.apk`;
export const PLAYER_PACKAGE = "uz.flutsketch.player";

interface LiveState {
  id: string | null;
  token: string | null;
  /** Address the phone uses to reach this studio (LAN IP when the studio runs on localhost). */
  host: string;
  lan: string[];
  shared: boolean;
  status: "idle" | "starting" | "live" | "sending" | "error";
  error: string | null;
  sentAt: number | null;
  phoneSeen: number | null;
  setHost: (h: string) => void;
}

export const useLive = create<LiveState>((set) => ({
  id: null,
  token: null,
  host: "",
  lan: [],
  shared: true,
  status: "idle",
  error: null,
  sentAt: null,
  phoneSeen: null,
  setHost: (host) => set({ host }),
}));

const slim = () => {
  const p = useEditor.getState().project!;
  return { ...p, icon: undefined, blockly: undefined };
};

let unsub: (() => void) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let logTimer: ReturnType<typeof setInterval> | null = null;
let pushing = false;
let again = false;

async function push(body?: string) {
  const { id, token } = useLive.getState();
  if (!id || !token) return;
  if (pushing) {
    again = true;
    return;
  }
  pushing = true;
  useLive.setState({ status: "sending" });
  try {
    const code = body ?? (await encodeProject(slim()));
    const r = await fetch(`/api/live/${id}`, { method: "PUT", headers: { "x-live-token": token, "content-type": "text/plain" }, body: code });
    if (!r.ok) throw new Error(r.status === 413 ? "too_big" : `http_${r.status}`);
    useLive.setState({ status: "live", error: null, sentAt: Date.now() });
  } catch (e) {
    useLive.setState({ status: "error", error: (e as Error).message });
  } finally {
    pushing = false;
    if (again) {
      again = false;
      void push();
    }
  }
}

async function pullLogs() {
  const { id, token } = useLive.getState();
  if (!id || !token) return;
  try {
    const r = await fetch(`/api/live/${id}/log`, { headers: { "x-live-token": token }, cache: "no-store" });
    if (!r.ok) return;
    const j = (await r.json()) as { lines?: { text: string; error: boolean }[] };
    if (!j.lines?.length) return;
    useLive.setState({ phoneSeen: Date.now() });
    const log = useEditor.getState().log;
    for (const l of j.lines) log(`📱 ${l.text}`, l.error);
  } catch {}
}

/** Starts (or reuses) the live session for the open project. */
export async function startLive(): Promise<void> {
  const s = useLive.getState();
  if (s.id || s.status === "starting") return;
  useLive.setState({ status: "starting", error: null });
  try {
    const info = (await fetch("/api/live").then((r) => r.json())) as { shared: boolean; lan: string[] };
    const r = await fetch("/api/live", { method: "POST", headers: { "content-type": "text/plain" }, body: await encodeProject(slim()) });
    const j = (await r.json()) as { id?: string; token?: string; error?: string };
    if (!r.ok || !j.id || !j.token) throw new Error(r.status === 413 ? "too_big" : (j.error ?? `http_${r.status}`));
    const loc = window.location;
    const local = /^(localhost|127\.|\[::1\])/.test(loc.hostname);
    const host = local && info.lan[0] ? `${loc.protocol}//${info.lan[0]}${loc.port ? `:${loc.port}` : ""}` : loc.origin;
    useLive.setState({ id: j.id, token: j.token, host, lan: info.lan, shared: info.shared, status: "live", sentAt: Date.now() });
    // Every project edit → one push (debounced).
    let last = useEditor.getState().project;
    unsub = useEditor.subscribe((st) => {
      if (st.project === last) return;
      last = st.project;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void push(), 700);
    });
    logTimer = setInterval(() => void pullLogs(), 2000);
  } catch (e) {
    useLive.setState({ status: "error", error: (e as Error).message });
  }
}

/** Restarts the app on the phone (same project, new version). */
export const restartLive = () => void push();

export function stopLive() {
  unsub?.();
  unsub = null;
  if (timer) clearTimeout(timer);
  if (logTimer) clearInterval(logTimer);
  logTimer = null;
  useLive.setState({ id: null, token: null, status: "idle", error: null, sentAt: null, phoneSeen: null });
}

/** The link inside the QR code: a page that opens the Player (or runs in the browser). */
export const liveUrl = (host: string, id: string) => `${host}/live/${id}`;

/** Android intent that opens the Player app; falls back to the page itself. */
export function playerIntent(host: string, id: string): string {
  const fallback = encodeURIComponent(`${host}/live/${id}?web=1`);
  return `intent://live/${id}?h=${encodeURIComponent(host)}#Intent;scheme=flutsketch;package=${PLAYER_PACKAGE};S.browser_fallback_url=${fallback};end`;
}
