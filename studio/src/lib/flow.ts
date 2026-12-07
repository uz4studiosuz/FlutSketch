// Action Flow: a card-based view of the same block model the Blockly editor uses.
// Both views read and write `screen.events[key]` (Block[]), so they stay in sync.
import { blockSpecOf, catalog, specOf, type BlockPart, type BlockSpec } from "./catalog";
import { allVars, newId, walk, type Block, type Project, type ScreenModel } from "./model";

/** Location of a block list: root event list, then (index, stack name) pairs. */
export type FlowPath = [number, string][];

export function listAt(root: Block[], path: FlowPath): Block[] {
  let list = root;
  for (const [i, name] of path) {
    const b = list[i];
    b.stacks[name] ??= [];
    list = b.stacks[name];
  }
  return list;
}

/** Human-readable value of a field (widget/screen ids become names). */
export function fieldText(part: BlockPart, v: unknown, s: ScreenModel, p: Project): string {
  if (v === undefined || v === null || v === "") return "—";
  if (part.fieldKind === "widget") return [...walk(s.root)].find((n) => n.id === v)?.name ?? String(v);
  if (part.fieldKind === "screen") return p.screens.find((x) => x.id === v)?.name ?? String(v);
  if (part.fieldKind === "choice") {
    const i = part.options.indexOf(String(v));
    return i >= 0 ? (part.optionLabels[i] ?? String(v)) : String(v);
  }
  return String(v);
}

/** One-line description of a value block, e.g. `count == 5`. */
export function exprText(b: Block, s: ScreenModel, p: Project, depth = 0): string {
  const spec = blockSpecOf(b.type);
  if (!spec) return b.type;
  if (depth > 3) return "…";
  const out: string[] = [];
  for (const part of spec.parts) {
    if (part.kind === "label") out.push(part.text);
    else if (part.kind === "field") out.push(fieldText(part, b.fields[part.name], s, p));
    else if (part.kind === "input") out.push(inputText(b, part, s, p, depth + 1));
  }
  return out.filter((x) => x !== "").join(" ");
}

export function inputText(b: Block, part: BlockPart, s: ScreenModel, p: Project, depth = 0): string {
  const child = b.inputs[part.name];
  if (child) {
    const txt = exprText(child, s, p, depth);
    return depth > 1 ? `(${txt})` : txt;
  }
  const v = b.fields[part.name];
  if (v === undefined || v === "") return part.def === undefined || part.def === null ? "—" : literal(String(part.def), part.valueKind);
  return literal(String(v), part.valueKind);
}

const literal = (v: string, kind: string) => (kind === "text" || (kind === "any" && isNaN(Number(v))) ? `"${v}"` : v);

/** Title shown on a flow card: the block's words (labels), e.g. "Dialog show title". */
export function titleOf(spec: BlockSpec): string {
  const words = spec.parts.filter((x) => x.kind === "label").map((x) => x.text);
  return words[0] ?? spec.type;
}

/** Branch names for a container block (if/else → TRUE/FALSE). */
export function branchesOf(spec: BlockSpec): { name: string; label: string; tone: "true" | "false" | "plain" }[] {
  const stacks = spec.parts.filter((x) => x.kind === "stack").map((x) => x.name);
  if (spec.type === "if_else") return [{ name: "do", label: "TRUE", tone: "true" }, { name: "else", label: "FALSE", tone: "false" }];
  if (spec.type === "if") return [{ name: "do", label: "TRUE", tone: "true" }];
  if (spec.type === "try_catch") return [{ name: "do", label: "TRY", tone: "true" }, { name: "catch", label: "ON ERROR", tone: "false" }];
  if (spec.type === "confirm") return [{ name: "yes", label: "YES", tone: "true" }, { name: "no", label: "NO", tone: "false" }];
  return stacks.map((name) => ({ name, label: name.toUpperCase(), tone: "plain" as const }));
}

/** Statement blocks the "Add action" menu offers, grouped by category. */
export function actionGroups(): { key: string; label: string; color: string; blocks: BlockSpec[] }[] {
  return catalog.blockCategories
    .map((c) => ({ key: c.key, label: c.label, color: c.color, blocks: catalog.blocks.filter((b) => b.category === c.key && (b.shape === "statement" || b.shape === "cblock")) }))
    .filter((g) => g.blocks.length > 0);
}

/** A new block with sensible defaults (first variable, widget, screen…). */
export function newBlock(type: string, s: ScreenModel, p: Project): Block {
  const spec = blockSpecOf(type)!;
  const b: Block = { id: newId(), type, fields: {}, inputs: {}, stacks: {} };
  const vars = allVars(p, s);
  for (const part of spec.parts) {
    if (part.kind === "field") {
      if (part.fieldKind === "choice") b.fields[part.name] = part.options[0];
      else if (part.fieldKind === "var") {
        const v = vars.find((x) => !part.filter.length || part.filter.includes(x.type)) ?? vars[0];
        if (v) b.fields[part.name] = v.name;
      } else if (part.fieldKind === "widget") {
        const w = widgetsFor(part, s)[0];
        if (w) b.fields[part.name] = w.id;
      } else if (part.fieldKind === "screen") {
        const sc = p.screens.find((x) => x.id !== s.id) ?? p.screens[0];
        b.fields[part.name] = sc.id;
      } else if (part.def !== null && part.def !== undefined) b.fields[part.name] = String(part.def);
    } else if (part.kind === "input" && part.def !== null && part.def !== undefined) {
      b.fields[part.name] = String(part.def);
    } else if (part.kind === "stack") b.stacks[part.name] = [];
  }
  if (type === "if_else" || type === "if") {
    b.inputs.cond = { id: newId(), type: "compare", fields: { op: "==", a: "1", b: "1" }, inputs: {}, stacks: {} };
  }
  return b;
}

export const widgetsFor = (part: BlockPart, s: ScreenModel) =>
  [...walk(s.root)].filter((n) => n.id !== s.root.id && (!part.filter.length || part.filter.includes(n.type)));

/** Deep copy with fresh ids. */
export function cloneBlock(b: Block): Block {
  return {
    id: newId(),
    type: b.type,
    fields: { ...b.fields },
    inputs: Object.fromEntries(Object.entries(b.inputs).map(([k, v]) => [k, cloneBlock(v)])),
    stacks: Object.fromEntries(Object.entries(b.stacks).map(([k, v]) => [k, v.map(cloneBlock)])),
  };
}

export const widgetLabel = (type: string) => specOf(type).label;
