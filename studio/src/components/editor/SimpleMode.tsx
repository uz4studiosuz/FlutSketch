"use client";

// Simple mode: plain-language building for everyone. No Column/Row/axis — the page is a
// list of elements from top to bottom; each element shows only a few clear settings.
import { useEffect, useRef, useState, type ReactNode } from "react";

import { specOf, symbolName } from "@/lib/catalog";
import { t } from "@/lib/i18n";
import { findNode, parentOf, walk, type Project, type ScreenModel, type WidgetNode } from "@/lib/model";
import { simpleDrag, useInsertMenu } from "@/lib/insertMenu";
import { SIMPLE_TYPE_LABELS } from "@/lib/simpleLabels";
import { useEditor, useScreen } from "@/lib/store";
import * as tree from "@/lib/tree";

import { IconField } from "../IconPicker";
import { Icon, Toggle } from "../ui";
import { SectionPalette } from "./Components";
import { Palette, endAllDrags } from "./DesignPanels";
import QuickActionEditor from "./QuickActionEditor";

type Props = Record<string, unknown>;

interface SimpleItem {
  id: string;
  type: string;
  icon: string;
  label: string;
  desc: string;
  props?: () => Props;
  build?: (s: ScreenModel, p: Project) => WidgetNode;
}

/** What a beginner can add, in plain words. */
export const SIMPLE_ITEMS: SimpleItem[] = [
  { id: "heading", type: "text", icon: "title", label: "Heading", desc: "Big bold title", props: () => ({ text: t("Your title"), fontSize: 24, weight: "w700" }) },
  { id: "text", type: "text", icon: "notes", label: "Text", desc: "A paragraph", props: () => ({ text: t("Write something here"), fontSize: 15 }) },
  { id: "button", type: "button", icon: "smart_button", label: "Button", desc: "Does something on tap", props: () => ({ text: t("Continue") }) },
  { id: "image", type: "image", icon: "image", label: "Image", desc: "A photo or picture" },
  {
    id: "card",
    type: "card",
    icon: "dashboard",
    label: "Card",
    desc: "A box that groups things",
    build: (s) => {
      const card = tree.createNode(s, "card");
      const title = tree.createNode(s, "text");
      Object.assign(title.props, { text: t("Card title"), fontSize: 18, weight: "w600" });
      const body = tree.createNode(s, "text");
      Object.assign(body.props, { text: t("A short description goes here."), fontSize: 14 });
      const col = tree.createNode(s, "column");
      Object.assign(col.props, { crossAxis: "start", spacing: 6 });
      col.children.push(title, body);
      card.children.push(col);
      return card;
    },
  },
  {
    id: "row",
    type: "row",
    icon: "view_column",
    label: "Side by side",
    desc: "Two things next to each other",
    build: (s) => {
      const row = tree.createNode(s, "row");
      Object.assign(row.props, { spacing: 12, crossAxis: "start" });
      for (const label of [t("Left side"), t("Right side")]) {
        const exp = tree.createNode(s, "expanded");
        const col = tree.createNode(s, "column");
        Object.assign(col.props, { crossAxis: "start", spacing: 6 });
        const txt = tree.createNode(s, "text");
        Object.assign(txt.props, { text: label, fontSize: 15 });
        col.children.push(txt);
        exp.children.push(col);
        row.children.push(exp);
      }
      return row;
    },
  },
  {
    id: "list",
    type: "listview",
    icon: "format_list_bulleted",
    label: "List",
    desc: "Repeats for every record",
    build: (s, p) => {
      // A small data table + a list that shows one row per record.
      let name = "items";
      for (let i = 2; (p.collections ?? []).some((c) => c.name === name) || (p.globals ?? []).some((g) => g.name === name); i++) name = `items${i}`;
      (p.collections ??= []).push({
        name,
        fields: [
          { name: "title", type: "text" },
          { name: "note", type: "text" },
        ],
        items: [1, 2, 3].map((i) => ({ title: `${t("Item")} ${i}`, note: t("A short note") })),
      });
      const list = tree.createNode(s, "listview");
      Object.assign(list.props, { source: name, dividers: true });
      const tile = tree.createNode(s, "listtile");
      Object.assign(tile.props, { text: "{item.title}", subtitle: "{item.note}", leading: "circle", trailing: "chevron_right" });
      list.children.push(tile);
      return list;
    },
  },
  { id: "input", type: "textfield", icon: "edit_note", label: "Input field", desc: "The user types text", props: () => ({ label: t("Your name") }) },
  { id: "item", type: "listtile", icon: "list", label: "List item", desc: "Icon, title and note" },
  { id: "icon", type: "icon", icon: "star", label: "Icon", desc: "A small symbol" },
  { id: "video", type: "youtube", icon: "smart_display", label: "Video", desc: "A YouTube video" },
  { id: "switch", type: "switch", icon: "toggle_on", label: "Switch", desc: "On / off option" },
  { id: "space", type: "spacer", icon: "height", label: "Space", desc: "Empty gap" },
  { id: "line", type: "divider", icon: "horizontal_rule", label: "Line", desc: "A thin separator" },
];

