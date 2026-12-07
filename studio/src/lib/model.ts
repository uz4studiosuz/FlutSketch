import { t } from "@/lib/i18n";
// Loyiha modeli. JSON shakli Dart tomonidagi `lib/model/project.dart` bilan bir xil.

export interface WidgetNode {
  id: string;
  type: string;
  name: string;
  props: Record<string, unknown>;
  children: WidgetNode[];
}

export interface VariableDef {
  name: string;
  /** number | text | bool | list */
  type: string;
  initial: string;
}

export interface Block {
  id: string;
  type: string;
  fields: Record<string, unknown>;
  inputs: Record<string, Block>;
  stacks: Record<string, Block[]>;
}

export interface ScreenModel {
  id: string;
  name: string;
  title: string;
  showAppBar: boolean;
  scrollable: boolean;
  bgColor: string;
  /** Suzuvchi tugma (FAB): ikonka (bo'sh — yo'q) va ixtiyoriy yozuv. */
  fabIcon?: string;
  fabLabel?: string;
  /** Fon rasmi (URL yoki data URL): butun ekran, status bar ostigacha. */
  bgImage?: string;
  /** Fon rasmi ustidagi qoraytirish, 0-90 (%). */
  bgDim?: number;
  /** AppBar shaffof, kontent uning ostidan (status bar ostidan) boshlanadi. */
  edgeToEdge?: boolean;
  /** Status bar ikonkalari: auto | light (oq) | dark (qora). */
  statusBar?: "auto" | "light" | "dark";
  /** Designer board frame: size (w, h) and position (x, y) on the infinite canvas. */
  board?: { w?: number; h?: number; x?: number; y?: number; mirrors?: { w: number; h: number }[] };
  /** "component": a reusable widget (its text / number / bool variables are parameters). */
  kind?: "component";
  /** Component variant: the base component's id and this variant's name (Hover, Disabled …). */
  variantOf?: string;
  variantName?: string;
  root: WidgetNode;
  variables: VariableDef[];
  /** `screen:init` yoki `<nodeId>:<event>` */
  events: Record<string, Block[]>;
}

/** Block Maker bilan yaratilgan blok. Yozuvda `%s` — matn, `%n` — son, `%b` — mantiqiy parametr. */
/** A field of a data type. `type`: String, int, double, bool, DateTime, Color, ImagePath, JSON, a data type or an enum name. */
export interface DataTypeField {
  name: string;
  type: string;
  list?: boolean;
  nullable?: boolean;
}

export interface DataTypeDef {
  name: string;
  fields: DataTypeField[];
}

export interface EnumDef {
  name: string;
  values: string[];
}

export interface CustomBlockDef {
  /** `cb_` bilan boshlanadi */
  type: string;
  label: string;
  /** cblock — C-shaped: `%do` (and `%else`) in the code are the blocks placed inside. */
  shape: "statement" | "cblock" | "reporter" | "boolean";
  /** reporter natijasi: text | num | bool | any */
  output: string;
  color: string;
  /** Dart shabloni: `%1`, `%2` ... parametrlar */
  code: string;
  /** Qo'shimcha importlar (faqat dart: va package:flutter/) */
  imports: string;
}

/** Qayta ishlatiladigan komponent: saqlangan widget daraxti (har qo'shilganda nusxasi olinadi). */
export interface ComponentDef {
  id: string;
  name: string;
  node: WidgetNode;
}

export interface ProjectTask {
  id: string;
  title: string;
  status: "todo" | "doing" | "done";
  screen?: string;
}

export interface ThemeOptions {
  /** "ios": Cupertino widgets, iOS navigation bar / tab bar / transitions (default Material). */
  platform?: "material" | "ios";
  secondary?: string;
  tertiary?: string;
  surface?: string;
  error?: string;
  textScale?: number;
  input?: "outlined" | "filled" | "underline";
  pillButtons?: boolean;
  cardElevation?: number;
  centerTitle?: boolean;
  coloredAppBar?: boolean;
  appBarElevation?: number;
  density?: "compact" | "standard" | "comfortable";
}

