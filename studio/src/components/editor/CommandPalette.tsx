"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { catalog } from "@/lib/catalog";
import { DEVICES } from "@/lib/devices";
import { t } from "@/lib/i18n";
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
}

/** VS Code-style command palette (Ctrl+K / Ctrl+Shift+P / F1). */
export default function CommandPalette({ open, onClose, extra }: { open: boolean; onClose: () => void; extra: Command[] }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const project = useEditor((s) => s.project);

  const commands = useMemo<Command[]>(() => {
    if (!project) return [];
    const st = useEditor.getState;
    const out: Command[] = [...extra];
    for (const s of project.screens)
      out.push({ id: `screen:${s.id}`, label: `${s.title || s.name}`, hint: s.name, group: t("Screens"), icon: "smartphone", run: () => (st().openScreen(s.id), st().setTab("design")) });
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
  const shown = commands.filter((c) => words.every((w) => `${c.label} ${c.hint ?? ""} ${c.group}`.toLowerCase().includes(w))).slice(0, 80);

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
          <Icon name="terminal" size={18} className="text-faint" />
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
            placeholder={t("Type a command, screen or widget…")}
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
              {c.hint && <span className={`truncate font-mono text-[11px] ${k === i ? "text-white/70" : "text-faint"}`}>{c.hint}</span>}
              <span className={`text-[11px] ${k === i ? "text-white/70" : "text-faint"}`}>{c.group}</span>
            </button>
          ))}
          {shown.length === 0 && <p className="p-6 text-center text-[13px] text-muted">{t("Nothing found.")}</p>}
        </div>
      </div>
    </div>
  );
}
