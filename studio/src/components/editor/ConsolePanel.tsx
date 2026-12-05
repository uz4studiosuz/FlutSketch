"use client";

import { useEffect, useRef } from "react";

import { useEditor } from "@/lib/store";

import { Icon } from "../ui";

import { locale, t } from "@/lib/i18n";

/** Sends the error with context to SketchAgent (Editor listens for `fs:agent`). */
function fixWithAi(error: string) {
  const st = useEditor.getState();
  const screen = st.project?.screens.find((s) => s.id === st.screenId);
  window.dispatchEvent(
    new CustomEvent("fs:agent", {
      detail: t("The live preview shows this error on screen \"{screen}\":\n{error}\nFind the cause in the blocks (get_project) and fix it.", {
        screen: screen?.name ?? "",
        error,
      }),
    }),
  );
}

export default function ConsolePanel({ className = "", onHide, headless = false }: { className?: string; onHide?: () => void; headless?: boolean }) {
  const lines = useEditor((s) => s.console);
  const clear = useEditor((s) => s.clearConsole);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Yangi brauzerlarda scrollIntoView Promise qaytaradi — effect dan qaytarmaymiz.
    end.current?.scrollIntoView({ block: "end" });
  }, [lines]);

  return (
    <div className={`flex flex-col bg-panel ${className}`}>
      <div className={`flex shrink-0 items-center gap-2 px-4 text-[12px] font-medium text-muted ${headless ? "h-7 justify-end" : "h-9"}`}>
        {!headless && <Icon name="terminal" size={16} />}
        {!headless && <span className="flex-1">{t("Console")}</span>}
        {lines.length > 0 && (
          <button onClick={clear} className="rounded-md px-1.5 py-0.5 hover:bg-panel-3 hover:text-text">
            {t("Clear")}
          </button>
        )}
        {onHide && (
          <button onClick={onHide} title={t("Hide")} className="grid h-6 w-6 place-items-center rounded-md hover:bg-panel-3 hover:text-text">
            <Icon name="close" size={16} />
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-4 pb-2 font-mono text-[12px] leading-[1.7]">
        {lines.length === 0 ? (
          <div className="text-faint">{t("Output of the \"print\" block and errors appear here")}</div>
        ) : (
          lines.map((l, i) => (
            <div key={i} className={`group flex gap-3 ${l.error ? "text-danger" : "text-text"}`}>
              <span className="shrink-0 text-faint">{new Date(l.time).toLocaleTimeString(locale)}</span>
              <span className="min-w-0 flex-1 break-all">{l.text}</span>
              {l.error && (
                <button
                  onClick={() => fixWithAi(l.text)}
                  className="h-fit shrink-0 rounded-md bg-accent px-1.5 py-0.5 font-sans text-[11px] font-medium text-accent-fg opacity-80 hover:opacity-100"
                  title={t("Ask SketchAgent to find and fix this error")}
                >
                  ✦ {t("Fix with AI")}
                </button>
              )}
            </div>
          ))
        )}
        <div ref={end} />
      </div>
    </div>
  );
}
