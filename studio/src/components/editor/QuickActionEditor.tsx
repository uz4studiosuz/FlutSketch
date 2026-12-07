"use client";

import { useState } from "react";

import { specOf } from "@/lib/catalog";
import { allVars, createScreen, modeOf, newId, walk, type Block, type Project, type ScreenModel, type WidgetNode } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import * as tree from "@/lib/tree";
import { t } from "@/lib/i18n";

import { Icon, SectionTitle, TextInput, Toggle } from "../ui";
import { DataBindButton, findEnclosingList } from "./DataBindButton";
import { setMode } from "./Modes";

const EMPTY_SCREENS: ScreenModel[] = [];
const EMPTY_BLOCKS: Block[] = [];
const TEXT_TARGET_TYPES = new Set(["text", "button", "textfield", "listtile"]);
const shortLabel = (label: string) => label.replace(/\s*\(.*\)$/, "");

type QuickActionKind =
  | "open_detail"
  | "add_to_list"
  | "save_form"
  | "navigate"
  | "go_back"
  | "snackbar"
  | "dialog"
  | "bottom_sheet"
  | "open_url"
  | "call_phone"
  | "set_text"
  | "set_visible"
  | "set_theme"
  | "vibrate"
  | "send_email"
  | "send_sms"
  | "share"
  | "copy_text";

type ActionCat = "pages" | "messages" | "change" | "data" | "contact" | "device";

/** Simple, FlutterFlow-like groups of the quick actions (plain words). */
export const ACTION_CATS: { id: ActionCat; icon: string; label: string }[] = [
  { id: "pages", icon: "description", label: "Pages" },
  { id: "messages", icon: "chat_bubble_outline", label: "Messages" },
  { id: "change", icon: "edit", label: "Change the screen" },
  { id: "data", icon: "storage", label: "Data" },
  { id: "contact", icon: "call", label: "Links & contact" },
  { id: "device", icon: "smartphone", label: "Device" },
];

interface ActionMeta {
  kind: QuickActionKind;
  icon: string;
  label: string;
  cat: ActionCat;
  desc: string;
  listOnly?: boolean;
  formOnly?: boolean;
}

const ALL_ACTIONS: ActionMeta[] = [
  { kind: "navigate", icon: "open_in_new", label: "Open screen", cat: "pages", desc: "Go to another page of the app" },
  { kind: "go_back", icon: "arrow_back", label: "Go back", cat: "pages", desc: "Return to the previous page" },
  { kind: "open_detail", icon: "article", label: "Open detail screen", cat: "pages", desc: "Show the tapped row on its own page", listOnly: true },
  { kind: "snackbar", icon: "chat_bubble_outline", label: "Show message", cat: "messages", desc: "A short note at the bottom" },
  { kind: "dialog", icon: "web_asset", label: "Show popup", cat: "messages", desc: "A window with a title and text" },
  { kind: "bottom_sheet", icon: "call_to_action", label: "Bottom sheet", cat: "messages", desc: "A panel that slides up" },
  { kind: "set_text", icon: "edit_note", label: "Change text", cat: "change", desc: "Put new text into an element" },
  { kind: "set_visible", icon: "visibility", label: "Show / hide", cat: "change", desc: "Hide or show an element" },
  { kind: "set_theme", icon: "dark_mode", label: "Switch theme", cat: "change", desc: "Dark or light look" },
  { kind: "add_to_list", icon: "add_shopping_cart", label: "Add to list / cart", cat: "data", desc: "Put the tapped row into a list", listOnly: true },
  { kind: "save_form", icon: "save", label: "Save form to list", cat: "data", desc: "Store what the user typed", formOnly: true },
  { kind: "copy_text", icon: "content_copy", label: "Copy text", cat: "data", desc: "Copy to the clipboard" },
  { kind: "open_url", icon: "link", label: "Open link", cat: "contact", desc: "Website, Telegram, Instagram…" },
  { kind: "call_phone", icon: "call", label: "Call phone", cat: "contact", desc: "Dial a phone number" },
  { kind: "send_sms", icon: "sms", label: "Send SMS", cat: "contact", desc: "Open SMS with a number" },
  { kind: "send_email", icon: "mail", label: "Send email", cat: "contact", desc: "Open the mail app" },
  { kind: "share", icon: "share", label: "Share", cat: "contact", desc: "Send text through other apps" },
  { kind: "vibrate", icon: "vibration", label: "Vibrate", cat: "device", desc: "A short buzz" },
];

type QuickStep =
  | { kind: "open_detail"; listId: string; screen: string }
  | { kind: "add_to_list"; listId: string; listVar: string }
  | { kind: "save_form"; listVar: string; mappings: Record<string, string>; singleField: string; clearForm: boolean }
  | { kind: "navigate"; screen: string }
  | { kind: "go_back" }
  | { kind: "snackbar"; text: string }
  | { kind: "dialog"; title: string; text: string }
  | { kind: "bottom_sheet"; title: string; text: string }
  | { kind: "open_url"; url: string }
  | { kind: "call_phone"; phone: string }
  | { kind: "set_text"; widget: string; value: string }
  | { kind: "set_visible"; widget: string; show: boolean }
  | { kind: "set_theme"; mode: string }
  | { kind: "vibrate" }
  | { kind: "send_email"; email: string }
  | { kind: "send_sms"; phone: string }
  | { kind: "share"; text: string }
  | { kind: "copy_text"; text: string };

// ── Expression compiler / decompiler ({item.field}, {var.field}, {var}, mixed join) ──

function tokenToBlock(tok: string, listId: string | null): Block | null {
  if (listId && tok === "item") {
    return { id: newId(), type: "list_tapped", fields: { widget: listId, what: "item" }, inputs: {}, stacks: {} };
  }
  if (listId && tok === "index") {
    return { id: newId(), type: "list_tapped", fields: { widget: listId, what: "position" }, inputs: {}, stacks: {} };
  }
  if (listId && tok.startsWith("item.")) {
    return {
      id: newId(),
      type: "json_get",
      fields: { path: tok.slice(5) },
      inputs: { json: { id: newId(), type: "list_tapped", fields: { widget: listId, what: "item" }, inputs: {}, stacks: {} } },
      stacks: {},
    };
  }
  const dot = tok.indexOf(".");
  if (dot > 0) {
    return {
      id: newId(),
      type: "json_get",
      fields: { path: tok.slice(dot + 1) },
      inputs: { json: { id: newId(), type: "get_var", fields: { var: tok.slice(0, dot) }, inputs: {}, stacks: {} } },
      stacks: {},
    };
  }
  return { id: newId(), type: "get_var", fields: { var: tok }, inputs: {}, stacks: {} };
}

