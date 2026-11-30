// FlutScript: a short, line-based language the AI agent writes instead of deeply nested block JSON.
// It compiles to the same block objects `set_event_blocks` takes (then the usual validation runs),
// and blocks can be shown back as script so the model reads logic the same way it writes it.
//
//   # comment
//   count = count + 1                  → set_var
//   total += price                     → change_var
//   if text_is_empty(get_text(emailInput)):
//     snackbar("Email kiriting")
//   elif count > 3:
//     navigate(details)
//   else:
//     set_text(title, "Salom, " + name)
//   for note in notes:                 → for_each
//   for i in range(1, 10):             → for_range
//   repeat 3: / while cond:
//   confirm("O'chirish?", "Ishonchingiz komilmi?"):
//   yes:
//     list_remove_at(items, index)
//   Any block: name(arg1, arg2, key=value) — positional args follow the block's parts in order.
//   Expressions: numbers, "text", true/false, variables, item.title (json_get), + - * / %,
//   == != < > <= >=, and / or / not, ( ).

import { blockSpecOf, type BlockPart } from "../catalog";
import type { Block } from "../model";

export type ScriptBlock = { type: string; fields?: Record<string, unknown>; inputs?: Record<string, unknown>; stacks?: Record<string, ScriptBlock[]> };

export class ScriptError extends Error {}

// ---------------------------------------------------------------- tokenizer (one line)

type Tok = { k: "num" | "str" | "id" | "op" | "end"; v: string };

function tokenize(src: string, line: number): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t") {
      i++;
      continue;
    }
    if (c === "#") break;
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = "";
      while (j < src.length && src[j] !== c) {
        if (src[j] === "\\" && j + 1 < src.length) {
          const n = src[j + 1];
          s += n === "n" ? "\n" : n;
          j += 2;
        } else s += src[j++];
      }
      if (j >= src.length) throw new ScriptError(`${line}-qator: qo'shtirnoq yopilmagan`);
      out.push({ k: "str", v: s });
      i = j + 1;
      continue;
    }
    const num = /^\d+(\.\d+)?/.exec(src.slice(i));
    if (num) {
      out.push({ k: "num", v: num[0] });
      i += num[0].length;
      continue;
    }
    const id = /^[A-Za-z_$][A-Za-z0-9_]*/.exec(src.slice(i));
    if (id) {
      out.push({ k: "id", v: id[0].replace(/^\$/, "") });
      i += id[0].length;
      continue;
    }
    const op = /^(==|!=|<=|>=|\+=|-=|&&|\|\||[-+*/%<>=(),.:!\[\]])/.exec(src.slice(i));
    if (!op) throw new ScriptError(`${line}-qator: tushunilmagan belgi "${c}"`);
    out.push({ k: "op", v: op[0] });
    i += op[0].length;
  }
  out.push({ k: "end", v: "" });
  return out;
}

// ---------------------------------------------------------------- expressions

type Val = ScriptBlock | string | number | boolean | Val[];

let listCheck: (name: string) => boolean = () => false;

class Parser {
  i = 0;
  constructor(
    private t: Tok[],
    private line: number,
  ) {}
  peek(): Tok {
    return this.t[this.i];
  }
  next(): Tok {
    return this.t[this.i++];
  }
  isOp(v: string) {
    const p = this.peek();
    return p.k === "op" && p.v === v;
  }
  isWord(v: string) {
    const p = this.peek();
    return p.k === "id" && p.v === v;
  }
  expect(v: string) {
    if (!this.isOp(v)) throw new ScriptError(`${this.line}-qator: "${v}" kutilgan, "${this.peek().v || "qator oxiri"}" bor`);
    this.next();
  }
  atEnd() {
    return this.peek().k === "end";
  }

