"use client";

// Designer board (infinite canvas) controls: zoom, fit, new frames and frame sizes.
import { useState } from "react";

import { t } from "@/lib/i18n";
import { createScreen, type ScreenModel } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";

import { Icon } from "../ui";
import { imageToDataUrl } from "@/lib/image";
import { pickFile } from "@/lib/storage";

import { addComponentFrame, nextFrameX } from "./Components";
import { bridge } from "@/lib/bridge";
import { downloadBlob } from "@/lib/storage";
import { boardCommand, useBoard } from "./PreviewHost";

export const FRAME_W = 393;
export const FRAME_H = 852;

export const FRAME_PRESETS: { key: string; label: string; icon: string; w: number; h: number }[] = [
  { key: "iphone", label: "iPhone 16 Pro", icon: "smartphone", w: 393, h: 852 },
  { key: "android", label: "Android", icon: "smartphone", w: 412, h: 915 },
  { key: "small", label: "iPhone SE", icon: "smartphone", w: 375, h: 667 },
  { key: "tablet", label: "iPad", icon: "tablet_mac", w: 834, h: 1194 },
  { key: "laptop", label: "Laptop", icon: "laptop", w: 1280, h: 800 },
  { key: "desktop", label: "Desktop", icon: "desktop_windows", w: 1440, h: 900 },
  { key: "watch", label: "Watch", icon: "watch", w: 198, h: 242 },
  { key: "square", label: "Post 1:1", icon: "crop_square", w: 1080, h: 1080 },
];

function uniqueScreenName(screens: ScreenModel[]): string {
  for (let i = screens.length + 1; ; i++) {
    const n = `screen${i}`;
    if (!screens.some((s) => s.name === n)) return n;
  }
}

export function addFrame(w: number, h: number) {
  const st = useEditor.getState();
  const p = st.project!;
  const s: ScreenModel = createScreen(uniqueScreenName(p.screens), t("New frame"));
  s.board = { w, h, x: nextFrameX(p.screens), y: 0 };
  st.mutate((pp) => void pp.screens.push(s));
  st.openScreen(s.id);
  setTimeout(() => boardCommand("focus", s.id), 400);
}

