// Blockly bloklarini Dart katalogidan avtomatik yaratish va loyiha modeli
// (Block daraxti) bilan ikki tomonlama konvertatsiya.
import * as Blockly from "blockly/core";
import * as En from "blockly/msg/en";
import * as Uz from "blockly/msg/uz";

import { blockSpecOf, catalog, categoryOf, customSpec, customSpecs, specOf, type BlockPart, type BlockSpec } from "@/lib/catalog";
import { allVars, newId, walk, type Block, type CustomBlockDef, type Project, type ScreenModel } from "@/lib/model";

import { lang, t } from "@/lib/i18n";
/** Dropdownlar joriy ekran ma'lumotlarini shu yerdan oladi. */
export const ctx: {
  project: Project | null;
  screen: ScreenModel | null;
  eventLabel: string;
  /** Kod maydonini tahrirlash oynasini ochadi (LogicEditor beradi). */
  editCode?: (value: string, done: (v: string) => void) => void;
} = {
  project: null,
  screen: null,
  eventLabel: "",
};

/** Ko'p qatorli Dart kod maydoni: bosilganda alohida muharrir ochiladi, blokda birinchi qator ko'rinadi. */
class FieldCode extends Blockly.FieldTextInput {
  protected override showEditor_(): void {
    ctx.editCode?.(String(this.getValue() ?? ""), (v) => this.setValue(v));
  }

  protected override getText_(): string | null {
    const v = String(this.getValue() ?? "");
    if (!v.trim()) return t("✎ write code");
    const first = v.split("\n")[0];
    return first.length > 30 || v.includes("\n") ? `${first.slice(0, 30)} …` : first;
  }
}

export const EVENT_HAT = "fs_event";
const NUM = "fs_num";
const TEXT = "fs_text";

type Option = [string, string];

/** Sketchware uslubidagi tur nomlari: "Text : greetingText". */
const WIDGET_CLASS: Record<string, string> = {
  column: "Column", row: "Row", container: "Container", card: "Card", expanded: "Expanded",
  spacer: "SizedBox", divider: "Divider", text: "Text", button: "Button", textfield: "TextField",
  image: "Image", icon: "Icon", switch: "Switch", checkbox: "Checkbox", progress: "Progress",
  center: "Center", wrap: "Wrap", listview: "ListView", dropdown: "Dropdown", chip: "Chip", slider: "Slider",
  avatar: "Avatar", stack: "Stack", align: "Align", hscroll: "ScrollView", grid: "GridView",
  listtile: "ListTile", iconbutton: "IconButton", segmented: "Segmented",
};
const VAR_CLASS: Record<string, string> = { number: "Number", text: "String", bool: "Boolean", list: "List" };

// ---------------------------------------------------------------- renderer

/**
 * Sketchware/Scratch 2 ga o'xshash ixcham renderer: kichik balandlik,
 * deyarli to'g'ri burchaklar, kichik tishlar va ingichka C-blok qo'llari.
 */
class FsConstants extends Blockly.zelos.ConstantProvider {
  constructor() {
    super(3);
    this.CORNER_RADIUS = 2;
    this.NOTCH_WIDTH = 15;
    this.NOTCH_HEIGHT = 4;
    this.NOTCH_OFFSET_LEFT = 10;
    this.STATEMENT_INPUT_NOTCH_OFFSET = 10;
    this.STATEMENT_BOTTOM_SPACER = -this.NOTCH_HEIGHT;
    this.TOP_ROW_MIN_HEIGHT = 2;
    this.BOTTOM_ROW_MIN_HEIGHT = 2;
    this.MIN_BLOCK_HEIGHT = 28;
    this.DUMMY_INPUT_MIN_HEIGHT = 20;
    this.STATEMENT_INPUT_PADDING_LEFT = 14;
    this.STATEMENT_INPUT_SPACER_MIN_WIDTH = 60;
    this.EMPTY_STATEMENT_INPUT_HEIGHT = 16;
    this.BOTTOM_ROW_AFTER_STATEMENT_MIN_HEIGHT = 14;
    this.TOP_ROW_PRECEDES_STATEMENT_MIN_HEIGHT = 6;
    this.START_HAT_HEIGHT = 14;
    this.START_HAT_WIDTH = 80;
    this.SELECTED_GLOW_COLOUR = "#1f6feb";
  }
}

class FsRenderer extends Blockly.zelos.Renderer {
  protected override makeConstants_() {
    return new FsConstants();
  }
}

