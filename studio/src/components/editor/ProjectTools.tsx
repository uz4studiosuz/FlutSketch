"use client";

import { useEffect, useRef, useState } from "react";

import { deleteSnapshot, listSnapshots, saveSnapshot, type Snapshot } from "@/lib/history";
import type { Project } from "@/lib/model";
import { shareUrl } from "@/lib/share";
import { downloadBlob } from "@/lib/storage";
import { useEditor } from "@/lib/store";
import { buildWebZip } from "@/lib/webExport";

import { Button, Icon, IconButton, Modal } from "../ui";

const fmt = (t: number) =>
  new Date(t).toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Versiyalar tarixi: qo'lda va avtomatik saqlangan holatlar, tiklash. */
export function HistoryModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const [list, setList] = useState<Snapshot[]>(() => listSnapshots(project.id));
  const [label, setLabel] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const refresh = () => setList(listSnapshots(project.id));

  const save = () => {
    const ok = saveSnapshot(project, label.trim() || "Qo'lda saqlangan");
    setLabel("");
    setMsg(ok ? "Versiya saqlandi" : "Brauzer xotirasi to'lgan — eski versiyalarni o'chiring");
    refresh();
  };

  const restore = (s: Snapshot) => {
    try {
      const p = JSON.parse(s.data) as Project;
      saveSnapshot(project, "Tiklashdan oldin");
      const st = useEditor.getState();
      st.load({ ...p, id: project.id, blockly: undefined });
      // Saqlash uchun bo'sh o'zgarish (mutate saqlashni rejalashtiradi).
      st.mutate(() => {});
      onClose();
    } catch {
      setMsg("Versiyani o'qib bo'lmadi");
    }
  };

  return (
    <Modal title="Versiyalar tarixi" onClose={onClose} width={480}>
      <p className="text-[12.5px] leading-relaxed text-muted">
        Har 10 daqiqada avtomatik saqlanadi (o&apos;zgarish bo&apos;lsa). Muhim bosqichdan oldin qo&apos;lda nomlab saqlang. Tarix shu brauzerda
        turadi.
      </p>
      <div className="flex gap-2">
        <input
          className="field"
          placeholder="Versiya nomi (masalan: Login tayyor)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        <Button variant="primary" icon="bookmark_add" onClick={save}>
          Saqlash
        </Button>
      </div>
      {msg && <p className="text-[12px] text-accent-ink">{msg}</p>}
      <div className="max-h-[50vh] divide-y divide-line overflow-auto rounded-xl border border-line">
        {list.length === 0 && <p className="p-4 text-center text-[13px] text-muted">Hali versiya yo&apos;q</p>}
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
              <Icon name={s.label === "Avtomatik" ? "schedule" : "bookmark"} size={18} className="text-muted" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium">{s.label}</span>
                <span className="block text-[12px] text-muted">
                  {fmt(s.at)} · {screens} ekran · {Math.ceil(s.data.length / 1024)} KB
                </span>
              </span>
              <Button onClick={() => restore(s)}>Tiklash</Button>
              <IconButton
                icon="delete"
                title="O'chirish"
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

/** Havola orqali ulashish: loyiha havolaning o'zida (siqilgan) — server ga yuborilmaydi. */
export function ShareModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    shareUrl(project).then(setUrl, (e) => setErr(String(e)));
  }, [project]);

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const big = url.length > 60000;

  return (
    <Modal title="Loyihani ulashish" onClose={onClose} width={500}>
      <p className="text-[12.5px] leading-relaxed text-muted">
        Havolani olgan odam loyihaning <b>nusxasini</b> o&apos;z studiyasida ochadi va o&apos;zgartira oladi (sizning loyihangiz o&apos;zgarmaydi).
        Loyiha havolaning ichida — hech qanday serverga yuklanmaydi.
      </p>
      {err && <p className="text-[12px] text-danger">{err}</p>}
      <textarea readOnly className="field h-24 font-mono text-[11px]" value={url || "Tayyorlanmoqda…"} onFocus={(e) => e.target.select()} />
      <p className="text-[12px] text-muted">
        Hajmi: {Math.ceil(url.length / 1024)} KB
        {big && " — juda uzun: ba'zi messenjerlar kesib yuborishi mumkin. Unda .json eksportini fayl qilib yuboring."}
      </p>
      <div className="flex gap-2">
        <Button variant="primary" icon={copied ? "check" : "content_copy"} onClick={copy} disabled={!url}>
          {copied ? "Nusxalandi" : "Havolani nusxalash"}
        </Button>
        {typeof navigator !== "undefined" && "share" in navigator && (
          <Button icon="share" disabled={!url} onClick={() => navigator.share({ title: project.name, url }).catch(() => {})}>
            Ulashish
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
    <Modal title="Web ilova sifatida eksport" onClose={onClose} width={480}>
      <p className="text-[12.5px] leading-relaxed text-muted">
        Ilovangiz sayt bo&apos;lib ishlaydi: zip ni oching va papkani <b>Netlify Drop</b>, <b>GitHub Pages</b>, Vercel yoki Firebase Hosting ga
        yuklang — telefon va kompyuter brauzerida ochiladi. Bloklar, API, Supabase va saqlash ishlaydi.
      </p>
      <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-muted">
        <li>index.html ni to&apos;g&apos;ridan-to&apos;g&apos;ri (file://) ochib bo&apos;lmaydi — hosting yoki lokal server kerak.</li>
        <li>Internet (API) so&apos;rovlari brauzer CORS qoidalariga bo&apos;ysunadi.</li>
      </ul>
      {err && <p className="text-[12px] text-danger">{err}</p>}
      {done && <p className="text-[12.5px] text-ok">Zip yuklab olindi.</p>}
      <Button variant="primary" icon="language" onClick={run} disabled={progress !== null}>
        {progress ? `Yig'ilmoqda… ${progress[0]}/${progress[1]}` : "Zip yuklab olish"}
      </Button>
    </Modal>
  );
}

const DEVICE_SET = [
  { key: "small", label: "Kichik telefon", w: 360, h: 640, top: 24, bottom: 0 },
  { key: "phone", label: "Telefon", w: 393, h: 852, top: 47, bottom: 34 },
  { key: "large", label: "Katta telefon", w: 430, h: 932, top: 47, bottom: 34 },
  { key: "tablet", label: "Planshet", w: 820, h: 1180, top: 24, bottom: 20 },
] as const;

/** Bitta qurilma: alohida preview iframe, o'zi sinxronlanadi. */
function DeviceFrame({ d, scale, mode }: { d: (typeof DEVICE_SET)[number]; scale: number; mode: "design" | "run" }) {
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
        safeTop: d.top,
        safeBottom: d.bottom,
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
      <div style={{ width: d.w * scale, height: d.h * scale }} className="overflow-hidden rounded-[18px] bg-white shadow-pop ring-4 ring-black/60">
        <iframe
          ref={ref}
          src="/preview/index.html"
          title={d.label}
          className="origin-top-left border-0"
          style={{ width: d.w, height: d.h, transform: `scale(${scale})` }}
        />
      </div>
    </div>
  );
}

/** Bir nechta qurilmada yonma-yon ko'rish (ekran moslashuvini tekshirish). */
export function DevicesView({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<"design" | "run">("design");
  const [vh, setVh] = useState(800);
  useEffect(() => {
    const u = () => setVh(window.innerHeight);
    u();
    window.addEventListener("resize", u);
    return () => window.removeEventListener("resize", u);
  }, []);
  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-[#18181c]">
      <div className="flex h-14 shrink-0 items-center gap-3 px-4 text-white">
        <Icon name="devices" size={20} />
        <span className="text-[14px] font-semibold">Qurilmalarda ko&apos;rish</span>
        <div className="ml-2 flex rounded-lg bg-white/10 p-0.5 text-[12.5px]">
          {(
            [
              ["design", "Dizayn"],
              ["run", "Sinash"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} className={`rounded-md px-3 py-1 ${mode === k ? "bg-white text-black" : "text-white/80"}`}>
              {l}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-lg text-white/80 hover:bg-white/10" title="Yopish">
          <Icon name="close" size={20} />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-start gap-8 overflow-auto px-6 pb-6 pt-2">
        {DEVICE_SET.map((d) => (
          <DeviceFrame key={d.key} d={d} mode={mode} scale={Math.min(0.8, Math.max(0.3, (vh - 150) / d.h))} />
        ))}
      </div>
    </div>
  );
}