function setExprOnBlock(fields: Record<string, string>, inputs: Record<string, Block>, key: string, raw: string, listId: string | null) {
  const re = /\{([a-zA-Z][a-zA-Z0-9_]*(?:\.[A-Za-z0-9_.]+)?)\}/g;
  const parts: (string | Block)[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    if (m.index > last) parts.push(raw.slice(last, m.index));
    const blk = tokenToBlock(m[1], listId);
    parts.push(blk ?? m[0]);
    last = m.index + m[0].length;
  }
  if (last < raw.length) parts.push(raw.slice(last));

  if (parts.length === 0) {
    fields[key] = "";
    return;
  }
  if (parts.length === 1 && typeof parts[0] === "string") {
    fields[key] = parts[0];
    return;
  }
  if (parts.length === 1 && typeof parts[0] !== "string") {
    fields[key] = "";
    inputs[key] = parts[0];
    return;
  }
  // Fold left into nested `join` blocks.
  let acc: string | Block = parts[0];
  for (let i = 1; i < parts.length; i++) {
    const next = parts[i];
    const jf: Record<string, string> = {};
    const ji: Record<string, Block> = {};
    if (typeof acc === "string") jf.a = acc;
    else {
      jf.a = "";
      ji.a = acc;
    }
    if (typeof next === "string") jf.b = next;
    else {
      jf.b = "";
      ji.b = next;
    }
    acc = { id: newId(), type: "join", fields: jf, inputs: ji, stacks: {} };
  }
  fields[key] = "";
  inputs[key] = acc as Block;
}

function exprBlockToString(b: Block | undefined): string | null {
  if (!b) return null;
  if (b.type === "list_tapped") return b.fields.what === "position" ? "{index}" : "{item}";
  if (b.type === "get_var") return b.fields.var ? `{${b.fields.var}}` : null;
  if (b.type === "json_get") {
    const path = String(b.fields.path ?? "");
    if (!path || b.inputs.path) return null;
    const src = b.inputs.json;
    if (src?.type === "list_tapped" && src.fields.what !== "position") return `{item.${path}}`;
    if (src?.type === "get_var" && src.fields.var) return `{${src.fields.var}.${path}}`;
    return null;
  }
  if (b.type === "join") {
    const a = b.inputs.a ? exprBlockToString(b.inputs.a) : String(b.fields.a ?? "");
    const c = b.inputs.b ? exprBlockToString(b.inputs.b) : String(b.fields.b ?? "");
    if (a === null || c === null) return null;
    return `${a}${c}`;
  }
  return null;
}

function readExprField(b: Block, key: string): string | null {
  if (b.inputs[key]) return exprBlockToString(b.inputs[key]);
  return String(b.fields[key] ?? "");
}

function onlyAllowedInputs(b: Block, allowed: string[]): boolean {
  return Object.keys(b.inputs).every((k) => allowed.includes(k));
}

// ── Save-form JSON chain parser/builder ──

function parseJsonSetChain(b: Block): Record<string, string> | null {
  const out: Record<string, string> = {};
  let cur: Block | undefined = b;
  while (cur && cur.type === "json_set") {
    const key = String(cur.fields.key ?? "");
    const val = cur.inputs.value;
    if (!key || val?.type !== "get_text" || !val.fields.widget) return null;
    out[key] = String(val.fields.widget);
    if (cur.inputs.json) {
      cur = cur.inputs.json;
    } else if (String(cur.fields.json ?? "{}").trim() === "{}") {
      return out;
    } else {
      return null;
    }
  }
  return null;
}

function buildJsonSetChain(mappings: Record<string, string>): Block | null {
  const entries = Object.entries(mappings).filter(([, wid]) => Boolean(wid));
  if (entries.length === 0) return null;
  let cur: Block | null = null;
  for (const [key, wid] of entries) {
    const getText: Block = { id: newId(), type: "get_text", fields: { widget: wid }, inputs: {}, stacks: {} };
    cur = {
      id: newId(),
      type: "json_set",
      fields: { json: cur ? "" : "{}", key, value: "" },
      inputs: cur ? { json: cur, value: getText } : { value: getText },
      stacks: {},
    };
  }
  return cur;
}

// ── Stack ↔ QuickStep[] conversion ──