// Blockly UI strings (also needed by the Block Maker preview when the Logic editor is not mounted).
Blockly.setLocale((lang === "uz" ? Uz : En) as unknown as Record<string, string>);

export const blocklyTheme = (dark: boolean) =>
  Blockly.Theme.defineTheme(dark ? "fsDark" : "fsLight", {
    name: dark ? "fsDark" : "fsLight",
    base: Blockly.Themes.Classic,
    componentStyles: dark
      ? {
          workspaceBackgroundColour: "#0a0a0a",
          toolboxBackgroundColour: "#0a0a0a",
          toolboxForegroundColour: "#ededed",
          flyoutBackgroundColour: "#111111",
          flyoutForegroundColour: "#a1a1a1",
          flyoutOpacity: 1,
          scrollbarColour: "#3a3a3a",
          scrollbarOpacity: 0.7,
          insertionMarkerColour: "#ffffff",
          insertionMarkerOpacity: 0.25,
          cursorColour: "#3b82f6",
        }
      : {
          workspaceBackgroundColour: "#ffffff",
          toolboxBackgroundColour: "#ffffff",
          toolboxForegroundColour: "#171717",
          flyoutBackgroundColour: "#fafafa",
          flyoutForegroundColour: "#666666",
          flyoutOpacity: 1,
          scrollbarColour: "#d4d4d4",
          scrollbarOpacity: 0.7,
          insertionMarkerColour: "#000000",
          insertionMarkerOpacity: 0.2,
          cursorColour: "#1f6feb",
        },
    fontStyle: { family: "var(--font-geist-sans), Inter, 'Segoe UI', Roboto, sans-serif", weight: "600", size: 10.5 },
  });

export const RENDERER = "fsCompact";
let rendererRegistered = false;
export function registerRenderer() {
  if (rendererRegistered) return;
  rendererRegistered = true;
  Blockly.blockRendering.register(RENDERER, FsRenderer);
}

function dropdownOptions(part: BlockPart, current: string | null): Option[] {
  const s = ctx.screen;
  let opts: Option[] = [];
  switch (part.fieldKind) {
    case "var":
      opts = (s ? allVars(ctx.project, s) : [])
        .filter((v) => part.filter.length === 0 || part.filter.includes(v.type))
        .map((v) => [`${v.global ? "🌐 " : ""}${VAR_CLASS[v.type] ?? v.type} : ${v.name}`, v.name]);
      break;
    case "widget":
      opts = s
        ? [...walk(s.root)]
            .filter((n) => n.id !== s.root.id && (part.filter.length === 0 || part.filter.includes(n.type)))
            .map((n) => [`${WIDGET_CLASS[n.type] ?? n.type} : ${n.name}`, n.id])
        : [];
      break;
    case "screen":
      opts = (ctx.project?.screens ?? []).map((x) => [`Screen : ${x.name}`, x.id]);
      break;
    default:
      opts = part.options.map((o, i) => [part.optionLabels[i] ?? o, o]);
  }
  // Mavjud qiymat ro'yxatdan chiqib ketgan bo'lsa ham saqlanadi (xato o'rniga "?").
  if (current && !opts.some((o) => o[1] === current)) opts.push(["?", current]);
  if (opts.length === 0) opts.push([part.fieldKind === "var" ? t("no variables") : part.fieldKind === "widget" ? t("no widgets") : "—", ""]);
  return opts;
}

function makeDropdown(part: BlockPart): Blockly.FieldDropdown {
  return new Blockly.FieldDropdown(function (this: Blockly.FieldDropdown) {
    // Konstruktor paytida qiymat hali yo'q.
    let cur: string | null = null;
    try {
      cur = (this.getValue() as string | null) ?? null;
    } catch {
      cur = null;
    }
    return dropdownOptions(part, cur);
  });
}

let defined = false;

export function defineBlocks() {
  if (defined) return;
  defined = true;

  Blockly.Blocks[NUM] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField(new Blockly.FieldNumber(0), "V");
      this.setOutput(true, null);
      this.setOutputShape(2); // dumaloq — son
      this.setColour("#ffffff");
    },
  };
  Blockly.Blocks[TEXT] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField(new Blockly.FieldTextInput(""), "V");
      this.setOutput(true, null);
      this.setOutputShape(3); // to'rtburchak — matn
      this.setColour("#ffffff");
    },
  };
  Blockly.Blocks[EVENT_HAT] = {
    init(this: Blockly.BlockSvg) {
      this.appendDummyInput().appendField(ctx.eventLabel || "event", "LABEL");
      this.setNextStatement(true);
      this.setColour("#C88330");
      this.setDeletable(false);
      this.hat = "cap";
      this.setTooltip(t("The blocks below run when the event happens"));
    },
  };

  for (const spec of catalog.blocks) defineSpec(spec, categoryOf(spec.category).color);
}