/** Adds a Simple item after the selection (or inside a selected card), selects it. */
function makeItem(item: SimpleItem, s: ScreenModel, p: Project): WidgetNode {
  if (item.build) return item.build(s, p);
  const node = tree.createNode(s, item.type);
  if (item.props) Object.assign(node.props, item.props());
  return node;
}

export function addSimpleItem(item: SimpleItem) {
  const st = useEditor.getState();
  let added: string | null = null;
  st.mutate((p, s) => {
    added = tree.addSmart(s, simpleTarget(s, st.selectedId), makeItem(item, s, p));
  });
  if (added) st.select(added);
}

/** Inserts an item right before / after (or into) an element: the canvas "+" buttons and drops. */
function insertSimpleItem(item: SimpleItem, id: string, pos: "before" | "after" | "inside") {
  const st = useEditor.getState();
  let added: string | null = null;
  st.mutate((p, s) => {
    added = tree.drop(s, id, { node: makeItem(item, s, p) }, pos);
  });
  if (added) st.select(added);
}

simpleDrag.place = (id, targetId, pos) => {
  const item = SIMPLE_ITEMS.find((i) => i.id === id);
  if (item) insertSimpleItem(item, targetId, pos);
};

/** In Simple mode an element goes inside a selected card / box, otherwise right after the selected element. */
function simpleTarget(s: ScreenModel, selectedId: string | null): string | null {
  const sel = findNode(s, selectedId);
  if (!sel || sel.id === s.root.id) return null;
  if (sel.type === "row") return sel.id;
  if (sel.type === "card" || sel.type === "container") {
    // Cards hold a column: add into it.
    const inner = sel.children[0];
    return inner && (inner.type === "column" || inner.type === "row") ? inner.id : sel.id;
  }
  return sel.id;
}

/** The palette in plain groups. */
const ITEM_GROUPS: { label: string; ids: string[] }[] = [
  { label: "Text", ids: ["heading", "text"] },
  { label: "Buttons & input", ids: ["button", "input", "switch"] },
  { label: "Pictures & media", ids: ["image", "icon", "video"] },
  { label: "Layout", ids: ["card", "row", "space", "line"] },
  { label: "Lists", ids: ["list", "item"] },
];

/** Where the next element goes, in words: "after Button", "inside Card", or "at the end of the page". */
function insertHint(s: ScreenModel, selectedId: string | null): { inside: boolean; name: string } | null {
  const sel = findNode(s, selectedId);
  if (!sel || sel.id === s.root.id) return null;
  const target = findNode(s, simpleTarget(s, selectedId));
  const inside = !!target && (target.type === "row" || target.type === "column" || target.type === "card" || target.type === "container");
  const shown = inside && target?.type === "column" ? (parentOf(s, target.id) ?? sel) : sel;
  const label = preview(shown);
  return { inside, name: label ? `${simpleLabel(shown)} “${label}”` : simpleLabel(shown) };
}

/** Plain name of a node for lists and headers. */
export function simpleLabel(n: WidgetNode): string {
  if (n.type === "text") return Number(n.props.fontSize ?? 16) >= 20 ? t("Heading") : t("Text");
  const known = SIMPLE_TYPE_LABELS[n.type];
  if (known) return t(known);
  const spec = specOf(n.type);
  return (spec.hint || spec.label).replace(/\s*\(.*\)$/, "");
}

function simpleIcon(n: WidgetNode): string {
  if (n.type === "text") return Number(n.props.fontSize ?? 16) >= 20 ? "title" : "notes";
  return SIMPLE_ITEMS.find((i) => i.type === n.type)?.icon ?? symbolName(specOf(n.type).icon);
}

const preview = (n: WidgetNode) => String(n.props.text ?? n.props.label ?? n.props.url ?? "").slice(0, 40);

/** Elements a beginner sees in the page list (layout wrappers are skipped). */
function visibleChildren(n: WidgetNode): WidgetNode[] {
  return n.children.flatMap((c) => (c.type === "column" || c.type === "gesture" || c.type === "expanded" ? visibleChildren(c) : [c]));
}