/** Floating controls over the board. */
export function BoardToolbar({ compact = false }: { compact?: boolean }) {
  const zoom = useBoard((s) => s.zoom);
  const [exp, setExp] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const flash = (m: string) => {
    setNote(m);
    setTimeout(() => setNote(null), 2500);
  };
  const png = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const exportCurrent = async (copy: boolean) => {
    const st = useEditor.getState();
    const s = st.project!.screens.find((x) => x.id === st.screenId)!;
    const data = await bridge.captureFrame(s.id, 2);
    if (!data) return flash(t("Could not render the frame"));
    const blob = new Blob([png(data)], { type: "image/png" });
    if (copy) {
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        flash(t("Copied — paste it in Figma (Ctrl+V)"));
      } catch {
        downloadBlob(`${s.name}.png`, blob);
      }
    } else downloadBlob(`${s.name}@2x.png`, blob);
  };
  const exportAll = async () => {
    const st = useEditor.getState();
    const { default: JSZip } = await import("jszip");
    const z = new JSZip();
    for (const s of st.project!.screens) {
      const data = await bridge.captureFrame(s.id, 2);
      if (data) z.file(`${s.kind === "component" ? "components/" : ""}${s.name}@2x.png`, data, { base64: true });
    }
    downloadBlob(`${st.project!.name.replace(/\W+/g, "_")}_frames.zip`, await z.generateAsync({ type: "blob" }));
  };
  const links = useBoard((s) => s.links);
  const [menu, setMenu] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [cName, setCName] = useState("card");
  const [cW, setCW] = useState("320");
  const [cH, setCH] = useState("180");
  const btn = "grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-panel-3 hover:text-text";
  return (
    <div className={`pointer-events-none absolute inset-x-0 z-20 flex ${compact ? "bottom-3 justify-start pl-3" : "bottom-4 justify-center"}`}>
      <div className="pointer-events-auto relative flex items-center gap-0.5 rounded-xl border border-line bg-panel/95 p-1 shadow-pop backdrop-blur">
        <button className={btn} title={t("Zoom out")} onClick={() => boardCommand("out")}>
          <Icon name="remove" size={18} />
        </button>
        <button className="h-8 min-w-[52px] rounded-lg px-1.5 text-[12px] font-medium tabular-nums hover:bg-panel-3" title={t("Zoom to 100%")} onClick={() => boardCommand("reset")}>
          {zoom}%
        </button>
        <button className={btn} title={t("Zoom in")} onClick={() => boardCommand("in")}>
          <Icon name="add" size={18} />
        </button>
        <button className={btn} title={t("Fit all frames")} onClick={() => boardCommand("fit")}>
          <Icon name="fit_screen" size={18} />
        </button>
        <button
          className={`${btn} ${links ? "!text-accent" : ""}`}
          title={t("Prototype links")}
          onClick={() => useBoard.setState({ links: !links })}
        >
          <Icon name="conversion_path" size={18} />
        </button>
        <div className="relative">
          <button className={btn} title={t("Export frames")} onClick={() => setExp(!exp)}>
            <Icon name="ios_share" size={18} />
          </button>
          {exp && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setExp(false)} />
              <div className={`absolute bottom-11 z-40 w-64 rounded-xl border border-line bg-panel p-1 shadow-pop ${compact ? "left-0" : "-left-24"}`}>
                {(
                  [
                    ["content_copy", t("Copy frame for Figma (image)"), () => exportCurrent(true)],
                    ["image", t("Download frame (PNG @2x)"), () => exportCurrent(false)],
                    ["folder_zip", t("All frames (ZIP of PNG)"), exportAll],
                  ] as [string, string, () => void][]
                ).map(([icon, label, fn]) => (
                  <button
                    key={label}
                    onClick={() => {
                      setExp(false);
                      fn();
                    }}
                    className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] hover:bg-panel-3"
                  >
                    <Icon name={icon} size={17} className="text-muted" />
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        {note && <span className="px-2 text-[12px] text-accent">{note}</span>}
        <span className="mx-1 h-5 w-px bg-line" />
        <button
          className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium hover:bg-panel-3"
          onClick={() => setMenu(!menu)}
        >
          <Icon name="add_box" size={17} /> {t("Frame")}
        </button>
        {menu && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => { setMenu(false); setCustomOpen(false); }} />
            <div className={`absolute bottom-11 z-40 w-64 ${compact ? "left-0" : "right-0"} rounded-xl border border-line bg-panel p-1.5 shadow-pop`}>
              <button
                type="button"
                onClick={() => setCustomOpen((v) => !v)}
                className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] font-medium text-purple-600 hover:bg-panel-3 dark:text-purple-300"
              >
                <span className="w-[17px] text-center">◆</span>
                <span className="flex-1">{t("New custom frame")}</span>
                <Icon name={customOpen ? "expand_less" : "expand_more"} size={16} className="text-faint" />
              </button>
              {customOpen && (
                <form
                  className="mx-1 mb-1.5 mt-1 space-y-2 rounded-lg border border-purple-500/30 bg-purple-500/5 p-2.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addComponentFrame(cName, Number(cW) || 320, Number(cH) || 180);
                    setCustomOpen(false);
                    setMenu(false);
                  }}
                >
                  <input
                    className="field !h-8 !text-[12px]"
                    placeholder={t("Custom widget name")}
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="flex items-center gap-1 rounded-lg border border-line bg-panel px-2">
                      <span className="text-[11px] font-semibold text-faint">W</span>
                      <input className="h-7 w-full bg-transparent text-[12px] outline-none" type="number" min={40} max={4000} value={cW} onChange={(e) => setCW(e.target.value)} />
                    </label>
                    <label className="flex items-center gap-1 rounded-lg border border-line bg-panel px-2">
                      <span className="text-[11px] font-semibold text-faint">H</span>
                      <input className="h-7 w-full bg-transparent text-[12px] outline-none" type="number" min={40} max={4000} value={cH} onChange={(e) => setCH(e.target.value)} />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ["Card", 320, 180],
                        ["Banner", 360, 140],
                        ["Tile", 360, 72],
                        ["1:1", 180, 180],
                      ] as const
                    ).map(([lbl, pw, ph]) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => { setCW(String(pw)); setCH(String(ph)); }}
                        className="rounded-md border border-line bg-panel px-1.5 py-0.5 text-[10.5px] font-medium text-muted hover:border-purple-500/40 hover:text-text"
                      >
                        {lbl} {pw}×{ph}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="flex h-8 w-full items-center justify-center gap-1 rounded-lg bg-purple-600 text-[12px] font-semibold text-white transition hover:brightness-110"
                  >
                    <Icon name="add" size={15} /> {t("Create custom widget")}
                  </button>
                </form>
              )}
              <button
                onClick={async () => {
                  setMenu(false);
                  const f = await pickFile("image/*");
                  if (!f) return;
                  const url = await imageToDataUrl(f, 1280, 0.8);
                  window.dispatchEvent(new CustomEvent("fs:agent", { detail: { images: [url], text: t("Recreate the design in this image as a NEW screen (a new frame): same layout, colors, texts, icons and spacing, as close as possible. UI only.") } }));
                }}
                className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] font-medium hover:bg-panel-3"
              >
                <Icon name="image_search" size={17} className="text-accent" />
                <span className="flex-1">{t("Frame from an image (AI)")}</span>
              </button>
              <div className="my-1 h-px bg-line" />
              <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">{t("New frame")}</div>
              {FRAME_PRESETS.map((f) => (
                <button
                  key={f.key}
                  onClick={() => {
                    setMenu(false);
                    addFrame(f.w, f.h);
                  }}
                  className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] hover:bg-panel-3"
                >
                  <Icon name={f.icon} size={17} className="text-muted" />
                  <span className="flex-1">{f.label}</span>
                  <span className="font-mono text-[11px] text-faint">
                    {f.w}×{f.h}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Frame size of the current screen (Designer mode, screen properties). */
export function FrameSizeFields() {
  const screen = useScreen();
  const mutate = useEditor((s) => s.mutate);
  const comp = screen.kind === "component";
  const w = screen.board?.w ?? (comp ? 360 : FRAME_W);
  const h = comp ? (screen.board?.h ?? 0) : (screen.board?.h ?? FRAME_H);
  const set = (patch: { w?: number; h?: number | null }) =>
    mutate((_, s) => {
      const next = { ...s.board };
      if (patch.w !== undefined) next.w = patch.w;
      if (patch.h === null) delete next.h;
      else if (patch.h !== undefined) next.h = patch.h;
      s.board = next;
    }, `${screen.id}.board`);
  const preset = FRAME_PRESETS.find((f) => f.w === w && f.h === h)?.key ?? "custom";
  return (
    <div className="space-y-2.5">
      {!comp && (
        <select
          className="field"
          value={preset}
          onChange={(e) => {
            const f = FRAME_PRESETS.find((x) => x.key === e.target.value);
            if (f) set({ w: f.w, h: f.h });
          }}
        >
          {FRAME_PRESETS.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label} · {f.w}×{f.h}
            </option>
          ))}
          <option value="custom">{t("Custom size")}</option>
        </select>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label className="flex h-9 items-center gap-2 rounded-lg border border-line bg-panel-2 px-2.5 text-[13px]">
          <span className="text-faint">W</span>
          <input
            type="number"
            min={40}
            max={4000}
            className="w-full bg-transparent outline-none"
            value={w}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (n >= 40 && n <= 4000) set({ w: n });
            }}
          />
        </label>
        <label className="flex h-9 items-center gap-2 rounded-lg border border-line bg-panel-2 px-2.5 text-[13px]">
          <span className="text-faint">H</span>
          <input
            type="number"
            min={40}
            max={4000}
            placeholder={comp ? t("Auto") : undefined}
            className="w-full bg-transparent outline-none"
            value={comp && !h ? "" : h}
            onChange={(e) => {
              if (comp && e.target.value.trim() === "") {
                set({ h: null });
                return;
              }
              const n = Number(e.target.value);
              if (n >= 40 && n <= 4000) set({ h: n });
            }}
          />
        </label>
      </div>
      {!comp && (
        <button
          className="flex items-center gap-1.5 text-[12px] text-accent hover:underline"
          onClick={() => set({ w: h, h: w })}
        >
          <Icon name="screen_rotation" size={15} /> {t("Rotate")}
        </button>
      )}
      {!comp && <MirrorToggles />}
    </div>
  );
}