  expr(): Val {
    return this.or();
  }
  private or(): Val {
    let a = this.and();
    while (this.isWord("or") || this.isOp("||")) {
      this.next();
      a = { type: "logic", fields: { op: "||" }, inputs: { a, b: this.and() } };
    }
    return a;
  }
  private and(): Val {
    let a = this.not();
    while (this.isWord("and") || this.isOp("&&")) {
      this.next();
      a = { type: "logic", fields: { op: "&&" }, inputs: { a, b: this.not() } };
    }
    return a;
  }
  private not(): Val {
    if (this.isWord("not") || this.isOp("!")) {
      this.next();
      return { type: "not", inputs: { a: this.not() } };
    }
    return this.cmp();
  }
  private cmp(): Val {
    const a = this.add();
    const p = this.peek();
    if (p.k === "op" && ["==", "!=", "<", ">", "<=", ">="].includes(p.v)) {
      this.next();
      return { type: "compare", fields: { op: p.v }, inputs: { a, b: this.add() } };
    }
    return a;
  }
  private add(): Val {
    let a = this.mul();
    for (;;) {
      const p = this.peek();
      if (p.k !== "op" || (p.v !== "+" && p.v !== "-")) return a;
      this.next();
      const b = this.mul();
      // "+" with text on either side joins texts.
      const text = (x: Val) => typeof x === "string" || (!!x && typeof x === "object" && !Array.isArray(x) && (x.type === "join" || x.type === "get_text"));
      a = p.v === "+" && (text(a) || text(b)) ? { type: "join", inputs: { a, b } } : { type: "math", fields: { op: p.v }, inputs: { a, b } };
    }
  }
  private mul(): Val {
    let a = this.unary();
    for (;;) {
      const p = this.peek();
      if (p.k !== "op" || !["*", "/", "%"].includes(p.v)) return a;
      this.next();
      a = { type: "math", fields: { op: p.v }, inputs: { a, b: this.unary() } };
    }
  }
  private unary(): Val {
    if (this.isOp("-")) {
      this.next();
      const v = this.unary();
      return typeof v === "number" ? -v : { type: "math", fields: { op: "-" }, inputs: { a: 0, b: v } };
    }
    return this.postfix(this.primary());
  }
  /** item.title / note.price → json_get(item, "title") */
  private postfix(v: Val): Val {
    while (this.isOp(".")) {
      this.next();
      const key = this.next();
      if (key.k !== "id" && key.k !== "num") throw new ScriptError(`${this.line}-qator: "." dan keyin maydon nomi kerak`);
      v = { type: "json_get", inputs: { json: v, path: key.v } };
    }
    return v;
  }
  private primary(): Val {
    const p = this.next();
    if (p.k === "num") return Number(p.v);
    if (p.k === "str") return p.v;
    if (p.k === "op" && p.v === "(") {
      const v = this.expr();
      this.expect(")");
      return v;
    }
    // List literal: [] clears a list, [1, 2] / [{…}] becomes a parsed JSON list (set_var).
    if (p.k === "op" && p.v === "[") {
      const items: Val[] = [];
      while (!this.isOp("]")) {
        items.push(this.expr());
        if (!this.isOp(",")) break;
        this.next();
      }
      this.expect("]");
      return items;
    }
    if (p.k === "id") {
      if (p.v === "true" || p.v === "false") return p.v === "true";
      if (this.isOp("(")) return this.call(p.v, true);
      return { type: "get_var", fields: { var: p.v } };
    }
    throw new ScriptError(`${this.line}-qator: qiymat kutilgan, "${p.v || "qator oxiri"}" bor`);
  }

