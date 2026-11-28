// Katalog Dart tomonidan eksport qilinadi (`npm run catalog`). Yagona manba — Dart.
import raw from "@/generated/catalog.json";

import type { CustomBlockDef, Project } from "./model";

import { t, tc } from "@/lib/i18n";

export type PropType = "text" | "multiline" | "number" | "color" | "boolean" | "choice" | "icon" | "variable";

export interface PropSpec {
  key: string;
  label: string;
  type: PropType;
  def: unknown;
  choices: string[];
  choiceLabels: string[];
  /** '' — umumiy, 'text' — matn uslubi. */
  group: string;
}

export interface WidgetSpec {
  type: string;
  label: string;
  icon: string;
  category: string;
  namePrefix: string;
  /** 0 — bolasiz, 1 — bitta, -1 — cheksiz */
  maxChildren: number;
  props: PropSpec[];
  events: { key: string; label: string }[];
}

export interface BlockPart {
  kind: "label" | "input" | "field" | "stack";
  name: string;
  text: string;
  valueKind: string;
  def: unknown;
  fieldKind: string;
  filter: string[];
  options: string[];
  optionLabels: string[];
}

export interface BlockSpec {
  type: string;
  category: string;
  shape: "statement" | "cblock" | "reporter" | "boolean";
  output: string;
  help: string;
  parts: BlockPart[];
}

export interface BlockCategory {
  key: string;
  label: string;
  color: string;
  icon: string;
}

interface Catalog {
  widgets: WidgetSpec[];
  blockCategories: BlockCategory[];
  blocks: BlockSpec[];
  icons: string[];
  /** Every Flutter Material icon name (generated). */
  allIcons?: string[];
  fonts?: string[];
  samples: { key: string; title: string; description: string; icon: string; project: Project }[];
}

/** Labels are authored in Uzbek (Dart); translate once at load for the UI language. */
function localize(c: Catalog): Catalog {
  return {
    ...c,
    widgets: c.widgets.map((w) => ({
      ...w,
      label: tc(w.label),
      category: tc(w.category),
      props: w.props.map((p) => ({ ...p, label: tc(p.label), choiceLabels: p.choiceLabels.map(tc) })),
      events: w.events.map((e) => ({ ...e, label: tc(e.label) })),
    })),
    blockCategories: c.blockCategories.map((b) => ({ ...b, label: tc(b.label) })),
    blocks: c.blocks.map((b) => ({
      ...b,
      help: tc(b.help),
      parts: b.parts.map((p) => ({ ...p, text: p.kind === "label" ? tc(p.text) : p.text, optionLabels: p.optionLabels.map(tc) })),
    })),
    samples: c.samples.map((s) => ({ ...s, title: tc(s.title), description: tc(s.description) })),
  };
}

export const catalog = localize(raw as unknown as Catalog);

const byType = new Map(catalog.widgets.map((w) => [w.type, w]));
export const specOf = (type: string): WidgetSpec => byType.get(type) ?? catalog.widgets[0];

const blockByType = new Map(catalog.blocks.map((b) => [b.type, b]));
/** Block Maker bloklari (joriy loyihadan). */
const customByType = new Map<string, BlockSpec>();
let customKey = "";

const PARAM_KIND: Record<string, string> = { s: "text", n: "num", b: "bool", c: "text" };

/** Yozuvni ("toast %s %n marta") Blockly qismlariga ajratadi. */
export function customSpec(d: CustomBlockDef): BlockSpec {
  const parts: BlockPart[] = [];
  const base = { name: "", text: "", valueKind: "", def: null, fieldKind: "", filter: [], options: [], optionLabels: [] };
  let i = 0;
  for (const chunk of d.label.split(/(%[snbcvw])/)) {
    const m = /^%([snbcvw])$/.exec(chunk);
    if (m) {
      i++;
      if (m[1] === "v") parts.push({ ...base, kind: "field", name: `p${i}`, fieldKind: "var" });
      else if (m[1] === "w") parts.push({ ...base, kind: "field", name: `p${i}`, fieldKind: "widget" });
      else
        parts.push({
          ...base,
          kind: "input",
          name: `p${i}`,
          valueKind: PARAM_KIND[m[1]],
          def: m[1] === "n" ? "0" : m[1] === "s" ? "" : m[1] === "c" ? "#1F6FEB" : null,
        });
    } else if (chunk.trim()) {
      parts.push({ ...base, kind: "label", text: chunk.trim() });
    }
  }
  if (d.shape === "cblock") {
    parts.push({ ...base, kind: "stack", name: "do" });
    if (d.code.includes("%else")) parts.push({ ...base, kind: "stack", name: "else", text: "else" });
  }
  return {
    type: d.type,
    category: "custom",
    shape: d.shape,
    output: d.shape === "boolean" ? "bool" : d.output || "any",
    help: t("Block Maker — doesn't run in the preview, runs in the APK/export"),
    parts,
  };
}

/** Loyiha bloklarini ro'yxatga oladi. O'zgargan bo'lsa true. */
export function setCustomBlocks(defs: CustomBlockDef[] = []): boolean {
  const key = JSON.stringify(defs.map((d) => [d.type, d.label, d.shape, d.output, d.color]));
  if (key === customKey) return false;
  customKey = key;
  customByType.clear();
  for (const d of defs) customByType.set(d.type, customSpec(d));
  return true;
}

export const customSpecs = (): BlockSpec[] => [...customByType.values()];

export const blockSpecOf = (type: string): BlockSpec | undefined => blockByType.get(type) ?? customByType.get(type);

export const categoryOf = (key: string): BlockCategory =>
  catalog.blockCategories.find((c) => c.key === key) ?? catalog.blockCategories[0];

export function widgetDefaults(type: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of specOf(type).props) if (p.def !== null && p.def !== undefined) out[p.key] = p.def;
  return out;
}

/** Flutter ikonka nomi -> Material Symbols nomi. */
export const symbolName = (icon: string) => icon.replace(/_outlined$/, "");
