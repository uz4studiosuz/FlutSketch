// SketchAgent asboblari: model faqat shular orqali loyihani o'zgartiradi.
// Har bir qiymat katalog bo'yicha tekshiriladi; xato bo'lsa sababi modelga
// qaytariladi va u o'zi tuzatadi. Bir agent ishi — bitta "undo" qadami.
import { blockSpecOf, catalog, specOf, type BlockPart } from "../catalog";
import { ICON_SET } from "@/lib/icons";
import {
  SCREEN_FAB,
  SCREEN_INIT,
  allVars,
  createScreen,
  findNode,
  newId,
  parentOf,
  validateIdentifier,
  walk,
  type Block,
  type Project,
  type ScreenModel,
  type WidgetNode,
} from "../model";
import { useEditor } from "../store";
import * as tree from "../tree";
import type { ToolDef } from "./providers";
import { ScriptError, blocksToScript, compileScript } from "./script";
import { checkProject, issuesText } from "./check";
import { compileUi, uiToScript } from "./uiscript";

const STYLE_KEYS = [
  "stPadT", "stPadR", "stPadB", "stPadL", "stMarT", "stMarR", "stMarB", "stMarL",
  "stBg", "stBg2", "stGrad", "stRadTL", "stRadTR", "stRadBR", "stRadBL",
  "stBorderW", "stBorderC", "stShadow", "stOpacity", "stWMode", "stW", "stHMode", "stH", "stAlign",
  "stAnim", "stAnimMs", "stAnimDelay", "stX", "stY", "stRot",
];
const STYLE_COLORS = new Set(["stBg", "stBg2", "stBorderC"]);
const STYLE_CHOICES: Record<string, string[]> = {
  stGrad: ["vertical", "horizontal", "diagonal"],
  stShadow: ["sm", "md", "lg"],
  stWMode: ["auto", "fixed", "fill"],
  stHMode: ["auto", "fixed", "fill"],
  stAnim: ["fade", "slideUp", "slideLeft", "scale", "bounce"],
  stAlign: ["topLeft", "topCenter", "topRight", "centerLeft", "center", "centerRight", "bottomLeft", "bottomCenter", "bottomRight"],
};

const str = { type: "string" } as const;

export const TOOLS: ToolDef[] = [
  {
    name: "get_project",
    description: "Ekran holatini o'qish: widget daraxti (id, type, name, props), o'zgaruvchilar va hodisa bloklari. Boshqa ekranni ko'rish uchun screen bering.",
    parameters: { type: "object", properties: { screen: { ...str, description: "Ekran nomi (bo'sh — joriy)" } } },
  },
  {
    name: "add_widget",
    description: "Yangi widget qo'shish. parent — konteyner widget nomi yoki id (bo'sh — ekran ildizi). props_json — xususiyatlar JSON obyekti matni.",
    parameters: {
      type: "object",
      properties: {
        type: { ...str, description: "Widget turi (katalogdan)" },
        parent: str,
        index: { type: "number", description: "O'rni (bo'sh — oxiriga)" },
        name: { ...str, description: "Kodda nom (camelCase, ixtiyoriy)" },
        props_json: { ...str, description: 'Masalan {"text":"Saqlash","color":"#2E7D32"}' },
        screen: str,
      },
      required: ["type"],
    },
  },
  {
    name: "add_widget_tree",
    description:
      "Bir chaqiruvda butun layout qurish (tavsiya etiladi — ko'p add_widget o'rniga). tree — bitta widget obyekti yoki massiv: {type, name?, props?, children?: [...]}. props ichida uslub (st*) ham bo'lishi mumkin. Obyektni to'g'ridan-to'g'ri bering (JSON matn emas). parent — qayerga (bo'sh — ekran ildizi).",
    parameters: {
      type: "object",
      properties: {
        parent: str,
        screen: str,
        tree: { type: "array", items: { type: "object" }, description: "[{type, name?, props?, children?: [...]}, ...]" },
      },
      required: ["tree"],
    },
  },
  {
    name: "update_widget",
    description: "Widget xususiyatlarini o'zgartirish (props_json da null — xususiyatni o'chirish) yoki nomini o'zgartirish.",
    parameters: {
      type: "object",
      properties: { widget: { ...str, description: "Widget nomi yoki id" }, props_json: str, name: str, screen: str },
      required: ["widget"],
    },
  },
  {
    name: "delete_widget",
    description: "Widgetni (ichidagilari va hodisalari bilan) o'chirish.",
    parameters: { type: "object", properties: { widget: str, screen: str }, required: ["widget"] },
  },
  {
    name: "move_widget",
    description: "Widgetni boshqa konteynerga yoki boshqa o'ringa ko'chirish.",
    parameters: {
      type: "object",
      properties: { widget: str, parent: { ...str, description: "Yangi ota konteyner (bo'sh — ildiz)" }, index: { type: "number" }, screen: str },
      required: ["widget"],
    },
  },
  {
    name: "add_variable",
    description:
      "O'zgaruvchi qo'shish yoki yangilash. type: number | text | bool | list. list uchun initial: 'olma, nok' (QISQA, 200 belgigacha; katta ro'yxatni screen init bloklarida to'ldiring). global: true — barcha ekranlar uchun umumiy (savat, tanlangan element, foydalanuvchi — ekranlar orasida ma'lumot uzatish).",
    parameters: {
      type: "object",
      properties: { name: str, type: str, initial: str, screen: str, global: { type: "boolean" } },
      required: ["name", "type"],
    },
  },
  {
    name: "set_event_blocks",
    description:
      "Hodisaga bloklar yozish. widget — widget nomi/id, 'screen' (ekran ochilganda), 'fab' yoki VERGUL bilan bir nechta widget (masalan 'btn1,btn2,btn3') — shunda bir xil bloklar hammasiga yoziladi, matndagi {{text}} har bir widget yozuviga, {{name}} nomiga almashadi. event — hodisa kaliti (pressed, tap, changed, submitted, itemTap; ekran uchun init). blocks — bloklar massivi (to'g'ridan-to'g'ri, tavsiya) yoki blocks_json — JSON matn. mode: replace (standart) yoki append.",
    parameters: {
      type: "object",
      properties: { widget: str, event: str, blocks: { type: "array", items: { type: "object" } }, blocks_json: str, mode: str, screen: str },
      required: ["widget", "event"],
    },
  },
  {
    name: "add_screen",
    description: "Yangi ekran qo'shish (name — kichik harflar, masalan settings).",
    parameters: { type: "object", properties: { name: str, title: str }, required: ["name"] },
  },
  {
    name: "update_screen",
    description:
      "Ekran sozlamalari: title, bgColor (#RRGGBB), showAppBar, scrollable, root_props_json (ildiz Column: padding, spacing, mainAxis, crossAxis), fab_icon (suzuvchi tugma ikonkasi, bo'sh — olib tashlash), fab_label, bg_image (butun ekran fon rasmi URL, status bar ostigacha; bo'sh — olib tashlash), bg_dim (rasm ustidan qoraytirish 0-90), edge_to_edge (AppBar shaffof, fon uning ostidan), status_bar (auto|light|dark — ikonkalar rangi).",
    parameters: {
      type: "object",
      properties: {
        screen: str,
        title: str,
        bgColor: str,
        showAppBar: { type: "boolean" },
        scrollable: { type: "boolean" },
        root_props_json: str,
        fab_icon: str,
        fab_label: str,
        bg_image: str,
        bg_dim: { type: "number" },
        edge_to_edge: { type: "boolean" },
        status_bar: { type: "string", enum: ["auto", "light", "dark"] },
      },
    },
  },
  {
    name: "update_project",
    description:
      "Loyiha: name (ilova nomi), primaryColor (#RRGGBB tema rangi), dark (qorong'i tema), nav_json — pastki navigatsiya: [{\"label\":\"Bosh\",\"icon\":\"home\",\"screen\":\"main\"}, ...] (kamida 2 ta, screen — ekran nomi; [] — olib tashlash). drawer_json — yon menyu (Drawer), xuddi shu format (1 ta va undan ko'p; ro'yxatdagi ekranlarda AppBar da ☰ chiqadi, AppBar yoqilgan bo'lsin), drawer_title — menyu sarlavhasi. font — Google Fonts shrifti (ro'yxatdan; bo'sh — standart), radius — tugma/karta/maydon burchagi (0-32, -1 standart), transition — ekranlar o'tishi (material|fade|slide|up|none). platform — ilova uslubi: material (Android) yoki ios (Cupertino tugmalar, navigation bar, tab bar, iOS dialoglar) — foydalanuvchi iPhone/iOS uslubini so'rasa ios.",
    parameters: {
      type: "object",
      properties: {
        name: str,
        primaryColor: str,
        dark: { type: "boolean" },
        nav_json: str,
        drawer_json: str,
        drawer_title: str,
        font: str,
        radius: { type: "number" },
        transition: { type: "string", enum: ["material", "fade", "slide", "up", "none"] },
        platform: { type: "string", enum: ["material", "ios"] },
      },
    },
  },
  {
    name: "check_project",
    description: "O'zini tekshirish: loyihani tahlil qiladi va ishlamaydigan joylarni qaytaradi (to'ldirilmaydigan ro'yxatlar, yo'q o'zgaruvchilar, hech narsa qilmaydigan tugmalar …). Ish oxirida chaqiring va XATOlarni tuzating.",
    parameters: { type: "object", properties: {} },
  },
  {
    name: "add_ui_script",
    description:
      "ENG QULAY usul: widget daraxtini qisqa UI-skript bilan qo'shish (JSON o'rniga). Har qator — bitta widget: tur [nom] [\"asosiy matn\"] kalit=qiymat …; bolalar 2 bo'shliq chekinish bilan. " +
      "Qisqartmalar: bg=#hex bg2=#hex (gradient) pad=16 | pad=12,16 round=16 shadow=sm|md|lg border=1 w=200|fill h=120|fill margin=… link=ekran hide=mobile. " +
      "Misol:\ncard loginCard pad=20 round=20\n  column spacing=12\n    text title \"Xush kelibsiz\" fontSize=26 weight=w700\n    textfield emailInput \"Email\" prefixIcon=email\n    button loginBtn \"Kirish\" icon=login w=fill",
    parameters: { type: "object", properties: { screen: str, parent: str, script: str }, required: ["script"] },
  },
  {
    name: "set_event_script",
    description:
      "ENG QULAY usul: hodisa mantiqini qisqa skript bilan yozish (JSON bloklar o'rniga). Qatorlar, chekinish 2 bo'shliq. " +
      "x = ifoda (set_var), x += 1 (change_var), if/elif/else:, for item in listVar:, for i in range(1, 10):, repeat 3:, while cond:, " +
      "har qanday blok: blok_nomi(arg1, arg2, nom=qiymat) — argumentlar blok qismlari tartibida (fields/inputs). Sub-steklar: else:, yes:, no:. " +
      "Ifoda: 12, \"matn\", true, o'zgaruvchi, item.title (json_get), + - * / %, == != < > <= >=, and or not, (). Matn + matn = join. " +
      "Misol: if text_is_empty(get_text(emailInput)):\n  snackbar(\"Email kiriting\")\nelse:\n  user = get_text(emailInput)\n  navigate(home)",
    parameters: {
      type: "object",
      properties: { screen: str, widget: str, event: str, script: str, mode: { type: "string", enum: ["replace", "append"] } },
      required: ["script"],
    },
  },
  {
    name: "add_collection",
    description:
      "CMS kolleksiya (ma'lumotlar jadvali) yaratish yoki to'ldirish. Ilovada u SHU NOMDAGI global ro'yxat bo'ladi: listview source=nom, shablonda {item.maydon}, bloklarda for x in nom. " +
      "fields: \"title:text, price:number, image:image, done:bool\" (turlar: text longtext number bool image date color). items_json — qatorlar massivi. mode append — mavjudiga qo'shish.",
    parameters: { type: "object", properties: { name: str, fields: str, items_json: str, mode: { type: "string", enum: ["replace", "append"] } }, required: ["name"] },
  },
  // ---- Designer (Figma-like) tools
  {
    name: "add_frame",
    description:
      "Designer canvas: new frame. kind 'screen' (a page) or 'component' (reusable widget; its text/number/bool variables are parameters, used in texts as {name}). " +
      "width/height — frame size (phone 393x852, tablet 834x1194, desktop 1440x900, component e.g. 360x200).",
    parameters: {
      type: "object",
      properties: { name: str, title: str, kind: { type: "string", enum: ["screen", "component"] }, width: { type: "number" }, height: { type: "number" } },
      required: ["name"],
    },
  },
  {
    name: "set_frame",
    description: "Designer canvas: frame size and position (width, height, x, y) of a screen; mirrors — also show it at: phone | tablet | desktop.",
    parameters: {
      type: "object",
      properties: {
        screen: str,
        width: { type: "number" },
        height: { type: "number" },
        x: { type: "number" },
        y: { type: "number" },
        mirrors: { type: "array", items: { type: "string", enum: ["phone", "tablet", "desktop"] } },
      },
    },
  },
  {
    name: "make_component",
    description: "Turns a widget into a reusable component (new component frame); the widget is replaced by an instance of it.",
    parameters: { type: "object", properties: { screen: str, widget: str, name: str }, required: ["widget"] },
  },
  {
    name: "add_component_instance",
    description: "Adds an instance of a component to a screen. params_json — parameter values, e.g. {\"title\":\"Nok\",\"price\":\"15000\"}; variant — variant name.",
    parameters: { type: "object", properties: { screen: str, parent: str, component: str, params_json: str, variant: str }, required: ["component"] },
  },
  {
    name: "add_variant",
    description: "Adds a variant (Hover, Disabled, Dark …) of a component: a copy you can then restyle with update_widget.",
    parameters: { type: "object", properties: { component: str, name: str }, required: ["component", "name"] },
  },
  {
    name: "set_link",
    description: "Prototype link: tapping the widget opens a screen (no blocks needed). Empty screen removes the link.",
    parameters: { type: "object", properties: { screen: str, widget: str, target: str }, required: ["widget"] },
  },
  {
    name: "add_color_style",
    description: "Project color style (token). Widgets then use the color as \"@name\"; changing the style updates all of them.",
    parameters: { type: "object", properties: { name: str, color: str }, required: ["name", "color"] },
  },
];

