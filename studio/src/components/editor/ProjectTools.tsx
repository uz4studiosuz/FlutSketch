"use client";

import { useEffect, useRef, useState } from "react";

import { deleteSnapshot, listSnapshots, saveSnapshot, type Snapshot } from "@/lib/history";
import type { Project } from "@/lib/model";
import { shareUrl, shortShareUrl } from "@/lib/share";
import { DEVICES, GROUP_ICON, type DeviceGroup, type DeviceSpec } from "@/lib/devices";
import { downloadBlob } from "@/lib/storage";
import { useEditor } from "@/lib/store";
import { buildWebZip } from "@/lib/webExport";

import { Button, Icon, IconButton, Modal } from "../ui";

import { locale, t } from "@/lib/i18n";
export const GROUP_LABEL: Record<DeviceGroup, string> = { phone: "Phones", tablet: "Tablets", desktop: "Desktop", watch: "Watches" };

const fmt = (t: number) =>
  new Date(t).toLocaleString(locale, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Versiyalar tarixi: qo'lda va avtomatik saqlangan holatlar, tiklash. */
export function HistoryModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const [list, setList] = useState<Snapshot[]>(() => listSnapshots(project.id));
  const [label, setLabel] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const refresh = () => setList(listSnapshots(project.id));

  const save = () => {
    const ok = saveSnapshot(project, label.trim() || "Saved manually");
    setLabel("");
    setMsg(ok ? t("Version saved") : t("Browser storage is full — delete old versions"));
    refresh();
  };

  const restore = (s: Snapshot) => {
    try {
      const p = JSON.parse(s.data) as Project;
      saveSnapshot(project, "Before restore");
      const st = useEditor.getState();
      st.load({ ...p, id: project.id, blockly: undefined });
      // Saqlash uchun bo'sh o'zgarish (mutate saqlashni rejalashtiradi).
      st.mutate(() => {});
      onClose();
    } catch {
      setMsg(t("Could not read this version"));
    }
  };

  return (
    <Modal title={t("Version history")} onClose={onClose} width={480}>
      <p className="text-[12.5px] leading-relaxed text-muted">
        {t("Saved automatically every 10 minutes (when something changed). Save a named version before big changes. History is kept in this browser.")}
      </p>
      <div className="flex gap-2">
        <input
          className="field"
          placeholder={t("Version name (e.g. Login done)")}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        <Button variant="primary" icon="bookmark_add" onClick={save}>
          {t("Save")}
        </Button>
      </div>
      {msg && <p className="text-[12px] text-accent-ink">{msg}</p>}
      <div className="max-h-[50vh] divide-y divide-line overflow-auto rounded-xl border border-line">
        {list.length === 0 && <p className="p-4 text-center text-[13px] text-muted">{t("No versions yet")}</p>}
        {[...list].reverse().map((s) => {
          const screens = (() => {
            try {
              return (JSON.parse(s.data) as Project).screens.length;
            } catch {
              return 0;
            }
          })();
          return (
            <div key={s.at} className="flex items-center gap-3 px-3 py-2.5">
              <Icon name={s.label === "Automatic" || s.label === "Avtomatik" ? "schedule" : "bookmark"} size={18} className="text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium">{t(s.label)}</span>
                <span className="block text-[12px] text-muted">
                  {fmt(s.at)} · {screens} {t("screens ·")} {Math.ceil(s.data.length / 1024)} KB
                </span>
              </span>
              <Button onClick={() => restore(s)}>{t("Restore")}</Button>
              <IconButton
                icon="delete"
                title={t("Delete")}
                onClick={() => {
                  deleteSnapshot(project.id, s.at);
                  refresh();
                }}
                size={32}
              />
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

/** Share via link: a short link (when the site has a link store) or a long link with the project inside. */
export function ShareModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const [long, setLong] = useState("");
  const [short, setShort] = useState<string | null>(null);
  const [mode, setMode] = useState<"short" | "long">("short");
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    shareUrl(project).then(setLong, (e) => setErr(String(e)));
    fetch("/api/share")
      .then((r) => r.json())
      .then((j: { enabled?: boolean }) => (j.enabled ? shortShareUrl(project) : null))
      .then((u) => setShort(u ?? ""), () => setShort(""));
  }, [project]);

  const url = mode === "short" && short ? short : long;
  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const big = url.length > 60000;

  return (
    <Modal title={t("Share project")} onClose={onClose} width={500}>
      <p className="text-[12.5px] leading-relaxed text-muted">
        {t("Whoever opens the link gets a copy of the project in their own studio and can change it — your project stays untouched.")}
      </p>
      {short !== "" && (
        <div className="flex rounded-md bg-panel-3 p-0.5 text-[12.5px]">
          {(
            [
              ["short", t("Short link")],
              ["long", t("Link with the project inside")],
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} className={`flex-1 rounded-lg py-1.5 font-medium ${mode === k ? "bg-panel text-text shadow-card" : "text-muted"}`}>
              {l}
            </button>
          ))}
        </div>
      )}
      {err && <p className="text-[12px] text-danger">{err}</p>}
      <textarea
        readOnly
        className={`field font-mono text-[11px] ${mode === "short" && short ? "h-12" : "h-24"}`}
        value={mode === "short" && short === null ? t("Preparing…") : url || t("Preparing…")}
        onFocus={(e) => e.target.select()}
      />
      <p className="text-[12px] text-muted">
        {mode === "short" && short
          ? t("Stored on the FlutterSketch server for one year.")
          : `${t("Size:")} ${Math.ceil(url.length / 1024)} KB · ${t("nothing is uploaded — the project lives inside the link.")}`}
        {big && t(" — very long: some messengers may cut it. Send the .json export as a file instead.")}
      </p>
      <div className="flex gap-2">
        <Button variant="primary" icon={copied ? "check" : "content_copy"} onClick={copy} disabled={!url}>
          {copied ? t("Copied") : t("Copy link")}
        </Button>
        {typeof navigator !== "undefined" && "share" in navigator && (
          <Button icon="share" disabled={!url} onClick={() => navigator.share({ title: project.name, url }).catch(() => {})}>
            {t("Share")}
          </Button>
        )}
      </div>
    </Modal>
  );
}

/** Web eksport: istalgan statik hostingda ochiladigan sayt (zip). */
export function WebExportModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const run = async () => {
    setErr(null);
    setDone(false);
    try {
      const blob = await buildWebZip(project, (a, b) => setProgress([a, b]));
      downloadBlob(`${project.name}-web.zip`, blob);
      setDone(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setProgress(null);
    }
  };

  return (
    <Modal title={t("Export as web app")} onClose={onClose} width={480}>
      <p className="text-[12.5px] leading-relaxed text-muted">
        {t("Your app runs as a website: unzip it and upload the folder to")} <b>Netlify Drop</b>, <b>GitHub Pages</b>{t(", Vercel or Firebase Hosting — it opens in phone and desktop browsers. Blocks, APIs, Supabase and storage all work.")}
      </p>
      <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-muted">
        <li>{t("index.html can't be opened directly (file://) — you need hosting or a local server.")}</li>
        <li>{t("Network (API) requests are subject to browser CORS rules.")}</li>
      </ul>
      {err && <p className="text-[12px] text-danger">{err}</p>}
      {done && <p className="text-[12.5px] text-ok">{t("ZIP downloaded.")}</p>}
      <Button variant="primary" icon="language" onClick={run} disabled={progress !== null}>
        {progress ? t("Packing… {a}/{b}", { a: progress[0], b: progress[1] }) : t("Download ZIP")}
      </Button>
    </Modal>
  );
}

/** Bitta qurilma: alohida preview iframe, o'zi sinxronlanadi. */
function DeviceFrame({ d, scale, mode }: { d: DeviceSpec; scale: number; mode: "design" | "run" }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const project = useEditor((s) => s.project);
  const screenId = useEditor((s) => s.screenId);
  const runKey = useEditor((s) => s.runKey);

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== ref.current?.contentWindow || typeof e.data !== "string") return;
      try {
        const m = JSON.parse(e.data);
        if (m?.fs === true && m.type === "ready") setReady(true);
      } catch {
        // begona xabar
      }
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, []);

  useEffect(() => {
    if (!ready || !project) return;
    ref.current?.contentWindow?.postMessage(
      JSON.stringify({
        type: "sync",
        fs: true,
        project,
        screenId,
        mode,
        selectedId: null,
        runKey,
        safeTop: d.safeTop,
        safeBottom: d.safeBottom,
        touch: false,
      }),
      window.location.origin,
    );
  }, [ready, project, screenId, mode, runKey, d]);

  return (
    <div className="flex shrink-0 flex-col items-center gap-2">
      <div className="text-[12px] font-medium text-white/80">
        {d.label} · {d.w}×{d.h}
      </div>
      <div style={{ width: d.frameW * scale, height: d.frameH * scale }} className="relative">
        <div className="absolute left-0 top-0 origin-top-left" style={{ width: d.frameW, height: d.frameH, transform: `scale(${scale})` }}>
          <div className="absolute overflow-hidden bg-white" style={{ left: d.screenX, top: d.screenY, width: d.w, height: d.h, borderRadius: d.radius }}>
            <iframe ref={ref} src="/preview/index.html" title={d.label} className="block border-0" style={{ width: d.w, height: d.h }} />
          </div>
          {d.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- static device frame
            <img src={d.image} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />
          ) : (
            <div className="pointer-events-none absolute inset-0 rounded-[28px] ring-[10px] ring-black/70 ring-inset" />
          )}
        </div>
      </div>
    </div>
  );
}

