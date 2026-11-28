"use client";

import { useEffect, useRef, useState } from "react";

import { t } from "@/lib/i18n";
import { glyphOf } from "@/lib/icons";
import { imageToDataUrl } from "@/lib/image";
import { findNode, newId, type WidgetNode } from "@/lib/model";
import { pickFile } from "@/lib/storage";
import { useEditor, useScreen } from "@/lib/store";
import { uniqueName } from "@/lib/tree";

import { IconField } from "../IconPicker";
import { Button, Icon, IconButton } from "../ui";

/* ------------------------------------------------------------------ model helpers */

const n = (v: unknown, d = 0): number => {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(x) ? x : d;
};

type Kind = "rect" | "ellipse" | "text" | "icon" | "image" | "line";

/** Element box in canvas coordinates. */
function boxOf(c: WidgetNode): { x: number; y: number; w: number; h: number } {
  const p = c.props;
  const x = n(p.stX), y = n(p.stY);
  switch (c.type) {
    case "container":
      return { x, y, w: n(p.width, 100), h: n(p.height, 100) };
    case "image":
      return { x, y, w: n(p.width, 160), h: n(p.height, 120) };
    case "icon":
      return { x, y, w: n(p.size, 32), h: n(p.size, 32) };
    case "text":
      return { x, y, w: p.stWMode === "fixed" ? n(p.stW, 160) : textWidth(c), h: n(p.fontSize, 16) * 1.35 * Math.max(1, String(p.text ?? "").split("\n").length) };
    default:
      return { x, y, w: p.stWMode === "fixed" ? n(p.stW, 120) : 120, h: p.stHMode === "fixed" ? n(p.stH, 40) : 40 };
  }
}

function textWidth(c: WidgetNode) {
  const lines = String(c.props.text ?? "").split("\n");
  return Math.max(...lines.map((l) => l.length)) * n(c.props.fontSize, 16) * 0.56 + 2;
}

/** Writes a new box back to the node's props. */
function setBox(c: WidgetNode, b: { x: number; y: number; w: number; h: number }) {
  const p = c.props;
  p.stX = Math.round(b.x);
  p.stY = Math.round(b.y);
  const w = Math.max(4, Math.round(b.w)), h = Math.max(2, Math.round(b.h));
  if (c.type === "container" || c.type === "image") {
    p.width = w;
    p.height = h;
    if (p.shapeKind === "ellipse") for (const k of ["stRadTL", "stRadTR", "stRadBR", "stRadBL"]) p[k] = Math.round(Math.min(w, h) / 2);
  } else if (c.type === "icon") p.size = Math.max(w, h);
  else if (c.type === "text") {
    p.stWMode = "fixed";
    p.stW = w;
  } else {
    p.stWMode = "fixed";
    p.stW = w;
    p.stHMode = "fixed";
    p.stH = h;
  }
}

function makeElement(kind: Kind, s: Parameters<typeof uniqueName>[0], at: { x: number; y: number }): WidgetNode {
  const base = { id: newId(), children: [] as WidgetNode[] };
  const pos = { stX: Math.round(at.x), stY: Math.round(at.y) };
  switch (kind) {
    case "rect":
    case "ellipse":
    case "line": {
      const w = kind === "line" ? 160 : 120, h = kind === "line" ? 3 : kind === "ellipse" ? 120 : 80;
      const r = kind === "ellipse" ? 60 : kind === "line" ? 2 : 16;
      return {
        ...base,
        type: "container",
        name: uniqueName(s, kind === "line" ? "line" : "shape"),
        props: { width: w, height: h, color: "", padding: 0, radius: 0, stBg: kind === "line" ? "#94A3B8" : "#6250F7", stRadTL: r, stRadTR: r, stRadBR: r, stRadBL: r, ...(kind === "ellipse" ? { shapeKind: "ellipse" } : {}), ...pos },
      };
    }
    case "text":
      return { ...base, type: "text", name: uniqueName(s, "label"), props: { text: t("Text"), fontSize: 20, weight: "w600", color: "#111827", ...pos } };
    case "icon":
      return { ...base, type: "icon", name: uniqueName(s, "icon"), props: { icon: "star_rounded", size: 40, color: "#F59E0B", ...pos } };
    case "image":
      return { ...base, type: "image", name: uniqueName(s, "image"), props: { url: "https://picsum.photos/seed/fluttersketch/400/300", width: 160, height: 120, radius: 12, fit: "cover", ...pos } };
  }
}