const FRAME_SIZES: Record<string, { w: number; h: number }> = {
  phone: { w: 393, h: 852 },
  tablet: { w: 834, h: 1194 },
  desktop: { w: 1440, h: 900 },
};

/** Next free x on the designer board (same rule as lib/preview/board_view.dart). */
function boardNextX(p: Project): number {
  let x = 0;
  for (const s of p.screens) {
    const w = s.board?.w ?? (s.kind === "component" ? 360 : 393);
    const extra = (s.board?.mirrors ?? []).reduce((a, m) => a + m.w + 60, 0);
    x = Math.max(x, (s.board?.x ?? x) + w + extra + 120);
  }
  return x;
}

function freshIds(s: ScreenModel) {
  const ids = new Map<string, string>();
  for (const n of walk(s.root)) {
    const id = newId();
    ids.set(n.id, id);
    n.id = id;
  }
  s.events = Object.fromEntries(
    Object.entries(s.events).map(([k, stack]) => {
      const [nid, ev] = k.split(":");
      return [ids.has(nid) ? `${ids.get(nid)}:${ev}` : k, stack];
    }),
  );
}

function componentOf(p: Project, ref: unknown): ScreenModel {
  const r = String(ref ?? "").trim();
  const c = p.screens.find((s) => s.kind === "component" && !s.variantOf && (s.name === r || s.id === r));
  if (!c) {
    const all = p.screens.filter((s) => s.kind === "component" && !s.variantOf).map((s) => s.name);
    throw new ToolError(`"${r}" komponenti yo'q. Mavjud: ${all.join(", ") || "(hali yo'q — add_frame kind=component yoki make_component)"}`);
  }
  return c;
}

// ---------------------------------------------------------------- yordamchilar

class ToolError extends Error {}

const HEX = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/** Modellar ko'p qiladigan JSON xatolarini tuzatish: ```json o'rami, ortiqcha vergul, yopilmagan qavslar. */
function repairJson(t: string): string {
  let s = t.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  s = s.replace(/,\s*([}\]])/g, "$1");
  // Satrlardan tashqaridagi qavslar: ortiqcha yopuvchini tashlaymiz, yetishmaganlarini yopamiz.
  const stack: string[] = [];
  let inStr = false;
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      out += c;
      if (c === "\\") {
        out += s[i + 1] ?? "";
        i++;
      } else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === "{" || c === "[") stack.push(c === "{" ? "}" : "]");
    else if (c === "}" || c === "]") {
      if (stack.at(-1) !== c) {
        // Yopuvchi mos emas: agar kutilgan qavs keyinroq kelsa — bu ortiqcha, tashlaymiz;
        // aks holda kutilganini yopib, davom etamiz.
        if (!stack.includes(c)) continue;
        while (stack.length && stack.at(-1) !== c) out += stack.pop();
      }
      stack.pop();
    }
    out += c;
  }
  return (out + stack.reverse().join("")).replace(/,\s*([}\]])/g, "$1");
}

