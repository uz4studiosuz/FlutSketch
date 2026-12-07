"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";

import { entryOf, type ActionEntry } from "@/lib/actionCatalog";
import { blockSpecOf, categoryOf, type BlockPart } from "@/lib/catalog";
import {
  branchesOf,
  cloneBlock,
  exprText,
  fieldText,
  inputText,
  listAt,
  newBlock,
  titleOf,
  widgetsFor,
  type FlowPath,
} from "@/lib/flow";
import { t } from "@/lib/i18n";
import { allVars, type Block } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";

import { Button, Icon, IconButton } from "../ui";
import ActionPicker from "./ActionPicker";

/** Where a card lives: list path + index. */
interface Loc {
  path: FlowPath;
  index: number;
}

const sameLoc = (a: Loc | null, b: Loc) => !!a && a.index === b.index && JSON.stringify(a.path) === JSON.stringify(b.path);

/**
 * Action Flow — FlutterFlow-style cards for the current event.
 * Same data as the block editor: edits here show up in Blocks and vice versa.
 */
/** Copied actions ("Copy" on a card → "Paste" at a + point), kept across events and screens. */
const CLIP = "fs.flow.clip";
export const readClip = (): Block[] => {
  try {
    const v = JSON.parse(localStorage.getItem(CLIP) ?? "[]") as Block[];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
export const writeClip = (b: Block[]) => localStorage.setItem(CLIP, JSON.stringify(b));

/** A new block for a menu entry, with the entry's preset values. */
export function blockFor(entry: ActionEntry, screenId: string): Block {
  const p = useEditor.getState().project!;
  const s = p.screens.find((x) => x.id === screenId)!;
  const b = newBlock(entry.type, s, p);
  Object.assign(b.fields, entry.preset ?? {});
  return b;
}

export default function ActionFlow({ onOpenBlocks, eventKey: fixedKey }: { onOpenBlocks?: () => void; eventKey?: string }) {
  const screen = useScreen();
  const storeKey = useEditor((s) => s.eventKey);
  const eventKey = fixedKey ?? storeKey;
  const stack = useMemo(() => screen.events[eventKey] ?? [], [screen.events, eventKey]);
  const [sel, setSel] = useState<Loc | null>(null);
  const [adding, setAdding] = useState<(Loc & { cat?: string }) | null>(null);
  // Phones: start zoomed out so both branches of an if fit on screen.
  const startZ = typeof window !== "undefined" && window.innerWidth < 600 ? 0.7 : 1;
  const [view, setView] = useState({ x: 0, y: 0, z: startZ });
  const [dragging, setDragging] = useState<Loc | null>(null);
  const viewport = useRef<HTMLDivElement>(null);

  /** Moves a block (and everything inside it) to another place in the flow. */
  const move = (from: Loc, to: Loc) => {
    const same = (a: FlowPath, b: FlowPath) => JSON.stringify(a) === JSON.stringify(b);
    const inside = to.path.length > from.path.length && same(to.path.slice(0, from.path.length), from.path) && to.path[from.path.length][0] === from.index;
    if (inside) return;
    useEditor.getState().mutate((p) => {
      const s = p.screens.find((x) => x.id === screen.id)!;
      const root = s.events[eventKey];
      if (!root) return;
      const [b] = listAt(root, from.path).splice(from.index, 1);
      if (!b) return;
      let index = to.index;
      if (same(from.path, to.path) && index > from.index) index--;
      // Branch paths that pass through the old list shift up by one after the removal.
      const path = to.path.map(([i, n], d) => (d === from.path.length && same(to.path.slice(0, d), from.path) && i > from.index ? [i - 1, n] : [i, n])) as FlowPath;
      listAt(root, path).splice(index, 0, b);
      if (p.blockly) delete p.blockly[`${s.id}|${eventKey}`];
    });
    setSel(null);
  };

  // Ctrl/Cmd + wheel zooms around the cursor; a plain wheel pans.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        const mx = e.clientX - r.left, my = e.clientY - r.top;
        setView((v) => {
          const z = Math.min(2, Math.max(0.25, v.z * (e.deltaY < 0 ? 1.1 : 0.9)));
          return { z, x: mx - ((mx - v.x) * z) / v.z, y: my - ((my - v.y) * z) / v.z };
        });
      } else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const startPan = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-card], button, select, input, textarea")) return;
    const sx = e.clientX, sy = e.clientY, v0 = view;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    el.style.cursor = "grabbing";
    const onMove = (ev: PointerEvent) => setView({ ...v0, x: v0.x + ev.clientX - sx, y: v0.y + ev.clientY - sy });
    const up = () => {
      el.style.cursor = "";
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", up);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", up);
  };

  /** Mutates the event's list at `path` (draft), keeping the block view in sync. */
  const edit = (path: FlowPath, fn: (list: Block[]) => void) => {
    useEditor.getState().mutate((p) => {
      const s = p.screens.find((x) => x.id === screen.id)!;
      s.events[eventKey] ??= [];
      fn(listAt(s.events[eventKey], path));
      if (s.events[eventKey].length === 0) delete s.events[eventKey];
      if (p.blockly) delete p.blockly[`${s.id}|${eventKey}`];
    });
  };

  const insert = (at: Loc, blocks: Block[]) => {
    if (!blocks.length) return;
    edit(at.path, (l) => l.splice(at.index, 0, ...blocks));
    setSel({ path: at.path, index: at.index });
  };

  const selected = sel ? listAt(structuredClone(stack), sel.path)[sel.index] : null;
  let counter = 0;

  const renderList = (list: Block[], path: FlowPath): React.ReactNode => (
    <div className="flex flex-col items-center">
      <AddPoint
        onAdd={(cat) => setAdding({ path, index: 0, cat })}
        onInsert={(bs) => insert({ path, index: 0 }, bs)}
        first={path.length === 0 && list.length === 0}
        dragging={!!dragging}
        onDrop={() => dragging && move(dragging, { path, index: 0 })}
      />
      {list.map((b, i) => {
        const spec = blockSpecOf(b.type);
        const loc = { path, index: i };
        const n = ++counter;
        const branches = spec ? branchesOf(spec) : [];
        return (
          <Fragment key={b.id}>
            {spec?.shape === "cblock" ? (
              <div className="flex flex-col items-center">
                <Card
                  b={b}
                  n={n}
                  active={sameLoc(sel, loc)}
                  condition
                  onSelect={() => setSel(loc)}
                  onDragStart={() => setDragging(loc)}
                  onDragEnd={() => setDragging(null)}
                  onMove={(d) => edit(path, (l) => moveIn(l, i, d))}
                  onDuplicate={() => edit(path, (l) => l.splice(i + 1, 0, cloneBlock(l[i])))}
                  onCopy={() => writeClip([b])}
                  onDelete={() => {
                    setSel(null);
                    edit(path, (l) => l.splice(i, 1));
                  }}
                />
                <div className="h-5 w-px bg-accent" />
                <div className="flex items-start">
                  {branches.map((br, bi) => (
                    <div key={br.name} className="relative flex min-w-[300px] flex-col items-center px-5">
                      {branches.length > 1 && (
                        <div
                          className="absolute top-0 h-px bg-accent"
                          style={{ left: bi === 0 ? "50%" : 0, right: bi === branches.length - 1 ? "50%" : 0 }}
                        />
                      )}
                      <div className="h-4 w-px bg-accent" />
                      <span
                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold tracking-wide ${
                          br.tone === "true" ? "bg-teal-600 text-white" : br.tone === "false" ? "bg-panel-3 text-text ring-1 ring-line-strong" : "bg-accent-soft text-accent-ink"
                        }`}
                      >
                        {br.label}
                      </span>
                      {renderList(b.stacks[br.name] ?? [], [...path, [i, br.name]])}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <Card
                b={b}
                n={n}
                active={sameLoc(sel, loc)}
                onSelect={() => setSel(loc)}
                  onDragStart={() => setDragging(loc)}
                  onDragEnd={() => setDragging(null)}
                onMove={(d) => edit(path, (l) => moveIn(l, i, d))}
                onDuplicate={() => edit(path, (l) => l.splice(i + 1, 0, cloneBlock(l[i])))}
                onCopy={() => writeClip([b])}
                onDelete={() => {
                  setSel(null);
                  edit(path, (l) => l.splice(i, 1));
                }}
              />
            )}
            <AddPoint
              onAdd={(cat) => setAdding({ path, index: i + 1, cat })}
              onInsert={(bs) => insert({ path, index: i + 1 }, bs)}
              dragging={!!dragging}
              onDrop={() => dragging && move(dragging, { path, index: i + 1 })}
            />
          </Fragment>
        );
      })}
    </div>
  );

  return (
    <div className="absolute inset-0 z-[80] flex bg-bg">
      <div ref={viewport} className="dots relative min-w-0 flex-1 cursor-grab touch-none overflow-hidden" onPointerDown={startPan}>
        <div className="absolute bottom-4 left-4 z-10 flex items-center gap-0.5 rounded-xl border border-line bg-panel p-1 shadow-card">
          <IconButton icon="remove" title={t("Zoom out")} onClick={() => setView((v) => ({ ...v, z: Math.max(0.25, v.z - 0.1) }))} size={28} />
          <span className="w-11 text-center font-mono text-[11px] text-muted">{Math.round(view.z * 100)}%</span>
          <IconButton icon="add" title={t("Zoom in")} onClick={() => setView((v) => ({ ...v, z: Math.min(2, v.z + 0.1) }))} size={28} />
          <IconButton icon="center_focus_strong" title={t("Reset view")} onClick={() => setView({ x: 0, y: 0, z: startZ })} size={28} />
        </div>
        <div className="pointer-events-none absolute bottom-4 right-4 z-10 hidden rounded-lg bg-panel/80 md:block px-2.5 py-1 text-[11px] text-muted backdrop-blur">
          {t("Drag the background to pan · Ctrl + wheel to zoom · drag a card to move it")}
        </div>
        <div className="flex w-full origin-top flex-col items-center px-4 pb-24 pt-16 md:px-10" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
          <div className="rounded-full bg-amber-500/15 px-3.5 py-1.5 text-[12.5px] font-semibold text-amber-600 ring-1 ring-amber-500/30 dark:text-amber-300">
            <Icon name="bolt" size={15} fill className="-mt-0.5 mr-1 align-middle" />
            {t("Event")}
          </div>
          <div className="h-4 w-px bg-accent" />
          {renderList(stack, [])}
        </div>
      </div>
      {selected && sel && (
        <Inspector
          b={selected}
          n={0}
          onClose={() => setSel(null)}
          onOpenBlocks={onOpenBlocks}
          onChange={(fn) => edit(sel.path, (l) => fn(l[sel.index]))}
        />
      )}
      {adding && (
        <AddMenu
          initialCategory={adding.cat}
          onClose={() => setAdding(null)}
          onPick={(entry) => {
            const at = adding;
            setAdding(null);
            insert(at, [blockFor(entry, screen.id)]);
          }}
        />
      )}
    </div>
  );
}

function moveIn(l: Block[], i: number, d: -1 | 1) {
  const j = i + d;
  if (j < 0 || j >= l.length) return;
  [l[i], l[j]] = [l[j], l[i]];
}

function AddPoint({
  onAdd,
  onInsert,
  first = false,
  dragging = false,
  onDrop,
}: {
  onAdd: (category?: string) => void;
  onInsert: (blocks: Block[]) => void;
  first?: boolean;
  dragging?: boolean;
  onDrop?: () => void;
}) {
  const [over, setOver] = useState(false);
  const [menu, setMenu] = useState(false);
  const screenId = useEditor((s) => s.screenId);
  const quick = (type: string) => onInsert([blockFor({ id: type, type, label: type, icon: "" }, screenId)]);
  const clip = menu ? readClip() : [];
  const items: [string, string, () => void][] = [
    ["bolt", t("Add Action"), () => onAdd()],
    ["call_split", t("Add Conditional"), () => quick("if_else")],
    ["repeat", t("Add Loop"), () => onAdd("logic")],
    ["shield", t("Add Try / Catch"), () => quick("try_catch")],
    ...(clip.length ? [["content_paste", t("Paste Action(s)"), () => onInsert(clip.map(cloneBlock))] as [string, string, () => void]] : []),
  ];
  return (
    <div
      className="flex flex-col items-center"
      onDragOver={(e) => {
        if (!dragging) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onDrop?.();
      }}
    >
      <div className="h-3 w-px bg-accent" />
      {dragging ? (
        <div className={`grid h-9 w-[300px] place-items-center rounded-lg border-2 border-dashed text-[11.5px] transition ${over ? "border-accent bg-accent-soft text-accent-ink" : "border-line-strong text-faint"}`}>
          {t("Drop here")}
        </div>
      ) : (
        <div className="relative">
          {first ? (
            <Button variant="primary" icon="add" onClick={() => setMenu(true)}>
              {t("Add action")}
            </Button>
          ) : (
            <button
              onClick={() => setMenu(true)}
              title={t("Add action")}
              className="grid h-6 w-6 place-items-center rounded-full border border-line-strong bg-panel text-muted transition hover:scale-110 hover:border-accent hover:bg-accent hover:text-accent-fg"
            >
              <Icon name="add" size={16} />
            </button>
          )}
          {menu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
              <div data-card className="absolute left-1/2 top-8 z-40 w-52 -translate-x-1/2 rounded-xl border border-line bg-panel p-1 shadow-pop">
                {items.map(([icon, label, fn]) => (
                  <MenuItem key={label} icon={icon} label={label} onClick={() => (setMenu(false), fn())} />
                ))}
              </div>
            </>
          )}
        </div>
      )}
      <div className="h-3 w-px bg-accent" />
    </div>
  );
}

function Card({
  b,
  n,
  active,
  condition = false,
  onSelect,
  onDragStart,
  onDragEnd,
  onMove,
  onDuplicate,
  onCopy,
  onDelete,
}: {
  b: Block;
  n: number;
  active: boolean;
  condition?: boolean;
  onSelect: () => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  onMove: (d: -1 | 1) => void;
  onDuplicate: () => void;
  onCopy?: () => void;
  onDelete: () => void;
}) {
  const screen = useScreen();
  const entry = entryOf(b);
  const project = useEditor((s) => s.project)!;
  const spec = blockSpecOf(b.type);
  const [menu, setMenu] = useState(false);
  if (!spec) return null;
  const cat = categoryOf(spec.category);
  const params = spec.parts.filter((x) => x.kind === "field" || x.kind === "input");
  const isIf = b.type === "if" || b.type === "if_else";

  return (
    <div
      onClick={onSelect}
      data-card
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", b.id);
        onDragStart?.();
      }}
      onDragEnd={onDragEnd}
      className={`group relative w-[300px] cursor-pointer rounded-xl border bg-panel p-3.5 text-left shadow-card transition ${
        active ? "border-accent ring-2 ring-accent/40" : "border-line hover:border-line-strong"
      }`}
    >
      <div className="absolute inset-y-3 left-0 w-[3px] rounded-r-full" style={{ background: cat.color }} />
      <div className="flex items-center gap-1">
        <span className="flex-1 text-[11.5px] text-muted">
          {condition ? (isIf ? t("Condition") : cat.label) : t("Action {n}", { n })} · {cat.label}
        </span>
        <span className="flex opacity-0 transition group-hover:opacity-100" onClick={(e) => e.stopPropagation()}>
          <IconButton icon="arrow_downward" title={t("Move down")} onClick={() => onMove(1)} size={24} />
          <IconButton icon="arrow_upward" title={t("Move up")} onClick={() => onMove(-1)} size={24} />
          <span className="relative">
            <IconButton icon="more_vert" title={t("More")} onClick={() => setMenu(!menu)} size={24} />
            {menu && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
                <div className="absolute right-0 top-7 z-40 w-40 rounded-lg border border-line bg-panel p-1 shadow-pop">
                  <MenuItem icon="library_add" label={t("Duplicate")} onClick={() => (setMenu(false), onDuplicate())} />
                  {onCopy && <MenuItem icon="content_copy" label={t("Copy")} onClick={() => (setMenu(false), onCopy())} />}
                  <MenuItem icon="delete" label={t("Delete")} danger onClick={() => (setMenu(false), onDelete())} />
                </div>
              </>
            )}
          </span>
        </span>
      </div>
      {isIf ? (
        <div className="mt-1 text-[13.5px] font-semibold leading-snug">{inputText(b, spec.parts.find((x) => x.name === "cond")!, screen, project)}</div>
      ) : (
        <>
          <div className="mt-0.5 flex items-center gap-1.5 text-[15px] font-semibold">
            {entry && <Icon name={entry.icon} size={17} className="text-muted" />}
            {entry?.label ?? titleOf(spec)}
          </div>
          <div className="mt-1 space-y-0.5">
            {params.slice(0, 4).map((part) => (
              <div key={part.name} className="flex gap-1.5 truncate text-[12px]">
                <span className="text-muted">{part.name}</span>
                <span className={`truncate ${part.kind === "field" && part.fieldKind !== "choice" ? "font-medium text-orange-400" : ""}`}>
                  {part.kind === "field" ? fieldText(part, b.fields[part.name], screen, project) : inputText(b, part, screen, project)}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function MenuItem({ icon, label, danger, onClick }: { icon: string; label: string; danger?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px] hover:bg-panel-3 ${danger ? "text-danger" : ""}`}>
      <Icon name={icon} size={16} />
      {label}
    </button>
  );
}

/** Right panel: edit the selected action's parameters. */
function Inspector({
  b,
  onClose,
  onChange,
  onOpenBlocks,
}: {
  b: Block;
  n: number;
  onClose: () => void;
  onChange: (fn: (b: Block) => void) => void;
  onOpenBlocks?: () => void;
}) {
  const spec = blockSpecOf(b.type);
  if (!spec) return null;
  const cat = categoryOf(spec.category);
  const entry = entryOf(b);
  return (
    <aside className="flex shrink-0 flex-col bg-panel max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:h-[62%] max-md:rounded-t-xl max-md:border-t max-md:border-line max-md:shadow-pop md:w-[340px] md:border-l md:border-line">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: cat.color }} />
        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{entry?.label ?? titleOf(spec)}</span>
        <IconButton icon="close" title={t("Close")} onClick={onClose} size={30} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        <BlockFields b={b} onChange={onChange} onOpenBlocks={onOpenBlocks} />
      </div>
      <div className="flex shrink-0 gap-2 border-t border-line p-3">
        {onOpenBlocks && (
          <Button icon="extension" onClick={onOpenBlocks} className="flex-1 justify-center">
            {t("Open in blocks")}
          </Button>
        )}
        <Button variant="primary" onClick={onClose} className={onOpenBlocks ? "" : "flex-1 justify-center"}>
          {t("Done")}
        </Button>
      </div>
    </aside>
  );
}

/** The parameters of one action: fixed values, variables, widgets, screens. */
export function BlockFields({ b, onChange, onOpenBlocks }: { b: Block; onChange: (fn: (b: Block) => void) => void; onOpenBlocks?: () => void }) {
  const screen = useScreen();
  const project = useEditor((s) => s.project)!;
  const spec = blockSpecOf(b.type);
  if (!spec) return null;
  const vars = allVars(project, screen);

  const fieldEditor = (part: BlockPart) => {
    const v = b.fields[part.name];
    const set = (x: unknown) => onChange((bb) => void (bb.fields[part.name] = x));
    if (part.fieldKind === "choice")
      return (
        <select className="field" value={String(v ?? "")} onChange={(e) => set(e.target.value)}>
          {part.options.map((o, i) => (
            <option key={o} value={o}>
              {part.optionLabels[i] ?? o}
            </option>
          ))}
        </select>
      );
    if (part.fieldKind === "var")
      return (
        <select className="field" value={String(v ?? "")} onChange={(e) => set(e.target.value)}>
          <option value="">{t("— choose —")}</option>
          {vars.map((x) => (
            <option key={x.name} value={x.name}>
              {x.global ? "🌐 " : ""}
              {x.name} ({x.type})
            </option>
          ))}
        </select>
      );
    if (part.fieldKind === "widget")
      return (
        <select className="field" value={String(v ?? "")} onChange={(e) => set(e.target.value)}>
          <option value="">{t("— choose —")}</option>
          {widgetsFor(part, screen).map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} · {w.type}
            </option>
          ))}
        </select>
      );
    if (part.fieldKind === "screen")
      return (
        <select className="field" value={String(v ?? "")} onChange={(e) => set(e.target.value)}>
          {project.screens.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      );
    return <textarea className="field min-h-[80px] font-mono text-[12px]" value={String(v ?? "")} onChange={(e) => set(e.target.value)} />;
  };

  const inputEditor = (part: BlockPart) => {
    const child = b.inputs[part.name];
    if (child)
      return (
        <div className="flex items-center gap-1.5 rounded-md border border-line-strong bg-panel-2 px-2.5 py-2">
          <Icon name="function" size={16} className="shrink-0 text-accent" />
          <span className="min-w-0 flex-1 truncate font-mono text-[12px]">{exprText(child, screen, project)}</span>
          {onOpenBlocks && <IconButton icon="edit_note" title={t("Edit in blocks")} onClick={onOpenBlocks} size={26} />}
          <IconButton icon="close" title={t("Use a fixed value")} onClick={() => onChange((bb) => void delete bb.inputs[part.name])} size={26} />
        </div>
      );
    const v = b.fields[part.name] ?? part.def ?? "";
    const set = (x: string) => onChange((bb) => void (bb.fields[part.name] = x));
    const fromVar = (name: string) =>
      onChange((bb) => {
        bb.inputs[part.name] = { id: `${bb.id}_${part.name}`, type: "get_var", fields: { var: name }, inputs: {}, stacks: {} };
      });
    return (
      <div className="flex gap-1.5">
        {part.valueKind === "bool" ? (
          <select className="field" value={String(v)} onChange={(e) => set(e.target.value)}>
            <option value="true">true</option>
            <option value="false">false</option>
          </select>
        ) : (
          <input className="field" inputMode={part.valueKind === "num" ? "decimal" : undefined} value={String(v)} onChange={(e) => set(e.target.value)} />
        )}
        {vars.length > 0 && (
          <select className="field !w-[42px] shrink-0 !px-1" value="" title={t("From variable")} onChange={(e) => e.target.value && fromVar(e.target.value)}>
            <option value="">{"{x}"}</option>
            {vars.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name}
              </option>
            ))}
          </select>
        )}
      </div>
    );
  };

  const params = spec.parts.filter((x) => x.kind === "field" || x.kind === "input");
  return (
    <div className="space-y-3.5">
      {spec.help && <p className="rounded-lg bg-panel-2 p-2.5 text-[12px] leading-relaxed text-muted">{spec.help}</p>}
      {params.map((part) => (
        <label key={part.name} className="block">
          <span className="field-label flex items-center gap-1.5">
            {partLabel(spec.parts, part)}
            <span className="rounded bg-panel-3 px-1 text-[10px] text-faint">{part.kind === "field" ? part.fieldKind : part.valueKind}</span>
          </span>
          {part.kind === "field" ? fieldEditor(part) : inputEditor(part)}
        </label>
      ))}
      {params.length === 0 && <p className="text-[12.5px] text-muted">{t("This action has no settings.")}</p>}
    </div>
  );
}

/** A readable name for a parameter: the words before it in the block ("message", "title"), else its key. */
function partLabel(parts: BlockPart[], part: BlockPart): string {
  const i = parts.indexOf(part);
  const prev = parts[i - 1];
  if (prev?.kind === "label" && i > 1) return prev.text;
  const names: Record<string, string> = { widget: t("Widget"), var: t("Variable"), screen: t("Page"), value: t("Value"), text: t("Text"), url: "URL", title: t("Title"), ms: t("Milliseconds") };
  return names[part.name] ?? part.name;
}

/** The action list in a dialog (FlutterFlow-style categories + search). */
function AddMenu({ onPick, onClose, initialCategory }: { onPick: (e: ActionEntry) => void; onClose: () => void; initialCategory?: string }) {
  return (
    <div className="fixed inset-0 z-[95] grid place-items-center bg-black/30 p-4 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div className="flex h-[min(560px,80vh)] w-full max-w-[380px] flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-pop" onMouseDown={(e) => e.stopPropagation()}>
        <ActionPicker onPick={onPick} initialCategory={initialCategory} />
      </div>
    </div>
  );
}