  /**
   * name(args) → the block. Named args (key=value) go to that part. Positional args:
   * bare names fill the block's name fields (variable / widget / screen; a list field prefers a
   * list variable), other values fill its inputs — so list_add(items, x) and list_add(x, items) both work.
   */
  call(name: string, inExpr = false): ScriptBlock {
    // Expression-only aliases models reach for (a 3-argument if_else is the inline ternary).
    if (inExpr && ["if_else", "iif", "cond", "if_then_else"].includes(name)) name = "ternary";
    const spec = blockSpecOf(name);
    if (!spec) throw new ScriptError(`${this.line}-qator: "${name}" bloki yo'q`);
    this.expect("(");
    const slots = spec.parts.filter((x) => x.kind === "field" || x.kind === "input");
    const b: ScriptBlock = { type: name, fields: {}, inputs: {} };
    const filled = new Set<string>();
    const positional: { val: Val; bare?: string; raw?: string }[] = [];
    while (!this.isOp(")")) {
      const t = this.peek();
      const after = this.t[this.i + 1];
      if (t.k === "id" && after?.k === "op" && after.v === "=") {
        this.next();
        this.next();
        const part = spec.parts.find((x) => x.name === t.v);
        if (!part) throw new ScriptError(`${this.line}-qator: ${name} da "${t.v}" qismi yo'q (bor: ${slots.map((x) => x.name).join(", ")})`);
        this.assign(b, part, this.argValue());
        filled.add(part.name);
      } else {
        positional.push(this.argValue());
      }
      if (!this.isOp(",")) break;
      this.next();
    }
    this.expect(")");
    const free = () => slots.filter((x) => !filled.has(x.name));
    const nameFields = () => free().filter((x) => x.kind === "field" && ["var", "widget", "screen"].includes(x.fieldKind));
    const rest: typeof positional = [];
    // 0) A value that is one of a choice field's options fills that field (GET, desc, millis …).
    for (const a of [...positional]) {
      const cf = free().find((x) => x.kind === "field" && x.fieldKind === "choice" && x.options.some((o) => o.toLowerCase() === (a.raw ?? "").toLowerCase()));
      if (cf && a.raw !== undefined) {
        this.assign(b, cf, a);
        filled.add(cf.name);
        positional.splice(positional.indexOf(a), 1);
      }
    }
    // 1) A list field takes a bare name that is a list variable.
    for (const a of positional) {
      const lf = nameFields().find((x) => x.filter.includes("list"));
      if (a.bare && lf && this.isList(a.bare)) {
        this.assign(b, lf, a);
        filled.add(lf.name);
      } else rest.push(a);
    }
    // 2) Remaining bare names fill name fields; other values take the next free slot in order
    //    (choice fields like text_func's "lower" included), skipping name fields.
    const isName = (x: BlockPart) => x.kind === "field" && ["var", "widget", "screen"].includes(x.fieldKind);
    // Exactly one argument per free slot: keep the written order (list_add(photo, photos)).
    const slotsLeft = free();
    if (rest.length > 1 && rest.length === slotsLeft.length && rest.every((a, i) => !isName(slotsLeft[i]) || a.bare)) {
      rest.forEach((a, i) => {
        this.assign(b, slotsLeft[i], a);
        filled.add(slotsLeft[i].name);
      });
      rest.length = 0;
    }
    for (const a of rest) {
      const nf = nameFields()[0];
      const part = a.bare && nf ? nf : (free().find((x) => !isName(x) && (x.kind === "input" || a.raw !== undefined)) ?? free().find((x) => x.kind === "input") ?? free()[0]);
      if (!part) throw new ScriptError(`${this.line}-qator: ${name} ${slots.length} ta argument oladi (${slots.map((x) => x.name).join(", ")})`);
      this.assign(b, part, a);
      filled.add(part.name);
    }
    return b;
  }

  /** Is `name` a list variable (from the project, when known)? */
  isList = (name: string) => listCheck(name);

  private argValue(): { val: Val; bare?: string; raw?: string } {
    const t = this.peek();
    const after = this.t[this.i + 1];
    const simple = after?.k === "op" && (after.v === "," || after.v === ")");
    if (simple && (t.k === "id" || t.k === "str" || t.k === "num")) {
      this.next();
      if (t.k === "id" && t.v !== "true" && t.v !== "false") return { val: { type: "get_var", fields: { var: t.v } }, bare: t.v, raw: t.v };
      return { val: t.k === "num" ? Number(t.v) : t.k === "id" ? t.v === "true" : t.v, raw: t.v };
    }
    // Operators as choice values: math(a, "+", b) or math(a, +, b).
    if (t.k === "op" && simple && ["==", "!=", "<", ">", "<=", ">=", "+", "-", "*", "/", "%", "&&", "||"].includes(t.v)) {
      this.next();
      return { val: t.v, raw: t.v };
    }
    return { val: this.expr() };
  }

