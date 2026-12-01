"use client";

import { useState } from "react";

import { LANGS, lang, setLang, t } from "@/lib/i18n";
import { CANVAS_COLORS, setCanvasPref, useCanvasPref } from "@/lib/canvasBg";
import { setThemePref, useDark, useThemePref, type ThemePref } from "@/lib/theme";

import { Icon } from "./ui";

const THEMES: [ThemePref, string, string][] = [
  ["light", "light_mode", "Light"],
  ["dark", "dark_mode", "Dark"],
  ["system", "contrast", "System"],
];

/** Appearance + language. `placement` picks where the popover opens. */
export default function PrefsMenu({
  placement = "bottom-end",
  size = 36,
  canvas = false,
}: {
  placement?: "bottom-end" | "right-end";
  size?: number;
  /** Also show the editor canvas color (in the editor). */
  canvas?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const cv = useCanvasPref();
  const dark = useDark();
  const pref = useThemePref();
  const pos = placement === "right-end" ? "left-full bottom-0 ml-2" : "right-0 top-full mt-2";

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        title={t("Appearance & language")}
        style={{ width: size, height: size }}
        className={`grid place-items-center rounded-md transition ${open ? "bg-panel-3 text-text" : "text-muted hover:bg-panel-3 hover:text-text"}`}
      >
        <Icon name={dark ? "dark_mode" : "light_mode"} size={19} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
          <div className={`absolute z-[61] w-60 rounded-xl border border-line bg-panel p-2 shadow-pop ${pos}`}>
            <div className="px-2 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Theme")}</div>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-panel-3 p-1">
              {THEMES.map(([k, icon, label]) => (
                <button
                  key={k}
                  onClick={() => setThemePref(k)}
                  className={`flex flex-col items-center gap-0.5 rounded-md py-1.5 text-[11.5px] font-medium transition ${
                    pref === k ? "bg-panel text-text shadow-card" : "text-muted hover:text-text"
                  }`}
                >
                  <Icon name={icon} size={17} />
                  {t(label)}
                </button>
              ))}
            </div>
            {canvas && (
              <>
                <div className="px-2 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Canvas")}</div>
                <div className="flex flex-wrap items-center gap-1.5 px-2">
                  {CANVAS_COLORS.map((c) => (
                    <button
                      key={c || "default"}
                      title={c || t("Theme default")}
                      onClick={() => setCanvasPref({ color: c })}
                      className={`grid h-7 w-7 place-items-center rounded-full border border-line-strong ${cv.color === c ? "ring-2 ring-accent ring-offset-1 ring-offset-panel" : ""}`}
                      style={{ background: c || "linear-gradient(135deg, var(--bg) 50%, var(--panel-3) 50%)" }}
                    >
                      {!c && <Icon name="auto_awesome" size={13} className="text-muted" />}
                    </button>
                  ))}
                  <label className="relative grid h-7 w-7 cursor-pointer place-items-center overflow-hidden rounded-full border border-line-strong" title={t("Custom color")}>
                    <Icon name="colorize" size={14} className="text-muted" />
                    <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={cv.color || "#ffffff"} onChange={(e) => setCanvasPref({ color: e.target.value })} />
                  </label>
                </div>
                <label className="mt-2 flex items-center gap-2 px-2 text-[12.5px]">
                  <input type="checkbox" checked={cv.dots} onChange={(e) => setCanvasPref({ dots: e.target.checked })} /> {t("Dot grid")}
                </label>
              </>
            )}
            <div className="px-2 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Language")}</div>
            {LANGS.map((l) => (
              <button
                key={l.code}
                onClick={() => l.code !== lang && setLang(l.code)}
                className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-[13.5px] hover:bg-panel-3"
              >
                <span className="grid h-5 w-7 place-items-center rounded bg-panel-3 text-[10px] font-semibold text-muted">{l.code.toUpperCase()}</span>
                <span className="flex-1">{l.name}</span>
                {l.code === lang && <Icon name="check" size={17} className="text-accent" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
