"use client";

import { useEffect, useRef, useState } from "react";

import { t } from "@/lib/i18n";
import { baseOf, styleOf } from "@/lib/icons";
import { imageToDataUrl } from "@/lib/image";
import { pickFile } from "@/lib/storage";

import { FlutterIcon, IconPicker } from "../IconPicker";
import { Button, Icon, Modal } from "../ui";

type Fg = "icon" | "text" | "image";
type Shape = "square" | "squircle" | "circle" | "rounded";
type Bg = "solid" | "linear" | "radial";

interface IconDesign {
  fg: Fg;
  icon: string;
  text: string;
  font: string;
  image: string;
  fgColor: string;
  scale: number; // 20..90 (% of tile)
  bg: Bg;
  c1: string;
  c2: string;
  angle: number;
  shape: Shape;
  shadow: boolean;
}

const PRESETS: [string, string][] = [
  ["#1F6FEB", "#22D3EE"],
  ["#0ea5e9", "#22d3ee"],
  ["#f97316", "#facc15"],
  ["#ef4444", "#ec4899"],
  ["#10b981", "#84cc16"],
  ["#111827", "#374151"],
  ["#000000", "#000000"],
  ["#ffffff", "#e5e7eb"],
];

const FONTS = ["Inter", "Poppins", "Montserrat", "Playfair Display", "Pacifico", "Space Grotesk", "JetBrains Mono"];
const ICON_FONT: Record<string, string> = { filled: "Material Icons", outlined: "Material Icons Outlined", rounded: "Material Icons Round" };

