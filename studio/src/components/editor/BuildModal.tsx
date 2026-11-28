"use client";

import { androidOptions } from "@/lib/android";
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";

import { generateProject, packagesOf } from "@/lib/codegen";
import { dartPackage } from "@/lib/model";
import { downloadBlob, pickFile } from "@/lib/storage";
import { useEditor } from "@/lib/store";
import { buildProjectZip, orgOf } from "@/lib/zip";

import { Button, Icon, Modal, Tabs } from "../ui";

import { rich, t } from "@/lib/i18n";
type Mode = "cloud" | "github" | "local";
type Phase = "idle" | "sending" | "queued" | "running" | "success" | "failed";

/** Build progress shared with the floating pill (visible while the dialog is closed). */
export const useBuildStatus = create<{ phase: string; step: string; started: number | null; set: (p: Partial<{ phase: string; step: string; started: number | null }>) => void }>(
  (set) => ({ phase: "idle", step: "", started: null, set: (p) => set(p) }),
);

/** Small floating indicator of a running / finished build. Tap to reopen the dialog. */
export function BuildPill({ onOpen, mobile = false }: { onOpen: () => void; mobile?: boolean }) {
  const { phase, step, started } = useBuildStatus();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (phase === "idle" || phase === "success" || phase === "failed") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [phase]);
  if (phase === "idle") return null;
  const running = phase !== "success" && phase !== "failed";
  const sec = started ? Math.max(0, Math.floor((now - started) / 1000)) : 0;
  return (
    <button
      onClick={onOpen}
      className={`fixed z-[70] flex max-w-[320px] items-center gap-2.5 rounded-full border border-line bg-panel py-2 pl-2.5 pr-4 text-left shadow-pop transition hover:bg-panel-2 ${
        mobile ? "bottom-[calc(72px+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2" : "bottom-9 right-5"
      }`}
    >
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${phase === "success" ? "bg-ok text-white" : phase === "failed" ? "bg-danger text-white" : "bg-accent-soft"}`}>
        {running ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent" /> : <Icon name={phase === "success" ? "check" : "close"} size={16} />}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[12.5px] font-medium">{phase === "success" ? t("Build ready — tap to download") : phase === "failed" ? t("The build failed.") : step || t("Building…")}</span>
        {running && <span className="block font-mono text-[11px] text-muted">{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}</span>}
      </span>
    </button>
  );
}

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

export default function BuildModal({ onClose, hidden = false }: { onClose: () => void; hidden?: boolean }) {
  // Lokal studiyada (localhost) — kompyuterdagi Flutter; saytda — bulut.
  const [mode, setMode] = useState<Mode>(() =>
    typeof window !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname) ? "local" : "cloud",
  );
  // Kept mounted while hidden so the build keeps polling; the pill shows progress.
  return (
    <div className={hidden ? "hidden" : ""}>
    <Modal title={t("Build APK")} onClose={onClose} width={520}>
      <div className="-mx-5 -mt-4">
        <Tabs
          value={mode}
          onChange={setMode}
          items={[
            { value: "local", label: t("On computer") },
            { value: "cloud", label: t("In the cloud") },
            { value: "github", label: "GitHub Actions" },
          ]}
        />
      </div>
      {mode === "cloud" && <CloudBuild />}
      {mode === "github" && <GithubBuild />}
      <div className={mode === "local" ? "" : "hidden"}>
        <LocalBuild />
      </div>
    </Modal>
    </div>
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
        title={t("Copy")}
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
      const { files } = await generateProject(project);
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
  useEffect(() => {
    if (phase === "idle") return;
    const labels: Record<string, string> = { sending: t("Generating and uploading code"), queued: t("Queued"), running: t("Building the Flutter APK (~4–8 minutes)") };
    useBuildStatus.getState().set({ phase, step: labels[phase] ?? "", started });
  }, [phase, started]);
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
      const { files } = await generateProject(project);
      const r = await fetch("/api/build", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-build-key": key },
        body: JSON.stringify({
          packageId: project.packageId,
          appName: project.name,
          files: files.filter((f) => f.path.startsWith("lib/")),
          android: await androidOptions(project),
          packages: packagesOf(project),
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? t("Error"));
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

  if (!config) return <p className="text-[13px] text-muted">{t("Checking…")}</p>;
  if (!config.enabled) {
    return (
      <div className="space-y-4 text-[13px] leading-relaxed">
        <div className="rounded-xl border border-line bg-panel-2 p-3.5">
          <div className="flex items-center gap-2 font-semibold">
            <Icon name="cloud_off" size={18} className="text-muted" /> {t("Cloud build is not set up yet")}
          </div>
          <p className="mt-1 text-muted">
            {t("The site owner sets it up once (~5 minutes). After that an APK can be built from any phone with one tap.")}
          </p>
        </div>
        <ol className="space-y-3">
          <Step n={1}>
            <b>GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token.</b>
            <span className="block text-muted">
              {t("Repository access: only the FlutterSketch repo. Permissions:")} <b className="text-text">Contents — Read and write</b>,{" "}
              <b className="text-text">Actions — Read</b>{t(". Copy the token.")}
            </span>
          </Step>
          <Step n={2}>
            <b>{t("Vercel → project → Settings → Environment Variables")}</b> {t("— add:")}
            <Code>GITHUB_TOKEN = (token)</Code>
            <Code>BUILDER_REPO = uz4studiosuz/FlutSketch</Code>
            <Code>BUILDER_BRANCH = main</Code>
            <span className="mt-1 block text-[12px] text-muted">
              {t("BUILDER_BRANCH — the branch that has the")} <code>.github/workflows/flutsketch-apk.yml</code> {t("file. Optional:")}{" "}
              <code>BUILD_ACCESS_KEY</code> {t("— a password so strangers cannot start builds.")}
            </span>
          </Step>
          <Step n={3}>
            <b>Vercel → Deployments → Redeploy.</b> {t("Done — a \"Start build\" button appears in this window.")}
          </Step>
        </ol>
      </div>
    );
  }

  const elapsed = started ? Math.max(0, Math.floor((now - started) / 1000)) : 0;
  const mmss = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;
  const steps: [Phase[], string][] = [
    [["sending"], t("Generating and uploading code")],
    [["queued"], t("Queued")],
    [["running"], t("Building the Flutter APK (~4–8 minutes)")],
    [["success"], t("Done")],
  ];
  const order: Phase[] = ["sending", "queued", "running", "success"];
  const idx = order.indexOf(phase);

  return (
    <div className="space-y-4">
      {phase === "idle" ? (
        <>
          <p className="text-[13px] leading-relaxed text-muted">
            {t("Your project is turned into Flutter code and a")} <b className="text-text">{t("release APK")}</b> {t("is built on GitHub Actions. Nothing to install on your computer.")}
          </p>
          {config.needsKey && (
            <label className="block">
              <span className="field-label">{t("Access key")}</span>
              <input className="field" type="password" value={key} onChange={(e) => setKey(e.target.value)} />
            </label>
          )}
          <Button variant="primary" icon="rocket_launch" onClick={start} className="w-full justify-center !h-10">
            {t("Start build")}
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

          {phase === "success" && (
            <p className="rounded-xl border border-line bg-panel-2 p-3 text-[12px] leading-relaxed text-muted">
              <b className="text-text">{t("On your phone:")}</b> {t("open the downloaded file — the installer appears. The first time, Android asks to allow \"install unknown apps\" (enable it for your browser).")}
            </p>
          )}

          {phase === "failed" && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
              {t("The build failed.")}{" "}
              {runUrl && (
                <a href={runUrl} target="_blank" rel="noreferrer" className="font-medium underline">
                  {t("View logs")}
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
                <Icon name="download" size={18} /> {t("Download APK")}
              </a>
            )}
            {(phase === "success" || phase === "failed") && (
              <Button onClick={reset} icon="refresh" className="!h-10">
                {t("Retry")}
              </Button>
            )}
          </div>
          {phase !== "success" && phase !== "failed" && (
            <p className="text-[12px] text-muted">{t("The build continues even if you close this window — reopen it to see the status.")}</p>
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
      <p className="text-[13px] text-muted">{t("Free, on your own GitHub account — the APK is built automatically on every push.")}</p>
      <ol className="space-y-3">
        <Step n={1}>
          {t("Download the project — it already contains")} <code className="rounded bg-panel-3 px-1">.github/workflows/build-apk.yml</code> bor.
          <div className="mt-2">
            <Button icon="folder_zip" onClick={download} disabled={busy}>
              {busy ? t("Preparing…") : t("Download ZIP")}
            </Button>
          </div>
        </Step>
        <Step n={2}>{t("Create a new GitHub repo and upload the files from the ZIP (or git push).")}</Step>
        <Step n={3}>
          <b>Actions</b> {t("tab, once \"Build APK\" finishes, open")} <b>Artifacts → apk</b> {t("to get the APK.")}
        </Step>
      </ol>
    </div>
  );
}

type Sign = "debug" | "upload" | "custom";
type Format = "apk" | "aab" | "web" | "windows" | "macos" | "linux";
type LocalPhase = "idle" | "running" | "success" | "failed";

/** Kompyuterdagi FlutterSketch agent (flutsketch_agent.dart). */
const AGENT_URL = "http://localhost:7457";

function LocalBuild() {
  const project = useEditor((s) => s.project)!;
  const { busy, download } = useZipDownload();
  const [info, setInfo] = useState<{ enabled: boolean; flutter: string | null; checking?: boolean } | null>(null);
  const [lna, setLna] = useState<string | null>(null);
  const [phase, setPhase] = useState<LocalPhase>("idle");
  const [jobId, setJobId] = useState<string | null>(null);
  const [step, setStep] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  // Yig'ish manzili: lokal studiyaning o'z API si yoki kompyuterdagi FlutterSketch agent.
  const [base, setBase] = useState("/api/local-build");
  const [checking, setChecking] = useState(0);
  const [format, setFormat] = useState<Format>("apk");
  const [sign, setSign] = useState<Sign>("debug");
  const [split, setSplit] = useState(false);
  const [ks, setKs] = useState<{ name: string; data: string; storePassword: string; keyPassword: string; alias: string }>({
    name: "",
    data: "",
    storePassword: "",
    keyPassword: "",
    alias: "upload",
  });
  const [outputs, setOutputs] = useState<string[]>([]);
  const startedRef = useRef<number | null>(null);
  useEffect(() => {
    if (phase === "running" && startedRef.current === null) startedRef.current = Date.now();
    if (phase === "idle") startedRef.current = null;
    useBuildStatus.getState().set({ phase, step, started: startedRef.current });
  }, [phase, step]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const probe = async (url: string) => {
        try {
          const r = await fetch(url, { signal: AbortSignal.timeout(2500) });
          const j = (await r.json()) as { enabled: boolean; flutter: string | null; checking?: boolean };
          return r.ok && j.enabled ? j : null;
        } catch {
          return null;
        }
      };
      const own = await probe("/api/local-build");
      if (!alive) return;
      if (own) {
        setBase("/api/local-build");
        return setInfo(own);
      }
      const agent = await probe(AGENT_URL);
      if (!alive) return;
      if (agent) {
        setBase(AGENT_URL);
        return setInfo(agent);
      }
      setInfo({ enabled: false, flutter: null });
      // Chrome: "mahalliy tarmoq" ruxsati rad etilgan bo'lsa — foydalanuvchiga aytamiz.
      try {
        const st = await navigator.permissions.query({ name: "local-network-access" as PermissionName });
        if (alive) setLna(st.state);
      } catch {
        // brauzer bu ruxsatni bilmaydi
      }
    })();
    return () => {
      alive = false;
    };
  }, [checking]);

  // Agent topilmaguncha (yoki Flutter tekshirilayotganda) har 3 soniyada qayta tekshiramiz.
  const waiting = info !== null && (!info.enabled || !info.flutter);
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setChecking((n) => n + 1), 3000);
    return () => clearTimeout(t);
  }, [waiting, info]);

  useEffect(() => {
    if (!jobId || phase !== "running") return;
    const t = setInterval(async () => {
      try {
        const r = await fetch(`${base}/${jobId}`);
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setStep(j.step);
        setLog(j.log);
        setElapsed(Math.floor(j.elapsed / 1000));
        if (j.state !== "running") {
          setPhase(j.state);
          setOutputs(Array.isArray(j.outputs) ? j.outputs : []);
        }
      } catch (e) {
        setError(String(e instanceof Error ? e.message : e));
      }
    }, 1500);
    return () => clearInterval(t);
  }, [jobId, phase, base]);

  const start = async (signAs: Sign = sign) => {
    if (signAs === "custom" && (!ks.data || !ks.storePassword || !ks.alias)) return setError(t("Choose your .jks file and enter its passwords and alias"));
    setError(null);
    setLog([]);
    setStep(t("Generating code"));
    setPhase("running");
    try {
      const { files } = await generateProject(project);
      const r = await fetch(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId: project.packageId,
          appName: project.name,
          files: files.filter((f) => f.path.startsWith("lib/")),
          android: await androidOptions(project),
          packages: packagesOf(project),
          release: {
            format,
            sign: signAs,
            split: format === "apk" && split,
            ...(signAs === "custom" ? { keystore: { data: ks.data, storePassword: ks.storePassword, keyPassword: ks.keyPassword || ks.storePassword, alias: ks.alias } } : {}),
          },
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? t("Error"));
      setJobId(j.id);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
      setPhase("idle");
    }
  };

  const ready = info?.enabled && info.flutter;
  const mmss = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, "0")}`;

  return (
    <div className="space-y-4">
      {info === null ? (
        <p className="text-[13px] text-muted">{t("Checking Flutter…")}</p>
      ) : info.enabled && !info.flutter && info.checking ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-line bg-panel-2 px-3 py-3 text-[13px]">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <span>{t("Agent connected — checking Flutter (1–2 minutes the first time)…")}</span>
        </div>
      ) : info.enabled && !info.flutter ? (
        <p className="rounded-xl border border-danger/30 bg-danger/5 px-3 py-3 text-[13px] text-danger">
          {t("The agent is running, but Flutter was not found. Make sure Flutter is installed and the")} <code>flutter</code> {t("command is on your PATH.")}
        </p>
      ) : ready ? (
        <>
          <div className="flex items-center gap-2.5 rounded-xl border border-green-200 bg-green-50 px-3 py-2.5 text-[13px] text-green-800">
            <Icon name="check_circle" size={18} fill />
            <span className="min-w-0 flex-1 truncate">{info.flutter}</span>
          </div>

          {phase === "idle" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="field-label">{t("Output")}</span>
                  <select className="field" value={format} onChange={(e) => setFormat(e.target.value as Format)}>
                    <option value="apk">{t("APK — install on a phone")}</option>
                    <option value="aab">{t("AAB — Google Play")}</option>
                    <option value="web">{t("Web (PWA) — ZIP")}</option>
                    <option value="windows">{t("Windows app — ZIP")}</option>
                    <option value="macos">{t("macOS app — ZIP")}</option>
                    <option value="linux">{t("Linux app — ZIP")}</option>
                  </select>
                </label>
                {(format === "apk" || format === "aab") && (
<label className="block">
                  <span className="field-label">{t("Signing")}</span>
                  <select className="field" value={sign} onChange={(e) => setSign(e.target.value as Sign)}>
                    <option value="debug">{t("Debug key (testing)")}</option>
                    <option value="upload">{t("Upload key (created for you)")}</option>
                    <option value="custom">{t("My keystore (.jks)")}</option>
                  </select>
                </label>
)}
              </div>
              {format === "apk" && (
                <label className="flex items-start gap-2.5 rounded-xl border border-line px-3 py-2.5">
                  <input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} className="mt-0.5 accent-[var(--accent)]" />
                  <span>
                    <span className="block text-[13px] font-medium">{t("Split per ABI (--split-per-abi)")}</span>
                    <span className="block text-[12px] text-muted">{t("Three smaller APKs (arm64, armv7, x86_64) instead of one big one — most phones need arm64.")}</span>
                  </span>
                </label>
              )}
              {sign === "custom" && (format === "apk" || format === "aab") && (
                <div className="space-y-2 rounded-xl border border-line p-3">
                  <Button
                    icon="key"
                    onClick={async () => {
                      const f = await pickFile(".jks,.keystore,application/octet-stream");
                      if (!f) return;
                      if (f.size > 200_000) return setError(t("Keystore file is too large"));
                      const buf = new Uint8Array(await f.arrayBuffer());
                      let bin = "";
                      for (const b of buf) bin += String.fromCharCode(b);
                      setKs({ ...ks, name: f.name, data: btoa(bin) });
                    }}
                  >
                    {ks.name || t("Choose .jks / .keystore file")}
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <input className="field" type="password" placeholder={t("Store password")} value={ks.storePassword} onChange={(e) => setKs({ ...ks, storePassword: e.target.value })} />
                    <input className="field" type="password" placeholder={t("Key password (if different)")} value={ks.keyPassword} onChange={(e) => setKs({ ...ks, keyPassword: e.target.value })} />
                  </div>
                  <input className="field font-mono" placeholder={t("Key alias")} value={ks.alias} onChange={(e) => setKs({ ...ks, alias: e.target.value })} />
                  <p className="text-[11.5px] text-muted">{t("The keystore is sent only to your own computer (the local agent) for this build and is not stored.")}</p>
                </div>
              )}
              {(format === "aab" || (sign === "upload" && format === "apk")) && sign !== "custom" && (
                <p className="rounded-lg bg-amber-50 p-2.5 text-[12px] leading-relaxed text-amber-800">
                  {t("Google Play needs an upload key. It is created once per app in ~/.fluttersketch/keys on your computer — back that folder up: every update must be signed with the same key.")}
                </p>
              )}
              <Button variant="primary" icon="build" onClick={() => {
                  const signAs = format === "aab" && sign === "debug" ? "upload" : format === "apk" || format === "aab" ? sign : "debug";
                  setSign(signAs);
                  start(signAs);
                }} className="!h-10 w-full justify-center">
                {format === "aab" ? t("Build AAB for Google Play") : format === "apk" ? t("Build APK on this computer") : t("Build {name}", { name: format })}
              </Button>
            </>
          )}

          {phase !== "idle" && (
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-[13px]">
                <span
                  className={`grid h-7 w-7 place-items-center rounded-full ${
                    phase === "success" ? "bg-ok text-white" : phase === "failed" ? "bg-danger text-white" : "bg-accent-soft"
                  }`}
                >
                  {phase === "running" ? (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                  ) : (
                    <Icon name={phase === "success" ? "check" : "close"} size={16} />
                  )}
                </span>
                <span className="flex-1 font-medium">{step}</span>
                <span className="font-mono text-[12px] text-muted">{mmss}</span>
              </div>

              <button onClick={() => setShowLog(!showLog)} className="flex items-center gap-1 text-[12px] font-medium text-muted hover:text-text">
                <Icon name={showLog ? "expand_less" : "expand_more"} size={16} /> {t("Build log")}
              </button>
              {showLog && (
                <pre className="max-h-48 overflow-auto rounded-lg border border-line bg-panel-2 p-3 font-mono text-[11px] leading-relaxed text-text">
                  {log.join("\n") || "…"}
                </pre>
              )}

              <div className="flex gap-2">
                {phase === "success" && jobId && (
                  <div className="flex flex-1 flex-col gap-1.5">
                    {(outputs.length ? outputs : ["app"]).map((o) => (
                      <a
                        key={o}
                        href={`${base}/${jobId}/apk?name=${dartPackage(project)}&abi=${o}`}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[10px] bg-accent text-[13px] font-medium text-white hover:bg-accent-ink"
                      >
                        <Icon name="download" size={18} /> {format === "aab" ? t("Download AAB") : format === "apk" ? t("Download APK") : t("Download ZIP")}
                        {o !== "app" && <span className="font-mono text-[11px] opacity-80">{o}{o === "arm64-v8a" ? ` · ${t("most phones")}` : ""}</span>}
                      </a>
                    ))}
                  </div>
                )}
                {phase !== "running" && (
                  <Button icon="refresh" onClick={() => setPhase("idle")} className="!h-10">
                    {t("Retry")}
                  </Button>
                )}
              </div>
            </div>
          )}
          {error && <p className="text-[13px] text-danger">{error}</p>}
        </>
      ) : (
        <>
          <div className="rounded-xl border border-line bg-panel-2 p-3.5 text-[13px] leading-relaxed">
            <div className="flex items-center gap-2 font-semibold">
              <Icon name="link_off" size={18} className="text-muted" /> {t("FlutterSketch agent is not running")}
            </div>
            <p className="mt-1 text-muted">
              {t("For security, a website cannot run commands on your computer. A tiny agent does it instead: it only accepts requests from this site and builds the APK with your Flutter.")}
            </p>
          </div>
          <ol className="space-y-3">
            <Step n={1}>
              {t("Download the agent:")}
              <div className="mt-2">
                <a
                  href="/flutsketch_agent.dart"
                  download="flutsketch_agent.dart"
                  className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line-strong bg-panel px-3.5 text-[13px] font-medium shadow-card hover:bg-panel-2"
                >
                  <Icon name="download" size={18} /> flutsketch_agent.dart
                </a>
              </div>
            </Step>
            <Step n={2}>
              {t("In the download folder (Dart comes with Flutter):")}
              <Code>dart run flutsketch_agent.dart</Code>
            </Step>
            <Step n={3}>
              <Button icon="refresh" onClick={() => setChecking((n) => n + 1)}>
                {t("Check again")}
              </Button>
              <span className="mt-1.5 block text-[12px] text-muted">
                {t("This page waits for the agent automatically. If the browser asks for \"local network access\" — allow it.")}
              </span>
              {lna === "denied" && (
                <span className="mt-2 block rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-[12px] leading-relaxed text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                  {t("Your browser has")} <b>bloklagan</b>{t("local network access for this site. Click the lock icon in the address bar → Site settings → \"Local network access\" →")} <b>Allow</b>{t(", then reload the page.")}
                </span>
              )}
            </Step>
          </ol>
          <div className="pt-1 text-[12px] font-semibold uppercase tracking-wider text-muted">{t("Or manually")}</div>
          <ol className="space-y-3">
            <Step n={1}>
              <Button icon="folder_zip" onClick={download} disabled={busy}>
                {busy ? t("Preparing…") : t("Download ZIP")}
              </Button>
            </Step>
            <Step n={2}>
              {t("In the unzipped folder:")}
              <Code>{`flutter create --org ${orgOf(project)} --project-name ${dartPackage(project)} .`}</Code>
            </Step>
            <Step n={3}>
              APK:
              <Code>flutter build apk --release</Code>
              <span className="mt-1 block text-[12px] text-muted">{t("Output: build/app/outputs/flutter-apk/app-release.apk")}</span>
            </Step>
            <li className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] leading-relaxed text-amber-800">
              {t("If you see \"Gradle build daemon disappeared\", your computer is low on memory.")}{" "}
              {rich(t("In {file} change {from} to {to}."), {
                file: <code className="rounded bg-white/70 px-1">android/gradle.properties</code>,
                from: <code className="rounded bg-white/70 px-1">-Xmx8G</code>,
                to: <code className="rounded bg-white/70 px-1">-Xmx2G</code>,
              })}
            </li>
          </ol>
        </>
      )}
    </div>
  );
}