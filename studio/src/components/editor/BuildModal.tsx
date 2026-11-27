"use client";

import { useEffect, useRef, useState } from "react";

import { bridge } from "@/lib/bridge";
import { dartPackage } from "@/lib/model";
import { downloadBlob } from "@/lib/storage";
import { useEditor } from "@/lib/store";
import { buildProjectZip, orgOf } from "@/lib/zip";

import { Button, Icon, Modal, Tabs } from "../ui";

type Mode = "cloud" | "github" | "local";
type Phase = "idle" | "sending" | "queued" | "running" | "success" | "failed";

const KEY_STORAGE = "fs.buildKey";
const JOB_STORAGE = "fs.buildJob";

function readString(k: string): string {
  try {
    return localStorage.getItem(k) ?? "";
  } catch {
    return "";
  }
}

function readJson<T>(k: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(k) ?? "null") as T | null;
  } catch {
    return null;
  }
}

export default function BuildModal({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<Mode>("cloud");
  return (
    <Modal title="APK yig'ish" onClose={onClose} width={520}>
      <div className="-mx-5 -mt-4">
        <Tabs
          value={mode}
          onChange={setMode}
          items={[
            { value: "cloud", label: "Bulutda" },
            { value: "github", label: "GitHub Actions" },
            { value: "local", label: "Kompyuterda" },
          ]}
        />
      </div>
      {mode === "cloud" && <CloudBuild />}
      {mode === "github" && <GithubBuild />}
      {mode === "local" && <LocalBuild />}
    </Modal>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 text-[13px] leading-relaxed">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent">
        {n}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">{children}</div>
    </li>
  );
}

function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="group relative mt-1.5 rounded-lg border border-line bg-panel-2 px-3 py-2 font-mono text-[12px]">
      {children}
      <button
        onClick={() => {
          navigator.clipboard.writeText(children);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
        className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-md text-muted opacity-0 hover:bg-panel-3 group-hover:opacity-100"
        title="Nusxa"
      >
        <Icon name={copied ? "check" : "content_copy"} size={14} />
      </button>
    </div>
  );
}

function useZipDownload() {
  const project = useEditor((s) => s.project)!;
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const { files } = await bridge.generate();
      downloadBlob(`${dartPackage(project)}.zip`, await buildProjectZip(project, files));
    } finally {
      setBusy(false);
    }
  };
  return { busy, download };
}