function parseJson<T>(v: unknown, what: string): T {
  if (v === undefined || v === null || v === "") return {} as T;
  if (typeof v === "object") return v as T;
  const text = String(v);
  try {
    return JSON.parse(text) as T;
  } catch (e) {
    try {
      return JSON.parse(repairJson(text)) as T;
    } catch {
      // Gemini sometimes drops the closing quote of a key: {"fontSize:72, "text":"x"} → {"fontSize":72, …}
      const fixedKeys = text.replace(/"([A-Za-z_][\w]*):(?=\s*[-\d"{[tfn])/g, '"$1":');
      if (fixedKeys !== text) {
        try {
          return JSON.parse(fixedKeys) as T;
        } catch {
          // fall through to the error
        }
      }
      const m = /position (\d+)/.exec(String(e));
      const at = m ? Number(m[1]) : -1;
      const near = at >= 0 ? ` ${at}-belgi atrofida: «${text.slice(Math.max(0, at - 40), at + 20)}»` : "";
      throw new ToolError(
        `${what} — yaroqli JSON emas.${near} Qavslar sonini tekshiring; juda katta bo'lsa bloklarni bir nechta chaqiruvga bo'ling (mode: append).`,
      );
    }
  }
}

/** Shablondagi {{text}} va {{name}} ni widget qiymatlari bilan almashtiradi. */
function fillTemplate(v: unknown, n: WidgetNode): unknown {
  if (typeof v === "string")
    return v.replaceAll("{{text}}", String(n.props.text ?? n.props.label ?? n.name)).replaceAll("{{name}}", n.name);
  if (Array.isArray(v)) return v.map((x) => fillTemplate(x, n));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fillTemplate(x, n)]));
  return v;
}

function screenOf(p: Project, ref: unknown): ScreenModel {
  const st = useEditor.getState();
  if (typeof ref === "string" && ref.trim()) {
    const s = p.screens.find((x) => x.name === ref.trim() || x.id === ref.trim());
    if (!s) throw new ToolError(`"${ref}" ekrani yo'q. Mavjud: ${p.screens.map((x) => x.name).join(", ")}`);
    return s;
  }
  return p.screens.find((x) => x.id === st.screenId) ?? p.screens[0];
}

function nodeOf(s: ScreenModel, ref: unknown, allowRoot = false): WidgetNode {
  const r = String(ref ?? "").trim();
  if (!r || r === "root") {
    if (allowRoot) return s.root;
    throw new ToolError("Widget ko'rsatilmagan");
  }
  for (const n of walk(s.root)) if (n.id === r || n.name === r) return n;
  throw new ToolError(`"${r}" widgeti topilmadi. get_project bilan nomlarni tekshiring`);
}

function applyProps(node: WidgetNode, props: Record<string, unknown>, warn: string[]) {
  const spec = specOf(node.type);
  for (const [k, v] of Object.entries(props)) {
    if (v === null) {
      delete node.props[k];
      continue;
    }
    const ps = spec.props.find((x) => x.key === k);
    if (ps) {
      switch (ps.type) {
        case "number": {
          const n = Number(v);
          if (Number.isNaN(n)) warn.push(`${k}: son kerak`);
          else node.props[k] = n;
          break;
        }
        case "boolean":
          node.props[k] = v === true || v === "true";
          break;
        case "choice": {
          let c = String(v);
          // Close-enough values models often use: w800 → w900, bold → w700, normal → w400 …
          if (!ps.choices.includes(c) && k === "weight") {
            const m = /^w?(\d)00$/.exec(c) ?? (c === "bold" ? ["", "7"] : c === "normal" ? ["", "4"] : c === "semibold" ? ["", "6"] : null);
            if (m) {
              const want = Number(m[1]) * 100;
              c = ps.choices.reduce((best, x) => (Math.abs(Number(x.slice(1)) - want) < Math.abs(Number(best.slice(1)) - want) ? x : best), ps.choices[0]);
            }
          }
          if (ps.choices.includes(c)) node.props[k] = c;
          else warn.push(`${k}: faqat ${ps.choices.join(" | ")}`);
          break;
        }
        case "color":
          if (v === "" || HEX.test(String(v))) node.props[k] = String(v).toUpperCase();
          else warn.push(`${k}: #RRGGBB rang kerak`);
          break;
        case "icon":
          if (v === "" || ICON_SET.has(String(v))) node.props[k] = String(v);
          else warn.push(`${k}: ikonka ro'yxatdan bo'lsin`);
          break;
        default:
          node.props[k] = String(v);
      }
      if (k === "weight") delete node.props.bold;
    } else if (STYLE_KEYS.includes(k)) {
      if (STYLE_COLORS.has(k)) {
        if (HEX.test(String(v))) node.props[k] = String(v).toUpperCase();
        else warn.push(`${k}: #RRGGBB rang kerak`);
      } else if (STYLE_CHOICES[k]) {
        if (STYLE_CHOICES[k].includes(String(v))) node.props[k] = String(v);
        else warn.push(`${k}: faqat ${STYLE_CHOICES[k].join(" | ")}`);
      } else {
        const n = Number(v);
        if (Number.isNaN(n)) warn.push(`${k}: son kerak`);
        else node.props[k] = n;
      }
    } else {
      warn.push(`"${node.type}" da "${k}" xususiyati yo'q`);
    }
  }
}

// ---------------------------------------------------------------- bloklar

interface AgentBlock {
  type?: string;
  fields?: Record<string, unknown>;
  inputs?: Record<string, unknown>;
  stacks?: Record<string, unknown>;
  [k: string]: unknown;
}

/** Qiymat uyalari uchun muqobil nomlar. */
const INPUT_ALIASES: Record<string, string[]> = {
  text: ["message", "content", "body", "msg"],
  value: ["val"],
  title: ["header", "heading"],
};

/** Ichki stek nomlari uchun modellar ishlatadigan muqobil nomlar. */
const STACK_ALIASES: Record<string, string[]> = {
  do: ["then", "body", "statements", "blocks", "if_true"],
  else: ["otherwise", "if_false", "elseDo"],
  yes: ["if_yes", "ok", "do", "then", "on_yes"],
  no: ["if_no", "cancel", "else", "on_no"],
};

/**
 * Catalog defaults that look wrong when the model did not set them (seen in DeepSeek runs):
 * a text field keeps the label "Ism" next to its hint; a button repeats its icon as a "−" / "+" text.
 */
function fixDefaults(node: WidgetNode, given: Record<string, unknown>, warn: string[]) {
  if (node.type === "textfield" && !("label" in given)) node.props.label = "";
  // A container styled with stBg / stPad / stRad: its own default color, padding and radius would draw over the style.
  if (node.type === "container") {
    if ("stBg" in given && !("color" in given)) node.props.color = "";
    if (Object.keys(given).some((k) => k.startsWith("stPad")) && !("padding" in given)) node.props.padding = 0;
    if (Object.keys(given).some((k) => k.startsWith("stRad")) && !("radius" in given)) node.props.radius = 0;
  }
  if (node.type === "button" && node.props.icon && /^[^\p{L}\p{N}]{1,3}$/u.test(String(node.props.text ?? "").trim())) {
    warn.push(`button "${node.name}": the text "${node.props.text}" only repeated the icon — removed`);
    node.props.text = "";
  }
}

/** A variable type from the value a model assigns (set_var auto-create). */
function guessType(v: unknown): "number" | "text" | "bool" | "list" {
  if (typeof v === "number") return "number";
  if (typeof v === "boolean") return "bool";
  if (Array.isArray(v)) return "list";
  if (v && typeof v === "object") {
    const t = String((v as AgentBlock).type ?? "");
    const spec = blockSpecOf(t);
    if (spec?.shape === "boolean") return "bool";
    if (spec?.output === "num") return "number";
    if (spec?.output === "list" || t === "json_rows" || t === "split") return "list";
  }
  return "text";
}

/** The list (listview) whose item the current event belongs to — "item" / "index" map to it. */
let eventList: WidgetNode | null = null;

/**
 * Fixes shapes models often send (seen in DeepSeek runs) before the strict conversion:
 * for_each with the list as an input, "type" repeated inside inputs, set_var to [],
 * get_var "item" / "index" inside a list item event.
 */