/** Left panel in Simple mode. */
export function SimplePalette() {
  const screen = useScreen();
  const selectedId = useEditor((s) => s.selectedId);
  const [all, setAll] = useState(false);
  const items = visibleChildren(screen.root);
  const hint = insertHint(screen, selectedId);
  // Narrow panel → smaller icons, no descriptions.
  const box = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCompact(el.clientWidth < 270));
    ro.observe(el);
    return () => ro.disconnect();
  }, [all]);
  const act = (fn: (s: ScreenModel) => string | null | boolean) => {
    let res: string | null | boolean = null;
    useEditor.getState().mutate((_, s) => {
      res = fn(s);
    });
    if (typeof res === "string") useEditor.getState().select(res);
  };

  const row = (n: WidgetNode, depth: number): ReactNode => (
    <div key={n.id}>
      <div
        className={`group flex items-center gap-2 rounded-lg py-1.5 pr-1 text-[12.5px] transition ${n.id === selectedId ? "bg-accent-soft text-accent-ink" : "hover:bg-panel-3"}`}
        style={{ paddingLeft: 8 + depth * 16 }}
      >
        <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => useEditor.getState().select(n.id)}>
          <Icon name={simpleIcon(n)} size={16} className={n.id === selectedId ? "text-accent" : "text-muted"} />
          <span className="shrink-0 font-medium">{simpleLabel(n)}</span>
          <span className="truncate text-faint">{preview(n)}</span>
        </button>
        <span className="hidden shrink-0 items-center group-hover:flex">
          <button className="grid h-6 w-6 place-items-center rounded text-muted hover:bg-panel hover:text-text" title={t("Move up")} onClick={() => act((s) => tree.moveNode(s, n.id, -1))}>
            <Icon name="arrow_upward" size={14} />
          </button>
          <button className="grid h-6 w-6 place-items-center rounded text-muted hover:bg-panel hover:text-text" title={t("Move down")} onClick={() => act((s) => tree.moveNode(s, n.id, 1))}>
            <Icon name="arrow_downward" size={14} />
          </button>
          <button className="grid h-6 w-6 place-items-center rounded text-muted hover:bg-panel hover:text-danger" title={t("Delete")} onClick={() => act((s) => tree.deleteNode(s, n.id) && null)}>
            <Icon name="delete" size={14} />
          </button>
        </span>
      </div>
      {depth < 1 && visibleChildren(n).map((c) => row(c, depth + 1))}
    </div>
  );

  if (all)
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <button onClick={() => setAll(false)} className="flex shrink-0 items-center gap-1.5 border-b border-line bg-accent-soft px-4 py-2 text-[12.5px] font-medium text-accent-ink hover:brightness-95">
          <Icon name="arrow_back" size={16} /> {t("Back to simple elements")}
        </button>
        <Palette />
      </div>
    );

  return (
    <div ref={box} className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-auto px-3.5 pb-4 pt-3.5">
        <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">{t("Add to the page")}</h3>
        <div
          className={`mb-2.5 flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11.5px] ${hint ? "bg-accent-soft text-accent-ink" : "bg-panel-2 text-muted"}`}
          data-testid="insert-hint"
        >
          <Icon name={hint ? (hint.inside ? "input" : "subdirectory_arrow_right") : "vertical_align_bottom"} size={15} className="shrink-0" />
          <span className="line-clamp-2 min-w-0 flex-1 leading-snug">
            {hint
              ? hint.inside
                ? t("New elements go inside {name}", { name: hint.name })
                : t("New elements go after {name}", { name: hint.name })
              : t("New elements go to the end of the page")}
          </span>
          {hint && (
            <button
              onClick={() => useEditor.getState().select(null)}
              title={t("Add to the end of the page instead")}
              className="shrink-0 rounded px-1 text-[11px] font-medium underline-offset-2 hover:underline"
            >
              {t("To the end")}
            </button>
          )}
        </div>
        <div className="space-y-2.5">
          {ITEM_GROUPS.map((g) => (
            <div key={g.label}>
              <div className="mb-1 px-0.5 text-[10.5px] font-medium text-faint">{t(g.label)}</div>
              <div className="grid grid-cols-2 gap-1.5">
                {g.ids.map((id) => SIMPLE_ITEMS.find((i) => i.id === id)).filter((x): x is SimpleItem => !!x).map((it) => (
            <button
              key={it.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", `simple:${it.id}`);
                e.dataTransfer.effectAllowed = "copy";
                simpleDrag.id = it.id;
                setTimeout(() => useEditor.getState().setDragType(it.type), 0);
              }}
              onDragEnd={() => {
                endAllDrags();
                setTimeout(() => (simpleDrag.id = null), 1500);
              }}
              onClick={() => addSimpleItem(it)}
              title={t(it.desc)}
              className={`group flex items-center rounded-xl border border-line bg-panel-2 text-left transition hover:border-accent/50 hover:bg-accent-soft ${compact ? "gap-2 px-2 py-2" : "gap-2.5 px-2.5 py-2"}`}
            >
              <span className={`grid shrink-0 place-items-center text-muted transition group-hover:text-accent ${compact ? "h-6 w-6" : "h-7 w-7"}`}>
                <Icon name={it.icon} size={compact ? 20 : 22} />
              </span>
              <span className="min-w-0">
                <span className={`block font-semibold leading-tight ${compact ? "text-[12px]" : "text-[12.5px]"}`}>{t(it.label)}</span>
                {!compact && <span className="block truncate text-[10.5px] text-faint">{t(it.desc)}</span>}
              </span>
            </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <button onClick={() => setAll(true)} className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[11.5px] font-medium text-muted hover:bg-panel-3 hover:text-text">
          <Icon name="apps" size={15} /> {t("More widgets")}
        </button>

        <div className="mt-4">
          <SectionPalette query="" touch={false} />
        </div>

        <h3 className="mb-1.5 mt-5 flex items-center text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">
          {t("On this page")}
          <span className="ml-1.5 font-mono font-normal">{items.length}</span>
        </h3>
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong px-3 py-4 text-center text-[12px] text-muted">{t("Nothing here yet — tap an element above to add it.")}</p>
        ) : (
          <div className="space-y-0.5">{items.map((n) => row(n, 0))}</div>
        )}
      </div>
    </div>
  );
}

/* ───────────── Right panel ───────────── */

const BASIC_COLORS = ["#111827", "#FFFFFF", "#6B7280", "#4F46E5", "#2563EB", "#0D9488", "#16A34A", "#F59E0B", "#DC2626", "#DB2777"];

function Colors({ value, onChange }: { value: string; onChange: (v: string | undefined) => void }) {
  const tokens = useEditor((s) => s.project?.colorTokens);
  const dark = useEditor((s) => (s.project?.dark ? s.project.colorTokensDark : undefined));
  const dot = (bg: string, active: boolean, title: string, onClick: () => void, content?: ReactNode) => (
    <button
      key={title}
      title={title}
      onClick={onClick}
      className={`grid h-7 w-7 place-items-center rounded-full border transition ${active ? "ring-2 ring-accent ring-offset-2 ring-offset-panel" : "hover:scale-110"} ${bg === "#FFFFFF" ? "border-line-strong" : "border-black/10"}`}
      style={{ background: bg }}
    >
      {content}
    </button>
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      {dot("transparent", !value, t("Automatic"), () => onChange(undefined), <Icon name="format_color_reset" size={14} className="text-muted" />)}
      {Object.entries(tokens ?? {}).map(([n, c]) => dot(dark?.[n] || c, value === `@${n}`, `◆ ${n}`, () => onChange(`@${n}`)))}
      {(tokens && Object.keys(tokens).length > 0) && <span className="h-5 w-px bg-line" />}
      {BASIC_COLORS.map((c) => dot(c, value.toUpperCase() === c, c, () => onChange(c)))}
      <label className="relative grid h-7 w-7 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed border-line-strong text-muted hover:text-text" title={t("Custom color")}>
        <Icon name="colorize" size={14} />
        <input type="color" className="absolute inset-0 opacity-0" value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#4F46E5"} onChange={(e) => onChange(e.target.value.toUpperCase())} />
      </label>
    </div>
  );
}

function Choice<T extends string | number>({ value, options, onChange }: { value: T | undefined; options: { value: T; label: string; icon?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-lg border border-line bg-panel-2 p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          title={o.label}
          onClick={() => onChange(o.value)}
          className={`flex h-8 min-w-0 flex-1 items-center justify-center gap-1 rounded-md px-1.5 text-[12px] font-medium transition ${value === o.value ? "bg-panel text-text shadow-card" : "text-muted hover:text-text"}`}
        >
          {o.icon ? <Icon name={o.icon} size={17} /> : <span className="truncate">{o.label}</span>}
        </button>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="text-[12px] font-medium text-muted">{label}</div>
      {children}
    </div>
  );
}

function TextBox({ value, onChange, multiline, placeholder }: { value: string; onChange: (v: string) => void; multiline?: boolean; placeholder?: string }) {
  return multiline ? (
    <textarea className="field min-h-[72px] resize-y !py-2 leading-snug" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
  ) : (
    <input className="field" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
  );
}

/** Text size presets (fontSize, weight). */
const TEXT_LOOKS: [string, number, string][] = [
  ["Big", 24, "w700"],
  ["Medium", 18, "w600"],
  ["Normal", 15, "w400"],
  ["Small", 12, "w400"],
];

/** Uploads an image into the asset manager; returns "asset:name". */
async function uploadImage(): Promise<string | null> {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  const file = await new Promise<File | null>((res) => {
    input.onchange = () => res(input.files?.[0] ?? null);
    input.click();
  });
  if (!file) return null;
  const data = await new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.readAsDataURL(file);
  });
  const name = file.name.replace(/[^A-Za-z0-9._-]/g, "_");
  useEditor.getState().mutate((p) => void (p.assets = [...(p.assets ?? []).filter((a) => a.name !== name), { name, data, size: file.size }]));
  return `asset:${name}`;
}

/** Simple settings of one element. */
export function SimpleProps({ node, onFull }: { node: WidgetNode; onFull: () => void }) {
  const screen = useScreen();
  const { mutate, select } = useEditor.getState();
  const p = node.props;
  const set = (k: string, v: unknown) =>
    mutate((_, s) => {
      const n = findNode(s, node.id);
      if (!n) return;
      if (v === undefined || v === null || v === "") delete n.props[k];
      else n.props[k] = v;
    }, `${node.id}.simple.${k}`);
  const setMany = (o: Props) =>
    mutate((_, s) => {
      const n = findNode(s, node.id);
      if (!n) return;
      for (const [k, v] of Object.entries(o)) {
        if (v === undefined) delete n.props[k];
        else n.props[k] = v;
      }
    });
  const act = (fn: (s: ScreenModel) => string | null | boolean) => {
    let res: string | null | boolean = null;
    mutate((_, s) => {
      res = fn(s);
    });
    if (typeof res === "string") select(res);
  };
  const str = (k: string) => String(p[k] ?? "");
  const num = (k: string, d: number) => (typeof p[k] === "number" ? (p[k] as number) : d);
  const parent = parentOf(screen, node.id);
  // Actions live on the element itself, or on the tap-area wrapped around it.
  const owner = specOf(node.type).events.length > 0 ? node : parent?.type === "gesture" ? parent : null;
  const actionCount = owner ? Object.entries(screen.events).filter(([k, v]) => k.startsWith(`${owner.id}:`) && v.length > 0).length : 0;
  const [tab, setTab] = useState<"look" | "actions">(() => (owner && autoActionsTab.id === node.id ? "actions" : "look"));
  useEffect(() => {
    if (autoActionsTab.id === node.id) autoActionsTab.id = null;
  }, [node.id]);

  let body: ReactNode = null;
  switch (node.type) {
    case "text": {
      const size = num("fontSize", 16);
      body = (
        <>
          <Row label={t("Text")}>
            <TextBox multiline value={str("text")} onChange={(v) => set("text", v)} />
          </Row>
          <Row label={t("Look")}>
            <Choice
              value={TEXT_LOOKS.find(([, s]) => s === size)?.[0]}
              options={TEXT_LOOKS.map(([l]) => ({ value: l, label: t(l) }))}
              onChange={(l) => {
                const [, fs, w] = TEXT_LOOKS.find(([x]) => x === l)!;
                setMany({ fontSize: fs, weight: w, textStyle: undefined });
              }}
            />
          </Row>
          <Row label={t("Alignment")}>
            <Choice
              value={str("align") || "start"}
              options={[
                { value: "start", label: t("Left"), icon: "format_align_left" },
                { value: "center", label: t("Center"), icon: "format_align_center" },
                { value: "end", label: t("Right"), icon: "format_align_right" },
              ]}
              onChange={(v) => set("align", v === "start" ? undefined : v)}
            />
          </Row>
          <Row label={t("Color")}>
            <Colors value={str("color")} onChange={(v) => set("color", v)} />
          </Row>
        </>
      );
      break;
    }
    case "button":
      body = (
        <>
          <Row label={t("Text")}>
            <TextBox value={str("text")} onChange={(v) => set("text", v)} />
          </Row>
          <Row label={t("Look")}>
            <Choice
              value={str("style") || "filled"}
              options={[
                { value: "filled", label: t("Filled") },
                { value: "outlined", label: t("Outlined") },
                { value: "text", label: t("Text only") },
              ]}
              onChange={(v) => set("style", v === "filled" ? undefined : v)}
            />
          </Row>
          <Row label={t("Size")}>
            <Choice
              value={num("fontSize", 15)}
              options={[
                { value: 13, label: t("Small") },
                { value: 15, label: t("Medium") },
                { value: 17, label: t("Large") },
              ]}
              onChange={(v) => setMany({ fontSize: v === 15 ? undefined : v, height: v === 13 ? 36 : v === 17 ? 52 : undefined })}
            />
          </Row>
          <Row label={t("Color")}>
            <Colors value={str("color")} onChange={(v) => set("color", v)} />
          </Row>
          <Row label={t("Icon")}>
            <IconField allowNone value={str("icon")} onChange={(v) => set("icon", v)} />
          </Row>
        </>
      );
      break;
    case "image":
      body = (
        <>
          <Row label={t("Picture")}>
            <div className="flex gap-1.5">
              <TextBox value={str("url")} placeholder="https://…" onChange={(v) => set("url", v)} />
              <button
                className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-line px-2.5 text-[12px] font-medium hover:bg-panel-3"
                onClick={async () => {
                  const url = await uploadImage();
                  if (url) set("url", url);
                }}
              >
                <Icon name="upload" size={16} /> {t("Upload")}
              </button>
            </div>
          </Row>
          <Row label={t("Size")}>
            <Choice value={num("height", 160)} options={[{ value: 120, label: t("Small") }, { value: 180, label: t("Medium") }, { value: 260, label: t("Large") }]} onChange={(v) => set("height", v)} />
          </Row>
          <Row label={t("Corners")}>
            <Choice value={num("radius", 12)} options={[{ value: 0, label: t("Square") }, { value: 12, label: t("Rounded") }, { value: 28, label: t("Very round") }]} onChange={(v) => set("radius", v)} />
          </Row>
        </>
      );
      break;
    case "card":
    case "container":
      body = (
        <>
          <p className="rounded-lg bg-panel-2 px-3 py-2 text-[12px] leading-snug text-muted">{t("Keep it selected and add elements — they go inside.")}</p>
          <Row label={t("Background")}>
            <Colors value={str("color")} onChange={(v) => set("color", v)} />
          </Row>
          <Row label={t("Corners")}>
            <Choice value={num("radius", 12)} options={[{ value: 0, label: t("Square") }, { value: 12, label: t("Rounded") }, { value: 24, label: t("Very round") }]} onChange={(v) => set("radius", v)} />
          </Row>
          <Row label={t("Inner space")}>
            <Choice value={num("padding", node.type === "card" ? 16 : 12)} options={[{ value: 8, label: t("Small") }, { value: 16, label: t("Medium") }, { value: 24, label: t("Large") }]} onChange={(v) => set("padding", v)} />
          </Row>
          {node.type === "card" && (
            <Row label={t("Shadow")}>
              <Choice value={num("elevation", 2)} options={[{ value: 0, label: t("None") }, { value: 2, label: t("Soft") }, { value: 8, label: t("Strong") }]} onChange={(v) => set("elevation", v)} />
            </Row>
          )}
        </>
      );
      break;
    case "icon":
      body = (
        <>
          <Row label={t("Icon")}>
            <IconField value={str("icon")} onChange={(v) => set("icon", v)} />
          </Row>
          <Row label={t("Size")}>
            <Choice value={num("size", 32)} options={[{ value: 24, label: "24 × 24" }, { value: 32, label: "32 × 32" }]} onChange={(v) => set("size", v)} />
          </Row>
          <Row label={t("Color")}>
            <Colors value={str("color")} onChange={(v) => set("color", v)} />
          </Row>
        </>
      );
      break;
    case "textfield": {
      const kind = p.obscure ? "password" : str("keyboard") || "text";
      body = (
        <>
          <Row label={t("Label")}>
            <TextBox value={str("label")} onChange={(v) => set("label", v)} />
          </Row>
          <Row label={t("Hint inside the field")}>
            <TextBox value={str("hint")} onChange={(v) => set("hint", v)} />
          </Row>
          <Row label={t("What is typed")}>
            <Choice
              value={kind}
              options={[
                { value: "text", label: t("Text") },
                { value: "number", label: t("Number") },
                { value: "email", label: "Email" },
                { value: "phone", label: t("Phone") },
                { value: "password", label: t("Password") },
              ]}
              onChange={(v) => setMany(v === "password" ? { obscure: true, keyboard: undefined } : { obscure: undefined, keyboard: v === "text" ? undefined : v })}
            />
          </Row>
          <label className="flex items-center justify-between text-[12.5px] font-medium">
            {t("Required")}
            <Toggle value={p.validate === "required"} onChange={(v) => set("validate", v ? "required" : undefined)} />
          </label>
        </>
      );
      break;
    }
    case "listtile":
      body = (
        <>
          <Row label={t("Title")}>
            <TextBox value={str("text")} onChange={(v) => set("text", v)} />
          </Row>
          <Row label={t("Note")}>
            <TextBox value={str("subtitle")} onChange={(v) => set("subtitle", v)} />
          </Row>
          <Row label={t("Icon")}>
            <IconField allowNone value={str("leading")} onChange={(v) => set("leading", v)} />
          </Row>
        </>
      );
      break;
    case "row":
      body = (
        <>
          <p className="rounded-lg bg-panel-2 px-3 py-2 text-[12px] leading-snug text-muted">{t("Tap a side on the phone and use + to add more next to it.")}</p>
          <Row label={t("Gap")}>
            <Choice value={num("spacing", 12)} options={[{ value: 6, label: t("Small") }, { value: 12, label: t("Medium") }, { value: 24, label: t("Large") }]} onChange={(v) => set("spacing", v)} />
          </Row>
        </>
      );
      break;
    case "listview":
    case "grid": {
      const project = useEditor.getState().project;
      const lists = [...(project?.collections ?? []).map((c) => c.name), ...(project?.globals ?? []).filter((g) => g.type === "list").map((g) => g.name)];
      body = (
        <>
          <Row label={t("Data")}>
            <select className="field" value={str("source")} onChange={(e) => set("source", e.target.value)}>
              <option value="">—</option>
              {[...new Set(lists)].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </Row>
          <button
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-line text-[12.5px] font-medium hover:bg-panel-3"
            onClick={() => useEditor.getState().setTab("data")}
          >
            <Icon name="table_view" size={16} /> {t("Edit the records")}
          </button>
          <Row label={t("Layout")}>
            <Choice value={num("columns", 1)} options={[{ value: 1, label: t("One column") }, { value: 2, label: t("Two columns") }]} onChange={(v) => set("columns", v)} />
          </Row>
          <p className="rounded-lg bg-panel-2 px-3 py-2 text-[12px] leading-snug text-muted">{t("Change the first row on the phone — every row follows. {item.title} shows a field of the record.")}</p>
        </>
      );
      break;
    }
    case "youtube":
      body = (
        <Row label={t("YouTube link")}>
          <TextBox value={str("url")} placeholder="https://youtube.com/watch?v=…" onChange={(v) => set("url", v)} />
        </Row>
      );
      break;
    case "switch":
      body = (
        <Row label={t("Label")}>
          <TextBox value={str("label")} onChange={(v) => set("label", v)} />
        </Row>
      );
      break;
    case "spacer":
      body = (
        <Row label={t("Size")}>
          <Choice value={num("height", 16)} options={[{ value: 8, label: "S" }, { value: 16, label: "M" }, { value: 32, label: "L" }, { value: 56, label: "XL" }]} onChange={(v) => set("height", v)} />
        </Row>
      );
      break;
    case "divider":
      body = (
        <Row label={t("Color")}>
          <Colors value={str("color")} onChange={(v) => set("color", v)} />
        </Row>
      );
      break;
    default:
      body = <p className="text-[12.5px] leading-snug text-muted">{t("This element has more settings — open “All settings” below.")}</p>;
  }

  const tool = (icon: string, title: string, onClick: () => void, danger = false) => (
    <button
      title={title}
      onClick={onClick}
      className={`flex h-9 flex-1 flex-col items-center justify-center rounded-lg text-muted transition hover:bg-panel-3 ${danger ? "hover:text-danger" : "hover:text-text"}`}
    >
      <Icon name={icon} size={17} />
    </button>
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-4 pb-3 pt-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
          <Icon name={simpleIcon(node)} size={22} />
        </span>
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold tracking-tight">{simpleLabel(node)}</div>
          <div className="truncate text-[12px] text-muted">{preview(node) || t("Page element")}</div>
        </div>
      </div>
      <div className="mx-4 mb-3 flex gap-1 rounded-xl border border-line p-1">
        {tool("arrow_upward", t("Move up"), () => act((s) => tree.moveNode(s, node.id, -1)))}
        {tool("arrow_downward", t("Move down"), () => act((s) => tree.moveNode(s, node.id, 1)))}
        {tool("content_copy", t("Duplicate"), () => act((s) => tree.duplicateNode(s, node.id)))}
        {parent && parent.id !== screen.root.id && tool("north_west", t("Select the box around"), () => select(parent.type === "column" ? (parentOf(screen, parent.id)?.id ?? parent.id) : parent.id))}
        {tool("delete", t("Delete"), () => act((s) => tree.deleteNode(s, node.id) && null), true)}
      </div>
      <div className="mx-4 mb-3 grid grid-cols-2 gap-1 rounded-xl bg-panel-2 p-1" role="tablist">
        {(["look", "actions"] as const).map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-medium transition ${
              tab === k ? "bg-panel text-text shadow-card" : "text-muted hover:text-text"
            }`}
          >
            <Icon name={k === "look" ? "palette" : "bolt"} size={15} fill={k === "actions" && actionCount > 0} className={k === "actions" && actionCount > 0 ? "text-amber-500" : ""} />
            {k === "look" ? t("Appearance") : t("Actions")}
            {k === "actions" && actionCount > 0 && <span className="rounded-full bg-amber-100 px-1.5 text-[10.5px] font-semibold text-amber-700 dark:bg-amber-500/15">{actionCount}</span>}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-auto border-t border-line px-4 py-4">
        {tab === "look" ? body : <SimpleActions node={node} owner={owner} />}
      </div>
      <button onClick={onFull} className="flex items-center justify-center gap-1.5 border-t border-line py-3 text-[12.5px] font-medium text-muted transition hover:bg-panel-2 hover:text-text">
        <Icon name="tune" size={16} /> {t("All settings")}
      </button>
    </div>
  );
}

/** Opens the "Actions" tab right after an element became tappable. */
const autoActionsTab: { id: string | null } = { id: null };

/** Plain names of the moments an element can react to. */
const TRIGGERS: Record<string, { icon: string; label: string }> = {
  pressed: { icon: "touch_app", label: "When tapped" },
  tap: { icon: "touch_app", label: "When tapped" },
  itemTap: { icon: "touch_app", label: "When a row is tapped" },
  doubleTap: { icon: "ads_click", label: "Double tap" },
  longPress: { icon: "back_hand", label: "Long press" },
  itemLongPress: { icon: "back_hand", label: "Long press on a row" },
  changed: { icon: "sync_alt", label: "When changed" },
  submitted: { icon: "keyboard_return", label: "When submitted (Enter)" },
};

/** Simple "Actions" tab: choose WHEN (trigger), then WHAT happens, step by step. */
function SimpleActions({ node, owner }: { node: WidgetNode; owner: WidgetNode | null }) {
  const screen = useScreen();
  const triggers = owner ? specOf(owner.type).events.filter((e) => TRIGGERS[e.key]) : [];
  const [key, setKey] = useState(() => {
    const used = triggers.find((e) => (screen.events[`${owner?.id}:${e.key}`] ?? []).length > 0);
    return (used ?? triggers[0])?.key ?? "";
  });
  if (!owner || triggers.length === 0) {
    return (
      <div className="space-y-3 rounded-xl border border-dashed border-line-strong p-4 text-center">
        <Icon name="touch_app" size={26} className="text-accent" />
        <p className="text-[12.5px] leading-snug text-muted">{t("This element does nothing when tapped yet. Make it tappable to give it actions.")}</p>
        <button
          onClick={() => {
            let wrapped: string | null = null;
            useEditor.getState().mutate((_, s) => {
              wrapped = tree.wrapNode(s, node.id, "gesture");
            });
            if (wrapped) autoActionsTab.id = node.id;
          }}
          className="mx-auto flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[12.5px] font-semibold text-accent-fg hover:brightness-110"
        >
          <Icon name="bolt" size={16} /> {t("Make it tappable")}
        </button>
      </div>
    );
  }
  const active = triggers.find((e) => e.key === key) ?? triggers[0];
  const eventKey = `${owner.id}:${active.key}`;
  return (
    <div className="space-y-3">
      <div>
        <div className="mb-1.5 text-[12px] font-medium text-muted">{t("1. When?")}</div>
        <div className="flex flex-wrap gap-1.5">
          {triggers.map((e) => {
            const n = (screen.events[`${owner.id}:${e.key}`] ?? []).length;
            const on = e.key === active.key;
            return (
              <button
                key={e.key}
                onClick={() => setKey(e.key)}
                className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition ${
                  on ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-panel text-muted hover:border-line-strong hover:text-text"
                }`}
              >
                <Icon name={TRIGGERS[e.key].icon} size={15} />
                {t(TRIGGERS[e.key].label)}
                {n > 0 && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
              </button>
            );
          })}
        </div>
      </div>
      <div>
        <div className="mb-1.5 text-[12px] font-medium text-muted">{t("2. What happens?")}</div>
        <QuickActionEditor key={eventKey} eventKey={eventKey} node={owner} title={t(TRIGGERS[active.key].label)} bare />
      </div>
      {owner.id !== node.id && (
        <button
          onClick={() => {
            let sel: string | null = null;
            useEditor.getState().mutate((_, s) => {
              const g = findNode(s, owner.id);
              const par = parentOf(s, owner.id);
              if (!g || !par || g.children.length !== 1) return;
              for (const k of Object.keys(s.events)) if (k.startsWith(`${owner.id}:`)) delete s.events[k];
              par.children = par.children.map((c) => (c.id === owner.id ? g.children[0] : c));
              sel = g.children[0].id;
            });
            if (sel) useEditor.getState().select(sel);
          }}
          className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted hover:text-danger"
        >
          <Icon name="block" size={14} /> {t("Make it not tappable")}
        </button>
      )}
    </div>
  );
}