function CloudBuild() {
  const project = useEditor((s) => s.project)!;
  // Muharrir faqat klientda chiziladi — localStorage ni darhol o'qish mumkin.
  // Shu loyiha uchun yaqinda boshlangan yig'ish bo'lsa, holatini tiklaymiz.
  const [savedJob] = useState(() => {
    const job = readJson<{ id: string; project: string; at: number }>(JOB_STORAGE);
    return job && job.project === project.id && Date.now() - job.at < 3 * 86400_000 ? job : null;
  });
  const [config, setConfig] = useState<{ enabled: boolean; needsKey: boolean } | null>(null);
  const [key, setKey] = useState(() => readString(KEY_STORAGE));
  const [phase, setPhase] = useState<Phase>(savedJob ? "queued" : "idle");
  const [jobId, setJobId] = useState<string | null>(savedJob?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [runUrl, setRunUrl] = useState<string | null>(null);
  const [started, setStarted] = useState<number | null>(savedJob?.at ?? null);
  const [now, setNow] = useState(() => Date.now());
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);

  useEffect(() => {
    fetch("/api/build")
      .then((r) => r.json())
      .then(setConfig)
      .catch(() => setConfig({ enabled: false, needsKey: false }));
  }, []);

  // Holatni so'rab turish
  useEffect(() => {
    if (!jobId || phase === "success" || phase === "failed") return;
    const poll = async () => {
      try {
        const r = await fetch(`/api/build/${jobId}`, { headers: { "x-build-key": key } });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setRunUrl(j.url);
        if (j.state === "success") setPhase(j.artifact ? "success" : "failed");
        else setPhase(j.state);
      } catch (e) {
        setError(String(e instanceof Error ? e.message : e));
      }
    };
    poll();
    const t = setInterval(poll, 6000);
    return () => clearInterval(t);
  }, [jobId, phase, key]);

  useEffect(() => {
    timer.current = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer.current);
  }, []);

  const start = async () => {
    setError(null);
    setPhase("sending");
    try {
      try {
        localStorage.setItem(KEY_STORAGE, key);
      } catch {}
      const { files } = await bridge.generate();
      const r = await fetch("/api/build", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-build-key": key },
        body: JSON.stringify({
          packageId: project.packageId,
          appName: project.name,
          files: files.filter((f) => f.path.startsWith("lib/")),
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Xato");
      const at = Date.now();
      setJobId(j.id);
      setStarted(at);
      setPhase("queued");
      try {
        localStorage.setItem(JOB_STORAGE, JSON.stringify({ id: j.id, project: project.id, at }));
      } catch {}
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
      setPhase("idle");
    }
  };

  const reset = () => {
    setJobId(null);
    setPhase("idle");
    setRunUrl(null);
    try {
      localStorage.removeItem(JOB_STORAGE);
    } catch {}
  };

  if (!config) return <p className="text-[13px] text-muted">Tekshirilmoqda…</p>;
  if (!config.enabled) {
    return (
      <div className="rounded-xl border border-line bg-panel-2 p-4 text-[13px] leading-relaxed">
        <div className="flex items-center gap-2 font-semibold">
          <Icon name="cloud_off" size={18} className="text-muted" /> Bulutli yig&apos;ish hali sozlanmagan
        </div>
        <p className="mt-1.5 text-muted">
          Server administratori GitHub builder reposini ulashi kerak (<code className="rounded bg-panel-3 px-1">builder/README.md</code>
          ). Hozircha &quot;GitHub Actions&quot; yoki &quot;Kompyuterda&quot; usulidan foydalaning.
        </p>
      </div>
    );
  }

  const elapsed = started ? Math.max(0, Math.floor((now - started) / 1000)) : 0;
  const mmss = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;
  const steps: [Phase[], string][] = [
    [["sending"], "Kod generatsiya qilinmoqda va yuborilmoqda"],
    [["queued"], "Navbatda"],
    [["running"], "Flutter APK yig'ilmoqda (~4–8 daqiqa)"],
    [["success"], "Tayyor"],
  ];
  const order: Phase[] = ["sending", "queued", "running", "success"];
  const idx = order.indexOf(phase);

  return (
    <div className="space-y-4">
      {phase === "idle" ? (
        <>
          <p className="text-[13px] leading-relaxed text-muted">
            Loyiha Flutter kodiga aylantiriladi va GitHub Actions serverida <b className="text-text">release APK</b> yig&apos;iladi.
            Kompyuteringizga hech narsa o&apos;rnatish shart emas.
          </p>
          {config.needsKey && (
            <label className="block">
              <span className="field-label">Kirish kaliti</span>
              <input className="field" type="password" value={key} onChange={(e) => setKey(e.target.value)} />
            </label>
          )}
          <Button variant="primary" icon="rocket_launch" onClick={start} className="w-full justify-center !h-10">
            Yig&apos;ishni boshlash
          </Button>
        </>
      ) : (
        <>
          <ol className="space-y-2.5">
            {steps.map(([ph, label], i) => {
              const done = phase !== "failed" && idx > i;
              const active = ph.includes(phase);
              return (
                <li key={label} className="flex items-center gap-3 text-[13px]">
                  <span
                    className={`grid h-6 w-6 place-items-center rounded-full ${
                      done || (active && phase === "success")
                        ? "bg-ok text-white"
                        : active
                          ? "bg-accent-soft text-accent"
                          : "bg-panel-3 text-faint"
                    }`}
                  >
                    {done || (active && phase === "success") ? (
                      <Icon name="check" size={15} />
                    ) : active ? (
                      <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                    ) : (
                      <span className="text-[11px] font-semibold">{i + 1}</span>
                    )}
                  </span>
                  <span className={active ? "font-medium" : done ? "text-text" : "text-muted"}>{label}</span>
                  {active && phase !== "success" && <span className="ml-auto font-mono text-[12px] text-muted">{mmss}</span>}
                </li>
              );
            })}
          </ol>

          {phase === "failed" && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
              Yig&apos;ish muvaffaqiyatsiz tugadi.{" "}
              {runUrl && (
                <a href={runUrl} target="_blank" rel="noreferrer" className="font-medium underline">
                  Loglarni ko&apos;rish
                </a>
              )}
            </div>
          )}

          <div className="flex gap-2">
            {phase === "success" && jobId && (
              <a
                href={`/api/build/${jobId}/download${config.needsKey ? `?key=${encodeURIComponent(key)}` : ""}`}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-accent text-[13px] font-medium text-white hover:bg-accent-ink"
              >
                <Icon name="download" size={18} /> APK yuklab olish (.zip)
              </a>
            )}
            {(phase === "success" || phase === "failed") && (
              <Button onClick={reset} icon="refresh" className="!h-10">
                Qayta
              </Button>
            )}
          </div>
          {phase !== "success" && phase !== "failed" && (
            <p className="text-[12px] text-muted">Oynani yopsangiz ham yig&apos;ish davom etadi — qaytib ochsangiz holat tiklanadi.</p>
          )}
        </>
      )}
      {error && <p className="text-[13px] text-danger">{error}</p>}
    </div>
  );
}

function GithubBuild() {
  const { busy, download } = useZipDownload();
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted">Bepul va o&apos;z GitHub hisobingizda — APK har push qilganingizda avtomatik yig&apos;iladi.</p>
      <ol className="space-y-3">
        <Step n={1}>
          Loyihani yuklab oling — ichida tayyor <code className="rounded bg-panel-3 px-1">.github/workflows/build-apk.yml</code> bor.
          <div className="mt-2">
            <Button icon="folder_zip" onClick={download} disabled={busy}>
              {busy ? "Tayyorlanmoqda…" : "ZIP yuklab olish"}
            </Button>
          </div>
        </Step>
        <Step n={2}>GitHub&apos;da yangi repo yarating va ZIP ichidagi fayllarni yuklang (yoki git push).</Step>
        <Step n={3}>
          <b>Actions</b> bo&apos;limida &quot;Build APK&quot; tugagach, <b>Artifacts → apk</b> dan yuklab oling.
        </Step>
      </ol>
    </div>
  );
}