/** Block Maker bloklarini (qayta) aniqlash. */
export function defineCustomBlocks(defs: CustomBlockDef[] = []) {
  for (const d of defs) defineSpec(customSpec(d), d.color || categoryOf("custom").color);
}

function defineSpec(spec: BlockSpec, color: string) {
  {
    Blockly.Blocks[spec.type] = {
      init(this: Blockly.Block) {
        const pending: [string | Blockly.Field, string | undefined][] = [];
        const flush = (input: Blockly.Input) => {
          for (const [f, n] of pending.splice(0)) input.appendField(f, n);
        };
        for (const part of spec.parts) {
          switch (part.kind) {
            case "label":
              pending.push([part.text, undefined]);
              break;
            case "field":
              pending.push([part.fieldKind === "code" ? new FieldCode("") : makeDropdown(part), part.name]);
              break;
            case "input":
              flush(this.appendValueInput(part.name));
              break;
            case "stack": {
              if (pending.length) flush(this.appendDummyInput());
              const st = this.appendStatementInput(part.name);
              if (part.text) st.appendField(part.text);
              break;
            }
          }
        }
        if (pending.length) flush(this.appendDummyInput());

        if (spec.shape === "statement" || spec.shape === "cblock") {
          this.setPreviousStatement(true);
          this.setNextStatement(spec.type !== "stop");
        } else {
          this.setOutput(true, spec.shape === "boolean" ? "Boolean" : null);
        }
        this.setInputsInline(true);
        this.setColour(color);
        if (spec.help) this.setTooltip(spec.help);
      },
    };
  }
}

// ---------------------------------------------------------------- toolbox

function shadowFor(part: BlockPart, value?: unknown) {
  if (part.valueKind === "bool") return undefined;
  const v = value ?? part.def ?? "";
  return part.valueKind === "num"
    ? { type: NUM, fields: { V: Number(v) || 0 } }
    : { type: TEXT, fields: { V: String(v) } };
}

function categoryContents(key: string) {
  return [
    ...(key === "var" || key === "list" ? [{ kind: "button", text: t("+ Create variable"), callbackKey: "ADD_VAR" }] : []),
    ...(key === "custom" ? [{ kind: "button", text: t("+ Create block (Block Maker)"), callbackKey: "MAKE_BLOCK" }] : []),
    // Saved stacks from "Save to collection" (drag a block onto the zone).
    ...(key === "custom" ? (ctx.project?.blockCollection ?? []).map((c) => ({ kind: "block", ...c.state })) : []),
    ...[...catalog.blocks, ...(key === "custom" ? customSpecs() : [])]
      .filter((b) => b.category === key)
      .map((b) => {
        const inputs: Record<string, unknown> = {};
        for (const p of b.parts) {
          if (p.kind !== "input") continue;
          const sh = shadowFor(p);
          if (sh) inputs[p.name] = { shadow: sh };
        }
        return { kind: "block", type: b.type, inputs };
      }),
  ];
}

/** Serialized state of a block with its default input shadows (Block Maker preview). */
export function blockWithShadows(spec: BlockSpec): Record<string, unknown> {
  const inputs: Record<string, unknown> = {};
  for (const p of spec.parts) {
    if (p.kind !== "input") continue;
    const sh = shadowFor(p);
    if (sh) inputs[p.name] = { shadow: sh };
  }
  return { type: spec.type, inputs };
}

export function buildToolbox(): Blockly.utils.toolbox.ToolboxDefinition {
  return {
    kind: "categoryToolbox",
    contents: catalog.blockCategories.map((c) => ({
      kind: "category",
      name: c.label,
      colour: c.color,
      contents: categoryContents(c.key),
    })),
  } as Blockly.utils.toolbox.ToolboxDefinition;
}

/** Telefon: bitta kategoriyaning doim ochiq ro'yxati (Sketchware palitrasi). */
export function buildFlyout(key: string): Blockly.utils.toolbox.ToolboxDefinition {
  return { kind: "flyoutToolbox", contents: categoryContents(key) } as Blockly.utils.toolbox.ToolboxDefinition;
}

// ---------------------------------------------------------------- Model -> Blockly

type State = Record<string, unknown>;