/** Simple settings of the page itself. */
export function SimpleScreenProps({ onFull }: { onFull: () => void }) {
  const screen = useScreen();
  const mutate = useEditor((s) => s.mutate);
  const count = [...walk(screen.root)].length - 1;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-4 pb-3 pt-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
          <Icon name="smartphone" size={22} />
        </span>
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold tracking-tight">{screen.title || screen.name}</div>
          <div className="truncate text-[12px] text-muted">{t("Page · {n} elements", { n: count })}</div>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-auto border-t border-line px-4 py-4">
        <Row label={t("Page title")}>
          <TextBox value={screen.title} onChange={(v) => mutate((_, s) => void (s.title = v), "screen.title")} />
        </Row>
        <label className="flex items-center justify-between text-[12.5px] font-medium">
          {t("Show the title bar on top")}
          <Toggle value={screen.showAppBar} onChange={(v) => mutate((_, s) => void (s.showAppBar = v))} />
        </label>
        <Row label={t("Background")}>
          <Colors value={screen.bgColor ?? ""} onChange={(v) => mutate((_, s) => void (s.bgColor = v ?? ""))} />
        </Row>
        <div className="rounded-xl bg-panel-2 px-3 py-3 text-[12px] leading-snug text-muted">
          <div className="mb-2 font-semibold text-text">{t("How to build a page")}</div>
          <ol className="space-y-1.5">
            {[
              ["add_box", t("Pick an element on the left — it appears on the phone.")],
              ["touch_app", t("Tap it on the phone to select it.")],
              ["palette", t("Change its look in “Appearance”.")],
              ["bolt", t("In “Actions” choose what happens when it is tapped.")],
            ].map(([icon, text], i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-panel text-[10.5px] font-semibold text-accent">{i + 1}</span>
                <span className="flex-1">{text}</span>
                <Icon name={icon} size={15} className="shrink-0 text-faint" />
              </li>
            ))}
          </ol>
        </div>
      </div>
      <button onClick={onFull} className="flex items-center justify-center gap-1.5 border-t border-line py-3 text-[12.5px] font-medium text-muted transition hover:bg-panel-2 hover:text-text">
        <Icon name="tune" size={16} /> {t("All settings")}
      </button>
    </div>
  );
}

