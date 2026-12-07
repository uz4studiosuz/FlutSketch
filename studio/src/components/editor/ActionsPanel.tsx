"use client";

import { useState } from "react";

import { entryOf, triggerLabel, type ActionEntry } from "@/lib/actionCatalog";
import { blockSpecOf } from "@/lib/catalog";
import { cloneBlock } from "@/lib/flow";
import { t } from "@/lib/i18n";
import type { Block, WidgetNode } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";

import ActionFlow, { BlockFields, blockFor, readClip, writeClip } from "../logic/ActionFlow";
import ActionPicker from "../logic/ActionPicker";
import { Icon, IconButton } from "../ui";
import EventInline from "./EventInline";

type Trigger = { key: string; label: string };

/**
 * FlutterFlow-style actions of a widget: pick a trigger (On Tap…), then a list of actions,
 * each chosen from categories. The same blocks as the Logic tab and the Action Flow Editor.
 */
export default function ActionsPanel({ owner, events }: { owner: WidgetNode; events: Trigger[] }) {
  const screen = useScreen();
  const [trigger, setTrigger] = useState(() => events.find((e) => screen.events[`${owner.id}:${e.key}`]?.length)?.key ?? events[0]?.key);
  const [open, setOpen] = useState<number | null>(null);
  const [flow, setFlow] = useState(false);
  const [code, setCode] = useState(false);
  const [adding, setAdding] = useState(false);
  const current = events.find((e) => e.key === trigger) ?? events[0];
  if (!current) return null;
  const key = `${owner.id}:${current.key}`;
  const list = screen.events[key] ?? [];
  const total = events.reduce((n, e) => n + (screen.events[`${owner.id}:${e.key}`]?.length ?? 0), 0);

  const edit = (fn: (l: Block[]) => void) =>
    useEditor.getState().mutate((p, s) => {
      s.events[key] ??= [];
      fn(s.events[key]);
      if (s.events[key].length === 0) delete s.events[key];
      if (p.blockly) delete p.blockly[`${s.id}|${key}`];
    }, "actions-panel");


  return (
    <div className="space-y-3 p-4">
      <button
        onClick={() => setFlow(true)}
        className="flex w-full items-center gap-3 rounded-xl border border-line bg-panel-2 px-3.5 py-3 text-left transition hover:border-line-strong"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-semibold">{t("Open Action Flow Editor")}</span>
          <span className="block text-[12px] text-muted">{total ? t("{n} actions configured", { n: total }) : t("No actions yet")}</span>
        </span>
        <Icon name="open_in_full" size={18} className="text-muted" />
      </button>

      <div className="pt-1 text-[13px] font-semibold">{t("Define action")}</div>
      <label className="block">
        <span className="sr-only">{t("Trigger")}</span>
        <select className="field" aria-label={t("Trigger")} value={current.key} onChange={(e) => (setTrigger(e.target.value), setOpen(null))}>
          {events.map((e) => {
            const n = screen.events[`${owner.id}:${e.key}`]?.length ?? 0;
            return (
              <option key={e.key} value={e.key}>
                {triggerLabel(e.key, e.label)}
                {n ? ` · ${n}` : ""}
              </option>
            );
          })}
        </select>
      </label>

      {list.map((b, i) => (
        <ActionRow
          key={b.id}
          b={b}
          n={i + 1}
          open={open === i}
          onToggle={() => setOpen(open === i ? null : i)}
          onReplace={(entry) => edit((l) => void (l[i] = blockFor(entry, screen.id)))}
          onChange={(fn) => edit((l) => fn(l[i]))}
          onMove={(d) =>
            edit((l) => {
              const j = i + d;
              if (j < 0 || j >= l.length) return;
              [l[i], l[j]] = [l[j], l[i]];
            })
          }
          onDuplicate={() => edit((l) => l.splice(i + 1, 0, cloneBlock(l[i])))}
          onCopy={() => writeClip([b])}
          onDelete={() => (setOpen(null), edit((l) => l.splice(i, 1)))}
          onOpenFlow={() => setFlow(true)}
        />
      ))}

      {adding && (
        <div className="relative rounded-xl border border-accent/50 bg-panel">
          <div className="flex items-center px-3 pt-2.5 text-[12.5px] font-semibold">
            <span className="flex-1">{t("Action {n}", { n: list.length + 1 })}</span>
            <IconButton icon="close" title={t("Cancel")} size={26} onClick={() => setAdding(false)} />
          </div>
          <div className="flex max-h-[420px] flex-col">
            <ActionPicker
              onPick={(e) => {
                setAdding(false);
                edit((l) => l.push(blockFor(e, screen.id)));
                setOpen(list.length);
              }}
            />
          </div>
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => setAdding(true)}
          className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-strong text-[12.5px] font-medium text-muted hover:border-accent hover:text-text"
        >
          <Icon name="add" size={17} />
          {list.length ? t("Add another action") : t("Add action")}
        </button>
        {readClip().length > 0 && (
          <IconButton icon="content_paste" title={t("Paste Action(s)")} onClick={() => edit((l) => l.push(...readClip().map(cloneBlock)))} />
        )}
      </div>

      <button onClick={() => setCode(!code)} className="flex items-center gap-1 text-[12px] text-muted hover:text-text">
        <Icon name={code ? "expand_less" : "code"} size={16} />
        {t("Edit as code (FlutScript)")}
      </button>
      {code && <EventInline label={triggerLabel(current.key, current.label)} eventKey={key} widget={owner.name} event={current.key} />}

      {flow && <ActionFlowModal owner={owner} events={events} initial={current.key} onClose={() => setFlow(false)} />}
    </div>
  );
}

function ActionRow({
  b,
  n,
  open,
  onToggle,
  onReplace,
  onChange,
  onMove,
  onDuplicate,
  onCopy,
  onDelete,
  onOpenFlow,
}: {
  b: Block;
  n: number;
  open: boolean;
  onToggle: () => void;
  onReplace: (e: ActionEntry) => void;
  onChange: (fn: (b: Block) => void) => void;
  onMove: (d: -1 | 1) => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onDelete: () => void;
  onOpenFlow: () => void;
}) {
  const spec = blockSpecOf(b.type);
  const entry = spec ? entryOf(b) : null;
  const [picking, setPicking] = useState(!spec);
  const [menu, setMenu] = useState(false);
  const inner = Object.values(b.stacks).reduce((s, l) => s + l.length, 0);

  return (
    <div className="rounded-xl border border-line bg-panel">
      <div className="flex items-center gap-1 px-3 pt-2.5">
        <button onClick={onToggle} className="flex-1 text-left text-[12.5px] font-semibold">
          {t("Action {n}", { n })}
        </button>
        <span className="relative">
          <IconButton icon="more_vert" title={t("More")} size={26} onClick={() => setMenu(!menu)} />
          {menu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
              <div className="absolute right-0 top-7 z-40 w-44 rounded-lg border border-line bg-panel p-1 shadow-pop">
                {(
                  [
                    ["arrow_upward", t("Move up"), () => onMove(-1)],
                    ["arrow_downward", t("Move down"), () => onMove(1)],
                    ["library_add", t("Duplicate"), onDuplicate],
                    ["content_copy", t("Copy"), onCopy],
                    ["delete", t("Delete"), onDelete],
                  ] as [string, string, () => void][]
                ).map(([icon, label, fn]) => (
                  <button
                    key={icon}
                    onClick={() => (setMenu(false), fn())}
                    className={`flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px] hover:bg-panel-3 ${icon === "delete" ? "text-danger" : ""}`}
                  >
                    <Icon name={icon} size={16} />
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </span>
      </div>
      <div className="relative px-3 pb-2.5 pt-1.5">
        <button
          onClick={() => setPicking(!picking)}
          className="flex h-9 w-full items-center gap-2 rounded-lg border border-line-strong bg-panel-2 px-2.5 text-left text-[13px]"
        >
          {entry ? <Icon name={entry.icon} size={17} className="text-muted" /> : null}
          <span className={`min-w-0 flex-1 truncate ${spec ? "font-medium" : "text-muted"}`}>{entry?.label ?? (spec ? b.type : t("Not defined"))}</span>
          <Icon name="expand_more" size={18} className="text-faint" />
        </button>
        {picking && (
          <>
            {spec && <div className="fixed inset-0 z-30" onClick={() => setPicking(false)} />}
            <div className="absolute inset-x-3 top-11 z-40 flex max-h-[420px] flex-col overflow-hidden rounded-xl border border-line bg-panel shadow-pop">
              <ActionPicker
                onPick={(e) => {
                  setPicking(false);
                  onReplace(e);
                  if (!open) onToggle();
                }}
              />
            </div>
          </>
        )}
      </div>
      {spec && open && (
        <div className="border-t border-line p-3">
          <BlockFields b={b} onChange={onChange} onOpenBlocks={onOpenFlow} />
          {spec.shape === "cblock" && (
            <button onClick={onOpenFlow} className="mt-3 flex w-full items-center gap-2 rounded-lg bg-accent-soft px-3 py-2 text-left text-[12px] text-accent-ink">
              <Icon name="account_tree" size={16} />
              <span className="flex-1">{inner ? t("{n} steps inside — edit them in the flow editor", { n: inner }) : t("Add the steps inside in the flow editor")}</span>
              <Icon name="arrow_forward" size={16} />
            </button>
          )}
        </div>
      )}
      {spec && !open && (
        <button onClick={onToggle} className="block w-full px-3 pb-2.5 text-left text-[11.5px] text-faint hover:text-muted">
          {spec.shape === "cblock" && inner ? t("{n} steps inside", { n: inner }) : t("Settings")} ›
        </button>
      )}
    </div>
  );
}

/** Full-screen Action Flow Editor for one widget: its triggers on the left, the flow in the middle. */
export function ActionFlowModal({ owner, events, initial, onClose }: { owner: WidgetNode; events: Trigger[]; initial: string; onClose: () => void }) {
  const screen = useScreen();
  const [cur, setCur] = useState(initial);
  const [q, setQ] = useState("");
  const shown = events.filter((e) => !q || triggerLabel(e.key, e.label).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/40 p-3 backdrop-blur-[2px] md:p-8" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-label={t("Action Flow Editor")}
        className="flex h-full w-full max-w-[1280px] flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-pop"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-4">
          <Icon name="account_tree" size={20} className="text-accent" />
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold leading-tight">{t("Action Flow Editor")}</div>
            <div className="truncate text-[12px] text-muted">{owner.name}</div>
          </div>
          <button onClick={onClose} className="h-8 rounded-lg border border-line-strong px-3 text-[13px] font-medium hover:bg-panel-3">
            {t("Close")}
          </button>
        </div>
        <div className="flex min-h-0 flex-1">
          <aside className="hidden w-[250px] shrink-0 flex-col border-r border-line md:flex">
            <div className="p-3">
              <div className="flex h-9 items-center gap-2 rounded-lg border border-line bg-panel-2 px-2.5">
                <Icon name="search" size={16} className="text-faint" />
                <input className="min-w-0 flex-1 bg-transparent text-[13px] outline-none" placeholder={t("Search action triggers…")} value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
            </div>
            <div className="min-h-0 flex-1 space-y-0.5 overflow-auto px-2">
              {shown.map((e) => {
                const n = screen.events[`${owner.id}:${e.key}`]?.length ?? 0;
                return (
                  <button
                    key={e.key}
                    onClick={() => setCur(e.key)}
                    className={`flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] ${cur === e.key ? "bg-panel-3 font-semibold" : "text-muted hover:bg-panel-2 hover:text-text"}`}
                  >
                    <Icon name="bolt" size={16} fill={n > 0} className={n ? "text-amber-500" : "text-faint"} />
                    <span className="flex-1 truncate">{triggerLabel(e.key, e.label)}</span>
                    {n > 0 && <span className="rounded-full bg-accent-soft px-1.5 text-[11px] text-accent">{n}</span>}
                  </button>
                );
              })}
            </div>
          </aside>
          <div className="relative min-w-0 flex-1">
            <select className="field absolute left-3 top-3 z-[85] !w-auto md:hidden" value={cur} onChange={(e) => setCur(e.target.value)}>
              {events.map((e) => (
                <option key={e.key} value={e.key}>
                  {triggerLabel(e.key, e.label)}
                </option>
              ))}
            </select>
            <ActionFlow key={cur} eventKey={`${owner.id}:${cur}`} />
          </div>
        </div>
      </div>
    </div>
  );
}
