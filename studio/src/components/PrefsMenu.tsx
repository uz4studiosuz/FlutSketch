"use client";

import { useState } from "react";

import { LANGS, lang, setLang, t } from "@/lib/i18n";
import { setThemePref, useDark, useThemePref, type ThemePref } from "@/lib/theme";

import { Icon } from "./ui";

const THEMES: [ThemePref, string, string][] = [
  ["light", "light_mode", "Light"],
  ["dark", "dark_mode", "Dark"],
  ["system", "contrast", "System"],
];

/** Theme (and optionally language on the dashboard). `placement` picks where the popover opens. */
export default function PrefsMenu({
  placement = "bottom-end",
  size = 36,
  themeOnly = false,
}: {
  placement?: "bottom-end" | "right-end";
  size?: number;
  /** Editor sidebar: show only Light / Dark / System theme (language lives in Settings, canvas in Screen properties). */
  themeOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const dark = useDark();
  const pref = useThemePref();
  const pos = placement === "right-end" ? "left-full bottom-0 ml-2" : "right-0 top-full mt-2";

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        title={themeOnly ? t("Theme") : t("Appearance & language")}
        style={{ width: size, height: size }}
        className={`grid place-items-center rounded-md transition ${open ? "bg-panel-3 text-text" : "text-muted hover:bg-panel-3 hover:text-text"}`}
      >
        <Icon name={dark ? "dark_mode" : "light_mode"} size={19} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
          <div className={`absolute z-[61] w-56 rounded-xl border border-line bg-panel p-2 shadow-pop ${pos}`}>
            <div className="px-2 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Theme")}</div>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-panel-3 p-1">
              {THEMES.map(([k, icon, label]) => (
                <button
                  key={k}
                  onClick={() => {
                    setThemePref(k);
                    if (themeOnly) setOpen(false);
                  }}
                  className={`flex flex-col items-center gap-0.5 rounded-md py-1.5 text-[11.5px] font-medium transition ${
                    pref === k ? "bg-panel text-text shadow-card" : "text-muted hover:text-text"
                  }`}
                >
                  <Icon name={icon} size={17} />
                  {t(label)}
                </button>
              ))}
            </div>
            {!themeOnly && (
              <>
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
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