/** Over the canvas while the page is empty: the first steps. */
export function SimpleEmptyState() {
  const empty = useScreen().root.children.length === 0;
  if (!empty) return null;
  const quick = ["heading", "text", "image", "button"].map((id) => SIMPLE_ITEMS.find((i) => i.id === id)!);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-20 z-[12] flex justify-center px-4">
      <div className="pointer-events-auto w-full max-w-[420px] rounded-2xl border border-line bg-panel/95 p-4 shadow-pop backdrop-blur">
        <div className="text-[14px] font-semibold">{t("Let’s build your first page")}</div>
        <p className="mt-0.5 text-[12.5px] text-muted">{t("Tap what you want — it appears on the phone. Change it on the right.")}</p>
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {quick.map((it) => (
            <button
              key={it.id}
              onClick={() => addSimpleItem(it)}
              className="flex flex-col items-center gap-1 rounded-xl border border-line bg-panel-2 py-2.5 text-[11.5px] font-medium transition hover:border-accent/50 hover:bg-accent-soft hover:text-accent-ink"
            >
              <Icon name={it.icon} size={20} className="text-accent" />
              {t(it.label)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The element menu opened by a canvas "+" button. */
export function SimpleInsertMenu() {
  const at = useInsertMenu((s) => s.at);
  const close = useInsertMenu((s) => s.close);
  useEffect(() => {
    if (!at) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [at, close]);
  if (!at) return null;
  const W = 300;
  const H = 330;
  const left = Math.min(Math.max(8, at.x - W / 2), window.innerWidth - W - 8);
  const top = at.y + 14 + H > window.innerHeight ? Math.max(8, at.y - H - 14) : at.y + 14;
  return (
    <div className="fixed inset-0 z-[80]" onPointerDown={close}>
      <div
        className="absolute rounded-2xl border border-line bg-panel p-2 shadow-pop"
        style={{ left, top, width: W }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="px-2 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-faint">
          {t("Add here")}
        </div>
        <div className="grid grid-cols-3 gap-1">
          {SIMPLE_ITEMS.map((it) => (
            <button
              key={it.id}
              onClick={() => {
                insertSimpleItem(it, at.id, at.pos);
                close();
              }}
              className="flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium transition hover:bg-accent-soft hover:text-accent-ink"
            >
              <Icon name={it.icon} size={22} className="text-muted" />
              <span className="w-full truncate text-center">{t(it.label)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