function LocalBuild() {
  const project = useEditor((s) => s.project)!;
  const { busy, download } = useZipDownload();
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted">Kompyuteringizda Flutter SDK va Android SDK o&apos;rnatilgan bo&apos;lishi kerak.</p>
      <ol className="space-y-3">
        <Step n={1}>
          <Button icon="folder_zip" onClick={download} disabled={busy}>
            {busy ? "Tayyorlanmoqda…" : "ZIP yuklab olish"}
          </Button>
        </Step>
        <Step n={2}>
          Ochilgan papkada:
          <Code>{`flutter create --org ${orgOf(project)} --project-name ${dartPackage(project)} .`}</Code>
        </Step>
        <Step n={3}>
          APK:
          <Code>flutter build apk --release</Code>
          <span className="mt-1 block text-[12px] text-muted">Natija: build/app/outputs/flutter-apk/app-release.apk</span>
        </Step>
        <li className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] leading-relaxed text-amber-800">
          &quot;Gradle build daemon disappeared&quot; xatosi chiqsa — kompyuterda xotira kam.{" "}
          <code className="rounded bg-white/70 px-1">android/gradle.properties</code> da{" "}
          <code className="rounded bg-white/70 px-1">-Xmx8G</code> ni <code className="rounded bg-white/70 px-1">-Xmx2G</code> ga
          o&apos;zgartiring.
        </li>
      </ol>
    </div>
  );
}
