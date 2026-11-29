// "</> Code" on a widget: map an edited Dart snippet back to the widget's props when
// only literal values changed (text, numbers, colors, icons). Anything else becomes a
// custom "code" widget that keeps the original for the preview.

import { bridge } from "./bridge";
import type { WidgetNode } from "./model";

const TOKEN = /'(?:[^'\\$]|\\.)*'|"(?:[^"\\$]|\\.)*"|0x[0-9A-Fa-f]{8}|Icons\.\w+|\b\d+(?:\.\d+)?\b/g;

type Lit = { raw: string; kind: "str" | "num" | "color" | "icon" };

function tokens(code: string): { lits: Lit[]; shape: string } {
  const lits: Lit[] = [];
  const shape = code
    .replace(TOKEN, (raw) => {
      const kind = raw.startsWith("'") || raw.startsWith('"') ? "str" : raw.startsWith("0x") ? "color" : raw.startsWith("Icons.") ? "icon" : "num";
      lits.push({ raw, kind });
      return "§";
    })
    .replace(/\s+/g, "");
  return { lits, shape };
}

/** Literal token -> the value a prop would hold. */
function valueOf(l: Lit): unknown {
  switch (l.kind) {
    case "str":
      return l.raw.slice(1, -1).replace(/\\(.)/g, (_, c) => (c === "n" ? "\n" : c));
    case "num":
      return Number(l.raw);
    case "color": {
      const h = l.raw.slice(2).toUpperCase();
      return h.startsWith("FF") ? `#${h.slice(2)}` : `#${h}`;
    }
    case "icon":
      return l.raw.slice(6);
  }
}

function matches(prop: unknown, l: Lit): boolean {
  const v = valueOf(l);
  if (l.kind === "num") return (typeof prop === "number" || (typeof prop === "string" && prop.trim() !== "")) && Number(prop) === v;
  if (l.kind === "color") {
    if (typeof prop !== "string") return false;
    const p = prop.toUpperCase().replace("#", "");
    const want = (v as string).replace("#", "");
    return p === want || `FF${p}` === want || p === `FF${want}`;
  }
  return typeof prop === "string" && prop === v;
}

const norm = (s: string) => s.replace(/\s+/g, "");

/**
 * Tries to express `edited` as a props change of `node`. Returns the new props, or null
 * when the edit changes the structure (then the caller turns the node into a code widget).
 */
export async function propsFromEdit(screenId: string, node: WidgetNode, original: string, edited: string): Promise<Record<string, unknown> | null> {
  const a = tokens(original);
  const b = tokens(edited);
  if (a.shape !== b.shape || a.lits.length !== b.lits.length) return null;
  const changes: { from: Lit; to: Lit }[] = [];
  for (let i = 0; i < a.lits.length; i++) {
    if (a.lits[i].raw === b.lits[i].raw) continue;
    if (a.lits[i].kind !== b.lits[i].kind) return null;
    changes.push({ from: a.lits[i], to: b.lits[i] });
  }
  if (!changes.length) return { ...node.props };
  // Candidate prop keys for every changed literal.
  const cands = changes.map((c) => Object.keys(node.props).filter((k) => matches(node.props[k], c.from)));
  if (cands.some((c) => c.length === 0)) return null;
  // Try combinations (bounded) and keep the one whose generated code equals the edit.
  let tries = 0;
  const pick = async (i: number, props: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
    if (i === changes.length) {
      if (++tries > 12) return null;
      const { code } = await bridge.generateWidget(screenId, node.id, props);
      return norm(code) === norm(edited) ? props : null;
    }
    for (const k of cands[i]) {
      const old = node.props[k];
      const v = valueOf(changes[i].to);
      // Keep the prop's own type: numbers stay numbers, strings stay strings.
      const next = typeof old === "string" && changes[i].to.kind === "num" ? String(v) : v;
      const r = await pick(i + 1, { ...props, [k]: next });
      if (r) return r;
    }
    return null;
  };
  return pick(0, { ...node.props });
}

export const openWidgetCode = (id: string) => window.dispatchEvent(new CustomEvent("fs:widgetCode", { detail: id }));
