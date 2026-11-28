"use client";

// Telefon: Sketchware "Event" ekrani kabi — chapda bo'limlar ustuni, o'ngda
// hodisalar ro'yxati. Hodisa bosilsa bloklar muharriri to'liq ekranda ochiladi.
import { useState } from "react";

import { specOf, symbolName } from "@/lib/catalog";
import { SCREEN_FAB, SCREEN_INIT, allVars, removeVariable, walk, walkBlocks } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";

import { Icon, IconButton } from "../ui";
import AddVarModal from "./AddVarModal";
import { BlockMakerModal } from "./BlockMaker";

import { t } from "@/lib/i18n";
type Section = "screen" | "widgets" | "vars" | "blocks";

const SECTIONS: [Section, string, string][] = [
  ["screen", "smartphone", t("Screen")],
  ["widgets", "widgets", t("Widgets")],
  ["vars", "data_object", t("Variable")],
  ["blocks", "construction", t("My blocks")],
];

const TYPE_LABEL: Record<string, string> = { number: t("Number"), text: t("Text"), bool: t("Yes/No"), list: t("List") };

function blockCount(list: unknown[] | undefined): number {
  return (list ?? []).reduce<number>((a, b) => a + [...walkBlocks(b as never)].length, 0);
}

function EventRow({ icon, title, sub, count, onClick }: { icon: string; title: string; sub?: string; count: number; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition active:bg-panel-3">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${count ? "bg-amber-50 text-amber-500" : "bg-panel-3 text-muted"}`}>
        <Icon name={icon} size={19} fill={count > 0} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium">{title}</span>
        {sub && <span className="block truncate text-[12px] text-muted">{sub}</span>}
      </span>
      {count > 0 && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">{count}</span>}
      <Icon name="chevron_right" size={20} className="text-faint" />
    </button>
  );
}

export default function EventList({ onOpen }: { onOpen: (key: string) => void }) {
  const screen = useScreen();
  const project = useEditor((s) => s.project)!;
  const mutate = useEditor((s) => s.mutate);
  const [section, setSection] = useState<Section>("widgets");
  const [query, setQuery] = useState("");
  const [addVar, setAddVar] = useState(false);
  const [maker, setMaker] = useState(false);

  const widgets = [...walk(screen.root)].filter((n) => n.id !== screen.root.id && specOf(n.type).events.length > 0);
  const q = query.trim().toLowerCase();
  const active = (id: string) => specOf([...walk(screen.root)].find((n) => n.id === id)!.type).events.some((e) => blockCount(screen.events[`${id}:${e.key}`]) > 0);
  // Bloklari bor widgetlar birinchi (Sketchware dagi kabi faol hodisalar tepada).
  const shown = (q ? widgets.filter((n) => `${n.name} ${specOf(n.type).label}`.toLowerCase().includes(q)) : widgets)
    .map((n, i) => ({ n, i, a: active(n.id) }))
    .sort((x, y) => Number(y.a) - Number(x.a) || x.i - y.i)
    .map((x) => x.n);
  const customs = project.customBlocks ?? [];

  const removeVar = (name: string, global: boolean) => mutate((p, s) => removeVariable(p, s, name, global));

  const fab =
    section === "vars" ? { icon: "add", label: t("Variable"), onClick: () => setAddVar(true) } : section === "blocks" ? { icon: "add", label: t("Create block"), onClick: () => setMaker(true) } : null;

  return (
    <div className="relative flex h-full min-h-0">
      {/* Bo'limlar ustuni */}
      <nav className="flex w-[76px] shrink-0 flex-col gap-1 border-r border-line bg-panel py-2">
        {SECTIONS.map(([k, icon, label]) => {
          const active = section === k;
          return (
            <button
              key={k}
              onClick={() => setSection(k)}
              className={`relative mx-1.5 flex flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-center text-[10.5px] font-medium leading-tight transition ${
                active ? "bg-accent-soft text-accent" : "text-muted active:bg-panel-3"
              }`}
            >
              {active && <span className="absolute -left-1.5 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-accent" />}
              <Icon name={icon} size={22} fill={active} />
              <span className="break-words">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Ro'yxat */}
      <div className="min-w-0 flex-1 overflow-y-auto overscroll-contain bg-bg px-3 pb-24 pt-3">
        {section === "screen" && (
          <>
            <SectionHead title={t("Screen events")} sub={`${screen.name} · ${screen.title}`} />
            <div className="overflow-hidden rounded-2xl border border-line bg-panel">
              <EventRow icon="rocket_launch" title={t("On screen open")} sub={t("initState — startup actions")} count={blockCount(screen.events[SCREEN_INIT])} onClick={() => onOpen(SCREEN_INIT)} />
              {screen.fabIcon && (
                <div className="border-t border-line">
                  <EventRow icon="add_circle" title={t("On FAB tap")} sub={t("Floating button")} count={blockCount(screen.events[SCREEN_FAB])} onClick={() => onOpen(SCREEN_FAB)} />
                </div>
              )}
            </div>
          </>
        )}

        {section === "widgets" && (
          <>
            <SectionHead title={t("Widget events")} sub={t("{n} widgets with events", { n: widgets.length })} />
            {widgets.length > 5 && (
              <label className="relative mb-3 block">
                <Icon name="search" size={17} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
                <input className="field !h-10 !pl-8" placeholder={t("Search widgets")} value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
            )}
            {widgets.length === 0 ? (
              <Empty icon="touch_app" text={t("No widgets with events. Add a button, text or another widget in Design.")} />
            ) : (
              <div className="space-y-2.5">
                {shown.map((n) => {
                  const spec = specOf(n.type);
                  return (
                    <div key={n.id} className="overflow-hidden rounded-2xl border border-line bg-panel">
                      <div className="flex items-center gap-2 border-b border-line px-3.5 py-2">
                        <Icon name={symbolName(spec.icon)} size={16} className="text-muted" />
                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold">{n.name}</span>
                        <span className="truncate text-[11px] text-muted">{spec.label}</span>
                      </div>
                      <div className="divide-y divide-line">
                        {spec.events.map((e) => {
                          const k = `${n.id}:${e.key}`;
                          return <EventRow key={k} icon="bolt" title={e.label} count={blockCount(screen.events[k])} onClick={() => onOpen(k)} />;
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {section === "vars" && (
          <>
            <SectionHead title={t("Variables")} sub={t("Screen and global (all screens); show in text with {name}")} />
            {allVars(project, screen).length === 0 ? (
              <Empty icon="data_object" text={t("No variables yet. Add one with the + button below.")} />
            ) : (
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
                {allVars(project, screen).map((v) => (
                  <div key={v.name} className="flex items-center gap-3 px-3.5 py-3">
                    <span className="rounded-md bg-[#EE7D16] px-1.5 py-0.5 text-[10.5px] font-semibold text-white">{TYPE_LABEL[v.type] ?? v.type}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[13.5px] font-medium">
                        {v.name}
                        {v.global && <span className="ml-1.5 rounded bg-accent-soft px-1 py-px font-sans text-[10.5px] text-accent-ink">global</span>}
                      </span>
                      <span className="block truncate text-[12px] text-muted">= {v.initial || "—"}</span>
                    </span>
                    <IconButton icon="delete" title={t("Delete")} onClick={() => removeVar(v.name, !!v.global)} size={34} className="hover:!text-danger" />
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {section === "blocks" && (
          <>
            <SectionHead title={t("My blocks")} sub={t("Your own blocks made with Block Maker (Dart template)")} />
            {customs.length === 0 ? (
              <Empty icon="construction" text={t("No blocks yet. Open Block Maker with the + button.")} />
            ) : (
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
                {customs.map((d) => (
                  <button key={d.type} onClick={() => setMaker(true)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left active:bg-panel-3">
                    <span className="h-7 w-7 shrink-0 rounded-lg" style={{ background: d.color }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium">{d.label}</span>
                      <span className="block truncate text-[12px] text-muted">
                        {d.shape === "statement" ? t("Statement") : d.shape === "boolean" ? t("Condition") : t("Value")}
                      </span>
                    </span>
                    <Icon name="chevron_right" size={20} className="text-faint" />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {fab && (
        <button
          onClick={fab.onClick}
          aria-label={fab.label}
          className="absolute bottom-5 right-5 grid h-14 w-14 place-items-center rounded-full bg-accent text-white shadow-[0_8px_24px_rgb(110_86_248/0.45)] active:scale-95"
        >
          <Icon name={fab.icon} size={28} />
        </button>
      )}
      {addVar && <AddVarModal onClose={() => setAddVar(false)} />}
      {maker && <BlockMakerModal onClose={() => setMaker(false)} />}
    </div>
  );
}

function SectionHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-3 px-0.5">
      <div className="text-[15px] font-semibold tracking-tight">{title}</div>
      <div className="truncate text-[12px] text-muted">{sub}</div>
    </div>
  );
}

function Empty({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-line-strong px-6 py-12 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-panel-3 text-muted">
        <Icon name={icon} size={22} />
      </span>
      <p className="mt-3 text-[13px] leading-relaxed text-muted">{text}</p>
    </div>
  );
}
