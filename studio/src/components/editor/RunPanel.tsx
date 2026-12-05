"use client";

import { useState } from "react";

import { blockSpecOf } from "@/lib/catalog";
import { useDebug } from "@/lib/debug";
import { exprText, titleOf } from "@/lib/flow";
import { t } from "@/lib/i18n";
import { type Block, type Project } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Icon, Toggle } from "../ui";
import ConsolePanel from "./ConsolePanel";

type Tab = "console" | "vars" | "debug";

function findBlock(p: Project, id: string): { block: Block; screen: string; event: string } | null {
  const visit = (list: Block[]): Block | null => {
    for (const b of list) {
      if (b.id === id) return b;
      for (const c of Object.values(b.inputs)) {
        const r = visit([c]);
        if (r) return r;
      }
      for (const st of Object.values(b.stacks)) {
        const r = visit(st);
        if (r) return r;
      }
    }
    return null;
  };
  for (const s of p.screens)
    for (const [k, list] of Object.entries(s.events)) {
      const b = visit(list);
      if (b) return { block: b, screen: s.id, event: k };
    }
  return null;
}

/** Run mode side panel: console, live variables and the block debugger. */
export default function RunPanel({ compact = false }: { compact?: boolean }) {
  const [tab, setTab] = useState<Tab>("console");
  const errors = useEditor((s) => s.console.filter((l) => l.error).length);
  const paused = useDebug((s) => s.paused);
  const tabs: [Tab, string, string, number?][] = [
    ["console", "terminal", t("Console"), errors || undefined],
    ["vars", "data_object", t("Variables")],
    ["debug", "bug_report", t("Debugger")],
  ];
  const current = paused ? "debug" : tab;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={`flex shrink-0 items-center gap-0.5 border-b border-line px-2 ${compact ? "h-9" : "h-10"}`}>
        {tabs.map(([k, icon, label, n]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium ${current === k ? "bg-panel-3 text-text" : "text-muted hover:text-text"}`}
          >
            <Icon name={icon} size={15} />
            {label}
            {n !== undefined && <span className="rounded-full bg-danger px-1.5 text-[10px] text-white">{n}</span>}
          </button>
        ))}
        {paused && <span className="ml-auto flex items-center gap-1 text-[11.5px] font-medium text-amber-500"><Icon name="pause_circle" size={15} fill /> {t("Paused")}</span>}
      </div>
      <div className="min-h-0 flex-1">
        {current === "console" && <ConsolePanel className="h-full" headless />}
        {current === "vars" && <VarsView />}
        {current === "debug" && <DebugView />}
      </div>
    </div>
  );
}

function VarsView() {
  const vars = useDebug((s) => s.vars);
  const project = useEditor((s) => s.project)!;
  const globals = new Set((project.globals ?? []).map((g) => g.name));
  const entries = Object.entries(vars);
  if (!entries.length) return <p className="p-4 text-[12.5px] text-muted">{t("Run the app to watch its variables live.")}</p>;
  return (
    <div className="h-full overflow-auto p-2 font-mono text-[12px]">
      {entries.map(([k, v]) => (
        <div key={k} className="flex gap-2 rounded-md px-2 py-1 hover:bg-panel-2">
          <span className="shrink-0 text-accent-ink">
            {globals.has(k) ? "🌐 " : ""}
            {k}
          </span>
          <span className="text-faint">=</span>
          <span className="min-w-0 flex-1 break-all text-text">{typeof v === "string" ? JSON.stringify(v) : String(v)}</span>
        </div>
      ))}
    </div>
  );
}

function DebugView() {
  const d = useDebug();
  const project = useEditor((s) => s.project)!;
  const hit = d.paused ? findBlock(project, d.paused) : null;
  const screen = hit ? project.screens.find((s) => s.id === hit.screen) : null;
  const spec = hit ? blockSpecOf(hit.block.type) : null;
  return (
    <div className="h-full space-y-3 overflow-auto p-3 text-[12.5px]">
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-medium">{t("Debug mode")}</span>
          <span className="block text-[11.5px] text-muted">{t("Highlights each block as it runs")}</span>
        </span>
        <Toggle value={d.enabled} onChange={d.setEnabled} />
      </label>
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block font-medium">{t("Step by step")}</span>
          <span className="block text-[11.5px] text-muted">{t("Pause before every block")}</span>
        </span>
        <Toggle value={d.step} onChange={d.setStep} />
      </label>

      {hit && screen && spec ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-300">{t("Paused at")}</div>
          <div className="mt-1 font-semibold">{titleOf(spec)}</div>
          <div className="mt-0.5 truncate font-mono text-[11.5px] text-muted">{exprText(hit.block, screen, project)}</div>
          <div className="mt-2.5 flex gap-1.5">
            <button onClick={() => d.resume("step")} className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-accent text-[12px] font-medium text-accent-fg">
              <Icon name="redo" size={16} /> {t("Step")}
            </button>
            <button onClick={() => d.resume("continue")} className="flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-line-strong text-[12px] font-medium">
              <Icon name="play_arrow" size={16} /> {t("Continue")}
            </button>
          </div>
        </div>
      ) : (
        <p className="rounded-lg bg-panel-2 p-2.5 text-[12px] text-muted">
          {t("Add breakpoints from a block's right-click menu or the dot on an Action Flow card, then run the app.")}
        </p>
      )}

      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">
            {t("Breakpoints")} ({d.breakpoints.length})
          </span>
          {d.breakpoints.length > 0 && (
            <button onClick={d.clearBreakpoints} className="text-[11.5px] text-muted hover:text-text">
              {t("Clear")}
            </button>
          )}
        </div>
        {d.breakpoints.map((id) => {
          const h = findBlock(project, id);
          const sp = h ? blockSpecOf(h.block.type) : null;
          return (
            <div key={id} className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-panel-2">
              <span className="h-2.5 w-2.5 rounded-full bg-danger" />
              <span className="min-w-0 flex-1 truncate">{sp ? titleOf(sp) : id}</span>
              <button onClick={() => d.toggleBreakpoint(id)} className="text-faint hover:text-text">
                <Icon name="close" size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