function normalizeBlock(j: AgentBlock, s: ScreenModel, p: Project, warn: string[]): AgentBlock {
  if (!j || typeof j !== "object") return j;
  const x = { ...j, fields: { ...(j.fields ?? {}) }, inputs: { ...(j.inputs ?? {}) } } as AgentBlock & { fields: Record<string, unknown>; inputs: Record<string, unknown> };
  const ins = x.inputs;
  if (typeof ins.type === "string" && (ins.type === x.type || !blockSpecOf(String(x.type))?.parts.some((pt) => pt.name === "type"))) delete ins.type;
  const varName = (v: unknown) =>
    typeof v === "string" ? v : v && typeof v === "object" && (v as AgentBlock).type === "get_var" ? String((v as AgentBlock).fields?.var ?? "") : "";
  if (x.type === "for_each") {
    if (!x.fields.var) {
      const lv = varName(ins.var) || varName(ins.list) || varName(x.fields.list);
      if (lv) {
        x.fields.var = lv;
        delete ins.var;
        delete ins.list;
        delete x.fields.list;
      }
    }
    if (!x.fields.item && typeof ins.item === "string") {
      x.fields.item = ins.item;
      delete ins.item;
    }
  }
  // "fields" put inside "inputs" (seen for math / compare blocks).
  if (ins.fields && typeof ins.fields === "object" && !Array.isArray(ins.fields)) {
    Object.assign(x.fields, ins.fields as Record<string, unknown>);
    delete ins.fields;
  }
  if ((x.type === "set_var" || x.type === "change_var") && Array.isArray(ins.value)) {
    const v = ins.value as unknown[];
    if (v.length === 0 && x.type === "set_var") return { type: "list_clear", fields: { var: x.fields.var } } as AgentBlock;
    const isBlock = (e: unknown) => !!e && typeof e === "object" && typeof (e as AgentBlock).type === "string" && !!blockSpecOf(String((e as AgentBlock).type));
    if (v.length === 1 && isBlock(v[0])) ins.value = v[0];
    else if (x.type === "set_var" && !v.some(isBlock)) {
      // A literal list ([1, 2] or [{"label": …}]) — parse it from JSON text.
      ins.value = { type: "json_get", inputs: { json: JSON.stringify(v), path: "" } };
      warn.push("a literal list in set_var was turned into json_get(JSON text)");
    }
  }
  if (x.type === "get_var" && eventList) {
    const name = String(x.fields.var ?? ins.var ?? "");
    if ((name === "item" || name === "index" || name === "position") && !allVars(p, s).some((v) => v.name === name)) {
      warn.push(`get_var "${name}" → list_tapped(${eventList.name}) (the tapped list item)`);
      return { type: "list_tapped", fields: { widget: eventList.name, what: name === "item" ? "item" : "position" } } as AgentBlock;
    }
  }
  return x;
}

function toBlock(j: AgentBlock, s: ScreenModel, p: Project, warn: string[], path: string): Block {
  j = normalizeBlock(j, s, p, warn);
  const type = String(j?.type ?? "");
  const spec = blockSpecOf(type);
  if (!spec) throw new ToolError(`${path}: "${type}" bloki yo'q`);
  const b: Block = { id: newId(), type, fields: {}, inputs: {}, stacks: {} };
  const f = j.fields ?? {};
  const ins = j.inputs ?? {};
  const sts = j.stacks ?? {};

  const field = (part: BlockPart) => {
    // Models often put a field (var, widget, method …) into "inputs" or at the top level — accept it.
    const loose = (x: unknown) => (typeof x === "string" || typeof x === "number" || typeof x === "boolean" ? x : undefined);
    const v = f[part.name] ?? loose((ins as Record<string, unknown>)[part.name]) ?? loose((j as unknown as Record<string, unknown>)[part.name]);
    if (v === undefined || v === null || v === "") {
      if (part.fieldKind === "choice") b.fields[part.name] = part.options[0];
      else if (part.fieldKind === "widget" || part.fieldKind === "var" || part.fieldKind === "screen") {
        // Tanlanmagan widget/o'zgaruvchi — blok ishlamaydi: xato, model tuzatsin.
        throw new ToolError(`${path}.${type}: fields.${part.name} (${part.fieldKind}) berilmagan — nomini fields ichida yozing`);
      }
      return;
    }
    const sv = String(v);
    switch (part.fieldKind) {
      case "widget": {
        const n = [...walk(s.root)].find((x) => x.id === sv || x.name === sv);
        if (!n) throw new ToolError(`${path}.${type}: "${sv}" widgeti yo'q`);
        if (part.filter.length && !part.filter.includes(n.type))
          throw new ToolError(
            `${path}.${type}: "${sv}" (${n.type}) mos emas, kerak: ${part.filter.join("/")}` +
              (n.type === "icon" || n.type === "iconbutton"
                ? ". Ikonkani bloklar bilan almashtirib bo'lmaydi: ikkita icon/iconbutton qo'yib set_visible bilan birini ko'rsating, yoki matnli button ishlating."
                : n.type === "grid" && part.filter.includes("listview")
                  ? ". grid — faqat qo'lda qo'yilgan bolalar uchun. Ma'lumotdan kartochkalar uchun listview (source + columns: 2 + bitta shablon bola) ishlating."
                  : n.type === "textfield" && type === "set_color"
                    ? ". Maydon rangi o'zgarmaydi: ostiga xato matni (text, set_visible/set_text) qo'ying yoki maydonni container ichiga o'rab container rangini o'zgartiring."
                    : ""),
          );
        b.fields[part.name] = n.id;
        break;
      }
      case "var":
        if (!allVars(p, s).some((x) => x.name === sv) && (type === "for_range" || type === "for_each") && !validateIdentifier(sv)) {
          s.variables.push({ name: sv, type: type === "for_range" ? "number" : "text", initial: "" });
          warn.push(`loop variable "${sv}" was created automatically`);
        }
        if (!allVars(p, s).some((x) => x.name === sv) && part.name === "var" && !["item", "index", "position"].includes(sv) && !validateIdentifier(sv) &&
          blockSpecOf(type)?.shape === "statement" && !["for_each", "for_range"].includes(type) &&
          !p.screens.some((x) => x.id !== s.id && x.variables.some((v) => v.name === sv)) && !tree.usedNames(s).has(sv)) {
          const vtype = type === "change_var" ? "number" : type.startsWith("list_") ? "list" : type === "set_var" ? guessType(ins.value) : "text";
          s.variables.push({ name: sv, type: vtype, initial: vtype === "number" ? "0" : vtype === "bool" ? "false" : "" });
          warn.push(`"${sv}" o'zgaruvchisi avtomatik yaratildi (${vtype}) — keyingi safar add_variable bilan e'lon qiling`);
        }
        if (!allVars(p, s).some((x) => x.name === sv)) {
          const other = p.screens.find((x) => x.id !== s.id && x.variables.some((v) => v.name === sv));
          throw new ToolError(
            other
              ? `${path}.${type}: "${sv}" faqat "${other.name}" ekranining lokal o'zgaruvchisi — bu ekrandan ko'rinmaydi. Ekranlar orasida kerak bo'lsa boshqa nom bilan global:true o'zgaruvchi qo'shing.`
              : `${path}.${type}: "${sv}" o'zgaruvchisi yo'q — avval add_variable (screen="${s.name}" yoki global:true)`,
          );
        }
        b.fields[part.name] = sv;
        break;
      case "screen": {
        const t = p.screens.find((x) => x.id === sv || x.name === sv);
        if (!t) throw new ToolError(`${path}.${type}: "${sv}" ekrani yo'q`);
        b.fields[part.name] = t.id;
        break;
      }
      case "choice": {
        const opt = part.options.find((o) => o === sv) ?? part.options.find((o) => o.toLowerCase() === sv.toLowerCase());
        if (!opt) throw new ToolError(`${path}.${type}.${part.name}: faqat ${part.options.join(" | ")}`);
        b.fields[part.name] = opt;
        break;
      }
      default:
        b.fields[part.name] = sv;
    }
  };

  const known = new Set(spec.parts.filter((x) => x.kind !== "label").map((x) => x.name));
  for (const part of spec.parts) {
    if (part.kind === "field") field(part);
    else if (part.kind === "input") {
      let v = ins[part.name] ?? f[part.name] ?? (j as unknown as Record<string, unknown>)[part.name];
      // Modellar ko'p ishlatadigan muqobil nomlar (message/content/body -> text).
      if (v === undefined) {
        for (const alias of INPUT_ALIASES[part.name] ?? []) {
          const x = ins[alias] ?? f[alias];
          if (x !== undefined && !known.has(alias)) {
            v = x;
            known.add(alias);
            break;
          }
        }
      }
      if (Array.isArray(v)) throw new ToolError(`${path}.${type}.${part.name}: qiymat uyasiga bitta blok yoki oddiy qiymat bering (massiv emas)`);
      if (v && typeof v === "object") {
        b.inputs[part.name] = toBlock(v as AgentBlock, s, p, warn, `${path}.${part.name}`);
      } else if (v !== undefined && v !== null) {
        if (part.valueKind === "bool") {
          b.inputs[part.name] = { id: newId(), type: "bool_lit", fields: { value: String(v === true || v === "true") }, inputs: {}, stacks: {} };
        } else b.fields[part.name] = String(v);
      } else if (part.def !== null && part.def !== undefined) {
        b.fields[part.name] = String(part.def);
      }
    } else if (part.kind === "stack") {
      // Modellar stekni stacks, inputs yoki blokning o'zida (va muqobil nom bilan) yuborishi mumkin.
      const names = [part.name, ...(STACK_ALIASES[part.name] ?? [])];
      let list: unknown;
      for (const n of names) {
        list = sts[n] ?? (Array.isArray(ins[n]) ? ins[n] : undefined) ?? (Array.isArray(j[n]) ? j[n] : undefined);
        if (list !== undefined) {
          known.add(n);
          break;
        }
      }
      if (list !== undefined && !Array.isArray(list)) list = [list];
      b.stacks[part.name] = Array.isArray(list) ? list.map((x, i) => toBlock(x as AgentBlock, s, p, warn, `${path}.${part.name}[${i}]`)) : [];
    }
  }
  // Tushunilmagan kalitlar — xato: aks holda qiymat jimgina yo'qoladi va blok noto'g'ri ishlaydi.
  for (const k of [...Object.keys(f), ...Object.keys(ins), ...Object.keys(sts), ...Object.keys(j).filter((x) => !["type", "fields", "inputs", "stacks", "id"].includes(x))]) {
    if (!known.has(k)) {
      // Show the exact shape — a bare list of names was not enough for some models to fix it.
      const shape = (kind: string) => spec.parts.filter((x) => x.kind === kind).map((x) => `"${x.name}": …`).join(", ");
      throw new ToolError(
        `${path}.${type}: "${k}" degan qism yo'q. Bu blok qismlari: ${[...known].join(", ") || "yo'q"}. ` +
          `Shakli: {"type":"${type}"${shape("field") ? `, "fields":{${shape("field")}}` : ""}${shape("input") ? `, "inputs":{${shape("input")}}` : ""}${shape("stack") ? `, "stacks":{${shape("stack")}}` : ""}}` +
          ` — "${k}" ehtimol ichki blokka tegishli (qavslarni tekshiring).`,
      );
    }
  }
  return b;
}

