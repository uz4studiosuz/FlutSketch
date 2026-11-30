// Static review of a project — the agent's "self-check" (check_project tool, and automatically
// once before it finishes). Finds logic that cannot work: lists nothing fills, texts showing
// unknown variables, buttons that do nothing, empty screens …

import { specOf } from "../catalog";
import { collectionVar, walk, walkBlocks, type Block, type Project, type ScreenModel, type VariableDef } from "../model";

export interface Issue {
  level: "error" | "warn";
  screen: string;
  where: string;
  text: string;
}

const FILLS = new Set(["list_add", "list_insert", "set_var", "list_set", "for_each", "sb_select", "http_get_json"]);

function blocksOf(s: ScreenModel): Block[] {
  return Object.values(s.events).flatMap((st) => st.flatMap((b) => [...walkBlocks(b)]));
}

export function checkProject(p0: Project): Issue[] {
  // CMS collections are global lists in the app — check them like globals.
  const p: Project = {
    ...p0,
    globals: [
      ...(p0.globals ?? []),
      ...(p0.collections ?? []).filter((c) => !(p0.globals ?? []).some((g) => g.name === c.name)).map(collectionVar),
      ...(p0.dataSources ?? []).filter((d) => !(p0.globals ?? []).some((g) => g.name === d.name)).map((d) => ({ name: d.name, type: "list", initial: "[]" })),
    ] as VariableDef[],
  };
  const out: Issue[] = [];
  const all = p.screens.flatMap((s) => blocksOf(s).map((b) => ({ s, b })));
  const varsOf = (s: ScreenModel) => new Set([...s.variables, ...(p.globals ?? [])].map((v) => v.name));
  // A list is "filled" when some block writes it (in any screen, for globals).
  const filled = (name: string, s: ScreenModel) =>
    all.some(({ s: bs, b }) => (bs.id === s.id || (p.globals ?? []).some((g) => g.name === name)) && FILLS.has(b.type) && b.fields.var === name) ||
    all.some(({ b }) => b.type === "load_data" && b.fields.var === name);

  for (const s of p.screens) {
    if (s.kind === "component") continue;
    const vars = varsOf(s);
    const nodes = [...walk(s.root)];
    if (nodes.length === 1) out.push({ level: "warn", screen: s.name, where: "screen", text: "ekran bo'sh (widget yo'q)" });
    // AppBar + the screen's own big heading on top = two titles ("ikki AppBar").
    if (s.showAppBar && s.kind !== "component") {
      // Only a heading at the very top: the first root item, or the first texts of a plain row/column there
      // (not inside a card / coloured box, not after an image).
      const top = s.root.children[0];
      const plain = (n: typeof top) => (n.type === "row" || n.type === "column") && !n.props.stBg;
      const candidates = !top ? [] : top.type === "text" ? [top] : plain(top) ? [...walk(top)].slice(1, 6).filter((n) => n.type === "text" || plain(n)) : [];
      const firstText = candidates.find((n) => n.type === "text" && Number(n.props.fontSize ?? 0) >= 20);
      if (firstText)
        out.push({
          level: "warn",
          screen: s.name,
          where: firstText.name,
          text: `AppBar ("${s.title}") va ekran ichidagi katta sarlavha birga — ikkita sarlavha ko'rinadi. O'z sarlavhangiz bo'lsa update_screen showAppBar=false qiling`,
        });
    }
    // Faked features ("Kamera (Mock)", "demo rejim", "soxta"): the agent must use a real block or say it is missing.
    const MOCK = /\b(mock|fake|soxta|imitatsiya|simulyatsiya|demo uchun)\b|\(demo\)/i;
    for (const n of nodes) {
      const t0 = [n.props.text, n.props.label, n.props.title, n.props.hint].find((x) => typeof x === "string" && MOCK.test(x));
      if (t0) out.push({ level: "error", screen: s.name, where: n.name, text: `"${String(t0).slice(0, 40)}" — soxta (mock) funksiya. Haqiqiy blok ishlating (scan_qr, pick_image, http_request …) yoki bunday imkoniyat yo'qligini foydalanuvchiga ayting` });
    }
    for (const b of blocksOf(s)) {
      // List positions start at 1 (list_get(1, list) is the first item); 0 always gives "".
      if (["list_get", "list_set", "list_remove_at", "list_insert", "char_at"].includes(b.type) && String(b.fields.index ?? b.fields.n ?? "").trim() === "0")
        out.push({ level: "error", screen: s.name, where: b.type, text: `${b.type}: indeks 0 — ro'yxat o'rinlari 1 dan boshlanadi (birinchi element = 1). 0 doim bo'sh qaytaradi` });
      const lit = Object.values(b.fields).find((x) => typeof x === "string" && MOCK.test(x));
      if (lit && ["snackbar", "dialog", "set_text", "print"].includes(b.type))
        out.push({ level: "error", screen: s.name, where: b.type, text: `"${String(lit).slice(0, 40)}" — soxta natija ko'rsatilyapti. Haqiqiy blokni ishlating yoki imkoniyat yo'qligini ayting` });
    }
    const events = new Set(Object.keys(s.events).filter((k) => s.events[k]?.length).map((k) => k.split(":")[0]));
    const read = new Set(blocksOf(s).flatMap((b) => Object.values(b.fields).map(String)));

    for (const n of nodes) {
      const p0 = n.props;
      // Lists / charts / tables bound to a list that nothing ever fills.
      const src = typeof p0.source === "string" ? p0.source : "";
      if (src) {
        const v = [...s.variables, ...(p.globals ?? [])].find((x) => x.name === src);
        if (!v) out.push({ level: "error", screen: s.name, where: n.name, text: `source "${src}" o'zgaruvchisi yo'q` });
        else if (v.type === "list" && !v.initial.trim() && !filled(src, s))
          out.push({ level: "error", screen: s.name, where: n.name, text: `"${src}" ro'yxati hech qayerda to'ldirilmaydi — ${n.type} doim bo'sh ko'rinadi (initial bering yoki init/hodisada list_add qiling)` });
      }
      // {name} in texts must be a variable (or an item field inside a list template).
      for (const key of ["text", "title", "subtitle", "label", "message", "data"]) {
        const tx = p0[key];
        if (typeof tx !== "string") continue;
        for (const m of tx.matchAll(/\{([A-Za-z_]\w*)\}/g)) {
          const name = m[1];
          if (name === "item" || name === "index" || vars.has(name)) continue;
          out.push({ level: "error", screen: s.name, where: n.name, text: `matnda {${name}} bor, lekin bunday o'zgaruvchi yo'q — ekranda "{${name}}" yozuvi chiqadi` });
        }
      }
      // Buttons that do nothing.
      const spec = specOf(n.type);
      const tappable = ["button", "iconbutton"].includes(n.type);
      if (tappable && !events.has(n.id) && !p0.stLink && !insideTemplateWithTap(s, n.id))
        out.push({ level: "warn", screen: s.name, where: n.name, text: `${n.type} bosilganda hech narsa qilmaydi (hodisa yoki prototip havolasi yo'q)` });
      // Inputs whose value nobody reads.
      if (n.type === "textfield" && !read.has(n.id) && !events.has(n.id))
        out.push({ level: "warn", screen: s.name, where: n.name, text: "kiritish maydoni qiymati hech qayerda o'qilmaydi (get_text yo'q)" });
      void spec;
    }

    // Variables used by blocks but never declared, navigation to missing screens.
    for (const b of blocksOf(s)) {
      if (typeof b.fields.var === "string" && !vars.has(b.fields.var))
        out.push({ level: "error", screen: s.name, where: b.type, text: `"${b.fields.var}" o'zgaruvchisi e'lon qilinmagan` });
      if (b.type === "navigate" && !p.screens.some((x) => x.id === b.fields.screen))
        out.push({ level: "error", screen: s.name, where: "navigate", text: "o'tiladigan ekran topilmadi" });
    }
  }
  // Dry-run each screen's "on open" logic: a list shown on screen that stays empty is a bug
  // (e.g. a category filter that starts on "All" but compares category == "All").
  for (const s of p.screens) {
    const init = s.events["screen:init"];
    if (!init?.length) continue;
    const env = new Map<string, unknown>();
    for (const v of [...(p.globals ?? []), ...s.variables]) env.set(v.name, initial(v.type, v.initial));
    const before = new Map(env);
    try {
      runBlocks(init, env, 0);
    } catch {
      continue; // uses blocks the dry-run does not know (network, storage …) — skip
    }
    for (const n of walk(s.root)) {
      const src = typeof n.props.source === "string" ? n.props.source : "";
      const v = env.get(src);
      if (!src || !Array.isArray(v) || v.length) continue;
      // Only the "filter" pattern: a loop over a non-empty list that adds into this one.
      const filters = init.flatMap((b) => [...walkBlocks(b)]).some(
        (b) =>
          b.type === "for_each" &&
          Array.isArray(before.get(String(b.fields.var))) &&
          (before.get(String(b.fields.var)) as unknown[]).length > 0 &&
          (b.stacks.do ?? []).flatMap((x) => [...walkBlocks(x)]).some((x) => x.type === "list_add" && x.fields.var === src),
      );
      if (filters)
        out.push({
          level: "error",
          screen: s.name,
          where: n.name,
          text: `ekran ochilganda "${src}" bo'sh qoladi (init mantiqini sinab ko'rdim) — filtr/shart boshlang'ich holatda hech narsani o'tkazmayapti`,
        });
    }
  }

  // Screens nothing leads to (except the first one).
  const targets = new Set([
    ...all.filter(({ b }) => b.type === "navigate").map(({ b }) => String(b.fields.screen)),
    ...(p.navItems ?? []).map((i) => i.screen),
    ...(p.drawerItems ?? []).map((i) => i.screen),
    ...p.screens.flatMap((s) => [...walk(s.root)].map((n) => String(n.props.stLink ?? ""))),
  ]);
  const pages = p.screens.filter((s) => s.kind !== "component");
  for (const s of pages.slice(1)) {
    if (!targets.has(s.id) && p.mode !== "designer")
      out.push({ level: "warn", screen: s.name, where: "screen", text: "bu ekranga hech qayerdan o'tib bo'lmaydi (navigate / pastki menyu / havola yo'q)" });
  }
  return out;
}