function parseStack(stack: Block[]): { checkForm: boolean; steps: QuickStep[] } | null {
  let checkForm = false;
  let inner = stack;
  if (
    stack.length === 1 &&
    stack[0].type === "if" &&
    stack[0].inputs.cond?.type === "form_valid" &&
    Object.keys(stack[0].inputs).length === 1
  ) {
    checkForm = true;
    inner = stack[0].stacks.do ?? [];
  }

  const steps: QuickStep[] = [];
  for (let i = 0; i < inner.length; i++) {
    const b = inner[i];
    const next = inner[i + 1];

    // 1) Master -> Detail: set_var("selectedItem", list_tapped(id, "item")) + navigate(screen)
    if (
      b.type === "set_var" &&
      b.fields.var === "selectedItem" &&
      b.inputs.value?.type === "list_tapped" &&
      b.inputs.value.fields.what !== "position" &&
      next?.type === "navigate" &&
      Object.keys(next.inputs).length === 0
    ) {
      steps.push({ kind: "open_detail", listId: String(b.inputs.value.fields.widget ?? ""), screen: String(next.fields.screen ?? "") });
      i++;
      continue;
    }

    // 2) Add tapped item to list / cart
    if (
      b.type === "list_add" &&
      onlyAllowedInputs(b, ["value"]) &&
      b.inputs.value?.type === "list_tapped" &&
      b.inputs.value.fields.what !== "position"
    ) {
      steps.push({ kind: "add_to_list", listId: String(b.inputs.value.fields.widget ?? ""), listVar: String(b.fields.var ?? "") });
      continue;
    }

    // 3) Save form to list / CMS (list_add with get_text or json_set chain, optional form_clear after)
    if (b.type === "list_add" && onlyAllowedInputs(b, ["value"]) && b.inputs.value) {
      const val = b.inputs.value;
      const clearForm = next?.type === "form_clear" && Object.keys(next.inputs).length === 0;
      if (val.type === "get_text") {
        steps.push({
          kind: "save_form",
          listVar: String(b.fields.var ?? ""),
          mappings: {},
          singleField: String(val.fields.widget ?? ""),
          clearForm,
        });
        if (clearForm) i++;
        continue;
      }
      if (val.type === "json_set") {
        const mappings = parseJsonSetChain(val);
        if (mappings) {
          steps.push({
            kind: "save_form",
            listVar: String(b.fields.var ?? ""),
            mappings,
            singleField: "",
            clearForm,
          });
          if (clearForm) i++;
          continue;
        }
      }
      return null;
    }

    // 4) Standard quick blocks (with optional { } expression inputs)
    switch (b.type) {
      case "navigate":
        if (Object.keys(b.inputs).length > 0) return null;
        steps.push({ kind: "navigate", screen: String(b.fields.screen ?? "") });
        break;
      case "go_back":
        if (Object.keys(b.inputs).length > 0) return null;
        steps.push({ kind: "go_back" });
        break;
      case "snackbar": {
        if (!onlyAllowedInputs(b, ["text"])) return null;
        const text = readExprField(b, "text");
        if (text === null) return null;
        steps.push({ kind: "snackbar", text });
        break;
      }
      case "dialog":
      case "bottom_sheet": {
        if (!onlyAllowedInputs(b, ["title", "text"])) return null;
        const title = readExprField(b, "title");
        const text = readExprField(b, "text");
        if (title === null || text === null) return null;
        steps.push({ kind: b.type, title, text });
        break;
      }
      case "open_url": {
        if (!onlyAllowedInputs(b, ["url"])) return null;
        const url = readExprField(b, "url");
        if (url === null) return null;
        if (url.startsWith("tel:")) steps.push({ kind: "call_phone", phone: url.slice(4) });
        else if (url.startsWith("mailto:")) steps.push({ kind: "send_email", email: url.slice(7) });
        else if (url.startsWith("sms:")) steps.push({ kind: "send_sms", phone: url.slice(4) });
        else steps.push({ kind: "open_url", url });
        break;
      }
      case "share":
      case "copy_clipboard": {
        if (!onlyAllowedInputs(b, ["text"])) return null;
        const text = readExprField(b, "text");
        if (text === null) return null;
        steps.push({ kind: b.type === "share" ? "share" : "copy_text", text });
        break;
      }
      case "set_text": {
        if (!onlyAllowedInputs(b, ["value"])) return null;
        const value = readExprField(b, "value");
        if (value === null) return null;
        steps.push({ kind: "set_text", widget: String(b.fields.widget ?? ""), value });
        break;
      }
      case "set_visible": {
        if (!onlyAllowedInputs(b, ["value"]) || b.inputs.value?.type !== "bool_lit") return null;
        steps.push({ kind: "set_visible", widget: String(b.fields.widget ?? ""), show: b.inputs.value.fields.value === "true" });
        break;
      }
      case "set_theme":
        if (Object.keys(b.inputs).length > 0) return null;
        steps.push({ kind: "set_theme", mode: String(b.fields.mode ?? "toggle") });
        break;
      case "vibrate":
        if (Object.keys(b.inputs).length > 0) return null;
        steps.push({ kind: "vibrate" });
        break;
      default:
        return null;
    }
  }
  return { checkForm, steps };
}

function compileSteps(steps: QuickStep[], checkForm: boolean, listId: string | null): Block[] {
  const blocks: Block[] = [];
  for (const st of steps) {
    switch (st.kind) {
      case "open_detail": {
        const lid = st.listId || listId || "";
        blocks.push({
          id: newId(),
          type: "set_var",
          fields: { var: "selectedItem", value: "" },
          inputs: { value: { id: newId(), type: "list_tapped", fields: { widget: lid, what: "item" }, inputs: {}, stacks: {} } },
          stacks: {},
        });
        blocks.push({ id: newId(), type: "navigate", fields: { screen: st.screen }, inputs: {}, stacks: {} });
        break;
      }
      case "add_to_list": {
        const lid = st.listId || listId || "";
        blocks.push({
          id: newId(),
          type: "list_add",
          fields: { var: st.listVar, value: "" },
          inputs: { value: { id: newId(), type: "list_tapped", fields: { widget: lid, what: "item" }, inputs: {}, stacks: {} } },
          stacks: {},
        });
        break;
      }
      case "save_form": {
        const chain = buildJsonSetChain(st.mappings);
        const valBlock: Block | undefined = chain
          ? chain
          : st.singleField
            ? { id: newId(), type: "get_text", fields: { widget: st.singleField }, inputs: {}, stacks: {} }
            : undefined;
        blocks.push({
          id: newId(),
          type: "list_add",
          fields: { var: st.listVar, value: "" },
          inputs: valBlock ? { value: valBlock } : {},
          stacks: {},
        });
        if (st.clearForm) {
          blocks.push({ id: newId(), type: "form_clear", fields: {}, inputs: {}, stacks: {} });
        }
        break;
      }
      case "navigate":
        blocks.push({ id: newId(), type: "navigate", fields: { screen: st.screen }, inputs: {}, stacks: {} });
        break;
      case "go_back":
        blocks.push({ id: newId(), type: "go_back", fields: {}, inputs: {}, stacks: {} });
        break;
      case "snackbar": {
        const fields: Record<string, string> = {};
        const inputs: Record<string, Block> = {};
        setExprOnBlock(fields, inputs, "text", st.text, listId);
        blocks.push({ id: newId(), type: "snackbar", fields, inputs, stacks: {} });
        break;
      }
      case "dialog":
      case "bottom_sheet": {
        const fields: Record<string, string> = {};
        const inputs: Record<string, Block> = {};
        setExprOnBlock(fields, inputs, "title", st.title, listId);
        setExprOnBlock(fields, inputs, "text", st.text, listId);
        blocks.push({ id: newId(), type: st.kind, fields, inputs, stacks: {} });
        break;
      }
      case "open_url": {
        const fields: Record<string, string> = {};
        const inputs: Record<string, Block> = {};
        setExprOnBlock(fields, inputs, "url", st.url, listId);
        blocks.push({ id: newId(), type: "open_url", fields, inputs, stacks: {} });
        break;
      }
      case "call_phone": {
        const fields: Record<string, string> = {};
        const inputs: Record<string, Block> = {};
        setExprOnBlock(fields, inputs, "url", `tel:${st.phone.replace(/^tel:/, "").trim()}`, listId);
        blocks.push({ id: newId(), type: "open_url", fields, inputs, stacks: {} });
        break;
      }
      case "set_text": {
        const fields: Record<string, string> = { widget: st.widget };
        const inputs: Record<string, Block> = {};
        setExprOnBlock(fields, inputs, "value", st.value, listId);
        blocks.push({ id: newId(), type: "set_text", fields, inputs, stacks: {} });
        break;
      }
      case "set_visible":
        blocks.push({
          id: newId(),
          type: "set_visible",
          fields: { widget: st.widget },
          inputs: { value: { id: newId(), type: "bool_lit", fields: { value: st.show ? "true" : "false" }, inputs: {}, stacks: {} } },
          stacks: {},
        });
        break;
      case "set_theme":
        blocks.push({ id: newId(), type: "set_theme", fields: { mode: st.mode }, inputs: {}, stacks: {} });
        break;
      case "vibrate":
        blocks.push({ id: newId(), type: "vibrate", fields: {}, inputs: {}, stacks: {} });
        break;
      case "send_email":
      case "send_sms": {
        const fields: Record<string, string> = {};
        const inputs: Record<string, Block> = {};
        const raw = st.kind === "send_email" ? `mailto:${st.email.replace(/^mailto:/, "").trim()}` : `sms:${st.phone.replace(/^sms:/, "").trim()}`;
        setExprOnBlock(fields, inputs, "url", raw, listId);
        blocks.push({ id: newId(), type: "open_url", fields, inputs, stacks: {} });
        break;
      }
      case "share":
      case "copy_text": {
        const fields: Record<string, string> = {};
        const inputs: Record<string, Block> = {};
        setExprOnBlock(fields, inputs, "text", st.text, listId);
        blocks.push({ id: newId(), type: st.kind === "share" ? "share" : "copy_clipboard", fields, inputs, stacks: {} });
        break;
      }
    }
  }
  if (checkForm && blocks.length > 0) {
    return [
      {
        id: newId(),
        type: "if",
        fields: {},
        inputs: { cond: { id: newId(), type: "form_valid", fields: {}, inputs: {}, stacks: {} } },
        stacks: { do: blocks },
      },
    ];
  }
  return blocks;
}