/** Bloklarni o'qiladigan JSON ga (id siz, widget nomlari bilan). */
function blockOut(b: Block, s: ScreenModel): unknown {
  const fields: Record<string, unknown> = {};
  const spec = blockSpecOf(b.type);
  for (const [k, v] of Object.entries(b.fields)) {
    const part = spec?.parts.find((x) => x.name === k);
    fields[k] = part?.fieldKind === "widget" ? (findNode(s, String(v))?.name ?? v) : v;
  }
  return {
    type: b.type,
    ...(Object.keys(fields).length ? { fields } : {}),
    ...(Object.keys(b.inputs).length ? { inputs: Object.fromEntries(Object.entries(b.inputs).map(([k, v]) => [k, blockOut(v, s)])) } : {}),
    ...(Object.keys(b.stacks).length
      ? { stacks: Object.fromEntries(Object.entries(b.stacks).map(([k, v]) => [k, v.map((x) => blockOut(x, s))])) }
      : {}),
  };
}

function nodeOut(n: WidgetNode): unknown {
  return {
    id: n.id,
    type: n.type,
    name: n.name,
    props: n.props,
    ...(n.children.length ? { children: n.children.map(nodeOut) } : {}),
  };
}

/** Ekranning to'liq holati (model uchun). */
export function screenState(p: Project, s: ScreenModel): unknown {
  const events: Record<string, unknown> = {};
  for (const [k, list] of Object.entries(s.events)) {
    if (!list.length) continue;
    const [id, ev] = k.split(":");
    const label = k === SCREEN_INIT ? "screen.init" : k === SCREEN_FAB ? "fab.pressed" : `${findNode(s, id)?.name ?? id}.${ev}`;
    // Logic is shown as FlutScript: much shorter than block JSON and the same form the agent writes.
    events[label] = blocksToScript(list, (id, kind) => (kind === "screen" ? p.screens.find((x) => x.id === id)?.name : findNode(s, id)?.name) ?? id);
  }
  return {
    project: {
      name: p.name,
      packageId: p.packageId,
      primaryColor: p.primaryColor,
      dark: p.dark,
      nav: (p.navItems ?? []).map((i) => ({ label: i.label, icon: i.icon, screen: p.screens.find((sc) => sc.id === i.screen)?.name })),
      drawer: (p.drawerItems ?? []).map((i) => ({ label: i.label, icon: i.icon, screen: p.screens.find((sc) => sc.id === i.screen)?.name })),
      font: p.fontFamily ?? "",
      radius: p.radius ?? -1,
      transition: p.transition ?? "material",
    },
    screens: p.screens.map((x) => x.name),
    screen: {
      name: s.name,
      title: s.title,
      showAppBar: s.showAppBar,
      scrollable: s.scrollable,
      bgColor: s.bgColor,
      fab: s.fabIcon ? { icon: s.fabIcon, label: s.fabLabel ?? "" } : null,
      ...(s.bgImage ? { bgImage: s.bgImage.startsWith("data:") ? "(yuklangan rasm)" : s.bgImage, bgDim: s.bgDim ?? 0 } : {}),
      ...(s.edgeToEdge ? { edgeToEdge: true } : {}),
      ...(s.statusBar && s.statusBar !== "auto" ? { statusBar: s.statusBar } : {}),
      variables: s.variables,
      globals: p.globals ?? [],
      ...(p.collections?.length
        ? { collections: p.collections.map((c) => ({ name: c.name, fields: c.fields.map((f) => `${f.name}:${f.type}`).join(", "), rows: c.items.length, sample: c.items[0] })) }
        : {}),
      ...(p.assets?.length ? { assets: p.assets.map((a) => `asset:${a.name}`) } : {}),
      // The widget tree as UI script (short; the same form add_ui_script takes) + ids for exact references.
      tree: uiToScript(s.root),
      events,
    },
  };
}

// ---------------------------------------------------------------- bajaruvchi

export interface ToolOutcome {
  ok: boolean;
  result: string;
  /** Chatda ko'rsatiladigan qisqa yozuv. */
  summary: string;
}

const W = (t: string) => specOf(t).label;

