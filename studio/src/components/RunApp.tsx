"use client";

import { useEffect, useRef, useState } from "react";

import { t } from "@/lib/i18n";
import type { Project } from "@/lib/model";
import { decodeProject, loadShort } from "@/lib/share";

/**
 * Phone test (QR): runs a project from the link full-screen, like an installed app.
 * The project is inside the URL hash — it never reaches a server.
 */
export default function RunApp({ shortId, liveId }: { shortId?: string; liveId?: string } = {}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [runKey, setRunKey] = useState(1);

  // Live session from the studio: poll the version, restart on every change.
  useEffect(() => {
    if (!liveId) return;
    let v = "";
    let alive = true;
    const tick = async () => {
      try {
        const r = await fetch(`/api/live/${liveId}?v=${encodeURIComponent(v)}`, { cache: "no-store" });
        if (r.status === 404) return setErr(t("The live session has ended — open “Test on your phone” in the studio again"));
        const j = (await r.json()) as { v?: string; code?: string };
        if (!alive || !j.v || j.v === v) return;
        v = j.v;
        if (j.code) {
          const p = await decodeProject(j.code);
          if (!alive) return;
          setProject(p);
          setRunKey((k) => k + 1);
        }
      } catch {}
    };
    void tick();
    const id = setInterval(tick, 1200);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [liveId]);

  useEffect(() => {
    if (liveId) return;
    if (shortId) {
      loadShort(shortId).then(setProject, () => setErr(t("The link is broken or was not copied completely")));
      return;
    }
    const code = new URLSearchParams(window.location.hash.slice(1)).get("p");
    if (!code) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the link is read on the client
      setErr(t("The link contains no project"));
      return;
    }
    decodeProject(code).then(setProject, () => setErr(t("The link is broken or was not copied completely")));
  }, [shortId, liveId]);

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== ref.current?.contentWindow || typeof e.data !== "string") return;
      try {
        const m = JSON.parse(e.data);
        if (m?.fs === true && m.type === "ready") setReady(true);
      } catch {}
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);

  // Missed handshake guard: ask the engine to re-announce 'ready' until it does.
  useEffect(() => {
    if (ready) return;
    const id = setInterval(
      () => ref.current?.contentWindow?.postMessage(JSON.stringify({ type: "ping", fs: true }), window.location.origin),
      1000,
    );
    return () => clearInterval(id);
  }, [ready]);

  useEffect(() => {
    if (!ready || !project) return;
    const send = () =>
      ref.current?.contentWindow?.postMessage(
        JSON.stringify({ type: "sync", fs: true, project, screenId: project.screens[0]?.id, mode: "run", selectedId: null, runKey, safeTop: 0, safeBottom: 0, touch: true }),
        window.location.origin,
      );
    send();
  }, [ready, project, runKey]);

  if (err) return <div className="grid h-full place-items-center p-6 text-center text-[14px] text-danger">{err}</div>;
  return (
    <div className="fixed inset-0 bg-black pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <iframe ref={ref} src="/preview/index.html" allow="camera; clipboard-write" title={project?.name ?? "App"} className="h-full w-full border-0 bg-white" />
      {!ready && (
        <div className="absolute inset-0 grid place-items-center bg-bg text-[13px] text-muted">
          <span className="flex items-center gap-2">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
            {t("Loading Flutter preview…")}
          </span>
        </div>
      )}
    </div>
  );
}