export interface TextStyleDef {
  fontSize?: number;
  weight?: string;
  color?: string;
  italic?: boolean;
  letterSpacing?: number;
  lineHeight?: number;
}

/** Ready text styles for a new design system. */
export const DEFAULT_TEXT_STYLES: Record<string, TextStyleDef> = {
  h1: { fontSize: 30, weight: "w700", letterSpacing: -0.5 },
  h2: { fontSize: 22, weight: "w700" },
  title: { fontSize: 18, weight: "w600" },
  body: { fontSize: 15, lineHeight: 1.4 },
  caption: { fontSize: 12, color: "#6B7280" },
};

/** Pastki navigatsiya elementi (loyiha darajasida). */
export interface NavItem {
  label: string;
  icon: string;
  /** Ekran id si */
  screen: string;
}

export type FieldType = "text" | "number" | "bool" | "image" | "date" | "color" | "longtext";

/** A CMS collection (Framer-style): typed fields and rows. */
export interface Collection {
  name: string;
  fields: { name: string; type: FieldType }[];
  /** The draft (what the studio preview shows). */
  items: Record<string, unknown>[];
  /** Published version: the APK, the exported code and web export use it. */
  published?: { at: number; items: Record<string, unknown>[]; note?: string };
  /** Earlier published versions (newest first, up to 15). */
  history?: { at: number; items: Record<string, unknown>[]; note?: string }[];
}

/** Items the published app shows (the draft until something is published). */
export const liveItems = (c: Collection) => c.published?.items ?? c.items;

/** A live API source: loaded when the app starts (and by the "refreshSource" block). */
export interface DataSource {
  name: string;
  url: string;
  /** HTTP method (default GET). */
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Request headers (e.g. Authorization, an API key). */
  headers?: { k: string; v: string }[];
  /** Request body for POST / PUT / PATCH (JSON or text). */
  body?: string;
  /** Where the list is in the answer ("hourly", "data.items"); empty — the answer itself. */
  path: string;
  /** Fields seen in the last test (for {item.field} hints). */
  fields?: string[];
  /** Offline: keep the last good answer on the device and show it at once / without internet (default on). */
  cache?: boolean;
  /** Load again every N minutes while the app is open (0 / empty — only on start and refreshSource). */
  refresh?: number;
}

/** A collection as the global list variable the app sees. */
export function collectionVar(c: Collection): VariableDef {
  return { name: c.name, type: "list", initial: JSON.stringify(c.items) };
}

/** A note pinned to a screen or a widget (team review). */
export interface ProjectComment {
  id: string;
  screenId: string;
  nodeId?: string;
  author: string;
  text: string;
  at: number;
  resolved?: boolean;
  replies: { author: string; text: string; at: number }[];
}

/** simple — easy visual mode; pro — full studio + agent; agent — everything through the AI agent; designer — UI only (beta). */
export type ProjectMode = "simple" | "pro" | "agent" | "designer";

export const modeOf = (p: Project | null | undefined): ProjectMode => p?.mode ?? "pro";

