"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { catalog, specOf } from "@/lib/catalog";
import { DEVICES } from "@/lib/devices";
import { formatCombo, keysFor } from "@/lib/keymap";
import { t } from "@/lib/i18n";
import { walk } from "@/lib/model";
import { useEditor } from "@/lib/store";
import { setThemePref } from "@/lib/theme";
import * as tree from "@/lib/tree";

import { Icon } from "../ui";

export interface Command {
  id: string;
  label: string;
  group: string;
  icon: string;
  hint?: string;
  run: () => void;
  /** Shown in the Ctrl+P "go to" switcher (screens, elements, variables, data). */
  goto?: boolean;
  /** Keyboard actions: also fires while typing in a field. */
  typing?: boolean;
  /** Keyboard actions: only when this holds (e.g. a widget is selected). */
  when?: () => boolean;
  /** A keyboard-only action, left out of the palette list. */
  hidden?: boolean;
}

/** VS Code-style command palette (Ctrl+K / Ctrl+Shift+P / F1). */
export default function CommandPalette({ open, onClose, extra, goto = false }: { open: boolean; onClose: () => void; extra: Command[]; goto?: boolean }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const project = useEditor((s) => s.project);

  const commands = useMemo<Command[]>(() => {
    if (!project) return [];
    const st = useEditor.getState;
    const out: Command[] = [...extra];
    for (const s of project.screens)
      out.push({ id: `screen:${s.id}`, label: `${s.title || s.name}`, hint: s.name, group: t("Screens"), icon: "smartphone", goto: true, run: () => (st().openScreen(s.id), st().setTab("design")) });
    // Every named widget on every screen: jump straight to it and select it.
    for (const s of project.screens)
      for (const n of walk(s.root)) {
        if (n === s.root || !n.name) continue;
        out.push({
          id: `node:${n.id}`,
          label: n.name,
          hint: `${s.name} · ${specOf(n.type).label}`,
          group: t("Elements"),
          icon: "ads_click",
          goto: true,
          run: () => {
            const e = st();
            e.setTab("design");
            if (e.screenId !== s.id) e.openScreen(s.id);
            e.select(n.id);
          },
        });
      }
    for (const v of project.globals ?? [])
      out.push({ id: `gvar:${v.name}`, label: v.name, hint: `${v.type} · ${t("global")}`, group: t("Variables"), icon: "data_object", goto: true, run: () => st().setTab("logic") });
    for (const s of project.screens)
      for (const v of s.variables)
        out.push({
          id: `var:${s.id}:${v.name}`,
          label: v.name,
          hint: `${v.type} · ${s.name}`,
          group: t("Variables"),
          icon: "data_object",
          goto: true,
          run: () => (st().openScreen(s.id), st().setTab("logic")),
        });
    for (const c of project.collections ?? [])
      out.push({ id: `col:${c.name}`, label: c.name, hint: t("{n} rows", { n: c.items?.length ?? 0 }), group: t("Data"), icon: "table", goto: true, run: () => st().setTab("data") });
    for (const w of catalog.widgets)
      out.push({
        id: `add:${w.type}`,
        label: t("Add {name}", { name: w.label }),
        group: t("Widgets"),
        icon: "add_box",
        run: () => {
          const s = st();
          s.setTab("design");
          let id: string | null = null;
          s.mutate((_, sc) => {
            id = tree.addSmart(sc, s.selectedId, w.type);
          });
          if (id) s.select(id);
        },
      });
    for (const d of DEVICES) out.push({ id: `device:${d.key}`, label: d.label, hint: `${d.w}×${d.h}`, group: t("Devices"), icon: "devices", run: () => st().setDevice(d.key) });
    out.push(
      { id: "theme:light", label: t("Light theme"), group: t("Appearance & language"), icon: "light_mode", run: () => setThemePref("light") },
      { id: "theme:dark", label: t("Dark theme"), group: t("Appearance & language"), icon: "dark_mode", run: () => setThemePref("dark") },
      { id: "theme:system", label: t("System theme"), group: t("Appearance & language"), icon: "contrast", run: () => setThemePref("system") },
    );
    return out;
  }, [project, extra]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = commands.filter((c) => !c.hidden && (!goto || c.goto) && words.every((w) => `${c.label} ${c.hint ?? ""} ${c.group}`.toLowerCase().includes(w))).slice(0, 80);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset when reopened
    setQ("");
    setI(0);
  }, [open]);

  useEffect(() => {
    list.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" });
  }, [i]);

  if (!open) return null;
  const run = (c?: Command) => {
    if (!c) return;
    onClose();
    c.run();
  };

  return (
    <div className="fixed inset-0 z-[90] flex justify-center bg-black/25 pt-[12vh] backdrop-blur-[1px]" onMouseDown={onClose}>
      <div className="flex h-fit max-h-[60vh] w-full max-w-[620px] flex-col overflow-hidden rounded-xl border border-line bg-panel shadow-pop" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line px-3.5">
          <Icon name={goto ? "search" : "terminal"} size={18} className="text-faint" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setI(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setI((x) => Math.min(shown.length - 1, x + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setI((x) => Math.max(0, x - 1));
              }
              else if (e.key === "Enter") run(shown[i]);
              else if (e.key === "Escape") onClose();
            }}
            placeholder={goto ? t("Go to a screen, element, variable or table…") : t("Type a command, screen or widget…")}
            className="h-12 flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint"
          />
          <kbd className="rounded border border-line px-1.5 text-[10px] text-faint">Esc</kbd>
        </div>
        <div ref={list} className="min-h-0 overflow-auto p-1.5">
          {shown.map((c, k) => (
            <button
              key={c.id}
              data-i={k}
              onMouseEnter={() => setI(k)}
              onClick={() => run(c)}
              className={`flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-left text-[13px] ${k === i ? "bg-panel-3 text-text" : "text-muted"}`}
            >
              <Icon name={c.icon} size={17} className={k === i ? "" : "text-muted"} />
              <span className="min-w-0 flex-1 truncate">{c.label}</span>
              {c.hint && <span className="truncate font-mono text-[11px] text-faint">{c.hint}</span>}
              {keysFor(c.id)[0] && <kbd className="rounded border border-line bg-panel px-1.5 font-mono text-[10.5px] text-muted">{formatCombo(keysFor(c.id)[0])}</kbd>}
              <span className="w-24 shrink-0 truncate text-right text-[11px] text-faint">{c.group}</span>
            </button>
          ))}
          {shown.length === 0 && <p className="p-6 text-center text-[13px] text-muted">{t("Nothing found.")}</p>}
        </div>
      </div>
    </div>
  );
}