/** Duplicates element `id` of canvas `canvasId` (offset 12px); returns the copy's id. */
function duplicateIn(mutate: ReturnType<typeof useEditor.getState>["mutate"], canvasId: string, id: string): string {
  let out = id;
  mutate((_, s) => {
    const cv = findNode(s, canvasId);
    const i = cv ? cv.children.findIndex((x) => x.id === id) : -1;
    if (!cv || i < 0) return;
    const copy: WidgetNode = structuredClone(cv.children[i]);
    copy.id = newId();
    copy.name = uniqueName(s, copy.name.replace(/\d+$/, ""));
    copy.props.stX = n(copy.props.stX) + 12;
    copy.props.stY = n(copy.props.stY) + 12;
    cv.children.splice(i + 1, 0, copy);
    out = copy.id;
  });
  return out;
}

/* ------------------------------------------------------------------ rendering */

function cssOf(c: WidgetNode): React.CSSProperties {
  const p = c.props;
  const bg1 = (p.stBg as string) || (c.type === "container" ? (p.color as string) : "") || "";
  const bg = p.stBg2 && p.stBg
    ? `linear-gradient(${p.stGrad === "horizontal" ? "90deg" : p.stGrad === "diagonal" ? "135deg" : "180deg"}, ${p.stBg}, ${p.stBg2})`
    : bg1 || undefined;
  const r = (k: string) => n(p[k], c.type === "container" ? n(p.radius) : 0);
  const shadow = { sm: "0 1px 4px rgb(0 0 0/.12)", md: "0 4px 12px rgb(0 0 0/.16)", lg: "0 10px 24px rgb(0 0 0/.22)" }[String(p.stShadow)] as string | undefined;
  return {
    background: bg,
    borderRadius: `${r("stRadTL")}px ${r("stRadTR")}px ${r("stRadBR")}px ${r("stRadBL")}px`,
    border: n(p.stBorderW) > 0 ? `${n(p.stBorderW)}px solid ${(p.stBorderC as string) || "#BDBDBD"}` : undefined,
    boxShadow: shadow,
    opacity: p.stOpacity !== undefined ? n(p.stOpacity, 100) / 100 : undefined,
  };
}

function Element({ c }: { c: WidgetNode }) {
  const p = c.props;
  const b = boxOf(c);
  if (c.type === "text")
    return (
      <div
        style={{
          width: p.stWMode === "fixed" ? b.w : "max-content",
          fontSize: n(p.fontSize, 16),
          color: (p.color as string) || "#111827",
          fontWeight: Number(String(p.weight ?? "w400").slice(1)),
          fontStyle: p.italic ? "italic" : undefined,
          textAlign: (p.align as "start") ?? "start",
          lineHeight: 1.3,
          whiteSpace: "pre-wrap",
          ...cssOf(c),
        }}
      >
        {String(p.text ?? "")}
      </div>
    );
  if (c.type === "icon") {
    const g = glyphOf(String(p.icon ?? "star"));
    return (
      <span className="icon" style={{ fontSize: n(p.size, 32), color: (p.color as string) || "#111827", fontVariationSettings: `"FILL" ${g.fill ? 1 : 0}` }}>
        {g.glyph}
      </span>
    );
  }
  if (c.type === "image")
    // eslint-disable-next-line @next/next/no-img-element -- user content preview
    return <img src={String(p.url ?? "")} alt="" draggable={false} style={{ width: b.w, height: b.h, objectFit: (p.fit as "cover") ?? "cover", borderRadius: n(p.radius) }} />;
  if (c.type === "container") return <div style={{ width: b.w, height: b.h, ...cssOf(c) }} />;
  return (
    <div className="grid place-items-center rounded-md border border-dashed border-slate-400 bg-slate-100 text-[11px] text-slate-500" style={{ width: b.w, height: b.h }}>
      {c.type}
    </div>
  );
}

/* ------------------------------------------------------------------ editor */

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
type Handle = (typeof HANDLES)[number];

/**
 * Widget Studio — a Figma-like editor for a "Free canvas" widget. Shapes, text,
 * icons and images are placed freely (drag, resize, snap, layers); the result is
 * real Flutter (Stack + Positioned) and can be saved as a reusable component.
 */