export function execTool(name: string, args: Record<string, unknown>, coalesce: string): ToolOutcome {
  const st = useEditor.getState();
  const warn: string[] = [];
  try {
    // UI script → the same tree add_widget_tree takes.
    if (name === "add_ui_script") {
      try {
        const tree = compileUi(String(args.script ?? ""));
        if (!tree.length) throw new ScriptError("skript bo'sh");
        args = { ...args, tree };
        delete args.script;
        name = "add_widget_tree";
      } catch (e) {
        if (!(e instanceof ScriptError)) throw e;
        return { ok: false, result: JSON.stringify({ error: e.message + ". Qatorni tuzating va qayta yuboring." }), summary: `✕ UI skript: ${e.message}` };
      }
    }
    // FlutScript → the same block objects set_event_blocks takes.
    if (name === "set_event_script") {
      try {
        const sp = st.project!;
        const ss = screenOf(sp, args.screen);
        const blocks = compileScript(String(args.script ?? ""), (n) => allVars(sp, ss).some((v) => v.name === n && v.type === "list"));
        if (!blocks.length) throw new ScriptError("skript bo'sh");
        args = { ...args, blocks };
        delete args.script;
        name = "set_event_blocks";
      } catch (e) {
        if (!(e instanceof ScriptError)) throw e;
        return { ok: false, result: JSON.stringify({ error: e.message + ". Qatorni tuzating va qayta yuboring." }), summary: `✕ skript: ${e.message}` };
      }
    }
    if (name === "check_project") {
      const issues = checkProject(st.project!);
      const errors = issues.filter((i) => i.level === "error").length;
      return { ok: true, result: issuesText(issues), summary: `🔎 Tekshiruv: ${errors} xato, ${issues.length - errors} ogohlantirish` };
    }
    if (name === "get_project") {
      const p = st.project!;
      const s = screenOf(p, args.screen);
      return { ok: true, result: JSON.stringify(screenState(p, s)), summary: `Loyiha o'qildi (${s.name})` };
    }

    // The model's arguments were not valid JSON (usually cut off by the output limit).
    if (typeof args._raw === "string") {
      const len = Number(args._rawLength) || args._raw.length;
      return {
        ok: false,
        summary: `✕ ${name}: argumentlar uzilib qoldi (${len} belgi) — kichikroq qismlarga bo'linadi`,
        result: JSON.stringify({
          error:
            `The arguments of ${name} were not valid JSON (${len} characters${args._truncated ? ", your reply hit the output token limit" : ""}). ` +
            "Nothing was changed. Do NOT resend the same call. Split the work into SMALLER calls: " +
            (name === "add_widget_tree"
              ? "build the outer layout first with at most ~12 widgets and short props, then add the remaining parts with more add_widget_tree calls using parent=<container name>."
              : name === "set_event_blocks"
                ? "put at most ~25 blocks in one call; move repeated logic into a function (define_function) or set the other events in separate calls."
                : name === "add_variable"
                  ? "the initial value is far too long. Add the variable with an EMPTY or short initial and fill the list with blocks in the screen init event (for_range + list_add)."
                  : "send fewer items per call."),
        }),
      };
    }

    if (args._repaired) {
      args = { ...args };
      delete args._repaired;
      warn.push("Your arguments had bracket mistakes ({ } [ ]) and were auto-repaired — check the result with get_project; send smaller, flatter calls next time.");
    }

    let out: Record<string, unknown> = {};
    let summary = "";
    st.mutate((p) => {
      switch (name) {
        case "add_widget": {
          const s = screenOf(p, args.screen);
          const type = String(args.type ?? "");
          if (!catalog.widgets.some((w) => w.type === type)) {
            throw new ToolError(`"${type}" widget turi yo'q. Mavjud: ${catalog.widgets.map((w) => w.type).join(", ")}`);
          }
          const parent = nodeOf(s, args.parent, true);
          if (specOf(parent.type).maxChildren === 0) throw new ToolError(`"${parent.name}" (${parent.type}) ichiga widget qo'yib bo'lmaydi`);
          if (!tree.hasRoom(parent)) {
            const child = parent.children[0];
            throw new ToolError(
              `"${parent.name}" (${parent.type}) faqat bitta bola oladi va unda "${child?.name}" (${child?.type}) bor. ` +
                (child && specOf(child.type).maxChildren === -1
                  ? `Yangi widgetni parent="${child.name}" ga qo'shing.`
                  : `Avval ichiga column qo'ying (move_widget bilan "${child?.name}" ni unga ko'chiring), so'ng o'sha column ga qo'shing.`),
            );
          }
          const node = tree.createNode(s, type);
          const want = typeof args.name === "string" ? args.name.trim() : "";
          if (want) {
            const e = validateIdentifier(want) ?? (tree.usedNames(s).has(want) ? "bu nom band" : null);
            if (e) warn.push(`nom "${want}": ${e} — "${node.name}" ishlatildi`);
            else node.name = want;
          }
          {
            const given = parseJson(args.props_json, "props_json") as Record<string, unknown>;
            applyProps(node, given, warn);
            fixDefaults(node, given ?? {}, warn);
          }
          const idx = typeof args.index === "number" ? Math.max(0, Math.min(args.index, parent.children.length)) : parent.children.length;
          parent.children.splice(idx, 0, node);
          out = { id: node.id, name: node.name, parent: parent.name };
          summary = `+ ${W(type)}: ${node.name}`;
          break;
        }
        case "add_widget_tree": {
          const s = screenOf(p, args.screen);
          const root = nodeOf(s, args.parent, true);
          if (args.tree == null && args.tree_json == null) throw new ToolError('"tree" is missing — pass tree: [{type, name?, props?, children?}]');
          const raw = parseJson<unknown>(args.tree ?? args.tree_json, "tree");
          const items = Array.isArray(raw) ? raw : [raw];
          const made: string[] = [];
          const build = (parent: typeof root, j: unknown, path: string) => {
            if (!j || typeof j !== "object") throw new ToolError(`${path}: widget obyekti kerak`);
            const o = j as { type?: unknown; name?: unknown; props?: unknown; children?: unknown };
            const type = String(o.type ?? (o as { widget?: unknown }).widget ?? "");
            if (!type) throw new ToolError(`${path}: "type" is missing in ${JSON.stringify(j).slice(0, 120)}`);
            if (!catalog.widgets.some((w) => w.type === type)) throw new ToolError(`${path}: "${type}" widget turi yo'q`);
            if (specOf(parent.type).maxChildren === 0 || !tree.hasRoom(parent)) throw new ToolError(`${path}: "${parent.name}" (${parent.type}) ichiga joy yo'q`);
            const node = tree.createNode(s, type);
            const want = typeof o.name === "string" ? o.name.trim() : "";
            if (want) {
              const e = validateIdentifier(want) ?? (tree.usedNames(s).has(want) ? "bu nom band" : null);
              if (e) warn.push(`nom "${want}": ${e} — "${node.name}" ishlatildi`);
              else node.name = want;
            }
            {
              const given = parseJson(o.props, `${path}.props`) as Record<string, unknown>;
              applyProps(node, given, warn);
              fixDefaults(node, given ?? {}, warn);
            }
            parent.children.push(node);
            made.push(node.name);
            if (Array.isArray(o.children)) o.children.forEach((c, i) => build(node, c, `${path}.children[${i}]`));
          };
          items.forEach((it, i) => build(root, it, `tree[${i}]`));
          out = { created: made, parent: root.name };
          summary = `+ ${made.length} widget: ${made.slice(0, 6).join(", ")}${made.length > 6 ? "…" : ""}`;
          break;
        }
        case "update_widget": {
          const s = screenOf(p, args.screen);
          const n = nodeOf(s, args.widget);
          applyProps(n, parseJson(args.props_json, "props_json"), warn);
          if (typeof args.name === "string" && args.name.trim() && args.name.trim() !== n.name) {
            const want = args.name.trim();
            const e = validateIdentifier(want) ?? (tree.usedNames(s).has(want) ? "bu nom band" : null);
            if (e) warn.push(`nom: ${e}`);
            else n.name = want;
          }
          out = { id: n.id, name: n.name, props: n.props };
          summary = `✎ ${n.name}`;
          break;
        }
        case "delete_widget": {
          const s = screenOf(p, args.screen);
          const n = nodeOf(s, args.widget);
          if (n.id === s.root.id) {
            // The screen root can't go — clear what's inside instead (common "rebuild the screen" intent).
            for (const c of [...n.children]) tree.deleteNode(s, c.id);
            out = { cleared: n.name, note: "The screen root stays; its children were removed. Add the new layout with add_widget_tree (no parent)." };
            summary = `− ${n.name}: ichi tozalandi`;
            break;
          }
          tree.deleteNode(s, n.id);
          out = { deleted: n.name };
          summary = `− ${n.name}`;
          break;
        }
        case "move_widget": {
          const s = screenOf(p, args.screen);
          const n = nodeOf(s, args.widget);
          const target = nodeOf(s, args.parent, true);
          if ([...walk(n)].some((x) => x.id === target.id)) throw new ToolError("Widgetni o'z ichiga ko'chirib bo'lmaydi");
          if (specOf(target.type).maxChildren === 0) throw new ToolError(`"${target.name}" konteyner emas`);
          const old = parentOf(s, n.id)!;
          old.children = old.children.filter((c) => c.id !== n.id);
          if (!tree.hasRoom(target)) throw new ToolError(`"${target.name}" da joy yo'q`);
          const idx = typeof args.index === "number" ? Math.max(0, Math.min(args.index, target.children.length)) : target.children.length;
          target.children.splice(idx, 0, n);
          out = { moved: n.name, parent: target.name };
          summary = `↪ ${n.name} → ${target.name}`;
          break;
        }
        case "add_variable": {
          const s = screenOf(p, args.screen);
          const vname = String(args.name ?? "").trim();
          const type = String(args.type ?? "");
          if (!["number", "text", "bool", "list"].includes(type)) throw new ToolError("type: number | text | bool | list");
          const global = args.global === true;
          if (String(args.initial ?? "").length > 2000)
            throw new ToolError(
              `initial juda uzun (${String(args.initial).length} belgi). Bo'sh yoki qisqa initial bilan qo'shing va ro'yxatni "screen" init hodisasida bloklar bilan to'ldiring (for_range + list_add).`,
            );
          const pool = global ? (p.globals ??= []) : s.variables;
          const existing = pool.find((v) => v.name === vname);
          if (existing) {
            existing.type = type;
            existing.initial = String(args.initial ?? "");
          } else {
            const scope = global ? p.screens : [s];
            const taken = scope.some((sc) => tree.usedNames(sc, p).has(vname));
            const bad = validateIdentifier(vname);
            if (bad) throw new ToolError(`o'zgaruvchi nomi: ${bad}`);
            if (taken) {
              // Say what holds the name — "taken" alone made models loop.
              let why = "";
              for (const sc of scope) {
                if (sc.variables.some((v) => v.name === vname)) why = `"${sc.name}" ekranining lokal o'zgaruvchisi (uni o'sha ekranda ishlating yoki screen="${sc.name}" bilan global qilmasdan qayta e'lon qiling)`;
                else {
                  const w = [...walk(sc.root)].find((n) => n.name === vname);
                  if (w) why = `"${sc.name}" ekranidagi ${w.type} widgetining nomi`;
                }
                if (why) break;
              }
              if (!why && (p.globals ?? []).some((v) => v.name === vname)) why = "global o'zgaruvchi — u allaqachon bor, shunchaki ishlating";
              throw new ToolError(`o'zgaruvchi nomi "${vname}" band: ${why || "funksiya yoki boshqa nom"}. Boshqa nom tanlang (masalan ${vname}Value).`);
            }
            pool.push({ name: vname, type, initial: String(args.initial ?? "") });
          }
          out = { name: vname, type, ...(global ? { global: true } : {}) };
          summary = `{ } ${vname}: ${type}`;
          break;
        }
        case "set_event_blocks": {
          const s = screenOf(p, args.screen);
          const raw = parseJson<unknown>(args.blocks ?? args.blocks_json, "blocks");
          const list = Array.isArray(raw) ? raw : [raw];
          // Bir nechta widget (vergul bilan) — bir xil shablon, {{text}} / {{name}} har biriga almashtiriladi.
          const refs = String(args.widget ?? "")
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean);
          const targets = refs.length ? refs : ["screen"];
          const done: string[] = [];
          let total = 0;
          for (const wref of targets) {
            let key: string;
            let label: string;
            let node: WidgetNode | null = null;
            eventList = null;
            if (wref === "screen") {
              key = SCREEN_INIT;
              label = "Ekran ochilganda";
            } else if (wref === "fab") {
              if (!s.fabIcon) throw new ToolError("Ekranda FAB yo'q — avval update_screen bilan fab_icon bering");
              key = SCREEN_FAB;
              label = "FAB bosilganda";
            } else {
              node = nodeOf(s, wref);
              // Item events of a list (and widgets inside its template) can say "item" / "index".
              {
                let a: WidgetNode | null = node;
                while (a && a.type !== "listview") a = parentOf(s, a.id);
                eventList = a;
              }
              const ev = String(args.event ?? "").trim();
              const events = specOf(node.type).events.map((e) => e.key);
              if (!events.includes(ev))
                throw new ToolError(
                  `"${node.name}" (${node.type}) hodisalari: ${events.join(", ") || "yo'q"}` +
                    (node.type === "heatmap"
                      ? ". Heatmap katagi bosilganda sana va foiz O'ZI chiqadi (labelKey) — hodisa kerak emas, buni qayta urinmang."
                      : events.length
                        ? ""
                        : ". Bu widgetga hodisa qo'yib bo'lmaydi — uni button/container (tap) ichiga joylang yoki boshqa widget tanlang."),
                );
              key = `${node.id}:${ev}`;
              label = `${node.name}.${ev}`;
            }
            const filled = node ? fillTemplate(list, node) : list;
            const blocks = (filled as unknown[]).map((x, i) => toBlock(x as AgentBlock, s, p, warn, `${targets.length > 1 ? `${wref}` : ""}[${i}]`));
            s.events[key] = args.mode === "append" ? [...(s.events[key] ?? []), ...blocks] : blocks;
            // Blockly ish maydoni stekdan qayta quriladi.
            if (p.blockly) delete p.blockly[`${s.id}|${key}`];
            total += blocks.reduce((a, b) => a + JSON.stringify(b).split('"type":').length - 1, 0);
            done.push(label);
          }
          out = { events: done, blocks: total };
          summary = done.length > 1 ? `⚡ ${done.length} ta hodisa: ${total} blok` : `⚡ ${done[0]}: ${total} blok`;
          break;
        }
        case "add_collection": {
          const cname = String(args.name ?? "").trim();
          const e = validateIdentifier(cname);
          if (e) throw new ToolError(`kolleksiya nomi: ${e}`);
          if ((p.globals ?? []).some((g) => g.name === cname)) throw new ToolError(`"${cname}" — global o'zgaruvchi nomi band`);
          const cols = (p.collections ??= []);
          let c = cols.find((x) => x.name === cname);
          if (!c) {
            c = { name: cname, fields: [], items: [] };
            cols.push(c);
          }
          const TYPES = ["text", "longtext", "number", "bool", "image", "date", "color"];
          for (const part of String(args.fields ?? "").split(",").map((x) => x.trim()).filter(Boolean)) {
            const [fname, ftype = "text"] = part.split(":").map((x) => x.trim());
            if (validateIdentifier(fname)) {
              warn.push(`maydon "${fname}" o'tkazib yuborildi (nom noto'g'ri)`);
              continue;
            }
            if (!c.fields.some((f) => f.name === fname)) c.fields.push({ name: fname, type: (TYPES.includes(ftype) ? ftype : "text") as never });
          }
          if (args.items_json !== undefined) {
            const rows = parseJson<unknown>(args.items_json, "items_json");
            if (!Array.isArray(rows)) throw new ToolError("items_json — massiv bo'lsin: [{...}, {...}]");
            const clean = rows.filter((r) => r && typeof r === "object") as Record<string, unknown>[];
            for (const r of clean) for (const k of Object.keys(r)) if (!c.fields.some((f) => f.name === k) && !validateIdentifier(k)) c.fields.push({ name: k, type: typeof r[k] === "number" ? "number" : typeof r[k] === "boolean" ? "bool" : "text" });
            c.items = args.mode === "append" ? [...c.items, ...clean] : clean;
          }
          if (!c.fields.length) c.fields.push({ name: "title", type: "text" });
          out = { collection: cname, fields: c.fields.map((f) => `${f.name}:${f.type}`), rows: c.items.length, use: `listview source="${cname}", text "{item.${c.fields[0].name}}"` };
          summary = `▦ ${cname}: ${c.items.length} qator`;
          break;
        }
        case "add_frame": {
          const fname = String(args.name ?? "").trim();
          const e = validateIdentifier(fname) ?? (p.screens.some((x) => x.name === fname) ? "band" : null);
          if (e) throw new ToolError(`frame nomi: ${e}`);
          const comp = args.kind === "component";
          // The untouched starter screen of a new project is reused (no empty "main" frame left behind).
          const starter = !comp
            ? p.screens.find((x) => x.kind !== "component" && !x.board?.w && x.root.children.length === 0 && !Object.keys(x.events).length && !x.variables.length)
            : undefined;
          if (starter && p.screens.length === 1) {
            starter.name = fname;
            starter.title = String(args.title ?? fname);
            starter.board = {
              w: Math.max(40, Math.min(4000, typeof args.width === "number" ? args.width : 393)),
              h: Math.max(40, Math.min(4000, typeof args.height === "number" ? args.height : 852)),
              x: 0,
              y: 0,
            };
            out = { name: fname, kind: "screen", note: "the empty starter screen was reused for this frame" };
            summary = `▣ Frame: ${fname} ${starter.board.w}×${starter.board.h}`;
            break;
          }
          const s = createScreen(fname, comp ? "" : String(args.title ?? fname));
          if (comp) {
            s.kind = "component";
            s.showAppBar = false;
            s.scrollable = false;
            s.root.props = { padding: 16, spacing: 8, crossAxis: "start" };
          }
          const w = typeof args.width === "number" ? args.width : comp ? 360 : 393;
          const h = typeof args.height === "number" ? args.height : comp ? 240 : 852;
          s.board = { w: Math.max(40, Math.min(4000, w)), h: Math.max(40, Math.min(4000, h)), x: boardNextX(p), y: 0 };
          p.screens.push(s);
          if (p.mode !== "designer") warn.push("Frames show on the canvas in Designer mode; in other modes this is a normal screen.");
          out = { name: fname, kind: comp ? "component" : "screen" };
          summary = `${comp ? "◆" : "▣"} Frame: ${fname} ${s.board.w}×${s.board.h}`;
          break;
        }
        case "set_frame": {
          const s = screenOf(p, args.screen);
          const b = { ...s.board };
          for (const [k, key] of [["width", "w"], ["height", "h"], ["x", "x"], ["y", "y"]] as const) {
            if (typeof args[k] === "number") b[key] = Math.round(args[k] as number);
          }
          if (Array.isArray(args.mirrors)) b.mirrors = (args.mirrors as string[]).map((m) => FRAME_SIZES[m]).filter(Boolean);
          s.board = b;
          out = { screen: s.name, board: b };
          summary = `▣ ${s.name}: ${b.w ?? 393}×${b.h ?? 852}`;
          break;
        }
        case "make_component": {
          const s = screenOf(p, args.screen);
          const n = nodeOf(s, args.widget);
          const parent = parentOf(s, n.id);
          if (!parent) throw new ToolError("ekran ildizini komponentga aylantirib bo'lmaydi");
          let cname = String(args.name ?? n.name).replace(/[^A-Za-z0-9_]/g, "") || "component";
          if (!/^[a-z]/.test(cname)) cname = `c${cname}`;
          for (let i = 2; p.screens.some((x) => x.name === cname); i++) cname = `${cname.replace(/\d+$/, "")}${i}`;
          const c = createScreen(cname, "");
          c.kind = "component";
          c.showAppBar = false;
          c.scrollable = false;
          c.root.props = { padding: 0, spacing: 0, crossAxis: "stretch" };
          c.root.children = [structuredClone(n)];
          freshIds(c);
          c.board = { w: 360, h: 240, x: boardNextX(p), y: 0 };
          p.screens.push(c);
          const inst: WidgetNode = { id: newId(), type: "component", name: tree.uniqueName(s, `${cname}Instance`), props: { ref: c.id }, children: [] };
          parent.children[parent.children.indexOf(n)] = inst;
          out = { component: cname, instance: inst.name, note: "Add parameters with add_variable on the component screen and use {name} in its texts." };
          summary = `◆ Komponent: ${cname}`;
          break;
        }
        case "add_component_instance": {
          const s = screenOf(p, args.screen);
          const c = componentOf(p, args.component);
          if (c.id === s.id) throw new ToolError("komponent o'zini o'z ichiga ola olmaydi");
          const parent = nodeOf(s, args.parent, true);
          const props: Record<string, unknown> = { ref: c.id };
          if (args.params_json) {
            for (const [k, v] of Object.entries(parseJson(args.params_json, "params_json") as Record<string, unknown>)) {
              if (!c.variables.some((x) => x.name === k)) warn.push(`"${k}" — ${c.name} parametri emas`);
              else props[`p_${k}`] = String(v);
            }
          }
          if (typeof args.variant === "string" && args.variant.trim()) {
            const v = p.screens.find((x) => x.variantOf === c.id && (x.variantName === args.variant || x.name === args.variant));
            if (v) props.variant = v.id;
            else warn.push(`"${args.variant}" varianti yo'q`);
          }
          const inst: WidgetNode = { id: newId(), type: "component", name: tree.uniqueName(s, `${c.name}Instance`), props, children: [] };
          if (!tree.hasRoom(parent)) throw new ToolError(`"${parent.name}" ichiga joy yo'q`);
          parent.children.push(inst);
          out = { instance: inst.name };
          summary = `◆ ${c.name} → ${s.name}`;
          break;
        }
        case "add_variant": {
          const c = componentOf(p, args.component);
          const label = String(args.name ?? "").trim() || "Variant";
          const v: ScreenModel = structuredClone(c);
          freshIds(v);
          v.id = newId();
          let vname = `${c.name}${label.replace(/[^A-Za-z0-9]/g, "").replace(/^./, (x) => x.toUpperCase())}`;
          for (let i = 2; p.screens.some((x) => x.name === vname); i++) vname = `${vname.replace(/\d+$/, "")}${i}`;
          v.name = vname;
          v.variantOf = c.id;
          v.variantName = label;
          const sibs = p.screens.filter((x) => x.variantOf === c.id);
          const h = (x: ScreenModel) => x.board?.h ?? 240;
          v.board = { ...c.board, y: (c.board?.y ?? 0) + h(c) + 80 + sibs.reduce((a, x) => a + h(x) + 80, 0) };
          p.screens.push(v);
          out = { variant: vname, note: `Restyle it: update_widget with screen="${vname}".` };
          summary = `◆ ${c.name} / ${label}`;
          break;
        }
        case "set_link": {
          const s = screenOf(p, args.screen);
          const n = nodeOf(s, args.widget);
          const target = String(args.target ?? "").trim();
          if (!target) delete n.props.stLink;
          else {
            const t2 = p.screens.find((x) => (x.name === target || x.id === target) && x.kind !== "component");
            if (!t2) throw new ToolError(`"${target}" ekrani yo'q`);
            n.props.stLink = t2.id;
          }
          out = { widget: n.name, target };
          summary = `→ ${n.name} ${target ? `→ ${target}` : "(havolasiz)"}`;
          break;
        }
        case "add_color_style": {
          const cname = String(args.name ?? "").trim().replace(/[^A-Za-z0-9_-]/g, "");
          const color = String(args.color ?? "").toUpperCase();
          if (!cname) throw new ToolError("nom kerak");
          if (!HEX.test(color)) throw new ToolError("color: #RRGGBB kerak");
          p.colorTokens = { ...(p.colorTokens ?? {}), [cname]: color };
          out = { use: `@${cname}` };
          summary = `◆ Rang uslubi: ${cname}`;
          break;
        }
        case "add_screen": {
          const sname = String(args.name ?? "").trim();
          const e = validateIdentifier(sname) ?? (sname !== sname.toLowerCase() ? "kichik harflar bilan" : null) ?? (p.screens.some((x) => x.name === sname) ? "band" : null);
          if (e) throw new ToolError(`ekran nomi: ${e}`);
          const s = createScreen(sname, String(args.title ?? sname));
          p.screens.push(s);
          out = { name: sname };
          summary = `▣ Ekran: ${sname}`;
          break;
        }
        case "update_screen": {
          const s = screenOf(p, args.screen);
          if (typeof args.title === "string") s.title = args.title;
          if (typeof args.bgColor === "string") {
            if (args.bgColor === "" || HEX.test(args.bgColor)) s.bgColor = args.bgColor.toUpperCase();
            else warn.push("bgColor: #RRGGBB kerak");
          }
          if (typeof args.showAppBar === "boolean") s.showAppBar = args.showAppBar;
          if (typeof args.scrollable === "boolean") s.scrollable = args.scrollable;
          if (args.root_props_json) applyProps(s.root, parseJson(args.root_props_json, "root_props_json"), warn);
          if (typeof args.fab_icon === "string") {
            if (args.fab_icon === "" || ICON_SET.has(args.fab_icon)) s.fabIcon = args.fab_icon;
            else warn.push("fab_icon: ikonka ro'yxatdan bo'lsin");
          }
          if (typeof args.fab_label === "string") s.fabLabel = args.fab_label;
          if (typeof args.bg_image === "string") {
            const u = args.bg_image.trim();
            if (u === "" || /^https?:\/\//.test(u)) s.bgImage = u;
            else throw new ToolError("bg_image: http(s) URL bo'lsin");
          }
          if (args.bg_dim !== undefined) s.bgDim = Math.max(0, Math.min(90, Math.round(Number(args.bg_dim) || 0)));
          if (typeof args.edge_to_edge === "boolean") s.edgeToEdge = args.edge_to_edge;
          if (args.status_bar !== undefined) {
            if (["auto", "light", "dark"].includes(String(args.status_bar))) s.statusBar = args.status_bar as "auto" | "light" | "dark";
            else throw new ToolError("status_bar: auto | light | dark");
          }
          out = { screen: s.name };
          summary = `▣ ${s.name} sozlandi`;
          break;
        }
        case "update_project": {
          if (typeof args.name === "string" && args.name.trim()) p.name = args.name.trim().slice(0, 60);
          if (typeof args.primaryColor === "string") {
            if (HEX.test(args.primaryColor)) p.primaryColor = args.primaryColor.toUpperCase();
            else warn.push("primaryColor: #RRGGBB kerak");
          }
          if (typeof args.dark === "boolean") p.dark = args.dark;
          if (args.platform === "ios" || args.platform === "material") p.theme = { ...(p.theme ?? {}), platform: args.platform };
          const navList = (json: unknown, field: string) => {
            const raw = parseJson<unknown>(json, field);
            if (!Array.isArray(raw)) throw new ToolError(`${field} massiv bo'lsin`);
            return raw.map((x, i) => {
              const it = (x ?? {}) as Record<string, unknown>;
              const t = p.screens.find((sc) => sc.name === it.screen || sc.id === it.screen);
              if (!t) throw new ToolError(`${field}[${i}].screen: "${String(it.screen)}" ekrani yo'q`);
              const icon = ICON_SET.has(String(it.icon)) ? String(it.icon) : "circle";
              if (icon === "circle") warn.push(`${field}[${i}].icon ro'yxatdan emas`);
              return { label: String(it.label ?? t.title), icon, screen: t.id };
            });
          };
          if (args.nav_json !== undefined && args.nav_json !== "") {
            p.navItems = navList(args.nav_json, "nav_json");
            if (p.navItems.length === 1) warn.push("Pastki navigatsiya uchun kamida 2 ta element kerak");
          }
          if (args.drawer_json !== undefined && args.drawer_json !== "") {
            p.drawerItems = navList(args.drawer_json, "drawer_json");
            const noBar = p.drawerItems.map((i) => p.screens.find((sc) => sc.id === i.screen)!).filter((sc) => !sc.showAppBar);
            if (noBar.length) warn.push(`Drawer ☰ tugmasi AppBar da: ${noBar.map((x) => x.name).join(", ")} ekranida AppBar o'chiq`);
          }
          if (typeof args.drawer_title === "string") p.drawerTitle = args.drawer_title.slice(0, 40);
          if (typeof args.font === "string") {
            if (args.font === "" || (catalog.fonts ?? []).includes(args.font)) p.fontFamily = args.font;
            else throw new ToolError(`font: ${(catalog.fonts ?? []).join(", ")} dan biri`);
          }
          if (args.radius !== undefined) p.radius = Math.max(-1, Math.min(32, Math.round(Number(args.radius))));
          if (args.transition !== undefined) {
            if (["material", "fade", "slide", "up", "none"].includes(String(args.transition))) p.transition = String(args.transition);
            else throw new ToolError("transition: material | fade | slide | up | none");
          }
          out = {
            name: p.name,
            primaryColor: p.primaryColor,
            dark: p.dark,
            nav: (p.navItems ?? []).map((i) => ({ label: i.label, screen: p.screens.find((sc) => sc.id === i.screen)?.name })),
            drawer: (p.drawerItems ?? []).map((i) => ({ label: i.label, screen: p.screens.find((sc) => sc.id === i.screen)?.name })),
          };
          summary = "⚙ Loyiha sozlandi";
          break;
        }
        default:
          throw new ToolError(`"${name}" asbobi yo'q`);
      }
    }, coalesce);
    return { ok: true, result: JSON.stringify({ ok: true, ...out, ...(warn.length ? { warnings: warn } : {}) }), summary };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, result: JSON.stringify({ ok: false, error: msg }), summary: `✕ ${name}: ${msg}` };
  }
}
