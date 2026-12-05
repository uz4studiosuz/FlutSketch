"use client";

import { useEffect, useState } from "react";

import { fileKeyOf, importFrames, listFrames, type FrameInfo } from "@/lib/figma";
import { t } from "@/lib/i18n";
import { liveUrl, PLAYER_APK_URL, playerIntent, restartLive, startLive, stopLive, useLive } from "@/lib/live";
import { encodeProject, shortId } from "@/lib/share";
import { useEditor } from "@/lib/store";

import { Button, Icon, Modal } from "../ui";

/** QR code that opens the app (run mode) on a phone — no install, no account. */
async function qrImage(text: string, width = 320): Promise<string> {
  const QR = await import("qrcode");
  const dark = document.documentElement.classList.contains("dark");
  return QR.toDataURL(text, { errorCorrectionLevel: text.length < 200 ? "M" : "L", margin: 1, width, color: { dark: dark ? "#f2f2f5" : "#111111", light: "#00000000" } });
}

const liveErrors: Record<string, string> = {
  too_big: "The project is too big for live sync (over 4 MB) — make the images in Assets smaller.",
};

/** Live test in the FlutSketch Player app: QR → the phone runs the project natively and follows every edit. */
function PlayerPanel() {
  const live = useLive();
  const [qr, setQr] = useState("");
  const [apkQr, setApkQr] = useState("");
  const [showApk, setShowApk] = useState(false);
  const local = typeof window !== "undefined" && /^(localhost|127\.|\[::1\])/.test(window.location.hostname);

  useEffect(() => {
    void startLive();
  }, []);

  useEffect(() => {
    if (!live.id || !live.host) return;
    let alive = true;
    void qrImage(liveUrl(live.host, live.id)).then((img) => alive && setQr(img));
    return () => {
      alive = false;
    };
  }, [live.id, live.host]);

  useEffect(() => {
    if (!showApk || apkQr) return;
    void qrImage(PLAYER_APK_URL, 260).then(setApkQr);
  }, [showApk, apkQr]);

  const sent = live.sentAt ? new Date(live.sentAt).toLocaleTimeString() : "";
  // On the phone itself a QR code is useless: open the Player (Android) or a live browser tab directly.
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const android = /Android/i.test(ua);
  const onPhone = android || /iPhone|iPad|iPod/i.test(ua);
  if (onPhone) {
    return (
      <div className="space-y-3">
        <p className="text-[12.5px] leading-relaxed text-muted">
          {android
            ? t("FlutSketch Player is a small Android app that runs your project natively. Install it once, then open the project in it — every edit here appears there in a second. Switch between the studio and the Player.")
            : t("FlutSketch Player is for Android. On iPhone open the live browser version — it also follows every edit.")}
        </p>
        <div className="flex items-center justify-between rounded-2xl border border-line bg-panel-2 p-4">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-muted">{t("Code")}</div>
            <div className="font-mono text-[26px] font-bold tracking-[0.2em]">{live.id ?? "······"}</div>
          </div>
          <span className="flex items-center gap-1.5 text-[12px]">
            <span className={`h-2 w-2 rounded-full ${live.status === "error" ? "bg-danger" : live.id ? "bg-emerald-500" : "bg-amber-400"}`} />
            {live.status === "error" ? t(liveErrors[live.error ?? ""] ?? "Live sync failed ({e})", { e: live.error ?? "" }) : live.id ? t("Live · sent {time}", { time: sent }) : t("Starting…")}
          </span>
        </div>
        {android && (
          <>
            <a
              href={live.id ? playerIntent(live.host, live.id) : undefined}
              className={`flex h-12 items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-semibold text-accent-fg ${live.id ? "" : "pointer-events-none opacity-50"}`}
            >
              <Icon name="bolt" size={20} /> {t("Open in FlutSketch Player")}
            </a>
            <a href={PLAYER_APK_URL} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-line-strong text-[14px] font-medium">
              <Icon name="download" size={19} /> {t("Install the Player (APK, once)")}
            </a>
          </>
        )}
        <a
          href={live.id ? `${live.host}/live/${live.id}?web=1` : undefined}
          target="_blank"
          rel="noreferrer"
          className={`flex h-11 items-center justify-center gap-2 rounded-xl border border-line-strong text-[14px] font-medium ${live.id ? "" : "pointer-events-none opacity-50"}`}
        >
          <Icon name="language" size={19} /> {t("Open live in the browser")}
        </a>
        {live.phoneSeen && <div className="text-center text-[12px] text-emerald-600">📱 {t("The phone is connected")}</div>}
        <div className="flex flex-wrap gap-2">
          <Button icon="restart_alt" disabled={!live.id} onClick={restartLive}>
            {t("Restart on the phone")}
          </Button>
          {live.id && (
            <Button icon="link_off" onClick={stopLive}>
              {t("Stop")}
            </Button>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-[12.5px] leading-relaxed text-muted">
        {t("Scan with the phone camera and tap “Open in FlutSketch Player”. The app runs natively, and every edit here restarts it on the phone within a second. Its console lines appear in the studio console (📱).")}
      </p>
      <div className="grid grid-cols-[auto_1fr] items-center gap-4 rounded-2xl border border-line bg-panel-2 p-4">
        <div className="grid h-44 w-44 place-items-center">
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element -- generated QR data URL
            <img src={qr} alt="QR" width={176} height={176} className="h-44 w-44" />
          ) : (
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          )}
        </div>
        <div className="min-w-0 space-y-2">
          <div className="text-[11px] uppercase tracking-wide text-muted">{t("Code")}</div>
          <div className="font-mono text-[26px] font-bold tracking-[0.2em]">{live.id ?? "······"}</div>
          <div className="flex items-center gap-1.5 text-[12px]">
            <span className={`h-2 w-2 rounded-full ${live.status === "error" ? "bg-danger" : live.status === "live" || live.status === "sending" ? "bg-emerald-500" : "bg-amber-400"}`} />
            {live.status === "error"
              ? t(liveErrors[live.error ?? ""] ?? "Live sync failed ({e})", { e: live.error ?? "" })
              : live.status === "sending"
                ? t("Sending…")
                : live.id
                  ? t("Live · sent {time}", { time: sent })
                  : t("Starting…")}
          </div>
          {live.phoneSeen && <div className="text-[12px] text-emerald-600">📱 {t("The phone is connected")}</div>}
          <div className="truncate text-[11.5px] text-muted">{live.host.replace(/^https?:\/\//, "")}</div>
        </div>
      </div>
      {local && (
        <div className="space-y-1.5 rounded-lg bg-amber-50 p-2.5 text-[12px] text-amber-800">
          <p>{t("The studio runs on this computer — the phone must be on the same Wi-Fi and reach it by IP (allow the port in the firewall).")}</p>
          {live.lan.length > 1 && (
            <select className="w-full rounded border border-amber-300 bg-white px-2 py-1" value={live.host} onChange={(e) => live.setHost(e.target.value)}>
              {live.lan.map((ip) => {
                const h = `${window.location.protocol}//${ip}${window.location.port ? `:${window.location.port}` : ""}`;
                return (
                  <option key={ip} value={h}>
                    {h}
                  </option>
                );
              })}
            </select>
          )}
        </div>
      )}
      {!live.shared && !local && (
        <p className="rounded-lg bg-amber-50 p-2.5 text-[12px] text-amber-800">{t("This server has no KV store — live sync works only when the site runs as a single server.")}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button icon="restart_alt" disabled={!live.id} onClick={restartLive}>
          {t("Restart on the phone")}
        </Button>
        <Button icon="android" onClick={() => setShowApk((v) => !v)}>
          {t("Get the Player app")}
        </Button>
        {live.id && (
          <Button icon="link_off" onClick={stopLive}>
            {t("Stop")}
          </Button>
        )}
      </div>
      {showApk && (
        <div className="flex items-center gap-4 rounded-2xl border border-line p-3">
          {apkQr && (
            // eslint-disable-next-line @next/next/no-img-element -- generated QR data URL
            <img src={apkQr} alt="APK QR" width={120} height={120} className="h-[120px] w-[120px]" />
          )}
          <div className="space-y-1.5 text-[12.5px]">
            <p className="text-muted">{t("Install once (Android 7+). Scan, download the APK and allow installing from the browser.")}</p>
            <a href={PLAYER_APK_URL} className="inline-flex items-center gap-1 font-medium text-accent">
              <Icon name="download" size={16} /> flutsketch-player.apk
            </a>
          </div>
        </div>
      )}
    </div>
  );
}

export function PhoneTestModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<"player" | "web">("player");
  const tabs = [
    ["player", "bolt", t("Player app (live)")],
    ["web", "language", t("Browser")],
  ] as const;
  return (
    <Modal title={t("Test on your phone")} onClose={onClose} width={500}>
      <div className="flex gap-1 rounded-lg bg-panel-2 p-1">
        {tabs.map(([k, icon, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md text-[12.5px] font-medium ${tab === k ? "bg-panel shadow-sm" : "text-muted"}`}
          >
            <Icon name={icon} size={16} /> {label}
          </button>
        ))}
      </div>
      {tab === "player" ? <PlayerPanel /> : <WebPhonePanel />}
    </Modal>
  );
}

function WebPhonePanel() {
  const project = useEditor((s) => s.project)!;
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  const local = typeof window !== "undefined" && /^(localhost|127\.|\[::1\])/.test(window.location.hostname);

  useEffect(() => {
    let alive = true;
    (async () => {
      // Icons and Blockly layout are not needed to run the app.
      const slim = { ...project, icon: undefined, blockly: undefined };
      // Short link when the site has a link store — always fits in a QR code.
      const id = await shortId(slim);
      const u = id ? `${window.location.origin}/r/${id}` : `${window.location.origin}/run#p=${await encodeProject(slim)}`;
      if (!alive) return;
      setUrl(u);
      if (u.length <= 2900) {
        const img = await qrImage(u);
        if (alive) setQr(img);
      }
    })();
    return () => {
      alive = false;
    };
  }, [project]);

  return (
    <div className="space-y-3">
      <p className="text-[12.5px] leading-relaxed text-muted">
        {t("Scan with the phone camera — the app opens in the browser and runs with your blocks. Nothing to install.")}
      </p>
      <div className="grid place-items-center rounded-2xl border border-line bg-panel-2 p-5">
        {qr ? (
          // eslint-disable-next-line @next/next/no-img-element -- generated QR data URL
          <img src={qr} alt="QR" width={240} height={240} className="h-60 w-60" />
        ) : url ? (
          <p className="max-w-[300px] text-center text-[12.5px] text-muted">
            {t("The project is too big for a QR code ({n} KB). Copy the link and send it to your phone instead.", { n: Math.ceil(url.length / 1024) })}
          </p>
        ) : (
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        )}
      </div>
      {local && (
        <p className="rounded-lg bg-amber-50 p-2.5 text-[12px] text-amber-800">
          {t("You are on localhost — a phone can't open it. Use the deployed site, or open the studio by your computer's network IP.")}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          icon={copied ? "check" : "content_copy"}
          disabled={!url}
          onClick={async () => {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? t("Copied") : t("Copy link")}
        </Button>
        <a href={url || undefined} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong px-3.5 text-[13px] font-medium hover:bg-panel-2">
          <Icon name="open_in_new" size={17} /> {t("Open here")}
        </a>
      </div>
    </div>
  );
}

const TOKEN_KEY = "fs.figmaToken";

/** Import Figma frames as screens (Free canvas with positioned layers). */
export function FigmaImportModal({ onClose }: { onClose: () => void }) {
  const [link, setLink] = useState("");
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem(TOKEN_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [frames, setFrames] = useState<FrameInfo[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const key = fileKeyOf(link);

  const load = async () => {
    if (!key) return setErr(t("Paste a Figma file link"));
    setErr(null);
    setBusy(t("Reading the file…"));
    try {
      localStorage.setItem(TOKEN_KEY, token.trim());
      const r = await listFrames(key, token.trim());
      setFrames(r.frames);
      setPicked(r.frames.slice(0, 3).map((f) => f.id));
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(null);
    }
  };

  const run = async () => {
    if (!key || !frames) return;
    setErr(null);
    try {
      const st = useEditor.getState();
      const list = frames.filter((f) => picked.includes(f.id));
      const screens = await importFrames(st.project!, key, token.trim(), list, setBusy);
      st.mutate((p) => void p.screens.push(...screens));
      if (screens[0]) {
        st.openScreen(screens[0].id);
        st.setTab("design");
      }
      onClose();
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal title={t("Import from Figma")} onClose={onClose} width={540}>
      <p className="text-[12.5px] leading-relaxed text-muted">
        {t("Each frame becomes a screen. Text, shapes, colors, gradients and corner radii are kept; vector art is imported as images. Layers keep their exact positions on a Free canvas.")}
      </p>
      <details className="group rounded-xl border border-line bg-panel-2 px-3.5 py-2.5 text-[12.5px]" open={!token}>
        <summary className="flex cursor-pointer list-none items-center gap-2 font-medium">
          <Icon name="help" size={17} className="text-accent" />
          {t("How to get a Figma token (1 minute)")}
          <Icon name="expand_more" size={17} className="ml-auto text-muted transition group-open:rotate-180" />
        </summary>
        <ol className="mt-2.5 list-decimal space-y-1.5 pl-5 leading-relaxed text-muted">
          <li>{t("Open figma.com and sign in. Click your avatar (top-left) → Settings.")}</li>
          <li>{t("Open the Security tab → Personal access tokens → Generate new token.")}</li>
          <li>{t("Name it \"FlutterSketch\", choose an expiration and give File content the Read-only scope.")}</li>
          <li>{t("Copy the token (starts with figd_) — Figma shows it only once — and paste it below.")}</li>
          <li>{t("Open your design file and copy its link from the address bar (or Share → Copy link).")}</li>
        </ol>
        <a className="mt-2 inline-flex items-center gap-1 font-medium text-accent hover:underline" href="https://www.figma.com/settings" target="_blank" rel="noreferrer">
          {t("Open Figma settings")} <Icon name="open_in_new" size={14} />
        </a>
      </details>
      <label className="block">
        <span className="field-label">{t("Figma file link")}</span>
        <input className="field" placeholder="https://www.figma.com/design/…" value={link} onChange={(e) => setLink(e.target.value)} />
      </label>
      <label className="block">
        <span className="field-label">
          {t("Personal access token")}{" "}
          <a className="text-accent hover:underline" href="https://help.figma.com/hc/en-us/articles/8085703771159-Manage-personal-access-tokens" target="_blank" rel="noreferrer">
            {t("Figma help")}
          </a>
        </span>
        <input className="field font-mono" type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="figd_…" />
        <span className="mt-1 block text-[11.5px] text-muted">{t("Stored only in this browser; sent to Figma through the FlutterSketch server (read-only).")}</span>
      </label>
      {!frames && (
        <Button variant="primary" icon="search" onClick={load} disabled={!link || !token || !!busy}>
          {busy ?? t("Find frames")}
        </Button>
      )}
      {frames && (
        <>
          <div className="max-h-[38vh] divide-y divide-line overflow-auto rounded-xl border border-line">
            {frames.map((f) => (
              <label key={f.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-panel-2">
                <input
                  type="checkbox"
                  className="accent-[var(--accent)]"
                  checked={picked.includes(f.id)}
                  onChange={(e) => setPicked(e.target.checked ? [...picked, f.id] : picked.filter((x) => x !== f.id))}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{f.name}</span>
                  <span className="block text-[11.5px] text-muted">
                    {f.page} · {f.w}×{f.h}
                  </span>
                </span>
              </label>
            ))}
            {frames.length === 0 && <p className="p-4 text-center text-[13px] text-muted">{t("No frames on the pages of this file.")}</p>}
          </div>
          <Button variant="primary" icon="download" onClick={run} disabled={!picked.length || !!busy}>
            {busy ?? t("Import {n} screens", { n: picked.length })}
          </Button>
        </>
      )}
      {err && <p className="text-[12px] text-danger">{err}</p>}
    </Modal>
  );
}