const MIRRORS = [
  { label: "Phone", icon: "smartphone", w: 393, h: 852 },
  { label: "Tablet", icon: "tablet_mac", w: 834, h: 1194 },
  { label: "Desktop", icon: "desktop_windows", w: 1440, h: 900 },
];

/** Shows the frame at other sizes next to it (read-only copies) to check the responsive layout. */
function MirrorToggles() {
  const screen = useScreen();
  const mutate = useEditor((s) => s.mutate);
  const mirrors = screen.board?.mirrors ?? [];
  const own = { w: screen.board?.w ?? FRAME_W, h: screen.board?.h ?? FRAME_H };
  return (
    <div className="pt-1">
      <span className="field-label">{t("Also show at")}</span>
      <div className="flex flex-wrap gap-1.5">
        {MIRRORS.filter((m) => m.w !== own.w).map((m) => {
          const on = mirrors.some((x) => x.w === m.w && x.h === m.h);
          return (
            <button
              key={m.label}
              onClick={() =>
                mutate(
                  (_, s) =>
                    void (s.board = {
                      ...s.board,
                      mirrors: on ? mirrors.filter((x) => !(x.w === m.w && x.h === m.h)) : [...mirrors, { w: m.w, h: m.h }],
                    }),
                )
              }
              className={`flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] ${on ? "border-accent bg-accent-soft text-accent-ink" : "border-line hover:border-line-strong"}`}
            >
              <Icon name={m.icon} size={14} /> {t(m.label)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