/** Creates a ready-to-use detail screen pre-bound to {selectedItem.<field>}. */
function buildDetailScreen(project: Project, listNode: WidgetNode | null): ScreenModel {
  const existing = new Set(project.screens.map((s) => s.name));
  let idx = 1;
  let name = "detail";
  while (existing.has(name)) {
    idx++;
    name = `detail${idx}`;
  }
  const s = createScreen(name, t("Details"));
  const srcName = String(listNode?.props.source ?? "");
  const cms = (project.collections ?? []).find((c) => c.name === srcName);
  const api = (project.dataSources ?? []).find((d) => d.name === srcName);
  const fields: { name: string; type: string }[] = cms
    ? cms.fields
    : (api?.fields ?? []).map((f) => ({ name: f, type: /img|image|photo|avatar|thumb|icon|url/i.test(f) ? "image" : "text" }));

  const imgField = fields.find((f) => f.type === "image");
  const textFields = fields.filter((f) => f.type !== "image");
  const titleField = textFields[0]?.name ?? "title";
  const subFields = textFields.slice(1, 4);

  if (imgField) {
    const img = tree.createNode(s, "image");
    img.props.url = `{selectedItem.${imgField.name}}`;
    img.props.height = 220;
    img.props.radius = 14;
    s.root.children.push(img);
  }
  const heading = tree.createNode(s, "text");
  heading.props.text = `{selectedItem.${titleField}}`;
  heading.props.fontSize = 22;
  heading.props.weight = "w700";
  s.root.children.push(heading);

  if (subFields.length > 0) {
    for (const f of subFields) {
      const tx = tree.createNode(s, "text");
      tx.props.text = `{selectedItem.${f.name}}`;
      tx.props.fontSize = f.type === "number" ? 18 : 15;
      if (f.type === "number") tx.props.weight = "w600";
      s.root.children.push(tx);
    }
  } else {
    const desc = tree.createNode(s, "text");
    desc.props.text = "{selectedItem.description}";
    desc.props.fontSize = 15;
    s.root.children.push(desc);
  }
  return s;
}

/** One-shot hint to auto-open the action picker right after wrapping a widget in GestureDetector. */
export const autoOpenQuickPicker: { nodeId: string | null } = { nodeId: null };

