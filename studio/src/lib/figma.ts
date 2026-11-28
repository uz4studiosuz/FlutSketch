// Figma → FlutterSketch: each top-level frame becomes a screen with a Free canvas
// whose children are positioned exactly like in Figma (Stack + Positioned).
import { createScreen, newId, type Project, type ScreenModel, type WidgetNode } from "./model";
import { uniqueName } from "./tree";

/* eslint-disable @typescript-eslint/no-explicit-any -- Figma REST JSON */
type FNode = any;

export function fileKeyOf(url: string): string | null {
  const m = url.match(/figma\.com\/(?:file|design|proto)\/([A-Za-z0-9]{10,64})/);
  return m ? m[1] : /^[A-Za-z0-9]{10,64}$/.test(url.trim()) ? url.trim() : null;
}

async function figma(path: string, token: string, extra = "") {
  const r = await fetch(`/api/figma?path=${encodeURIComponent(path)}${extra}`, { headers: { "x-figma-token": token } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.err || j.error || j.message || `Figma ${r.status}`);
  return j;
}

export interface FrameInfo {
  id: string;
  name: string;
  page: string;
  w: number;
  h: number;
}

export async function listFrames(key: string, token: string): Promise<{ name: string; frames: FrameInfo[] }> {
  const j = await figma(`files/${key}`, token, "&depth=2");
  const frames: FrameInfo[] = [];
  for (const page of j.document?.children ?? [])
    for (const f of page.children ?? [])
      if (["FRAME", "COMPONENT", "SECTION"].includes(f.type) && f.absoluteBoundingBox)
        frames.push({ id: f.id, name: f.name, page: page.name, w: Math.round(f.absoluteBoundingBox.width), h: Math.round(f.absoluteBoundingBox.height) });
  return { name: j.name ?? "Figma", frames };
}

const hex = (c: { r: number; g: number; b: number; a?: number } | undefined, opacity = 1) => {
  if (!c) return "";
  const to = (x: number) => Math.round(x * 255).toString(16).padStart(2, "0").toUpperCase();
  const a = (c.a ?? 1) * opacity;
  return a < 0.99 ? `#${to(a)}${to(c.r)}${to(c.g)}${to(c.b)}` : `#${to(c.r)}${to(c.g)}${to(c.b)}`;
};

const solid = (n: FNode) => (n.fills ?? []).find((f: FNode) => f.visible !== false && f.type === "SOLID");
const gradient = (n: FNode) => (n.fills ?? []).find((f: FNode) => f.visible !== false && f.type === "GRADIENT_LINEAR");
const imageFill = (n: FNode) => (n.fills ?? []).some((f: FNode) => f.visible !== false && f.type === "IMAGE");

const WEIGHTS = [300, 400, 500, 600, 700, 900];
const weightOf = (w = 400) => `w${WEIGHTS.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a))}`;

/** Imports frames as new screens. Returns created screen ids. */
export async function importFrames(project: Project, key: string, token: string, frames: FrameInfo[], onStep?: (msg: string) => void): Promise<ScreenModel[]> {
  onStep?.("Downloading frames…");
  const j = await figma(`files/${key}/nodes`, token, `&ids=${encodeURIComponent(frames.map((f) => f.id).join(","))}`);
  const screens: ScreenModel[] = [];
  const rasterize: { node: WidgetNode; id: string }[] = [];

  for (const f of frames) {
    const root: FNode = j.nodes?.[f.id]?.document;
    if (!root) continue;
    const name = (f.name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "screen").replace(/^(\d)/, "s$1");
    const taken = new Set(project.screens.map((s) => s.name).concat(screens.map((s) => s.name)));
    let sname = name;
    for (let i = 2; taken.has(sname); i++) sname = `${name}${i}`;
    const s = createScreen(sname, f.name);
    s.showAppBar = false;
    const box0 = root.absoluteBoundingBox;
    const canvas: WidgetNode = {
      id: newId(),
      type: "canvas",
      name: uniqueName(s, "canvas"),
      props: { width: Math.round(box0.width), height: Math.round(box0.height), radius: 0, clip: true, color: hex(solid(root)?.color, solid(root)?.opacity) },
      children: [],
    };
    let count = 0;
    const walk = (n: FNode) => {
      if (n.visible === false || count > 400) return;
      const b = n.absoluteBoundingBox;
      if (!b) return;
      const pos = { stX: Math.round(b.x - box0.x), stY: Math.round(b.y - box0.y) };
      const w = Math.max(1, Math.round(b.width)), h = Math.max(1, Math.round(b.height));
      const opacity = n.opacity !== undefined && n.opacity < 1 ? { stOpacity: Math.round(n.opacity * 100) } : {};
      if (n.type === "TEXT") {
        const st = n.style ?? {};
        const fill = solid(n);
        canvas.children.push({
          id: newId(),
          type: "text",
          name: uniqueName(s, "text"),
          props: {
            text: n.characters ?? "",
            fontSize: Math.round(st.fontSize ?? 14),
            weight: weightOf(st.fontWeight),
            color: hex(fill?.color, fill?.opacity),
            align: st.textAlignHorizontal === "CENTER" ? "center" : st.textAlignHorizontal === "RIGHT" ? "end" : "start",
            stWMode: "fixed",
            stW: w + 2,
            ...pos,
            ...opacity,
          },
          children: [],
        });
        count++;
        return;
      }
      const isShape = ["RECTANGLE", "ELLIPSE", "LINE"].includes(n.type);
      const isContainer = ["FRAME", "GROUP", "COMPONENT", "INSTANCE", "SECTION", "COMPONENT_SET"].includes(n.type);
      if (imageFill(n) || ["VECTOR", "BOOLEAN_OPERATION", "STAR", "POLYGON", "REGULAR_POLYGON"].includes(n.type)) {
        const node: WidgetNode = { id: newId(), type: "image", name: uniqueName(s, "image"), props: { url: "", width: w, height: h, fit: "contain", radius: Math.round(n.cornerRadius ?? 0), ...pos, ...opacity }, children: [] };
        canvas.children.push(node);
        rasterize.push({ node, id: n.id });
        count++;
        return;
      }
      if (isShape || (isContainer && n.id !== root.id && (solid(n) || gradient(n) || n.strokes?.length))) {
        const fill = solid(n), grad = gradient(n);
        const r = n.type === "ELLIPSE" ? Math.round(Math.min(w, h) / 2) : Math.round(n.cornerRadius ?? 0);
        const radii = n.rectangleCornerRadii as number[] | undefined;
        const stroke = (n.strokes ?? []).find((x: FNode) => x.visible !== false && x.type === "SOLID");
        canvas.children.push({
          id: newId(),
          type: "container",
          name: uniqueName(s, n.type === "ELLIPSE" ? "ellipse" : "box"),
          props: {
            width: w,
            height: Math.max(n.type === "LINE" ? Math.max(1, n.strokeWeight ?? 1) : h, 1),
            color: "",
            padding: 0,
            radius: 0,
            stBg: grad ? hex(grad.gradientStops?.[0]?.color) : n.type === "LINE" ? hex(stroke?.color) : hex(fill?.color, fill?.opacity),
            ...(grad ? { stBg2: hex(grad.gradientStops?.at(-1)?.color), stGrad: "vertical" } : {}),
            stRadTL: radii?.[0] ?? r,
            stRadTR: radii?.[1] ?? r,
            stRadBR: radii?.[2] ?? r,
            stRadBL: radii?.[3] ?? r,
            ...(stroke && n.type !== "LINE" ? { stBorderW: Math.round(n.strokeWeight ?? 1), stBorderC: hex(stroke.color) } : {}),
            ...((n.effects ?? []).some((e: FNode) => e.type === "DROP_SHADOW" && e.visible !== false) ? { stShadow: "md" } : {}),
            ...(n.type === "ELLIPSE" ? { shapeKind: "ellipse" } : {}),
            ...pos,
            ...opacity,
          },
          children: [],
        });
        count++;
      }
      for (const c of n.children ?? []) walk(c);
    };
    for (const c of root.children ?? []) walk(c);
    s.root.children.push(canvas);
    s.root.props.padding = 0;
    screens.push(s);
  }

  // Vector art and image fills → PNG renders (Figma URLs are valid for ~30 days).
  for (let i = 0; i < rasterize.length; i += 80) {
    onStep?.(`Rendering images ${i + 1}–${Math.min(rasterize.length, i + 80)} of ${rasterize.length}…`);
    const chunk = rasterize.slice(i, i + 80);
    const r = await figma(`images/${key}`, token, `&ids=${encodeURIComponent(chunk.map((x) => x.id).join(","))}`).catch(() => ({ images: {} }));
    for (const x of chunk) x.node.props.url = r.images?.[x.id] ?? "";
  }
  return screens;
}
