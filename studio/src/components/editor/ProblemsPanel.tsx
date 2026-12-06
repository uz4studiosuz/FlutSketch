"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";

import { checkProject, type Issue } from "@/lib/agent/check";
import { t } from "@/lib/i18n";
import { walk } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Icon } from "../ui";

/** What the project's static check found (lists nothing fills, unknown variables, empty screens …). */
export function useProblems(): Issue[] {
  const project = useEditor((s) => s.project)!;
  const deferred = useDeferredValue(project);
  return useMemo(() => {
    try {
      return checkProject(deferred);
    } catch {
      return [];
    }
  }, [deferred]);
}

/** Status bar button with the problem count; opens the list above it. Click a row to go to the widget. */
export function ProblemsButton() {
  const issues = useProblems();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const errors = issues.filter((i) => i.level === "error").length;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const go = (i: Issue) => {
    const st = useEditor.getState();
    const p = st.project!;
    const screen = p.screens.find((s) => s.name === i.screen);
    if (!screen) return;
    st.setTab("design");
    if (st.screenId !== screen.id) st.openScreen(screen.id);
    const node = [...walk(screen.root)].find((n) => n.name === i.where);
    if (node && node !== screen.root) st.select(node.id);
    setOpen(false);
  };

  return (
    <span ref={box} className="relative shrink-0">
      <button
        onClick={() => setOpen(!open)}
        title={t("Problems")}
        className={`flex items-center gap-1 rounded px-1 hover:bg-panel-3 hover:text-text ${errors ? "text-danger" : issues.length ? "text-amber-500" : ""}`}
      >
        <Icon name={issues.length ? "warning" : "check_circle"} size={14} fill={issues.length > 0} />
        {issues.length ? t("{n} problems", { n: issues.length }) : t("No problems")}
      </button>
      {open && (
        <div className="absolute bottom-7 left-0 z-40 max-h-[50vh] w-[420px] overflow-auto rounded-xl border border-line bg-panel p-1.5 text-[12.5px] text-text shadow-pop">
          {issues.length === 0 ? (
            <p className="p-4 text-center text-muted">{t("Nothing to fix — the project looks good.")}</p>
          ) : (
            issues.map((i, k) => (
              <button key={k} onClick={() => go(i)} className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-panel-3">
                <Icon name={i.level === "error" ? "error" : "warning"} size={16} fill className={`mt-0.5 shrink-0 ${i.level === "error" ? "text-danger" : "text-amber-500"}`} />
                <span className="min-w-0">
                  <span className="block leading-snug">{i.text}</span>
                  <span className="mt-0.5 block font-mono text-[11px] text-faint">
                    {i.screen}
                    {i.where && i.where !== "screen" ? ` › ${i.where}` : ""}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </span>
  );
}