  private assign(b: ScriptBlock, part: BlockPart, a: { val: Val; bare?: string; raw?: string }) {
    if (part.kind === "field") {
      if (a.raw === undefined) throw new ScriptError(`${this.line}-qator: ${b.type}.${part.name} oddiy nom yoki qiymat bo'lishi kerak`);
      b.fields![part.name] = a.raw;
    } else {
      b.inputs![part.name] = a.val;
    }
  }
}

// ---------------------------------------------------------------- statements

interface Line {
  n: number;
  indent: number;
  text: string;
}

const STACK_LABELS = new Set(["else", "yes", "no", "do", "then", "catch", "error", "done"]);

export function compileScript(src: string, isList: (name: string) => boolean = () => false): ScriptBlock[] {
  listCheck = isList;
  const lines: Line[] = [];
  src.replace(/\r/g, "")
    .split("\n")
    .forEach((raw, idx) => {
      const text = raw.replace(/\t/g, "  ");
      const body = text.trim();
      if (!body || body.startsWith("#")) return;
      lines.push({ n: idx + 1, indent: text.length - text.trimStart().length, text: body });
    });
  let i = 0;

  const block = (indent: number, owner?: ScriptBlock): ScriptBlock[] => {
    const out: ScriptBlock[] = [];
    while (i < lines.length && lines[i].indent >= indent) {
      const ln = lines[i];
      if (ln.indent > indent) throw new ScriptError(`${ln.n}-qator: kutilmagan chekinish`);
      i++;
      const head = ln.text;
      // Python habits: "pass" / "continue"-free empty bodies are just nothing.
      if (head === "pass" || head === "...") continue;
      // Sub-stack label of the previous block (else:, yes:, no: …).
      const label = /^(elif\s+.+|[a-z]+):$/.exec(head);
      if (label && (STACK_LABELS.has(label[1]) || label[1].startsWith("elif"))) {
        // Labels as the first lines of an opener's body belong to the opener (confirm(...):  yes: …).
        const prev = out[out.length - 1] ?? (owner && !label[1].startsWith("elif") ? owner : undefined);
        if (!prev) throw new ScriptError(`${ln.n}-qator: "${head}" oldida blok yo'q`);
        const body = block(nextIndent(ln));
        if (label[1].startsWith("elif")) {
          const cond = exprOf(label[1].slice(4).trim().replace(/:$/, ""), ln.n);
          const inner: ScriptBlock = { type: "if", inputs: { cond }, stacks: { do: body } };
          attachElse(prev, inner, ln.n);
        } else if (label[1] === "else") {
          attachElse(prev, body, ln.n);
        } else {
          (prev.stacks ??= {})[label[1]] = body;
        }
        continue;
      }
      const opens = head.endsWith(":");
      const text = opens ? head.slice(0, -1).trim() : head;
      const st = statement(text, ln.n);
      const labelNext = lines[i] && lines[i].indent === ln.indent && /^[a-z]+:$/.test(lines[i].text) && STACK_LABELS.has(lines[i].text.slice(0, -1));
      if (opens && labelNext) {
        // e.g. confirm(...):  followed by  yes: / no:  at the same level.
        out.push(st);
        continue;
      }
      if (opens) {
        const body = block(nextIndent(ln), st);
        const spec = blockSpecOf(st.type);
        const first = spec?.parts.find((x) => x.kind === "stack")?.name ?? "do";
        if (body.length || !st.stacks?.[first]) (st.stacks ??= {})[first] = [...(st.stacks?.[first] ?? []), ...body];
      }
      out.push(st);
    }
    return out;
  };
  const nextIndent = (ln: Line) => {
    const nx = lines[i];
    if (!nx || nx.indent <= ln.indent) throw new ScriptError(`${ln.n}-qator: ":" dan keyin ichki qatorlar (chekinish bilan) kerak`);
    return nx.indent;
  };
  const result = block(lines[0]?.indent ?? 0);
  if (i < lines.length) throw new ScriptError(`${lines[i].n}-qator: chekinish noto'g'ri`);
  return result;
}