/** Bir nechta qurilmada yonma-yon ko'rish (ekran moslashuvini tekshirish). */
export function DevicesView({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<"design" | "run">("design");
  const [group, setGroup] = useState<DeviceGroup>("phone");
  const [vh, setVh] = useState(800);
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const u = () => setVh(window.innerHeight);
    u();
    window.addEventListener("resize", u);
    return () => window.removeEventListener("resize", u);
  }, []);
  const scrollBy = (dx: number) => stripRef.current?.scrollBy({ left: dx, behavior: "smooth" });
  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#18181c]">
      <div className="flex h-14 shrink-0 items-center gap-3 px-4 text-white">
        <Icon name="devices" size={20} />
        <span className="text-[14px] font-semibold">{t("Device preview")}</span>
        <div className="ml-2 flex rounded-lg bg-white/10 p-0.5 text-[12.5px]">
          {(
            [
              ["design", t("Design")],
              ["run", t("Run")],
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} className={`rounded-md px-3 py-1 ${mode === k ? "bg-white text-black" : "text-white/80"}`}>
              {l}
            </button>
          ))}
        </div>
        <div className="ml-2 flex rounded-lg bg-white/10 p-0.5 text-[12.5px]">
          {(["phone", "tablet", "desktop", "watch"] as DeviceGroup[]).map((g) => (
            <button key={g} onClick={() => setGroup(g)} className={`flex items-center gap-1 rounded-md px-3 py-1 ${group === g ? "bg-white text-black" : "text-white/80"}`}>
              <Icon name={GROUP_ICON[g]} size={15} />
              {t(GROUP_LABEL[g])}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => scrollBy(-420)}
            title={t("Scroll left")}
            className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-white hover:bg-white/20"
          >
            <Icon name="chevron_left" size={20} />
          </button>
          <button
            type="button"
            onClick={() => scrollBy(420)}
            title={t("Scroll right")}
            className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-white hover:bg-white/20"
          >
            <Icon name="chevron_right" size={20} />
          </button>
        </div>
        <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg text-white/80 hover:bg-white/10" title={t("Close")}>
          <Icon name="close" size={20} />
        </button>
      </div>
      <div className="relative flex min-h-0 flex-1">
        <button
          type="button"
          onClick={() => scrollBy(-420)}
          aria-label={t("Scroll left")}
          className="absolute left-3 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/65 text-white shadow-pop backdrop-blur transition hover:bg-black/85"
        >
          <Icon name="chevron_left" size={24} />
        </button>
        <div
          ref={stripRef}
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && stripRef.current) {
              stripRef.current.scrollLeft += e.deltaY;
            }
          }}
          className="flex min-h-0 flex-1 items-start gap-8 overflow-x-auto overflow-y-hidden px-16 pb-6 pt-2"
        >
          {DEVICES.filter((d) => d.group === group).map((d) => (
            <DeviceFrame key={d.key} d={d} mode={mode} scale={Math.min(0.9, Math.max(0.2, (vh - 150) / d.frameH))} />
          ))}
        </div>
        <button
          type="button"
          onClick={() => scrollBy(420)}
          aria-label={t("Scroll right")}
          className="absolute right-3 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/65 text-white shadow-pop backdrop-blur transition hover:bg-black/85"
        >
          <Icon name="chevron_right" size={24} />
        </button>
      </div>
    </div>
  );
}