function ensureFonts(d: IconDesign) {
  const fams = ["Material+Icons", "Material+Icons+Outlined", "Material+Icons+Round", ...FONTS.map((f) => f.replace(/ /g, "+") + ":wght@700")];
  const href = `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${f}`).join("&")}&display=block`;
  if (!document.querySelector(`link[data-iconmaker]`)) {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = href;
    l.dataset.iconmaker = "1";
    document.head.appendChild(l);
  }
  const fam = d.fg === "icon" ? ICON_FONT[styleOf(d.icon)] : d.font;
  return document.fonts.load(`${d.fg === "icon" ? 400 : 700} 200px "${fam}"`).catch(() => []);
}

function shapePath(ctx: CanvasRenderingContext2D, shape: Shape, s: number) {
  ctx.beginPath();
  if (shape === "circle") ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
  else if (shape === "square") ctx.rect(0, 0, s, s);
  else if (shape === "rounded") ctx.roundRect(0, 0, s, s, s * 0.18);
  else {
    // Superellipse (iOS-like squircle), n = 5.
    const n = 5;
    for (let i = 0; i <= 360; i++) {
      const a = (i * Math.PI) / 180;
      const c = Math.cos(a), sn = Math.sin(a);
      const x = s / 2 + (s / 2) * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
      const y = s / 2 + (s / 2) * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
}

async function render(canvas: HTMLCanvasElement, d: IconDesign, img: HTMLImageElement | null) {
  const s = canvas.width;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, s, s);
  ctx.save();
  shapePath(ctx, d.shape, s);
  ctx.clip();
  if (d.bg === "solid") ctx.fillStyle = d.c1;
  else if (d.bg === "linear") {
    const a = (d.angle * Math.PI) / 180;
    const dx = (Math.cos(a) * s) / 2, dy = (Math.sin(a) * s) / 2;
    const g = ctx.createLinearGradient(s / 2 - dx, s / 2 - dy, s / 2 + dx, s / 2 + dy);
    g.addColorStop(0, d.c1);
    g.addColorStop(1, d.c2);
    ctx.fillStyle = g;
  } else {
    const g = ctx.createRadialGradient(s * 0.3, s * 0.25, 0, s / 2, s / 2, s * 0.75);
    g.addColorStop(0, d.c2);
    g.addColorStop(1, d.c1);
    ctx.fillStyle = g;
  }
  ctx.fillRect(0, 0, s, s);

  const size = (s * d.scale) / 100;
  if (d.shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.35)";
    ctx.shadowBlur = s * 0.04;
    ctx.shadowOffsetY = s * 0.02;
  }
  ctx.fillStyle = d.fgColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (d.fg === "icon" && d.icon) {
    ctx.font = `400 ${size}px "${ICON_FONT[styleOf(d.icon)]}"`;
    ctx.fillText(baseOf(d.icon).replace(/_$/, ""), s / 2, s / 2);
  } else if (d.fg === "text" && d.text) {
    const txt = d.text.slice(0, 3);
    ctx.font = `700 ${size / Math.max(1, txt.length * 0.62)}px "${d.font}"`;
    ctx.fillText(txt, s / 2, s / 2 + size * 0.04);
  } else if (d.fg === "image" && img) {
    const r = Math.min(size / img.width, size / img.height);
    ctx.drawImage(img, (s - img.width * r) / 2, (s - img.height * r) / 2, img.width * r, img.height * r);
  }
  ctx.restore();
}

/** App icon maker (icon.kitchen-style): foreground, background, shape → 512×512 PNG. */
export default function IconMaker({
  initialName,
  color,
  onClose,
  onDone,
}: {
  initialName: string;
  color: string;
  onClose: () => void;
  onDone: (dataUrl: string) => void;
}) {
  const [d, setD] = useState<IconDesign>({
    fg: "icon",
    icon: "rocket_launch",
    text: (initialName.trim()[0] ?? "A").toUpperCase(),
    font: "Inter",
    image: "",
    fgColor: "#ffffff",
    scale: 58,
    bg: "linear",
    c1: color || "#1F6FEB",
    c2: "#22D3EE",
    angle: 135,
    shape: "squircle",
    shadow: true,
  });
  const [picking, setPicking] = useState(false);
  const big = useRef<HTMLCanvasElement>(null);
  const smalls = useRef<(HTMLCanvasElement | null)[]>([]);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const patch = (p: Partial<IconDesign>) => setD((x) => ({ ...x, ...p }));

  useEffect(() => {
    let alive = true;
    (async () => {
      await ensureFonts(d);
      if (d.fg === "image" && d.image && imgRef.current?.src !== d.image) {
        const im = new Image();
        im.src = d.image;
        await im.decode().catch(() => {});
        imgRef.current = im;
      }
      if (!alive) return;
      if (big.current) await render(big.current, d, imgRef.current);
      for (const c of smalls.current) if (c) await render(c, d, imgRef.current);
    })();
    return () => {
      alive = false;
    };
  }, [d]);

  const done = async () => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    await ensureFonts(d);
    await render(c, d, imgRef.current);
    onDone(c.toDataURL("image/png"));
    onClose();
  };

  const download = async () => {
    const c = document.createElement("canvas");
    c.width = c.height = 1024;
    await render(c, d, imgRef.current);
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = "app-icon-1024.png";
    a.click();
  };

  const seg = <T extends string>(value: T, items: [T, string, string?][], on: (v: T) => void) => (
    <div className="flex rounded-[10px] bg-panel-3 p-0.5">
      {items.map(([k, l, ic]) => (
        <button
          key={k}
          onClick={() => on(k)}
          className={`flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[12px] font-medium ${
            value === k ? "bg-panel text-text shadow-card" : "text-muted hover:text-text"
          }`}
        >
          {ic && <Icon name={ic} size={15} />}
          {l}
        </button>
      ))}
    </div>
  );

  return (
    <Modal title={t("Icon maker")} onClose={onClose} width={820}>
      <div className="grid gap-6 md:grid-cols-[300px_1fr]">
        <div className="flex flex-col items-center gap-4">
          <div className="grid h-[280px] w-[280px] place-items-center rounded-2xl bg-[repeating-conic-gradient(var(--panel-3)_0%_25%,var(--panel)_0%_50%)] bg-[length:20px_20px]">
            <canvas ref={big} width={512} height={512} className="h-[220px] w-[220px] drop-shadow-xl" />
          </div>
          <div className="flex items-end gap-4">
            {[64, 48, 32].map((px, i) => (
              <div key={px} className="flex flex-col items-center gap-1">
                <canvas
                  ref={(el) => {
                    smalls.current[i] = el;
                  }}
                  width={px * 2}
                  height={px * 2}
                  style={{ width: px, height: px }}
                />
                <span className="text-[10px] text-faint">{px}px</span>
              </div>
            ))}
          </div>
          <Button icon="download" onClick={download}>
            {t("Download 1024 PNG")}
          </Button>
        </div>

        <div className="space-y-4">
          <div>
            <span className="field-label">{t("Foreground")}</span>
            {seg(d.fg, [
              ["icon", t("Icon"), "interests"],
              ["text", t("Text"), "title"],
              ["image", t("Image"), "image"],
            ], (fg) => patch({ fg }))}
          </div>
          {d.fg === "icon" && (
            <button onClick={() => setPicking(true)} className="field flex items-center gap-2 text-left">
              <FlutterIcon name={d.icon} size={20} />
              <span className="flex-1 truncate">{d.icon}</span>
              <span className="text-[12px] text-accent">{t("Change")}</span>
            </button>
          )}
          {d.fg === "text" && (
            <div className="grid grid-cols-[1fr_1.4fr] gap-2">
              <input className="field" maxLength={3} value={d.text} onChange={(e) => patch({ text: e.target.value })} />
              <select className="field" value={d.font} onChange={(e) => patch({ font: e.target.value })}>
                {FONTS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </div>
          )}
          {d.fg === "image" && (
            <Button
              icon="upload"
              onClick={async () => {
                const f = await pickFile("image/png,image/jpeg,image/webp,image/svg+xml");
                if (f) patch({ image: await imageToDataUrl(f, 1024) });
              }}
            >
              {d.image ? t("Replace image") : t("Upload image")}
            </Button>
          )}
          <div className="grid grid-cols-[auto_1fr] items-center gap-3">
            <input type="color" value={d.fgColor} onChange={(e) => patch({ fgColor: e.target.value })} className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-transparent" />
            <label className="flex items-center gap-3 text-[12px] text-muted">
              {t("Size")}
              <input type="range" min={20} max={95} value={d.scale} onChange={(e) => patch({ scale: Number(e.target.value) })} className="flex-1 accent-[var(--accent)]" />
              <span className="w-9 text-right tabular-nums">{d.scale}%</span>
            </label>
          </div>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={d.shadow} onChange={(e) => patch({ shadow: e.target.checked })} className="accent-[var(--accent)]" />
            {t("Shadow")}
          </label>

          <div>
            <span className="field-label">{t("Background")}</span>
            {seg(d.bg, [
              ["solid", t("Solid")],
              ["linear", t("Linear")],
              ["radial", t("Radial")],
            ], (bg) => patch({ bg }))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map(([a, b]) => (
              <button
                key={a + b}
                onClick={() => patch({ c1: a, c2: b })}
                className="h-8 w-8 rounded-full ring-1 ring-line"
                style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}
              />
            ))}
            <input type="color" value={d.c1} onChange={(e) => patch({ c1: e.target.value })} className="h-8 w-10 cursor-pointer rounded-lg border border-line bg-transparent" />
            {d.bg !== "solid" && (
              <input type="color" value={d.c2} onChange={(e) => patch({ c2: e.target.value })} className="h-8 w-10 cursor-pointer rounded-lg border border-line bg-transparent" />
            )}
          </div>
          {d.bg === "linear" && (
            <label className="flex items-center gap-3 text-[12px] text-muted">
              {t("Angle")}
              <input type="range" min={0} max={360} value={d.angle} onChange={(e) => patch({ angle: Number(e.target.value) })} className="flex-1 accent-[var(--accent)]" />
              <span className="w-9 text-right tabular-nums">{d.angle}°</span>
            </label>
          )}

          <div>
            <span className="field-label">{t("Shape")}</span>
            {seg(d.shape, [
              ["squircle", t("Squircle")],
              ["rounded", t("Rounded")],
              ["circle", t("Circle")],
              ["square", t("Square")],
            ], (shape) => patch({ shape }))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              {t("Cancel")}
            </Button>
            <Button variant="primary" icon="check" onClick={done}>
              {t("Use as app icon")}
            </Button>
          </div>
        </div>
      </div>
      {picking && (
        <IconPicker
          value={d.icon}
          onClose={() => setPicking(false)}
          onPick={(icon) => {
            patch({ icon, fg: "icon" });
            setPicking(false);
          }}
        />
      )}
    </Modal>
  );
}
