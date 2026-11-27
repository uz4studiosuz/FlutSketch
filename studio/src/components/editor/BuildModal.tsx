"use client";

import { androidOptions } from "@/lib/android";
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
  // Lokal studiyada (localhost) — kompyuterdagi Flutter; saytda — bulut.
  const [mode, setMode] = useState<Mode>(() =>
    typeof window !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname) ? "local" : "cloud",
  );
  return (
    <Modal title="APK yig'ish" onClose={onClose} width={520}>
      <div className="-mx-5 -mt-4">
        <Tabs
          value={mode}
          onChange={setMode}
          items={[
            { value: "local", label: "Kompyuterda" },
            { value: "cloud", label: "Bulutda" },
            { value: "github", label: "GitHub Actions" },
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
          android: await androidOptions(project),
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
      <div className="space-y-4 text-[13px] leading-relaxed">
        <div className="rounded-xl border border-line bg-panel-2 p-3.5">
          <div className="flex items-center gap-2 font-semibold">
            <Icon name="cloud_off" size={18} className="text-muted" /> Bulutli yig&apos;ish hali sozlanmagan
          </div>
          <p className="mt-1 text-muted">
            Sayt egasi bir marta sozlaydi (~5 daqiqa). Shundan keyin istalgan telefondan bitta tugma bilan APK yig&apos;iladi.
          </p>
        </div>
        <ol className="space-y-3">
          <Step n={1}>
            <b>GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token.</b>
            <span className="block text-muted">
              Repository access: faqat FlutSketch reposi. Permissions: <b className="text-text">Contents — Read and write</b>,{" "}
              <b className="text-text">Actions — Read</b>. Tokenni nusxalab oling.
            </span>
          </Step>
          <Step n={2}>
            <b>Vercel → loyiha → Settings → Environment Variables</b> ga qo&apos;shing:
            <Code>GITHUB_TOKEN = (token)</Code>
            <Code>BUILDER_REPO = uz4studiosuz/FlutSketch</Code>
            <Code>BUILDER_BRANCH = main</Code>
            <span className="mt-1 block text-[12px] text-muted">
              BUILDER_BRANCH — <code>.github/workflows/flutsketch-apk.yml</code> fayli bor branch. Ixtiyoriy:{" "}
              <code>BUILD_ACCESS_KEY</code> — begonalar yig&apos;ish boshlay olmasligi uchun parol.
            </span>
          </Step>
          <Step n={3}>
            <b>Vercel → Deployments → Redeploy.</b> Tayyor — shu oynada &quot;Yig&apos;ishni boshlash&quot; tugmasi chiqadi.
          </Step>
        </ol>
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

          {phase === "success" && (
            <p className="rounded-xl border border-line bg-panel-2 p-3 text-[12px] leading-relaxed text-muted">
              <b className="text-text">Telefonda:</b> yuklangan faylni oching — o&apos;rnatish oynasi chiqadi. Birinchi marta
              Android &quot;noma&apos;lum manbalardan o&apos;rnatish&quot;ga ruxsat so&apos;raydi (brauzer uchun yoqing).
            </p>
          )}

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
                <Icon name="download" size={18} /> APK yuklab olish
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

type LocalPhase = "idle" | "running" | "success" | "failed";

/** Kompyuterdagi FlutSketch agent (flutsketch_agent.dart). */
const AGENT_URL = "http://localhost:7457";

function LocalBuild() {
  const project = useEditor((s) => s.project)!;
  const { busy, download } = useZipDownload();
  const [info, setInfo] = useState<{ enabled: boolean; flutter: string | null } | null>(null);
  const [phase, setPhase] = useState<LocalPhase>("idle");
  const [jobId, setJobId] = useState<string | null>(null);
  const [step, setStep] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [showLog, setShowLog] = useState(false);
  // Yig'ish manzili: lokal studiyaning o'z API si yoki kompyuterdagi FlutSketch agent.
  const [base, setBase] = useState("/api/local-build");
  const [checking, setChecking] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      const probe = async (url: string) => {
        try {
          const r = await fetch(url, { signal: AbortSignal.timeout(2500) });
          const j = (await r.json()) as { enabled: boolean; flutter: string | null };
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
    })();
    return () => {
      alive = false;
    };
  }, [checking]);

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
        if (j.state !== "running") setPhase(j.state);
      } catch (e) {
        setError(String(e instanceof Error ? e.message : e));
      }
    }, 1500);
    return () => clearInterval(t);
  }, [jobId, phase, base]);

  const start = async () => {
    setError(null);
    setLog([]);
    setStep("Kod generatsiya qilinmoqda");
    setPhase("running");
    try {
      const { files } = await bridge.generate();
      const r = await fetch(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId: project.packageId,
          appName: project.name,
          files: files.filter((f) => f.path.startsWith("lib/")),
          android: await androidOptions(project),
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Xato");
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
        <p className="text-[13px] text-muted">Flutter tekshirilmoqda…</p>
      ) : ready ? (
        <>
          <div className="flex items-center gap-2.5 rounded-xl border border-green-200 bg-green-50 px-3 py-2.5 text-[13px] text-green-800">
            <Icon name="check_circle" size={18} fill />
            <span className="min-w-0 flex-1 truncate">{info.flutter}</span>
          </div>

          {phase === "idle" && (
            <Button variant="primary" icon="build" onClick={start} className="!h-10 w-full justify-center">
              Kompyuterda APK yig&apos;ish
            </Button>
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
                <Icon name={showLog ? "expand_less" : "expand_more"} size={16} /> Jarayon logi
              </button>
              {showLog && (
                <pre className="max-h-48 overflow-auto rounded-lg border border-line bg-panel-2 p-3 font-mono text-[11px] leading-relaxed text-text">
                  {log.join("\n") || "…"}
                </pre>
              )}

              <div className="flex gap-2">
                {phase === "success" && jobId && (
                  <a
                    href={`${base}/${jobId}/apk?name=${dartPackage(project)}`}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-accent text-[13px] font-medium text-white hover:bg-accent-ink"
                  >
                    <Icon name="download" size={18} /> APK yuklab olish
                  </a>
                )}
                {phase !== "running" && (
                  <Button icon="refresh" onClick={() => setPhase("idle")} className="!h-10">
                    Qayta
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
              <Icon name="link_off" size={18} className="text-muted" /> FlutSketch agent ishlamayapti
            </div>
            <p className="mt-1 text-muted">
              Sayt xavfsizlik sababli kompyuteringizda buyruq ishga tushira olmaydi. Kichik agent shu ishni bajaradi:
              faqat shu saytdan so&apos;rov qabul qiladi va Flutter bilan APK yig&apos;adi.
            </p>
          </div>
          <ol className="space-y-3">
            <Step n={1}>
              Agentni yuklab oling:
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
              Yuklangan papkada (Flutter o&apos;rnatilgan bo&apos;lsa Dart ham bor):
              <Code>dart run flutsketch_agent.dart</Code>
            </Step>
            <Step n={3}>
              <Button icon="refresh" onClick={() => setChecking((n) => n + 1)}>
                Qayta tekshirish
              </Button>
              <span className="mt-1.5 block text-[12px] text-muted">
                Brauzer &quot;mahalliy tarmoqqa kirish&quot; ruxsatini so&apos;rasa — ruxsat bering.
              </span>
            </Step>
          </ol>
          <div className="pt-1 text-[12px] font-semibold uppercase tracking-wider text-muted">Yoki qo&apos;lda</div>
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
        </>
      )}
    </div>
  );
}