function insideTemplateWithTap(s: ScreenModel, id: string): boolean {
  // A button inside a list template is often handled by the list's itemTap.
  for (const n of walk(s.root)) {
    if (n.type === "listview" && s.events[`${n.id}:itemTap`]?.length && [...walk(n)].some((c) => c.id === id)) return true;
  }
  return false;
}

export function issuesText(issues: Issue[], max = 25): string {
  if (!issues.length) return "Muammo topilmadi.";
  const lines = issues.slice(0, max).map((i) => `- [${i.level === "error" ? "XATO" : "ogoh"}] ${i.screen} › ${i.where}: ${i.text}`);
  if (issues.length > max) lines.push(`… yana ${issues.length - max} ta`);
  return lines.join("\n");
}

// ---------------------------------------------------------------- tiny dry-run interpreter

class Unknown extends Error {}

function initial(type: string, init: string): unknown {
  const t = init.trim();
  if (type === "number") return Number(t) || 0;
  if (type === "bool") return t === "true";
  if (type === "list") {
    if (!t) return [];
    if (t.startsWith("[")) {
      try {
        return (JSON.parse(t) as unknown[]).map((e) => (e && typeof e === "object" ? JSON.stringify(e) : e));
      } catch {}
    }
    return t.split(",").map((e) => (Number.isFinite(Number(e.trim())) && e.trim() !== "" ? Number(e.trim()) : e.trim()));
  }
  return init;
}