export interface Project {
  format: "flutsketch";
  formatVersion: number;
  id: string;
  name: string;
  packageId: string;
  primaryColor: string;
  dark: boolean;
  updatedAt: number;
  screens: ScreenModel[];
  /** Ilova versiyasi (1.2.0) va yig'ish raqami (versionCode). */
  version?: string;
  buildNumber?: number;
  /** Android ruxsatlari: CAMERA, INTERNET ... */
  permissions?: string[];
  /** Ilova ikonkasi: 512×512 PNG data URL */
  icon?: string;
  customBlocks?: CustomBlockDef[];
  /** Pastki navigatsiya (kamida 2 element — ro'yxatdagi ekranlarda ko'rinadi). */
  navItems?: NavItem[];
  /** Yon menyu (Drawer): ro'yxatdagi ekranlarda AppBar dagi ☰ tugmasi bilan ochiladi. */
  drawerItems?: NavItem[];
  drawerTitle?: string;
  /** Global o'zgaruvchilar: barcha ekranlar uchun umumiy (ekranlar orasida ma'lumot uzatish). */
  globals?: VariableDef[];
  /** Ekranlar orasidagi o'tish: material | fade | slide | up | none. */
  transition?: string;
  /** Theme Manager options (see lib/render/fs_app_theme.dart). */
  theme?: ThemeOptions;
  /** Saved block stacks ("Save to collection") — shown under My blocks. */
  blockCollection?: { id: string; state: Record<string, unknown> }[];
  /** Planning board (studio only). */
  tasks?: ProjectTask[];
  /** Hand-edited generated files: path -> content (used instead of the generated file). */
  codeOverrides?: Record<string, string>;
  /** Extra pub.dev packages: name -> version constraint (e.g. "^1.2.0"). */
  packages?: Record<string, string>;
  /** Google Fonts shrifti (bo'sh — standart). */
  fontFamily?: string;
  /** Tugma, karta, maydon burchagi (-1 — standart). */
  radius?: number;
  /** Supabase: Project URL va anon (public) kalit. */
  supabaseUrl?: string;
  supabaseKey?: string;
  /** Komponentlarim: palitradan istalgan ekranga qo'shiladi. */
  components?: ComponentDef[];
  /** CMS: collections of records. In the app each is a global list (items as JSON) with the same name. */
  collections?: Collection[];
  /** Splash screen before the first screen (logo: asset:name, an image URL or an icon name). */
  splash?: { enabled?: boolean; bg?: string; logo?: string; text?: string; textColor?: string; ms?: number };
  /** Google Play release helper: listings per language, contact, privacy policy (studio only). */
  store?: {
    listing?: Record<string, { title: string; short: string; full: string }>;
    email?: string;
    policy?: string;
    policyUrl?: string;
    changelog?: string;
    shots?: boolean;
  };
  /** Live data sources: the app loads `url` on start into the global list `name` (path → json_rows). */
  dataSources?: DataSource[];
  /** Data schema: custom data types (exported as Dart classes in lib/data_types.dart). */
  dataTypes?: DataTypeDef[];
  /** Data schema: enums. */
  enums?: EnumDef[];
  /** Asset manager: uploaded files (images: data URL). Use as "asset:<name>" in image URLs. */
  assets?: { name: string; data: string; size: number }[];
  /** Asset folders the user made (a file "icons/logo.png" lives in "icons"); empty folders are kept here. */
  assetFolders?: string[];
  /** Markdown rules the AI agent follows in this project (like AGENTS.md). */
  agentRules?: string;
  /** Custom "/" commands for the agent: markdown instructions, {arg} = text after the command. */
  agentRecipes?: { cmd: string; title: string; md: string }[];
  /** Review comments (studio only). */
  comments?: ProjectComment[];
  /** Localization: languages, the source language and translations (source text → {lang: text}). */
  l10n?: { langs: string[]; default: string; strings: Record<string, Record<string, string>>; preview?: string };
  /** Text styles: a text widget with textStyle=name takes these values (linked, like Figma). */
  textStyles?: Record<string, TextStyleDef>;
  /** Color styles: a color prop "@name" uses the token's current value. */
  colorTokens?: Record<string, string>;
  /** Dark-mode values of color tokens (Figma "modes"); a missing one keeps the light value. */
  colorTokensDark?: Record<string, string>;
  /** Number variables (spacing, radius …): a number prop "@name" uses the value. */
  numberTokens?: Record<string, number>;
  /** Studio mode (default "pro"). */
  mode?: ProjectMode;
  /** Faqat studiya uchun: Blockly ish maydoni holati (joylashuv, bo'sh bloklar). */
  blockly?: Record<string, unknown>;
}