/** Visual, no-Blockly multi-step action editor with { } data binding, Master->Detail, and Form save. */
export default function QuickActionEditor({
  eventKey,
  node,
  title,
  bare,
}: {
  eventKey: string;
  node?: WidgetNode | null;
  title?: string;
  /** Inside the Simple "Actions" tab: no collapsible header, a flow look. */
  bare?: boolean;
}) {
  const screen = useScreen();
  const project = useEditor((s) => s.project);
  const screens = project?.screens ?? EMPTY_SCREENS;
  const currentScreenId = useEditor((s) => s.screenId);
  const simple = useEditor((s) => modeOf(s.project) === "simple");
  const { mutate, openEvent } = useEditor.getState();

  const [open, setOpen] = useState(true);
  const [adding, setAdding] = useState(() => {
    if (node && autoOpenQuickPicker.nodeId === node.id) {
      autoOpenQuickPicker.nodeId = null;
      return true;
    }
    return false;
  });
  const [replacingIdx, setReplacingIdx] = useState<number | null>(null);
  const [folded, setFolded] = useState<Set<number>>(() => new Set());

  const stack = screen.events[eventKey] ?? EMPTY_BLOCKS;
  const otherScreens = screens.filter((s) => s.kind !== "component" && s.id !== currentScreenId);
  const screenWidgets = [...walk(screen.root)].filter((n) => n.id !== screen.root.id);
  const textWidgets = screenWidgets.filter((n) => TEXT_TARGET_TYPES.has(n.type));
  const textFields = screenWidgets.filter((n) => n.type === "textfield");
  const hasValidation = textFields.some((n) => n.props.validate && n.props.validate !== "none");
  const listVars = allVars(project, screen).filter((v) => v.type === "list");

  const listNode = findEnclosingList(screen, node ?? null, true);
  const listId = listNode?.id ?? null;

  const parsed = parseStack(stack);
  const isCustom = parsed === null;
  const checkForm = parsed?.checkForm ?? false;
  const steps = parsed?.steps ?? [];

  const availableActions = ALL_ACTIONS.filter((a) => {
    if (a.listOnly && !listId) return false;
    if (a.formOnly && textFields.length === 0) return false;
    return true;
  });

  const commitSteps = (nextSteps: QuickStep[], nextCheckForm = checkForm, coalesce?: string) => {
    mutate((p, s) => {
      // Ensure global `selectedItem` exists whenever `open_detail` is used.
      if (nextSteps.some((st) => st.kind === "open_detail")) {
        p.globals ??= [];
        if (!p.globals.some((g) => g.name === "selectedItem")) {
          p.globals.push({ name: "selectedItem", type: "text", initial: "{}" });
        }
      }
      const compiled = compileSteps(nextSteps, nextCheckForm, listId);
      if (compiled.length === 0) delete s.events[eventKey];
      else s.events[eventKey] = compiled;
      if (p.blockly) delete p.blockly[`${s.id}|${eventKey}`];
    }, coalesce);
  };

  const makeDefaultStep = (kind: QuickActionKind): QuickStep => {
    const srcName = String(listNode?.props.source ?? "");
    const cms = (project?.collections ?? []).find((c) => c.name === srcName);
    const firstField = cms?.fields.find((f) => f.type !== "image")?.name ?? (project?.dataSources ?? []).find((d) => d.name === srcName)?.fields?.[0];
    const defaultItemTitle = listId && firstField ? `{item.${firstField}}` : t("Notice");

    switch (kind) {
      case "open_detail":
        return { kind: "open_detail", listId: listId ?? "", screen: otherScreens[0]?.id ?? "" };
      case "add_to_list": {
        const target = listVars.find((v) => v.name !== srcName)?.name ?? listVars[0]?.name ?? "";
        return { kind: "add_to_list", listId: listId ?? "", listVar: target };
      }
      case "save_form": {
        const targetVar = listVars[0]?.name ?? "";
        const targetCms = (project?.collections ?? []).find((c) => c.name === targetVar);
        const mappings: Record<string, string> = {};
        if (targetCms) {
          targetCms.fields.forEach((f, idx) => {
            if (textFields[idx]) mappings[f.name] = textFields[idx].id;
          });
        }
        return {
          kind: "save_form",
          listVar: targetVar,
          mappings,
          singleField: targetCms ? "" : (textFields[0]?.id ?? ""),
          clearForm: true,
        };
      }
      case "navigate":
        return { kind: "navigate", screen: otherScreens[0]?.id ?? "" };
      case "go_back":
        return { kind: "go_back" };
      case "snackbar":
        return { kind: "snackbar", text: listId && firstField ? `{item.${firstField}}` : t("Done!") };
      case "dialog":
        return { kind: "dialog", title: defaultItemTitle, text: t("Action completed.") };
      case "bottom_sheet":
        return { kind: "bottom_sheet", title: defaultItemTitle, text: t("More information here.") };
      case "open_url":
        return { kind: "open_url", url: "https://t.me/" };
      case "call_phone":
        return { kind: "call_phone", phone: "+998901234567" };
      case "set_text":
        return { kind: "set_text", widget: textWidgets[0]?.id ?? "", value: t("Updated!") };
      case "set_visible":
        return { kind: "set_visible", widget: screenWidgets[0]?.id ?? "", show: false };
      case "set_theme":
        return { kind: "set_theme", mode: "toggle" };
      case "vibrate":
        return { kind: "vibrate" };
      case "send_email":
        return { kind: "send_email", email: "info@example.com" };
      case "send_sms":
        return { kind: "send_sms", phone: "+998901234567" };
      case "share":
        return { kind: "share", text: listId && firstField ? `{item.${firstField}}` : t("Check out this app!") };
      case "copy_text":
        return { kind: "copy_text", text: listId && firstField ? `{item.${firstField}}` : t("Copied text") };
    }
  };

  const pickAction = (kind: QuickActionKind) => {
    const fresh = makeDefaultStep(kind);
    if (replacingIdx !== null) {
      const next = [...steps];
      next[replacingIdx] = fresh;
      commitSteps(next);
      setReplacingIdx(null);
    } else {
      commitSteps([...steps, fresh]);
      setAdding(false);
    }
  };

  const updateStep = (idx: number, nextStep: QuickStep, coalesce?: string) => {
    const next = [...steps];
    next[idx] = nextStep;
    commitSteps(next, checkForm, coalesce);
  };

  const moveStep = (idx: number, d: number) => {
    const j = idx + d;
    if (j < 0 || j >= steps.length) return;
    const next = [...steps];
    [next[idx], next[j]] = [next[j], next[idx]];
    commitSteps(next);
  };

  const removeStep = (idx: number) => {
    const next = steps.filter((_, i) => i !== idx);
    commitSteps(next, next.length === 0 ? false : checkForm);
    if (replacingIdx === idx) setReplacingIdx(null);
  };

  const createDetailScreenForStep = (idx: number, step: Extract<QuickStep, { kind: "open_detail" }>) => {
    mutate((p, s) => {
      p.globals ??= [];
      if (!p.globals.some((g) => g.name === "selectedItem")) {
        p.globals.push({ name: "selectedItem", type: "text", initial: "{}" });
      }
      const detail = buildDetailScreen(p, listNode);
      p.screens.push(detail);
      const next = [...steps];
      next[idx] = { ...step, screen: detail.id };
      s.events[eventKey] = compileSteps(next, checkForm, listId);
      if (p.blockly) delete p.blockly[`${s.id}|${eventKey}`];
    });
  };

  const createCartListForStep = (idx: number, step: Extract<QuickStep, { kind: "add_to_list" }>) => {
    mutate((p, s) => {
      p.globals ??= [];
      let name = "cart";
      let i = 1;
      const used = new Set(allVars(p, s).map((v) => v.name));
      while (used.has(name)) {
        i++;
        name = `cart${i}`;
      }
      p.globals.push({ name, type: "list", initial: "" });
      const next = [...steps];
      next[idx] = { ...step, listVar: name };
      s.events[eventKey] = compileSteps(next, checkForm, listId);
      if (p.blockly) delete p.blockly[`${s.id}|${eventKey}`];
    });
  };

  const openInLogic = () => {
    if (simple) setMode("pro");
    openEvent(eventKey);
  };

  const bindField = (
    label: string,
    val: string,
    onVal: (v: string) => void,
    placeholder?: string,
    replace = false,
  ) => (
    <label className="block">
      <span className="field-label">{label}</span>
      <div className="flex items-start gap-1.5">
        <div className="min-w-0 flex-1">
          <TextInput value={val} placeholder={placeholder} onChange={onVal} />
        </div>
        <DataBindButton
          node={node ?? null}
          listNodeOverride={listNode}
          value={val}
          replace={replace}
          compact
          onPick={(expr) => {
            onVal(replace || !val ? expr : `${val}${val.endsWith(" ") ? "" : " "}${expr}`);
          }}
        />
      </div>
    </label>
  );

  return (
    <section className={bare ? "" : "border-b border-line px-4 py-3.5 last:border-0"}>
      {!bare && (
        <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left">
          <SectionTitle>{title ?? t("On tap action")}</SectionTitle>
          <Icon name={open ? "expand_less" : "expand_more"} size={16} className="text-faint" />
        </button>
      )}
      {(open || bare) && (
        <div className={bare ? "space-y-2.5" : "mt-3 space-y-2.5"}>
          {isCustom ? (
            <div className="rounded-xl border border-line bg-panel-2 p-3">
              <div className="flex items-center gap-2 text-[12.5px] font-medium">
                <Icon name="bolt" size={16} fill className="text-amber-500" />
                <span className="flex-1">{t("Custom logic ({n} blocks)", { n: stack.length })}</span>
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={openInLogic}
                  className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-panel text-[12px] font-medium text-text shadow-card ring-1 ring-line transition hover:border-accent"
                >
                  <Icon name="extension" size={15} /> {t("Open in Logic editor")}
                </button>
                <button
                  type="button"
                  onClick={() => commitSteps([], false)}
                  title={t("Clear")}
                  className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-panel-3 hover:text-danger"
                >
                  <Icon name="delete" size={16} />
                </button>
              </div>
            </div>
          ) : (
            <>
              {(hasValidation || checkForm) && steps.length > 0 && (
                <div className="flex items-center gap-2.5 rounded-xl border border-line bg-panel-2/70 px-3 py-2">
                  <Icon name="verified_user" size={16} className="shrink-0 text-accent" />
                  <span className="flex-1 text-[12px] font-medium">{t("Check form first")}</span>
                  <Toggle value={checkForm} onChange={(v) => commitSteps(steps, v)} />
                </div>
              )}

              {bare && steps.length > 0 && (
                <div className="flex items-center gap-2 text-[11.5px] font-medium text-muted">
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-500/15">
                    <Icon name="bolt" size={14} fill />
                  </span>
                  {title ?? t("When tapped")}
                  <span className="text-faint">· {t("{n} steps run in order", { n: steps.length })}</span>
                </div>
              )}
              {steps.map((step, idx) => {
                const meta = ALL_ACTIONS.find((a) => a.kind === step.kind);
                const isReplacing = replacingIdx === idx;
                const isFolded = folded.has(idx) && !isReplacing;
                const fold = () =>
                  setFolded((f) => {
                    const n = new Set(f);
                    if (n.has(idx)) n.delete(idx);
                    else n.add(idx);
                    return n;
                  });
                return (
                  <div key={idx} className={`relative ${bare ? "pl-8" : ""}`}>
                    {bare && (
                      <>
                        <span className="absolute bottom-[-10px] left-[11px] top-0 w-px bg-line-strong" aria-hidden />
                        <span className="absolute left-0 top-2.5 grid h-6 w-6 place-items-center rounded-full bg-accent text-[11px] font-semibold text-accent-fg">
                          {idx + 1}
                        </span>
                      </>
                    )}
                  <div className="group/step space-y-2.5 rounded-xl border border-line bg-panel-2/40 p-2.5">
                    <div className="flex items-center gap-2">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-accent-soft text-accent">
                        <Icon name={meta?.icon ?? "bolt"} size={14} />
                      </span>
                      <button type="button" onClick={fold} className="min-w-0 flex-1 text-left">
                        <span className="block truncate text-[12.5px] font-semibold text-text">
                          {!bare && steps.length > 1 ? `${idx + 1}. ` : ""}
                          {t(meta?.label ?? "Action")}
                        </span>
                        {isFolded && <span className="block truncate text-[11px] text-muted">{stepSummary(step, screens, screenWidgets)}</span>}
                      </button>
                      {steps.length > 1 && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveStep(idx, -1)}
                            title={t("Move up")}
                            className="hidden h-6 w-6 place-items-center rounded-md text-muted hover:bg-panel hover:text-text disabled:opacity-30 group-hover/step:grid"
                          >
                            <Icon name="arrow_upward" size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === steps.length - 1}
                            onClick={() => moveStep(idx, 1)}
                            title={t("Move down")}
                            className="hidden h-6 w-6 place-items-center rounded-md text-muted hover:bg-panel hover:text-text disabled:opacity-30 group-hover/step:grid"
                          >
                            <Icon name="arrow_downward" size={14} />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAdding(false);
                          setReplacingIdx(isReplacing ? null : idx);
                        }}
                        className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-accent hover:bg-panel"
                      >
                        {isReplacing ? t("Close") : t("Change")}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeStep(idx)}
                        title={t("Delete")}
                        className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-panel hover:text-danger"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>

                    {isReplacing && (
                      <ActionChooser actions={availableActions} activeKind={step.kind} onPick={pickAction} />
                    )}
                    {!isFolded && (<>

                    {step.kind === "open_detail" && (
                      <div className="space-y-2">
                        <div className="block">
                          <span className="field-label">{t("Detail screen")}</span>
                          {otherScreens.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => createDetailScreenForStep(idx, step)}
                              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-accent bg-accent-soft/60 text-[12px] font-semibold text-accent-ink transition hover:bg-accent-soft"
                            >
                              <Icon name="add" size={16} /> {t("Create detail screen")}
                            </button>
                          ) : (
                            <div className="flex gap-1.5">
                              <select
                                className="field"
                                value={step.screen}
                                onChange={(e) => updateStep(idx, { ...step, screen: e.target.value })}
                              >
                                <option value="">{t("— choose —")}</option>
                                {otherScreens.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    → {s.title || s.name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => createDetailScreenForStep(idx, step)}
                                title={t("Create detail screen")}
                                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line-strong bg-panel text-accent hover:border-accent"
                              >
                                <Icon name="add" size={17} />
                              </button>
                            </div>
                          )}
                        </div>
                        <p className="text-[11px] leading-snug text-muted">
                          {t("Saves tapped item to selectedItem — bind {selectedItem.field} on the detail screen.")}
                        </p>
                      </div>
                    )}

                    {step.kind === "add_to_list" && (
                      <label className="block">
                        <span className="field-label">{t("Target list")}</span>
                        <div className="flex gap-1.5">
                          <select
                            className="field"
                            value={step.listVar}
                            onChange={(e) => updateStep(idx, { ...step, listVar: e.target.value })}
                          >
                            <option value="">{t("— choose —")}</option>
                            {listVars.map((v) => (
                              <option key={v.name} value={v.name}>
                                {v.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => createCartListForStep(idx, step)}
                            title={t("New cart list")}
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line-strong bg-panel text-accent hover:border-accent"
                          >
                            <Icon name="add" size={17} />
                          </button>
                        </div>
                      </label>
                    )}

                    {step.kind === "save_form" && (() => {
                      const targetCms = (project?.collections ?? []).find((c) => c.name === step.listVar);
                      return (
                        <div className="space-y-2">
                          <label className="block">
                            <span className="field-label">{t("Target list / CMS")}</span>
                            <select
                              className="field"
                              value={step.listVar}
                              onChange={(e) => {
                                const nextVar = e.target.value;
                                const nextCms = (project?.collections ?? []).find((c) => c.name === nextVar);
                                const nextMap: Record<string, string> = {};
                                if (nextCms) {
                                  nextCms.fields.forEach((f, i2) => {
                                    if (textFields[i2]) nextMap[f.name] = textFields[i2].id;
                                  });
                                }
                                updateStep(idx, {
                                  ...step,
                                  listVar: nextVar,
                                  mappings: nextMap,
                                  singleField: nextCms ? "" : (step.singleField || textFields[0]?.id || ""),
                                });
                              }}
                            >
                              <option value="">{t("— choose —")}</option>
                              {listVars.map((v) => (
                                <option key={v.name} value={v.name}>
                                  {v.name}
                                </option>
                              ))}
                            </select>
                          </label>

                          {targetCms ? (
                            <div className="space-y-1.5">
                              <span className="field-label">{t("Field mapping")}</span>
                              {targetCms.fields.map((f) => (
                                <div key={f.name} className="flex items-center gap-1.5">
                                  <span className="w-20 shrink-0 truncate text-[11.5px] font-medium text-muted">{f.name}</span>
                                  <select
                                    className="field !h-8 !text-[12px]"
                                    value={step.mappings[f.name] ?? ""}
                                    onChange={(e) =>
                                      updateStep(idx, { ...step, mappings: { ...step.mappings, [f.name]: e.target.value } })
                                    }
                                  >
                                    <option value="">{t("— skip —")}</option>
                                    {textFields.map((tf) => (
                                      <option key={tf.id} value={tf.id}>
                                        {String(tf.props.label || tf.props.hint || tf.name)}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <label className="block">
                              <span className="field-label">{t("Text field")}</span>
                              <select
                                className="field"
                                value={step.singleField}
                                onChange={(e) => updateStep(idx, { ...step, singleField: e.target.value })}
                              >
                                <option value="">{t("— choose —")}</option>
                                {textFields.map((tf) => (
                                  <option key={tf.id} value={tf.id}>
                                    {String(tf.props.label || tf.props.hint || tf.name)}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}

                          <div className="flex items-center gap-2 pt-0.5">
                            <span className="flex-1 text-[12px] font-medium">{t("Clear form after saving")}</span>
                            <Toggle value={step.clearForm} onChange={(v) => updateStep(idx, { ...step, clearForm: v })} />
                          </div>
                        </div>
                      );
                    })()}

                    {step.kind === "navigate" && (
                      <label className="block">
                        <span className="field-label">{t("Target screen")}</span>
                        {otherScreens.length === 0 ? (
                          <p className="rounded-lg bg-panel px-2.5 py-2 text-[11.5px] text-muted">
                            {t("Create a second screen in the top bar first.")}
                          </p>
                        ) : (
                          <select
                            className="field"
                            value={step.screen}
                            onChange={(e) => updateStep(idx, { ...step, screen: e.target.value })}
                          >
                            <option value="">{t("— choose —")}</option>
                            {otherScreens.map((s) => (
                              <option key={s.id} value={s.id}>
                                → {s.title || s.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </label>
                    )}

                    {step.kind === "snackbar" &&
                      bindField(t("Message"), step.text, (v) => updateStep(idx, { ...step, text: v }, `quick.${eventKey}.${idx}.text`))}

                    {(step.kind === "dialog" || step.kind === "bottom_sheet") && (
                      <>
                        {bindField(t("Title"), step.title, (v) => updateStep(idx, { ...step, title: v }, `quick.${eventKey}.${idx}.title`))}
                        {bindField(t("Message"), step.text, (v) => updateStep(idx, { ...step, text: v }, `quick.${eventKey}.${idx}.text`))}
                      </>
                    )}

                    {step.kind === "open_url" &&
                      bindField(
                        t("Link, Telegram or email"),
                        step.url,
                        (v) => updateStep(idx, { ...step, url: v }, `quick.${eventKey}.${idx}.url`),
                        "https://t.me/... · mailto:...",
                        true,
                      )}

                    {step.kind === "call_phone" &&
                      bindField(
                        t("Phone number"),
                        step.phone,
                        (v) => updateStep(idx, { ...step, phone: v }, `quick.${eventKey}.${idx}.phone`),
                        "+998 90 123 45 67",
                        true,
                      )}

                    {step.kind === "set_text" && (
                      <>
                        <label className="block">
                          <span className="field-label">{t("Widget")}</span>
                          <select
                            className="field"
                            value={step.widget}
                            onChange={(e) => updateStep(idx, { ...step, widget: e.target.value })}
                          >
                            <option value="">{t("— choose —")}</option>
                            {textWidgets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {String(w.props.text ?? w.props.label ?? w.name).slice(0, 28)} ({w.name})
                              </option>
                            ))}
                          </select>
                        </label>
                        {bindField(t("New text"), step.value, (v) => updateStep(idx, { ...step, value: v }, `quick.${eventKey}.${idx}.value`))}
                      </>
                    )}

                    {step.kind === "set_visible" && (
                      <>
                        <label className="block">
                          <span className="field-label">{t("Widget")}</span>
                          <select
                            className="field"
                            value={step.widget}
                            onChange={(e) => updateStep(idx, { ...step, widget: e.target.value })}
                          >
                            <option value="">{t("— choose —")}</option>
                            {screenWidgets.map((w) => (
                              <option key={w.id} value={w.id}>
                                {shortLabel(specOf(w.type).hint || specOf(w.type).label)} · {w.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="flex items-center gap-2">
                          <span className="flex-1 text-[12px] font-medium">{t("Show widget")}</span>
                          <Toggle value={step.show} onChange={(v) => updateStep(idx, { ...step, show: v })} />
                        </div>
                      </>
                    )}

                    {step.kind === "set_theme" && (
                      <label className="block">
                        <span className="field-label">{t("Theme mode")}</span>
                        <select
                          className="field"
                          value={step.mode}
                          onChange={(e) => updateStep(idx, { ...step, mode: e.target.value })}
                        >
                          <option value="toggle">{t("Toggle dark / light")}</option>
                          <option value="dark">{t("Dark")}</option>
                          <option value="light">{t("Light")}</option>
                        </select>
                      </label>
                    )}

                    {step.kind === "send_email" &&
                      bindField(
                        t("Email address"),
                        step.email,
                        (v) => updateStep(idx, { ...step, email: v }, `quick.${eventKey}.${idx}.email`),
                        "info@example.com",
                        true,
                      )}

                    {step.kind === "send_sms" &&
                      bindField(
                        t("Phone number"),
                        step.phone,
                        (v) => updateStep(idx, { ...step, phone: v }, `quick.${eventKey}.${idx}.phone`),
                        "+998 90 123 45 67",
                        true,
                      )}

                    {(step.kind === "share" || step.kind === "copy_text") &&
                      bindField(t("Text"), step.text, (v) => updateStep(idx, { ...step, text: v }, `quick.${eventKey}.${idx}.text`))}
                    </>)}
                  </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setReplacingIdx(null);
                  setAdding((v) => !v);
                }}
                data-testid="quick-add-action"
                className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border text-[12.5px] font-medium transition ${
                  adding
                    ? "border-accent bg-accent-soft text-accent-ink"
                    : "border-dashed border-line-strong bg-panel-2/50 text-muted hover:border-accent hover:text-text"
                }`}
              >
                <Icon name={adding ? "close" : steps.length === 0 ? "bolt" : "add"} size={16} />
                {adding ? t("Close") : steps.length === 0 ? (eventKey.endsWith(":changed") ? t("Add an action") : t("Add tap action")) : t("Add another action")}
              </button>

              {adding && <ActionChooser actions={availableActions} onPick={pickAction} />}

              {!simple && (
                <button
                  type="button"
                  onClick={openInLogic}
                  className="flex items-center gap-1.5 text-[12px] font-medium text-muted transition hover:text-accent"
                >
                  <Icon name="extension" size={14} /> {t("More logic in Blocks…")}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

/** One line describing a folded step, e.g. "→ Details" or "“Saved!”". */
function stepSummary(step: QuickStep, screens: ScreenModel[], widgets: WidgetNode[]): string {
  const scr = (id: string) => {
    const x = screens.find((s) => s.id === id);
    return x ? `→ ${x.title || x.name}` : t("— choose —");
  };
  const wid = (id: string) => widgets.find((w) => w.id === id)?.name ?? t("— choose —");
  switch (step.kind) {
    case "navigate":
    case "open_detail":
      return scr(step.screen);
    case "go_back":
      return t("Previous page");
    case "snackbar":
      return `“${step.text}”`;
    case "dialog":
    case "bottom_sheet":
      return `“${step.title}”`;
    case "open_url":
      return step.url;
    case "call_phone":
    case "send_sms":
      return step.phone;
    case "send_email":
      return step.email;
    case "share":
    case "copy_text":
      return `“${step.text}”`;
    case "set_text":
      return `${wid(step.widget)} = “${step.value}”`;
    case "set_visible":
      return `${wid(step.widget)} · ${step.show ? t("Show") : t("Hide")}`;
    case "set_theme":
      return step.mode;
    case "add_to_list":
    case "save_form":
      return step.listVar ? `→ ${step.listVar}` : t("— choose —");
    case "vibrate":
      return "";
  }
}

/** Search + plain categories: a beginner-friendly version of FlutterFlow's action picker. */
function ActionChooser({
  actions,
  activeKind,
  onPick,
}: {
  actions: ActionMeta[];
  activeKind?: QuickActionKind;
  onPick: (k: QuickActionKind) => void;
}) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const shown = query
    ? actions.filter((a) => `${t(a.label)} ${t(a.desc)} ${a.label}`.toLowerCase().includes(query))
    : actions;
  return (
    <div className="rounded-xl border border-line bg-panel-2/60 p-2" data-testid="action-chooser">
      <div className="relative mb-2">
        <Icon name="search" size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("What should happen?")}
          className="field !h-8 !pl-8 !text-[12px]"
        />
      </div>
      <div className="max-h-[340px] space-y-2.5 overflow-auto pr-0.5">
        {ACTION_CATS.map((c) => {
          const list = shown.filter((a) => a.cat === c.id);
          if (list.length === 0) return null;
          return (
            <div key={c.id}>
              <div className="mb-1 flex items-center gap-1.5 px-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-faint">
                <Icon name={c.icon} size={13} /> {t(c.label)}
              </div>
              <div className="space-y-1">
                {list.map((a) => {
                  const active = activeKind === a.kind;
                  return (
                    <button
                      key={a.kind}
                      type="button"
                      onClick={() => onPick(a.kind)}
                      className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left transition ${
                        active
                          ? "border-accent bg-accent-soft text-accent-ink"
                          : "border-line bg-panel text-text hover:border-accent/50 hover:bg-accent-soft/40"
                      }`}
                    >
                      <Icon name={a.icon} size={17} className={active ? "text-accent" : "text-muted"} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-medium">{t(a.label)}</span>
                        <span className="block truncate text-[10.5px] text-faint">{t(a.desc)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        {shown.length === 0 && <p className="px-1 py-3 text-center text-[12px] text-muted">{t("Nothing found")}</p>}
      </div>
    </div>
  );
}