function blockState(b: Block): State | null {
  const spec = blockSpecOf(b.type);
  if (!spec) return null;
  const fields: Record<string, unknown> = {};
  const inputs: Record<string, unknown> = {};
  for (const p of spec.parts) {
    if (p.kind === "field") {
      if (b.fields[p.name] !== undefined) fields[p.name] = b.fields[p.name];
    } else if (p.kind === "input") {
      const child = b.inputs[p.name] ? blockState(b.inputs[p.name]) : null;
      const shadow = shadowFor(p, b.fields[p.name]);
      if (child || shadow) inputs[p.name] = { ...(shadow ? { shadow } : {}), ...(child ? { block: child } : {}) };
    } else if (p.kind === "stack") {
      const chain = chainState(b.stacks[p.name] ?? []);
      if (chain) inputs[p.name] = { block: chain };
    }
  }
  return { type: b.type, id: b.id, fields, inputs };
}

function chainState(list: Block[]): State | null {
  let head: State | null = null;
  let tail: State | null = null;
  for (const b of list) {
    const s = blockState(b);
    if (!s) continue;
    if (tail) tail.next = { block: s };
    else head = s;
    tail = s;
  }
  return head;
}

/** Hodisa steki uchun ish maydoni holati (saqlangan holat bo'lmasa). */
export function stackToWorkspaceState(stack: Block[]): State {
  const hat: State = { type: EVENT_HAT, id: "hat", x: 40, y: 40, deletable: false };
  const chain = chainState(stack);
  if (chain) hat.next = { block: chain };
  return { blocks: { languageVersion: 0, blocks: [hat] } };
}

// ---------------------------------------------------------------- Blockly -> Model

function toModel(b: Blockly.Block): Block | null {
  const spec = blockSpecOf(b.type);
  if (!spec) return null;
  const m: Block = { id: b.id || newId(), type: b.type, fields: {}, inputs: {}, stacks: {} };
  for (const p of spec.parts) {
    if (p.kind === "field") {
      const v = b.getFieldValue(p.name);
      if (v !== null && v !== "") m.fields[p.name] = v;
    } else if (p.kind === "input") {
      const conn = b.getInput(p.name)?.connection;
      const target = conn?.targetBlock() ?? null;
      if (target && (target.type === NUM || target.type === TEXT)) {
        m.fields[p.name] = String(target.getFieldValue("V") ?? "");
      } else if (target) {
        const child = toModel(target);
        if (child) m.inputs[p.name] = child;
        // Ustidan yopilgan shadow ning qiymatini ham saqlaymiz.
        const sh = conn?.getShadowState() as { fields?: { V?: unknown } } | null;
        if (sh?.fields?.V !== undefined) m.fields[p.name] = String(sh.fields.V);
      }
    } else if (p.kind === "stack") {
      m.stacks[p.name] = chainToModel(b.getInputTargetBlock(p.name));
    }
  }
  return m;
}

function chainToModel(first: Blockly.Block | null): Block[] {
  const out: Block[] = [];
  for (let b = first; b; b = b.getNextBlock()) {
    const m = toModel(b);
    if (m) out.push(m);
  }
  return out;
}

/** Ish maydonidagi hodisa (shlyapa) ostidagi bloklar -> model steki. */
export function workspaceToStack(ws: Blockly.Workspace): Block[] {
  const hat = ws.getTopBlocks(false).find((b) => b.type === EVENT_HAT);
  return hat ? chainToModel(hat.getNextBlock()) : [];
}

/** Shlyapa blok yozuvi (Sketchware: "When button1 clicked", "On activity create"). */
export function eventLabel(s: ScreenModel, key: string): string {
  if (key === "screen:init") return "On screen create";
  if (key === "screen:fab") return "When FAB clicked";
  const [id, ev] = key.split(":");
  const n = [...walk(s.root)].find((x) => x.id === id);
  if (!n) return key;
  const verb: Record<string, string> = {
    pressed: "clicked",
    tap: "clicked",
    changed: "changed",
    submitted: "submitted",
    itemTap: "item clicked",
  };
  return `When ${n.name} ${verb[ev] ?? ev}`;
}

/** Ro'yxatdagi (UI) o'zbekcha nom. */
export function eventTitle(s: ScreenModel, key: string): string {
  if (key === "screen:init") return t("On screen open");
  if (key === "screen:fab") return t("On FAB tap");
  const [id, ev] = key.split(":");
  const n = [...walk(s.root)].find((x) => x.id === id);
  if (!n) return key;
  const e = specOf(n.type).events.find((x) => x.key === ev);
  return `${n.name} · ${e?.label ?? ev}`;
}