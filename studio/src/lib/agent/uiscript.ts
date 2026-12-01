// UI script: an indented, one-widget-per-line way for the agent to write widget trees
// (no nested JSON). Also used to show the tree back to the model in the same short form.
//
//   card loginCard pad=20 round=20 shadow=md
//     column spacing=12
//       text title "Xush kelibsiz" fontSize=26 weight=w700
//       textfield emailInput "Email" prefixIcon=email keyboard=email
//       button loginBtn "Kirish" icon=login w=fill
//
// Line: type [name] ["main text"] key=value …   (children are indented by 2 spaces)
// Shorthands: bg=#hex bg2=#hex grad=diagonal pad=16 | pad=12,16 | pad=t,r,b,l margin=… round=16
//             border=1 borderColor=#hex shadow=sm|md|lg w=200|fill h=120|fill opacity=80 blur=12 hide=mobile
//             x=10 y=20 (free canvas) link=screenName (prototype)

import { catalog, specOf } from "../catalog";
import type { WidgetNode } from "../model";
import { ScriptError } from "./script";

export interface UiNode {
  type: string;
  name?: string;
  props: Record<string, unknown>;
  children: UiNode[];
}

/** Which prop a bare "quoted text" fills for each widget type. */
const MAIN: Record<string, string> = {
  text: "text",
  richtext: "text",
  button: "text",
  textfield: "hint",
  listtile: "text",
  chip: "label",
  image: "url",
  avatar: "text",
  icon: "icon",
  iconbutton: "icon",
  choicechips: "options",
  segmented: "options",
  dropdown: "options",
  tabs: "options",
  radio: "options",
  stepper: "options",
  tooltip: "message",
  badge: "text",
  expansion: "title",
  qr: "data",
  lottie: "url",
  video: "url",
  webview: "url",
  datefield: "label",
  code: "code",
};

function value(raw: string): unknown {
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  if (raw === "true" || raw === "false") return raw === "true";
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) return raw.slice(1, -1).replace(/\\n/g, "\n").replace(/\\(["'])/g, "$1");
  return raw;
}

/** Splits a line into tokens; quoted strings (with spaces) and key="quoted value" stay whole. */
function tokens(line: string, n: number): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] === " ") {
      i++;
      continue;
    }
    let j = i;
    let q: string | null = null;
    while (j < line.length && (q || line[j] !== " ")) {
      if (!q && (line[j] === '"' || line[j] === "'")) q = line[j];
      else if (q && line[j] === "\\") j++;
      else if (q && line[j] === q) q = null;
      j++;
    }
    if (q) throw new ScriptError(`${n}-qator: qo'shtirnoq yopilmagan`);
    out.push(line.slice(i, j));
    i = j;
  }
  return out;
}

const sides = (v: string, prefix: string): Record<string, number> => {
  const p = v.split(",").map((x) => Number(x.trim()));
  if (p.some((x) => !Number.isFinite(x))) return {};
  const [t, r = t, b = t, l = r] = p.length === 2 ? [p[0], p[1], p[0], p[1]] : p;
  return { [`${prefix}T`]: t, [`${prefix}R`]: r, [`${prefix}B`]: b, [`${prefix}L`]: l };
};

function shorthand(key: string, raw: string, props: Record<string, unknown>) {
  switch (key) {
    case "bg":
      props.stBg = raw;
      return true;
    case "bg2":
      props.stBg2 = raw;
      props.stGrad ??= "diagonal";
      return true;
    case "grad":
      props.stGrad = raw;
      return true;
    case "pad":
      Object.assign(props, sides(raw, "stPad"));
      return true;
    case "margin":
      Object.assign(props, sides(raw, "stMar"));
      return true;
    case "round":
      for (const k of ["stRadTL", "stRadTR", "stRadBR", "stRadBL"]) props[k] = Number(raw);
      return true;
    case "border":
      props.stBorderW = Number(raw);
      return true;
    case "borderColor":
      props.stBorderC = raw;
      return true;
    case "shadow":
      props.stShadow = raw;
      return true;
    case "w":
      if (raw === "fill") props.stWMode = "fill";
      else Object.assign(props, { stWMode: "fixed", stW: Number(raw) });
      return true;
    case "h":
      if (raw === "fill") props.stHMode = "fill";
      else Object.assign(props, { stHMode: "fixed", stH: Number(raw) });
      return true;
    case "opacity":
      props.stOpacity = Number(raw);
      return true;
    case "blur":
      props.stBlur = Number(raw);
      return true;
    case "hide":
      props.stHideOn = raw;
      return true;
    case "x":
      props.stX = Number(raw);
      return true;
    case "y":
      props.stY = Number(raw);
      return true;
    case "rot":
      props.stRot = Number(raw);
      return true;
    case "link":
      props.stLink = raw;
      return true;
  }
  return false;
}