/** Ekranda ko'rinadigan o'zgaruvchilar: mahalliy + (shu nomli mahalliy bo'lmagan) globallar. */
export function allVars(p: Project | null | undefined, s: ScreenModel): (VariableDef & { global?: boolean })[] {
  const local = new Set(s.variables.map((v) => v.name));
  const globals = [
    ...(p?.globals ?? []),
    ...(p?.collections ?? []).filter((c) => !(p?.globals ?? []).some((g) => g.name === c.name)).map(collectionVar),
    ...(p?.dataSources ?? []).filter((d) => !(p?.globals ?? []).some((g) => g.name === d.name)).map((d) => ({ name: d.name, type: "list" as const, initial: "[]" })),
  ];
  return [...s.variables, ...globals.filter((g) => !local.has(g.name)).map((g) => ({ ...g, global: true }))];
}

/** O'zgaruvchini o'chiradi va unga murojaat qilgan bloklar maydonini tozalaydi. */
export function removeVariable(p: Project, s: ScreenModel, name: string, global: boolean) {
  if (global) p.globals = (p.globals ?? []).filter((x) => x.name !== name);
  else s.variables = s.variables.filter((x) => x.name !== name);
  const screens = global ? p.screens.filter((x) => !x.variables.some((v) => v.name === name)) : [s];
  const visit = (b: Block) => {
    if (b.fields.var === name) delete b.fields.var;
    Object.values(b.inputs).forEach(visit);
    Object.values(b.stacks).forEach((l) => l.forEach(visit));
  };
  for (const sc of screens) {
    for (const st of Object.values(sc.events)) st.forEach(visit);
    // Blockly holatlari stekdan qayta quriladi.
    if (p.blockly) for (const k of Object.keys(p.blockly)) if (k.startsWith(`${sc.id}|`)) delete p.blockly[k];
  }
}

export const SCREEN_INIT = "screen:init";
export const SCREEN_FAB = "screen:fab";

export function newId(): string {
  return Date.now().toString(36) + Math.floor(Math.random() * 0x7fffffff).toString(36);
}

export function* walk(n: WidgetNode): Generator<WidgetNode> {
  yield n;
  for (const c of n.children) yield* walk(c);
}

export function findNode(s: ScreenModel, id: string | null | undefined): WidgetNode | null {
  if (!id) return null;
  for (const n of walk(s.root)) if (n.id === id) return n;
  return null;
}

export function parentOf(s: ScreenModel, id: string): WidgetNode | null {
  for (const n of walk(s.root)) if (n.children.some((c) => c.id === id)) return n;
  return null;
}

export function screenById(p: Project, id: string): ScreenModel | undefined {
  return p.screens.find((s) => s.id === id);
}

/** Responsive editing: phone is the base; tablet (≥600 px) and desktop (≥1024 px) override props. */
export type Breakpoint = "phone" | "tablet" | "desktop";
export const BP_KEY = { tablet: "@tablet", desktop: "@desktop" } as const;
export const BP_MIN = { phone: 0, tablet: 600, desktop: 1024 } as const;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/** The props a widget shows at a breakpoint (base + tablet, + desktop). */
export function propsAt(n: WidgetNode, bp: Breakpoint): Record<string, unknown> {
  const out: Record<string, unknown> = { ...n.props };
  delete out["@tablet"];
  delete out["@desktop"];
  if (bp !== "phone" && isObj(n.props["@tablet"])) Object.assign(out, n.props["@tablet"]);
  if (bp === "desktop" && isObj(n.props["@desktop"])) Object.assign(out, n.props["@desktop"]);
  return out;
}

/** Writes a prop for one breakpoint (undefined removes it; empty overrides are dropped). */
export function setPropAt(n: WidgetNode, key: string, v: unknown, bp: Breakpoint) {
  if (bp === "phone") {
    if (v === undefined) delete n.props[key];
    else n.props[key] = v;
    return;
  }
  const k = BP_KEY[bp];
  const o: Record<string, unknown> = isObj(n.props[k]) ? { ...(n.props[k] as Record<string, unknown>) } : {};
  if (v === undefined) delete o[key];
  else o[key] = v;
  if (Object.keys(o).length) n.props[k] = o;
  else delete n.props[k];
}