const str = (v: unknown) => (typeof v === "number" ? String(v) : typeof v === "string" ? v : v === undefined || v === null ? "" : JSON.stringify(v));

function val(b: Block, key: string, env: Map<string, unknown>): unknown {
  const inner = b.inputs[key];
  if (inner) return expr(inner, env);
  const f = b.fields[key];
  if (f === undefined) return "";
  const n = Number(f);
  return f !== "" && Number.isFinite(n) ? n : f;
}

function expr(b: Block, env: Map<string, unknown>): unknown {
  switch (b.type) {
    case "get_var":
      return env.get(String(b.fields.var));
    case "bool_lit":
      return b.fields.value === "true";
    case "compare": {
      const a = val(b, "a", env);
      const c = val(b, "b", env);
      const op = String(b.fields.op);
      if (op === "==") return str(a) === str(c);
      if (op === "!=") return str(a) !== str(c);
      const x = Number(a);
      const y = Number(c);
      return op === "<" ? x < y : op === ">" ? x > y : op === "<=" ? x <= y : x >= y;
    }
    case "logic":
      return b.fields.op === "&&" ? !!val(b, "a", env) && !!val(b, "b", env) : !!val(b, "a", env) || !!val(b, "b", env);
    case "not":
      return !val(b, "a", env);
    case "math": {
      const x = Number(val(b, "a", env));
      const y = Number(val(b, "b", env));
      const op = String(b.fields.op);
      return op === "+" ? x + y : op === "-" ? x - y : op === "*" ? x * y : op === "/" ? x / y : op === "%" ? x % y : x ** y;
    }
    case "join":
      return str(val(b, "a", env)) + str(val(b, "b", env));
    case "json_get": {
      let cur: unknown = val(b, "json", env);
      if (typeof cur === "string") {
        try {
          cur = JSON.parse(cur);
        } catch {
          return "";
        }
      }
      for (const k of str(val(b, "path", env)).split(".").filter(Boolean)) {
        cur = cur && typeof cur === "object" ? (cur as Record<string, unknown>)[k] : undefined;
      }
      return cur && typeof cur === "object" ? JSON.stringify(cur) : (cur ?? "");
    }
    case "list_length":
      return (env.get(String(b.fields.var)) as unknown[] | undefined)?.length ?? 0;
    case "text_is_empty":
      return str(val(b, "a", env)).trim() === "";
    case "text_contains":
      return str(val(b, "a", env)).includes(str(val(b, "b", env)));
  }
  throw new Unknown(b.type);
}

