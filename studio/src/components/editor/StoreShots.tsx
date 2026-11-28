"use client";

import JSZip from "jszip";
import { useState } from "react";

import { bridge } from "@/lib/bridge";
import { t } from "@/lib/i18n";
import { downloadBlob } from "@/lib/storage";
import { useEditor } from "@/lib/store";

import { Button, Icon, Modal } from "../ui";

const SIZES = [
  { key: "play", label: "Google Play · 1080×1920", w: 1080, h: 1920 },
  { key: "ios67", label: "App Store 6.7″ · 1290×2796", w: 1290, h: 2796 },
  { key: "ios65", label: "App Store 6.5″ · 1242×2688", w: 1242, h: 2688 },
];

const BACKGROUNDS: [string, string][] = [
  ["#1F6FEB", "#22D3EE"],
  ["#111827", "#374151"],
  ["#F43F5E", "#F59E0B"],
  ["#10B981", "#84CC16"],
  ["#7C3AED", "#EC4899"],
  ["#F8FAFC", "#E2E8F0"],
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

/** Composes one store screenshot: background, caption and the app inside a phone bezel. */
async function compose(png: string, caption: string, size: (typeof SIZES)[number], bg: [string, string], light: boolean) {
  const c = document.createElement("canvas");
  c.width = size.w;
  c.height = size.h;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, size.w, size.h);
  g.addColorStop(0, bg[0]);
  g.addColorStop(1, bg[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size.w, size.h);

  const fs = Math.round(size.w * 0.068);
  ctx.font = `700 ${fs}px Inter, "Segoe UI", sans-serif`;
  ctx.fillStyle = light ? "#111827" : "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const lines = wrapText(ctx, caption, size.w * 0.84);
  lines.forEach((l, i) => ctx.fillText(l, size.w / 2, size.h * 0.06 + i * fs * 1.18));

  const shot = await loadImage(`data:image/png;base64,${png}`);
  const top = size.h * 0.06 + lines.length * fs * 1.18 + size.h * 0.04;
  const availH = size.h - top - size.h * 0.04;
  const scale = Math.min((size.w * 0.78) / shot.width, availH / shot.height);
  const w = shot.width * scale, h = shot.height * scale;
  const x = (size.w - w) / 2, y = top;
  const bezel = Math.round(size.w * 0.018);
  const r = Math.round(size.w * 0.07);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = size.w * 0.05;
  ctx.shadowOffsetY = size.w * 0.02;
  ctx.fillStyle = "#0b0b0d";
  ctx.beginPath();
  ctx.roundRect(x - bezel, y - bezel, w + bezel * 2, h + bezel * 2, r + bezel);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  ctx.drawImage(shot, x, y, w, h);
  ctx.restore();
  return c.toDataURL("image/png");
}

/** Store screenshots: runs every screen, captures it and frames it for Google Play / App Store. */
export default function StoreShots({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const [picked, setPicked] = useState<string[]>(project.screens.slice(0, 4).map((s) => s.id));
  const [captions, setCaptions] = useState<Record<string, string>>(() => Object.fromEntries(project.screens.map((s) => [s.id, s.title || s.name])));
  const [size, setSize] = useState(SIZES[0]);
  const [bg, setBg] = useState<[string, string]>(BACKGROUNDS[0]);
  const [busy, setBusy] = useState<string | null>(null);
  const [shots, setShots] = useState<{ name: string; url: string }[]>([]);
  const light = bg[0].toLowerCase() > "#e";

  const run = async () => {
    const st = useEditor.getState();
    const prev = { screen: st.screenId, tab: st.tab, running: st.running };
    st.setTab("design");
    st.select(null);
    const out: { name: string; url: string }[] = [];
    try {
      for (const id of picked) {
        const s = project.screens.find((x) => x.id === id)!;
        setBusy(t("Capturing {name}…", { name: s.name }));
        st.openScreen(id);
        st.setRunning(true);
        await sleep(1800);
        const png = await bridge.capture(3);
        if (!png) continue;
        out.push({ name: s.name, url: await compose(png, captions[id] ?? s.title, size, bg, light) });
        setShots([...out]);
      }
    } finally {
      st.setRunning(prev.running);
      st.openScreen(prev.screen);
      st.setTab(prev.tab);
      setBusy(null);
    }
  };

  const download = async () => {
    const zip = new JSZip();
    shots.forEach((s, i) => zip.file(`${String(i + 1).padStart(2, "0")}-${s.name}.png`, s.url.split(",")[1], { base64: true }));
    downloadBlob(`${project.name}-store-screenshots.zip`, await zip.generateAsync({ type: "blob" }));
  };

  return (
    <Modal title={t("Store screenshots")} onClose={onClose} width={760}>
      <p className="text-[12.5px] leading-relaxed text-muted">
        {t("Each screen is run, captured from the real Flutter preview and placed in a phone frame with your caption — ready for Google Play and the App Store.")}
      </p>
      <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
        <div className="space-y-3">
          <div className="max-h-[240px] space-y-1.5 overflow-auto rounded-xl border border-line p-2">
            {project.screens.map((s) => (
              <div key={s.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="accent-[var(--accent)]"
                  checked={picked.includes(s.id)}
                  onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))}
                />
                <span className="w-24 shrink-0 truncate font-mono text-[12px] text-muted">{s.name}</span>
                <input className="field !h-8 !py-1" value={captions[s.id] ?? ""} onChange={(e) => setCaptions({ ...captions, [s.id]: e.target.value })} placeholder={t("Caption")} />
              </div>
            ))}
          </div>
          <select className="field" value={size.key} onChange={(e) => setSize(SIZES.find((x) => x.key === e.target.value)!)}>
            {SIZES.map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap gap-2">
            {BACKGROUNDS.map((b) => (
              <button
                key={b.join()}
                onClick={() => setBg(b)}
                className={`h-8 w-8 rounded-full ring-2 ${bg === b ? "ring-accent" : "ring-transparent"}`}
                style={{ background: `linear-gradient(135deg, ${b[0]}, ${b[1]})` }}
              />
            ))}
          </div>
          <div className="flex gap-2">
            <Button variant="primary" icon="photo_camera" onClick={run} disabled={!!busy || !picked.length}>
              {busy ?? t("Generate")}
            </Button>
            {shots.length > 0 && !busy && (
              <Button icon="download" onClick={download}>
                {t("Download ZIP")}
              </Button>
            )}
          </div>
        </div>
        <div className="grid min-h-[200px] grid-cols-3 content-start gap-2 rounded-xl border border-line bg-panel-2 p-2">
          {shots.length === 0 && (
            <div className="col-span-3 grid place-items-center py-10 text-[12.5px] text-muted">
              <Icon name="photo_library" size={28} className="mb-2 text-faint" />
              {t("Screenshots appear here")}
            </div>
          )}
          {shots.map((s) => (
            // eslint-disable-next-line @next/next/no-img-element -- generated data URL
            <img key={s.name} src={s.url} alt={s.name} className="w-full rounded-lg shadow-card" />
          ))}
        </div>
      </div>
    </Modal>
  );
}