export const isOverridden = (n: WidgetNode, key: string, bp: Breakpoint) =>
  bp !== "phone" && isObj(n.props[BP_KEY[bp]]) && key in (n.props[BP_KEY[bp]] as Record<string, unknown>);

/** How many props are changed for a breakpoint. */
export const overrideCount = (n: WidgetNode, bp: Breakpoint) => (bp === "phone" || !isObj(n.props[BP_KEY[bp]]) ? 0 : Object.keys(n.props[BP_KEY[bp]] as object).length);

/** Fills fields an imported / agent-made / older project may lack, so every panel can read them. */
export function normalizeProject(p: Project): Project {
  p.name ??= "App";
  p.packageId ??= "com.example.app";
  p.primaryColor ??= "#3F51B5";
  p.screens ??= [];
  const fix = (n: WidgetNode) => {
    n.props ??= {};
    n.children ??= [];
    n.children.forEach(fix);
  };
  for (const s of p.screens) {
    s.name ??= "screen";
    s.title ??= s.name;
    s.bgColor ??= "";
    s.variables ??= [];
    s.events ??= {};
    if (s.root) fix(s.root);
  }
  return p;
}

export function createScreen(name: string, title: string): ScreenModel {
  return {
    id: newId(),
    name,
    title,
    showAppBar: true,
    scrollable: true,
    bgColor: "",
    root: {
      id: newId(),
      type: "column",
      name: "root",
      props: { padding: 16, spacing: 12, crossAxis: "stretch" },
      children: [],
    },
    variables: [],
    events: {},
  };
}

export function createProject(name: string, packageId: string, mode: ProjectMode = "pro"): Project {
  return {
    ...(mode === "pro" ? {} : { mode }),
    format: "flutsketch",
    formatVersion: 1,
    id: newId(),
    name,
    packageId,
    primaryColor: "#3F51B5",
    dark: false,
    updatedAt: Date.now(),
    screens: [createScreen("main", name)],
    version: "1.0.0",
    buildNumber: 1,
    permissions: ["INTERNET"],
    icon: "",
    customBlocks: [],
  };
}

const RESERVED = new Set(
  (
    "abstract as assert async await break case catch class const continue covariant default deferred do " +
    "dynamic else enum export extends extension external factory false final finally for function get hide " +
    "if implements import in interface is late library mixin new null on operator part required rethrow " +
    "return sealed set show static super switch sync this throw true try typedef var void when while with " +
    "yield base context widget mounted build setState initState dispose root num int double bool String " +
    "List Map print main key"
  ).split(" "),
);

/** Kodda identifikator sifatida yaroqlimi. Xato matni yoki null. */
export function validateIdentifier(s: string): string | null {
  if (!s) return t("Name can't be empty");
  if (!/^[a-zA-Z][a-zA-Z0-9_]*$/.test(s)) return t("Only Latin letters, digits and _ (must start with a letter)");
  if (s.startsWith("fs")) return t("Names starting with \"fs\" are reserved");
  if (RESERVED.has(s)) return t("\"{name}\" is a reserved word", { name: s });
  return null;
}

export function isValidPackageId(s: string): boolean {
  return /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(s);
}

export function dartPackage(p: Project): string {
  const last = (p.packageId.split(".").pop() ?? "app").toLowerCase().replace(/[^a-z0-9_]/g, "_");
  return !last || /^[0-9]/.test(last) ? `app_${last}` : last;
}

export function* walkBlocks(b: Block): Generator<Block> {
  yield b;
  for (const i of Object.values(b.inputs)) yield* walkBlocks(i);
  for (const s of Object.values(b.stacks)) for (const x of s) yield* walkBlocks(x);
}

export function clone<T>(v: T): T {
  return structuredClone(v);
}