export default function WidgetStudio({ nodeId, onClose }: { nodeId: string; onClose: () => void }) {
  const screen = useScreen();
  const mutate = useEditor((s) => s.mutate);
  const canvas = findNode(screen, nodeId);
  const [sel, setSel] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1.5);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const [saved, setSaved] = useState(false);
  const stage = useRef<HTMLDivElement>(null);

  const edit = (fn: (cv: WidgetNode) => void, coalesce?: string) =>
    mutate((_, s) => {
      const cv = findNode(s, nodeId);
      if (cv) fn(cv);
    }, coalesce);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "Escape") return sel ? setSel(null) : onClose();
      if (!sel) return;
      const step = e.shiftKey ? 10 : 1;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (d) {
        e.preventDefault();
        edit((cv) => {
          const c = cv.children.find((x) => x.id === sel);
          if (c) setBox(c, { ...boxOf(c), x: boxOf(c).x + d[0], y: boxOf(c).y + d[1] });
        }, `ws.nudge.${sel}`);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        edit((cv) => void (cv.children = cv.children.filter((x) => x.id !== sel)));
        setSel(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        setSel(duplicateIn(mutate, nodeId, sel));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!canvas) return null;
  const W = n(canvas.props.width, 320), H = n(canvas.props.height, 200);
  const selected = canvas.children.find((c) => c.id === sel) ?? null;

  const add = (kind: Kind) => {
    const at = { x: W / 2 - 50, y: H / 2 - 30 };
    let id = "";
    mutate((_, s) => {
      const cv = findNode(s, nodeId)!;
      const el = makeElement(kind, s, at);
      id = el.id;
      cv.children.push(el);
    });
    setSel(id);
  };

  const duplicate = () => {
    if (sel) setSel(duplicateIn(mutate, nodeId, sel));
  };

  /** Snap a moving box to canvas edges/centre and other elements (4px). */
  const snap = (b: { x: number; y: number; w: number; h: number }, skip: string) => {
    const xs = [0, W / 2, W], ys = [0, H / 2, H];
    for (const c of canvas.children) {
      if (c.id === skip) continue;
      const o = boxOf(c);
      xs.push(o.x, o.x + o.w / 2, o.x + o.w);
      ys.push(o.y, o.y + o.h / 2, o.y + o.h);
    }
    const v: number[] = [], h: number[] = [];
    let { x, y } = b;
    for (const [off, arr, axis] of [
      [[0, b.w / 2, b.w], xs, "x"],
      [[0, b.h / 2, b.h], ys, "y"],
    ] as const) {
      let best: [number, number] | null = null;
      for (const o of off) for (const target of arr) {
        const pos = (axis === "x" ? x : y) + o;
        const dist = Math.abs(pos - target);
        if (dist < 4 / zoom && (!best || dist < Math.abs(best[0]))) best = [target - pos, target];
      }
      if (best) {
        if (axis === "x") {
          x += best[0];
          v.push(best[1]);
        } else {
          y += best[0];
          h.push(best[1]);
        }
      }
    }
    return { b: { ...b, x, y }, v, h };
  };

  const startDrag = (e: React.PointerEvent, c: WidgetNode, handle?: Handle) => {
    e.stopPropagation();
    e.preventDefault();
    setSel(c.id);
    const start = boxOf(c);
    const sx = e.clientX, sy = e.clientY;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / zoom, dy = (ev.clientY - sy) / zoom;
      let b = { ...start };
      if (!handle) {
        b.x += dx;
        b.y += dy;
        const r = snap(b, c.id);
        b = r.b;
        setGuides({ v: r.v, h: r.h });
      } else {
        if (handle.includes("e")) b.w = start.w + dx;
        if (handle.includes("s")) b.h = start.h + dy;
        if (handle.includes("w")) {
          b.x = start.x + dx;
          b.w = start.w - dx;
        }
        if (handle.includes("n")) {
          b.y = start.y + dy;
          b.h = start.h - dy;
        }
        if (ev.shiftKey || c.props.shapeKind === "ellipse" || c.type === "icon") {
          const s = Math.max(b.w, b.h);
          b.w = s;
          b.h = s;
        }
      }
      edit((cv) => {
        const el = cv.children.find((x) => x.id === c.id);
        if (el) setBox(el, b);
      }, `ws.drag.${c.id}`);
    };
    const up = () => {
      setGuides({ v: [], h: [] });
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const setProp = (k: string, v: unknown) =>
    edit((cv) => {
      const el = cv.children.find((x) => x.id === sel);
      if (!el) return;
      if (v === "" || v === null || v === undefined) delete el.props[k];
      else el.props[k] = v;
    }, `ws.${sel}.${k}`);

  const reorder = (d: -1 | 1) =>
    edit((cv) => {
      const i = cv.children.findIndex((x) => x.id === sel);
      const j = i + d;
      if (i < 0 || j < 0 || j >= cv.children.length) return;
      [cv.children[i], cv.children[j]] = [cv.children[j], cv.children[i]];
    });

  const saveComponent = () => {
    mutate((p, s) => {
      const cv = findNode(s, nodeId);
      if (cv) (p.components ??= []).push({ id: newId(), name: cv.name, node: structuredClone(cv) });
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const TOOLS: [Kind, string, string][] = [
    ["rect", "rectangle", t("Rectangle")],
    ["ellipse", "circle", t("Ellipse")],
    ["line", "horizontal_rule", t("Line")],
    ["text", "title", t("Text")],
    ["icon", "star", t("Icon")],
    ["image", "image", t("Image")],
  ];

  return (
    <div className="fixed inset-0 z-[75] flex flex-col bg-bg">
      {/* Toolbar */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
        <Icon name="draw" size={20} className="text-accent" />
        <span className="text-[14px] font-semibold">{t("Widget Studio")}</span>
        <span className="font-mono text-[12px] text-muted">{canvas.name}</span>
        <div className="mx-3 h-6 w-px bg-line" />
        {TOOLS.map(([k, icon, label]) => (
          <button key={k} onClick={() => add(k)} title={label} className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-muted hover:bg-panel-3 hover:text-text">
            <Icon name={icon} size={18} />
            <span className="hidden xl:inline">{label}</span>
          </button>
        ))}
        <div className="flex-1" />
        <IconButton icon="remove" title={t("Zoom out")} onClick={() => setZoom(Math.max(0.25, zoom - 0.25))} size={30} />
        <span className="w-12 text-center font-mono text-[12px] text-muted">{Math.round(zoom * 100)}%</span>
        <IconButton icon="add" title={t("Zoom in")} onClick={() => setZoom(Math.min(4, zoom + 0.25))} size={30} />
        <div className="mx-1 h-6 w-px bg-line" />
        <Button icon={saved ? "check" : "bookmark_add"} onClick={saveComponent}>
          {saved ? t("Saved") : t("Save as component")}
        </Button>
        <Button variant="primary" onClick={onClose}>
          {t("Done")}
        </Button>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Layers */}
        <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-panel">
          <div className="px-3 pb-1.5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Layers")}</div>
          <div className="min-h-0 flex-1 overflow-auto px-1.5">
            {[...canvas.children].reverse().map((c) => (
              <button
                key={c.id}
                onClick={() => setSel(c.id)}
                className={`flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[12.5px] ${c.id === sel ? "bg-accent-soft text-accent-ink" : "hover:bg-panel-3"}`}
              >
                <Icon name={c.type === "text" ? "title" : c.type === "icon" ? "star" : c.type === "image" ? "image" : c.props.shapeKind === "ellipse" ? "circle" : "rectangle"} size={15} />
                <span className="truncate">{c.name}</span>
              </button>
            ))}
            {canvas.children.length === 0 && <p className="px-2 py-3 text-[12px] text-muted">{t("Add a shape, text, icon or image from the toolbar.")}</p>}
          </div>
          <div className="border-t border-line p-3 text-[11.5px] leading-relaxed text-muted">
            {t("Drag to move · handles to resize · Shift keeps proportions · arrows nudge · Ctrl+D duplicates")}
          </div>
        </aside>

        {/* Stage */}
        <div className="dots relative min-w-0 flex-1 overflow-auto" onPointerDown={() => setSel(null)}>
          <div className="grid min-h-full min-w-full place-items-center p-16" style={{ width: W * zoom + 128, height: H * zoom + 128 }}>
            <div ref={stage} className="relative shadow-pop" style={{ width: W * zoom, height: H * zoom }}>
              <div
                className="absolute left-0 top-0 origin-top-left"
                style={{
                  width: W,
                  height: H,
                  transform: `scale(${zoom})`,
                  background: (canvas.props.color as string) || "repeating-conic-gradient(#e9e9ee 0% 25%, #fff 0% 50%) 0 0 / 16px 16px",
                  borderRadius: n(canvas.props.radius),
                  overflow: canvas.props.clip === false ? "visible" : "hidden",
                }}
              >
                {canvas.children.map((c) => {
                  const b = boxOf(c);
                  return (
                    <div
                      key={c.id}
                      onPointerDown={(e) => startDrag(e, c)}
                      className="absolute cursor-move"
                      style={{ left: b.x, top: b.y, transform: n(c.props.stRot) ? `rotate(${n(c.props.stRot)}deg)` : undefined, transformOrigin: "top left" }}
                    >
                      <Element c={c} />
                    </div>
                  );
                })}
              </div>
              {/* Selection + guides (unscaled overlay) */}
              {selected && (() => {
                const b = boxOf(selected);
                return (
                  <div className="pointer-events-none absolute border-2 border-accent" style={{ left: b.x * zoom - 1, top: b.y * zoom - 1, width: b.w * zoom + 2, height: b.h * zoom + 2 }}>
                    {HANDLES.map((h) => (
                      <span
                        key={h}
                        onPointerDown={(e) => startDrag(e, selected, h)}
                        className="pointer-events-auto absolute h-2.5 w-2.5 rounded-sm border-2 border-accent bg-white"
                        style={{
                          left: h.includes("w") ? -6 : h.includes("e") ? "calc(100% - 4px)" : "calc(50% - 5px)",
                          top: h.includes("n") ? -6 : h.includes("s") ? "calc(100% - 4px)" : "calc(50% - 5px)",
                          cursor: `${h}-resize`,
                        }}
                      />
                    ))}
                    <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] text-white">
                      {Math.round(b.w)} × {Math.round(b.h)}
                    </span>
                  </div>
                );
              })()}
              {guides.v.map((x, i) => (
                <div key={`v${i}`} className="pointer-events-none absolute inset-y-0 w-px bg-pink-500" style={{ left: x * zoom }} />
              ))}
              {guides.h.map((y, i) => (
                <div key={`h${i}`} className="pointer-events-none absolute inset-x-0 h-px bg-pink-500" style={{ top: y * zoom }} />
              ))}
            </div>
          </div>
        </div>

        {/* Properties */}
        <aside className="w-72 shrink-0 space-y-4 overflow-auto border-l border-line bg-panel p-4 text-[12.5px]">
          {!selected ? (
            <>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Canvas")}</div>
              <div className="grid grid-cols-2 gap-2">
                <Num label="W" value={W} onChange={(v) => edit((cv) => void (cv.props.width = v), "ws.cw")} />
                <Num label="H" value={H} onChange={(v) => edit((cv) => void (cv.props.height = v), "ws.ch")} />
                <Num label={t("Radius")} value={n(canvas.props.radius)} onChange={(v) => edit((cv) => void (cv.props.radius = v), "ws.cr")} />
              </div>
              <Color label={t("Background")} value={String(canvas.props.color ?? "")} onChange={(v) => edit((cv) => void (cv.props.color = v), "ws.cbg")} />
            </>
          ) : (
            <>
              <div className="flex items-center gap-1">
                <span className="flex-1 truncate text-[13px] font-semibold">{selected.name}</span>
                <IconButton icon="flip_to_front" title={t("Bring forward")} onClick={() => reorder(1)} size={28} />
                <IconButton icon="flip_to_back" title={t("Send backward")} onClick={() => reorder(-1)} size={28} />
                <IconButton icon="content_copy" title={t("Duplicate")} onClick={duplicate} size={28} />
                <IconButton
                  icon="delete"
                  title={t("Delete")}
                  onClick={() => {
                    edit((cv) => void (cv.children = cv.children.filter((x) => x.id !== sel)));
                    setSel(null);
                  }}
                  size={28}
                />
              </div>
              {(() => {
                const b = boxOf(selected);
                const set = (k: "x" | "y" | "w" | "h", v: number) =>
                  edit((cv) => {
                    const el = cv.children.find((x) => x.id === sel);
                    if (el) setBox(el, { ...boxOf(el), [k]: v });
                  }, `ws.${sel}.${k}`);
                return (
                  <div className="grid grid-cols-2 gap-2">
                    <Num label="X" value={Math.round(b.x)} onChange={(v) => set("x", v)} />
                    <Num label="Y" value={Math.round(b.y)} onChange={(v) => set("y", v)} />
                    <Num label="W" value={Math.round(b.w)} onChange={(v) => set("w", v)} />
                    <Num label="H" value={Math.round(b.h)} onChange={(v) => set("h", v)} />
                    <Num label="°" value={n(selected.props.stRot)} onChange={(v) => setProp("stRot", v || null)} />
                    <Num label={t("Opacity")} value={n(selected.props.stOpacity, 100)} onChange={(v) => setProp("stOpacity", v >= 100 ? null : Math.max(0, v))} />
                  </div>
                );
              })()}

              {selected.type === "container" && (
                <>
                  <Color label={t("Fill")} value={String(selected.props.stBg ?? "")} onChange={(v) => setProp("stBg", v)} />
                  <Color label={t("Gradient — second color")} value={String(selected.props.stBg2 ?? "")} onChange={(v) => setProp("stBg2", v)} />
                  {selected.props.stBg2 ? (
                    <select className="field" value={String(selected.props.stGrad ?? "vertical")} onChange={(e) => setProp("stGrad", e.target.value)}>
                      <option value="vertical">{t("Top to bottom")}</option>
                      <option value="horizontal">{t("Left to right")}</option>
                      <option value="diagonal">{t("Diagonal")}</option>
                    </select>
                  ) : null}
                  {selected.props.shapeKind !== "ellipse" && (
                    <Num
                      label={t("Radius")}
                      value={n(selected.props.stRadTL)}
                      onChange={(v) => edit((cv) => {
                        const el = cv.children.find((x) => x.id === sel);
                        if (el) for (const k of ["stRadTL", "stRadTR", "stRadBR", "stRadBL"]) el.props[k] = v;
                      }, `ws.${sel}.rad`)}
                    />
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Num label={t("Border")} value={n(selected.props.stBorderW)} onChange={(v) => setProp("stBorderW", v || null)} />
                    <Color label="" value={String(selected.props.stBorderC ?? "")} onChange={(v) => setProp("stBorderC", v)} />
                  </div>
                </>
              )}
              {selected.type === "text" && (
                <>
                  <textarea className="field min-h-[70px]" value={String(selected.props.text ?? "")} onChange={(e) => setProp("text", e.target.value)} />
                  <div className="grid grid-cols-2 gap-2">
                    <Num label={t("Size")} value={n(selected.props.fontSize, 16)} onChange={(v) => setProp("fontSize", Math.max(6, v))} />
                    <select className="field" value={String(selected.props.weight ?? "w400")} onChange={(e) => setProp("weight", e.target.value)}>
                      {["w300", "w400", "w500", "w600", "w700", "w900"].map((w) => (
                        <option key={w} value={w}>
                          {w.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Color label={t("Color")} value={String(selected.props.color ?? "")} onChange={(v) => setProp("color", v)} />
                </>
              )}
              {selected.type === "icon" && (
                <>
                  <IconField value={String(selected.props.icon ?? "")} onChange={(v) => setProp("icon", v)} />
                  <Color label={t("Color")} value={String(selected.props.color ?? "")} onChange={(v) => setProp("color", v)} />
                </>
              )}
              {selected.type === "image" && (
                <>
                  <input className="field" value={String(selected.props.url ?? "")} onChange={(e) => setProp("url", e.target.value)} placeholder="https://…" />
                  <Button
                    icon="upload"
                    onClick={async () => {
                      const f = await pickFile("image/*");
                      if (f) setProp("url", await imageToDataUrl(f, 800));
                    }}
                  >
                    {t("Upload image")}
                  </Button>
                  <Num label={t("Radius")} value={n(selected.props.radius)} onChange={(v) => setProp("radius", v)} />
                </>
              )}
              {(selected.type === "container" || selected.type === "image") && (
                <select className="field" value={String(selected.props.stShadow ?? "")} onChange={(e) => setProp("stShadow", e.target.value)}>
                  <option value="">{t("Shadow")}: —</option>
                  <option value="sm">{t("Shadow")}: S</option>
                  <option value="md">{t("Shadow")}: M</option>
                  <option value="lg">{t("Shadow")}: L</option>
                </select>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-1.5 rounded-[10px] border border-line-strong bg-panel px-2">
      <span className="shrink-0 text-[11px] font-semibold text-muted">{label}</span>
      <input
        className="h-8 w-full min-w-0 bg-transparent text-right font-mono text-[12px] outline-none"
        inputMode="decimal"
        value={value}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v)) onChange(v);
        }}
      />
    </label>
  );
}

function Color({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2">
      {label && <span className="w-24 shrink-0 text-[12px] text-muted">{label}</span>}
      <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-8 w-10 shrink-0 cursor-pointer rounded-lg border border-line bg-transparent" />
      <input className="field font-mono !text-[12px]" value={value} placeholder="—" onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