function runBlocks(list: Block[], env: Map<string, unknown>, depth: number) {
  if (depth > 20) throw new Unknown("depth");
  for (const b of list) {
    switch (b.type) {
      case "set_var":
        env.set(String(b.fields.var), val(b, "value", env));
        break;
      case "change_var":
        env.set(String(b.fields.var), Number(env.get(String(b.fields.var)) ?? 0) + Number(val(b, "value", env)));
        break;
      case "list_clear":
        env.set(String(b.fields.var), []);
        break;
      case "list_add": {
        const l = env.get(String(b.fields.var));
        if (Array.isArray(l)) l.push(val(b, "value", env));
        break;
      }
      case "for_each": {
        const l = env.get(String(b.fields.var));
        if (!Array.isArray(l)) break;
        for (const e of [...l].slice(0, 500)) {
          env.set(String(b.fields.item), e);
          runBlocks(b.stacks.do ?? [], env, depth + 1);
        }
        break;
      }
      case "if":
        if (expr(b.inputs.cond, env)) runBlocks(b.stacks.do ?? [], env, depth + 1);
        break;
      case "if_else":
        runBlocks((expr(b.inputs.cond, env) ? b.stacks.do : b.stacks.else) ?? [], env, depth + 1);
        break;
      case "load_data":
      case "http_get":
      case "http_get_json":
      case "sb_select":
        throw new Unknown(b.type); // the real data is only known at run time
      default:
        // Statements that do not change variables (snackbar, set_text …) are skipped.
        if (typeof b.fields.var === "string") throw new Unknown(b.type);
    }
  }
}