/** Adds an else branch to an if (turning it into if_else), or to the innermost else-if chain. */
function attachElse(prev: ScriptBlock, body: ScriptBlock[] | ScriptBlock, line: number) {
  let target = prev;
  // Follow an elif chain: if_else → else: [if(...)] …
  while (target.type === "if_else" && target.stacks?.else?.length === 1 && ["if", "if_else"].includes(target.stacks.else[0].type)) {
    target = target.stacks.else[0];
  }
  if (target.type !== "if" && target.type !== "if_else") throw new ScriptError(`${line}-qator: else/elif faqat if dan keyin`);
  target.type = "if_else";
  (target.stacks ??= {}).else = Array.isArray(body) ? body : [body];
}

function exprOf(src: string, line: number): Val {
  const p = new Parser(tokenize(src, line), line);
  const v = p.expr();
  if (!p.atEnd()) throw new ScriptError(`${line}-qator: ortiqcha "${p.peek().v}"`);
  return v;
}

function statement(text: string, line: number): ScriptBlock {
  let m = /^if\s+(.+)$/.exec(text);
  if (m) return { type: "if", inputs: { cond: exprOf(m[1], line) } };
  m = /^while\s+(.+)$/.exec(text);
  if (m) return { type: "while", inputs: { cond: exprOf(m[1], line) } };
  m = /^repeat\s+(.+)$/.exec(text);
  if (m) return { type: "repeat", inputs: { times: exprOf(m[1], line) } };
  m = /^for\s+([A-Za-z_]\w*)\s+in\s+range\((.+),(.+)\)$/.exec(text);
  if (m) return { type: "for_range", fields: { var: m[1] }, inputs: { from: exprOf(m[2], line), to: exprOf(m[3], line) } };
  m = /^for\s+([A-Za-z_]\w*)\s+in\s+([A-Za-z_]\w*)$/.exec(text);
  if (m) return { type: "for_each", fields: { item: m[1], var: m[2] } };
  m = /^([A-Za-z_]\w*)\s*(\+=|-=)\s*(.+)$/.exec(text);
  if (m) {
    const v = exprOf(m[3], line);
    return { type: "change_var", fields: { var: m[1] }, inputs: { value: m[2] === "+=" ? v : typeof v === "number" ? -v : { type: "math", fields: { op: "-" }, inputs: { a: 0, b: v } } } };
  }
  m = /^([A-Za-z_]\w*)\s*=(?!=)\s*(.+)$/.exec(text);
  if (m) {
    const value = exprOf(m[2], line);
    // x = http_request(GET, url) — a statement that writes its result into a var field: fill it with x.
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const vb = value as ScriptBlock;
      const spec = blockSpecOf(String(vb.type));
      if (spec?.shape === "statement") {
        const vf = spec.parts.find((x) => x.kind === "field" && x.fieldKind === "var");
        if (vf && !vb.fields?.[vf.name]) return { ...vb, fields: { ...(vb.fields ?? {}), [vf.name]: m[1] } };
      }
    }
    return { type: "set_var", fields: { var: m[1] }, inputs: { value } };
  }
  const call = /^([A-Za-z_]\w*)\s*\(/.exec(text);
  if (call) {
    const p = new Parser(tokenize(text, line), line);
    p.next();
    const b = p.call(call[1]);
    if (!p.atEnd()) throw new ScriptError(`${line}-qator: ortiqcha "${p.peek().v}"`);
    return b;
  }
  // A bare block name without arguments (go_back, hide_keyboard …).
  if (/^[A-Za-z_]\w*$/.test(text) && blockSpecOf(text)) return { type: text };
  throw new ScriptError(`${line}-qator: tushunilmadi: "${text}". Bloklar: name(arg, …), x = ifoda, if/elif/else, for x in list, repeat n`);
}

// ---------------------------------------------------------------- blocks → script (for the model to read)

const OPS: Record<string, number> = { "||": 1, "&&": 2, "==": 3, "!=": 3, "<": 3, ">": 3, "<=": 3, ">=": 3, "+": 4, "-": 4, "*": 5, "/": 5, "%": 5 };

/** nameOf(id, kind) turns widget / screen ids into names. */
export function blocksToScript(blocks: Block[], nameOf: (id: string, kind?: string) => string, indent = ""): string {
  return blocks.map((b) => stmtOut(b, nameOf, indent)).join("\n");
}

