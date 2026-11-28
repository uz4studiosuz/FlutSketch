// Katalog Dart tomonidan eksport qilinadi (`npm run catalog`). Yagona manba — Dart.
import raw from "@/generated/catalog.json";

import type { CustomBlockDef, Project } from "./model";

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
  fonts?: string[];
  samples: { key: string; title: string; description: string; icon: string; project: Project }[];
}

export const catalog = raw as unknown as Catalog;

const byType = new Map(catalog.widgets.map((w) => [w.type, w]));
export const specOf = (type: string): WidgetSpec => byType.get(type) ?? catalog.widgets[0];

const blockByType = new Map(catalog.blocks.map((b) => [b.type, b]));
/** Block Maker bloklari (joriy loyihadan). */
const customByType = new Map<string, BlockSpec>();
let customKey = "";

const PARAM_KIND: Record<string, string> = { s: "text", n: "num", b: "bool" };

/** Yozuvni ("toast %s %n marta") Blockly qismlariga ajratadi. */
export function customSpec(d: CustomBlockDef): BlockSpec {
  const parts: BlockPart[] = [];
  const base = { name: "", text: "", valueKind: "", def: null, fieldKind: "", filter: [], options: [], optionLabels: [] };
  let i = 0;
  for (const chunk of d.label.split(/(%[snb])/)) {
    const m = /^%([snb])$/.exec(chunk);
    if (m) {
      i++;
      parts.push({ ...base, kind: "input", name: `p${i}`, valueKind: PARAM_KIND[m[1]], def: m[1] === "n" ? "0" : m[1] === "s" ? "" : null });
    } else if (chunk.trim()) {
      parts.push({ ...base, kind: "label", text: chunk.trim() });
    }
  }
  return {
    type: d.type,
    category: "custom",
    shape: d.shape === "statement" ? "statement" : d.shape,
    output: d.shape === "boolean" ? "bool" : d.output || "any",
    help: "Block Maker — preview'da bajarilmaydi, APK/eksportda ishlaydi",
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