export function compileUi(src: string): UiNode[] {
  const lines = src
    .replace(/\r/g, "")
    .split("\n")
    .map((raw, i) => ({ n: i + 1, indent: raw.replace(/\t/g, "  ").length - raw.replace(/\t/g, "  ").trimStart().length, text: raw.trim() }))
    .filter((l) => l.text && !l.text.startsWith("//"));
  const roots: UiNode[] = [];
  const stack: { indent: number; node: UiNode }[] = [];
  const types = new Set(catalog.widgets.map((w) => w.type));
  for (const ln of lines) {
    const tk = tokens(ln.text, ln.n);
    const type = tk.shift()!;
    if (!types.has(type)) throw new ScriptError(`${ln.n}-qator: "${type}" widget turi yo'q`);
    const node: UiNode = { type, props: {}, children: [] };
    for (const t of tk) {
      const eq = t.indexOf("=");
      if (eq > 0 && /^[A-Za-z_]\w*$/.test(t.slice(0, eq))) {
        const key = t.slice(0, eq);
        const raw = t.slice(eq + 1);
        const v = value(raw);
        const alias = type === "listtile" ? ({ title: "text", icon: "leading", trailingIcon: "trailing" } as Record<string, string>)[key] : undefined;
        if (!shorthand(key, typeof v === "string" ? v : raw, node.props)) node.props[alias ?? key] = v;
      } else if (t.startsWith('"') || t.startsWith("'")) {
        node.props[MAIN[type] ?? "text"] = value(t);
      } else if (/^[A-Za-z_]\w*$/.test(t) && (!node.name || ((type === "icon" || type === "iconbutton") && !("icon" in node.props)))) {
        // icon / iconbutton: a lower_case word is the icon (icon star / iconbutton editBtn edit); otherwise the name.
        if ((type === "icon" || type === "iconbutton") && !/[A-Z]/.test(t) && !("icon" in node.props) && (node.name || !/^[a-z]+[A-Z]/.test(t))) node.props.icon = t;
        else if (!node.name) node.name = t;
        else throw new ScriptError(`${ln.n}-qator: "${t}" ortiqcha — nom allaqachon "${node.name}"`);
      } else throw new ScriptError(`${ln.n}-qator: tushunilmadi "${t}" — kalit=qiymat yoki "matn" yozing`);
    }
    while (stack.length && stack[stack.length - 1].indent >= ln.indent) stack.pop();
    if (stack.length) stack[stack.length - 1].node.children.push(node);
    else roots.push(node);
    stack.push({ indent: ln.indent, node });
  }
  return roots;
}

// ---------------------------------------------------------------- tree → UI script (for the model to read)

const STYLE_SKIP = new Set(["visible"]);

export function uiToScript(n: WidgetNode, indent = ""): string {
  const spec = specOf(n.type);
  const defs = new Map(spec.props.map((p) => [p.key, p.def]));
  const parts: string[] = [n.type, n.name];
  const p = { ...n.props };
  const main = MAIN[n.type];
  if (main && typeof p[main] === "string" && p[main] !== "") {
    parts.push(JSON.stringify(p[main]));
    delete p[main];
  }
  // Collapse uniform style keys back into shorthands.
  const take = (keys: string[]) => keys.map((k) => p[k]);
  const pad = take(["stPadT", "stPadR", "stPadB", "stPadL"]);
  if (pad.some((x) => x !== undefined)) {
    const [t, r, b, l] = pad.map((x) => x ?? 0);
    parts.push(`pad=${t === r && r === b && b === l ? t : t === b && r === l ? `${t},${r}` : `${t},${r},${b},${l}`}`);
    ["stPadT", "stPadR", "stPadB", "stPadL"].forEach((k) => delete p[k]);
  }
  const rad = take(["stRadTL", "stRadTR", "stRadBR", "stRadBL"]);
  if (rad.some((x) => x !== undefined) && rad.every((x) => x === rad[0])) {
    parts.push(`round=${rad[0]}`);
    ["stRadTL", "stRadTR", "stRadBR", "stRadBL"].forEach((k) => delete p[k]);
  }
  for (const [mode, size, key] of [["stWMode", "stW", "w"], ["stHMode", "stH", "h"]] as const) {
    if (p[mode] === "fill") parts.push(`${key}=fill`);
    else if (p[mode] === "fixed" && p[size] !== undefined) parts.push(`${key}=${p[size]}`);
    delete p[mode];
    delete p[size];
  }
  const short: Record<string, string> = { stBg: "bg", stBg2: "bg2", stGrad: "grad", stShadow: "shadow", stLink: "link", stHideOn: "hide", stX: "x", stY: "y", stBlur: "blur", stOpacity: "opacity" };
  for (const [k, v] of Object.entries(p)) {
    if (v === undefined || v === null || v === "" || STYLE_SKIP.has(k)) continue;
    // Responsive overrides (@tablet / @desktop) are edited in the studio, not in UI script.
    if (k.startsWith("@") || (typeof v === "object" && !Array.isArray(v))) continue;
    if (defs.has(k) && defs.get(k) === v) continue;
    const key = short[k] ?? k;
    const val = typeof v === "string" ? (/^[#\w.,-]+$/.test(v) ? v : JSON.stringify(v)) : String(v);
    parts.push(`${key}=${val}`);
  }
  const head = indent + parts.join(" ");
  return [head, ...n.children.map((c) => uiToScript(c, indent + "  "))].join("\n");
}