function stmtOut(b: Block, nameOf: (id: string, kind?: string) => string, ind: string): string {
  const ex = (k: string) => exprOut(b, k, nameOf, 0);
  const sub = (k: string) => blocksToScript(b.stacks[k] ?? [], nameOf, ind + "  ") || `${ind}  # (bo'sh)`;
  switch (b.type) {
    case "set_var":
      return `${ind}${b.fields.var} = ${ex("value")}`;
    case "change_var":
      return `${ind}${b.fields.var} += ${ex("value")}`;
    case "if":
      return `${ind}if ${ex("cond")}:\n${sub("do")}`;
    case "if_else":
      return `${ind}if ${ex("cond")}:\n${sub("do")}\n${ind}else:\n${sub("else")}`;
    case "for_each":
      return `${ind}for ${b.fields.item} in ${b.fields.var}:\n${sub("do")}`;
    case "for_range":
      return `${ind}for ${b.fields.var} in range(${ex("from")}, ${ex("to")}):\n${sub("do")}`;
    case "repeat":
      return `${ind}repeat ${ex("times")}:\n${sub("do")}`;
    case "while":
      return `${ind}while ${ex("cond")}:\n${sub("do")}`;
  }
  const spec = blockSpecOf(b.type);
  const stacks = spec?.parts.filter((x) => x.kind === "stack") ?? [];
  let s = `${ind}${callOut(b, nameOf)}`;
  stacks.forEach((st, idx) => {
    if (!(b.stacks[st.name]?.length || idx === 0)) return;
    s += idx === 0 ? `:\n${sub(st.name)}` : `\n${ind}${st.name}:\n${sub(st.name)}`;
  });
  return s;
}

function callOut(b: Block, nameOf: (id: string, kind?: string) => string): string {
  const spec = blockSpecOf(b.type);
  if (!spec) return b.type;
  const args: string[] = [];
  for (const part of spec.parts) {
    if (part.kind === "field") {
      const v = b.fields[part.name];
      if (v === undefined) continue;
      args.push(part.fieldKind === "widget" || part.fieldKind === "screen" ? nameOf(String(v), part.fieldKind) : /^[A-Za-z_]\w*$/.test(String(v)) && part.fieldKind !== "choice" ? String(v) : JSON.stringify(String(v)));
    } else if (part.kind === "input") {
      args.push(exprOut(b, part.name, nameOf, 0));
    }
  }
  return `${b.type}(${args.join(", ")})`;
}

function exprOut(parent: Block, key: string, nameOf: (id: string, kind?: string) => string, prec: number): string {
  const b = parent.inputs[key];
  if (!b) {
    const lit = parent.fields[key];
    if (lit === undefined) return '""';
    return /^-?\d+(\.\d+)?$/.test(String(lit)) ? String(lit) : JSON.stringify(String(lit));
  }
  const wrap = (s: string, p: number) => (p < prec ? `(${s})` : s);
  switch (b.type) {
    case "get_var":
      return String(b.fields.var);
    case "bool_lit":
      return String(b.fields.value);
    case "math":
    case "compare":
    case "logic": {
      const op = String(b.fields.op ?? "+");
      const p = OPS[op] ?? 4;
      const o = b.type === "logic" ? (op === "&&" ? "and" : "or") : op;
      return wrap(`${exprOut(b, "a", nameOf, p)} ${o} ${exprOut(b, "b", nameOf, p + 1)}`, p);
    }
    case "not":
      return `not ${exprOut(b, "a", nameOf, 6)}`;
    case "join":
      return wrap(`${exprOut(b, "a", nameOf, 4)} + ${exprOut(b, "b", nameOf, 5)}`, 4);
    case "json_get": {
      const path = b.fields.path;
      const base = exprOut(b, "json", nameOf, 7);
      return typeof path === "string" && /^[A-Za-z_]\w*$/.test(path) && /^[A-Za-z_][\w.]*$/.test(base) ? `${base}.${path}` : callOut(b, nameOf);
    }
  }
  return callOut(b, nameOf);
}
