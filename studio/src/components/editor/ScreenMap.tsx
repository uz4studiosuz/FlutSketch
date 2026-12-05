"use client";

import { useMemo, useRef, useState } from "react";

import { specOf } from "@/lib/catalog";
import { t } from "@/lib/i18n";
import { newId, walk, type Block, type Project, type WidgetNode } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Icon, Modal } from "../ui";

interface Edge {
  from: string;
  to: string;
  kind: "navigate" | "nav" | "drawer";
  label: string;
  /** navigate edges: the source screen's event key ("widgetId:pressed", "screen:init"). */
  key?: string;
}

const TAP_EVENTS = ["pressed", "tap", "itemTap"];

/** Widgets of a screen that can be tapped (buttons, cards, list items …) with their tap event. */
function tappables(root: WidgetNode): { node: WidgetNode; event: string }[] {
  const out: { node: WidgetNode; event: string }[] = [];
  for (const n of walk(root)) {
    if (n === root) continue;
    const ev = specOf(n.type).events.find((e) => TAP_EVENTS.includes(e.key));
    if (ev) out.push({ node: n, event: ev.key });
  }
  return out;
}

/** Removes navigate blocks to [target] from a block list (also nested ones). */
function dropNavigate(list: Block[], target: string): Block[] {
  return list
    .filter((b) => !(b.type === "navigate" && b.fields.screen === target))
    .map((b) => ({ ...b, stacks: Object.fromEntries(Object.entries(b.stacks).map(([k, v]) => [k, dropNavigate(v, target)])) }));
}

function* blocksOf(list: Block[]): Generator<Block> {
  for (const b of list) {
    yield b;
    for (const c of Object.values(b.inputs)) yield* blocksOf([c]);
    for (const st of Object.values(b.stacks)) yield* blocksOf(st);
  }
}

/** Every link between screens: "Intent open" blocks, bottom navigation and drawer. */
export function screenEdges(p: Project): Edge[] {
  const out: Edge[] = [];
  const ids = new Set(p.screens.map((s) => s.id));
  for (const s of p.screens) {
    for (const [key, list] of Object.entries(s.events)) {
      for (const b of blocksOf(list)) {
        const target = b.fields.screen;
        if (typeof target === "string" && ids.has(target) && target !== s.id) {
          const [id, ev] = key.split(":");
          const w = id === "screen" ? null : [...walk(s.root)].find((n) => n.id === id);
          out.push({ from: s.id, to: target, kind: "navigate", label: w ? `${w.name}.${ev}` : ev, key });
        }
      }
    }
  }
  const nav = p.navItems ?? [];
  if (nav.length >= 2) for (const a of nav) for (const b of nav) if (a.screen !== b.screen && ids.has(a.screen) && ids.has(b.screen)) out.push({ from: a.screen, to: b.screen, kind: "nav", label: b.label });
  const drawer = p.drawerItems ?? [];
  for (const a of drawer) for (const b of drawer) if (a.screen !== b.screen && ids.has(a.screen) && ids.has(b.screen)) out.push({ from: a.screen, to: b.screen, kind: "drawer", label: b.label });
  // de-duplicate
  const seen = new Set<string>();
  return out.filter((e) => {
    const k = `${e.from}>${e.to}>${e.kind}>${e.key ?? ""}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
}

const W = 220,
  H = 132,
  GX = 140,
  GY = 56;

/** Screen map: all screens and how they connect, laid out left → right from the first screen. */
export default function ScreenMap() {
  const project = useEditor((s) => s.project)!;
  const current = useEditor((s) => s.screenId);
  const [hover, setHover] = useState<string | null>(null);
  const [link, setLink] = useState<{ from: string; x: number; y: number } | null>(null);
  const [pick, setPick] = useState<{ from: string; to: string } | null>(null);
  const [selEdge, setSelEdge] = useState<number | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const edges = useMemo(() => screenEdges(project), [project]);

  // Drag from a card's handle to another card to link them.
  const startLink = (from: string, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const box = canvas.current!.getBoundingClientRect();
    const at = (ev: { clientX: number; clientY: number }) => ({ x: ev.clientX - box.left, y: ev.clientY - box.top });
    setLink({ from, ...at(e) });
    const move = (ev: PointerEvent) => setLink({ from, ...at(ev) });
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setLink(null);
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-screen]");
      const to = el?.dataset.screen;
      if (to && to !== from) setPick({ from, to });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const removeEdge = (e: Edge) => {
    if (!e.key) return;
    useEditor.getState().mutate((p) => {
      const s = p.screens.find((x) => x.id === e.from);
      if (!s?.events[e.key!]) return;
      const next = dropNavigate(s.events[e.key!], e.to);
      if (next.length) s.events[e.key!] = next;
      else delete s.events[e.key!];
    });
    setSelEdge(null);
  };

  const pos = useMemo(() => {
    // BFS layers from the first screen; unreachable screens go to a last column.
    const layer = new Map<string, number>();
    const first = project.screens[0]?.id;
    if (first) layer.set(first, 0);
    const q = first ? [first] : [];
    while (q.length) {
      const id = q.shift()!;
      for (const e of edges) if (e.from === id && !layer.has(e.to)) {
        layer.set(e.to, layer.get(id)! + 1);
        q.push(e.to);
      }
    }
    const maxL = Math.max(0, ...layer.values());
    for (const s of project.screens) if (!layer.has(s.id)) layer.set(s.id, maxL + 1);
    const rows = new Map<number, number>();
    const out = new Map<string, { x: number; y: number }>();
    for (const s of project.screens) {
      const l = layer.get(s.id)!;
      const r = rows.get(l) ?? 0;
      rows.set(l, r + 1);
      out.set(s.id, { x: 40 + l * (W + GX), y: 40 + r * (H + GY) });
    }
    return out;
  }, [project.screens, edges]);

  const width = Math.max(...[...pos.values()].map((p) => p.x + W + 40), 600);
  const height = Math.max(...[...pos.values()].map((p) => p.y + H + 40), 400);
  const color = { navigate: "var(--accent)", nav: "#14b8a6", drawer: "#f59e0b" };

  return (
    <div className="dots relative min-h-0 flex-1 overflow-auto">
      <div className="sticky left-0 top-0 z-10 flex items-center gap-4 border-b border-line bg-panel/85 px-5 py-2.5 text-[12px] backdrop-blur">
        <span className="text-[14px] font-semibold">{t("Screen map")}</span>
        <span className="text-muted">{t("{n} screens · {m} links", { n: project.screens.length, m: edges.length })}</span>
        <span className="hidden text-faint lg:inline">{t("Drag the dot on a screen's edge to another screen to link them")}</span>
        <span className="flex-1" />
        {(
          [
            ["navigate", t("Navigate block")],
            ["nav", t("Bottom navigation")],
            ["drawer", t("Drawer")],
          ] as const
        ).map(([k, l]) => (
          <span key={k} className="flex items-center gap-1.5 text-muted">
            <span className="h-0.5 w-5 rounded" style={{ background: color[k] }} />
            {l}
          </span>
        ))}
      </div>
      <div ref={canvas} className="relative" style={{ width, height }} onClick={() => setSelEdge(null)}>
        <svg className="absolute inset-0" width={width} height={height}>
          <defs>
            {Object.entries(color).map(([k, c]) => (
              <marker key={k} id={`arr-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill={c} />
              </marker>
            ))}
          </defs>
          {edges.map((e, i) => {
            const a = pos.get(e.from)!, b = pos.get(e.to)!;
            const back = b.x <= a.x;
            const x1 = a.x + W, y1 = a.y + H / 2 + (e.kind === "nav" ? 12 : e.kind === "drawer" ? -12 : 0);
            const x2 = back ? b.x + W : b.x, y2 = b.y + H / 2;
            const dx = back ? 120 : Math.max(60, (x2 - x1) / 2);
            const d = back ? `M${x1},${y1} C${x1 + dx},${y1} ${x2 + dx},${y2} ${x2},${y2}` : `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
            const dim = hover && hover !== e.from && hover !== e.to;
            return (
              <g key={i} opacity={dim ? 0.15 : 1}>
                <path d={d} fill="none" stroke={color[e.kind]} strokeWidth={selEdge === i ? 3.5 : 2} strokeDasharray={e.kind === "navigate" ? undefined : "5 4"} markerEnd={`url(#arr-${e.kind})`} />
                {e.kind === "navigate" && (
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                    className="cursor-pointer"
                    style={{ pointerEvents: "stroke" }}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setSelEdge(i);
                    }}
                  />
                )}
              </g>
            );
          })}
          {link &&
            (() => {
              const a = pos.get(link.from)!;
              const x1 = a.x + W, y1 = a.y + H / 2;
              return (
                <path
                  d={`M${x1},${y1} C${x1 + 80},${y1} ${link.x - 80},${link.y} ${link.x},${link.y}`}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  markerEnd="url(#arr-navigate)"
                />
              );
            })()}
        </svg>
        {selEdge !== null && edges[selEdge]?.key &&
          (() => {
            const e = edges[selEdge];
            const a = pos.get(e.from)!, b = pos.get(e.to)!;
            const back = b.x <= a.x;
            const x = back ? a.x + W + 90 : (a.x + W + b.x) / 2, y = (a.y + b.y) / 2 + H / 2;
            return (
              <div className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-md border border-line bg-panel p-1 text-[12px] shadow-pop" style={{ left: x, top: y }} onClick={(ev) => ev.stopPropagation()}>
                <span className="px-1.5 font-mono text-muted">{e.label}</span>
                <button onClick={() => removeEdge(e)} className="flex h-7 items-center gap-1 rounded px-2 text-danger hover:bg-danger/10">
                  <Icon name="link_off" size={15} /> {t("Remove link")}
                </button>
              </div>
            );
          })()}
        {project.screens.map((s) => {
          const p = pos.get(s.id)!;
          const widgets = [...walk(s.root)].length - 1;
          const events = Object.keys(s.events).length;
          const out = edges.filter((e) => e.from === s.id);
          return (
            <div
              key={s.id}
              data-screen={s.id}
              role="button"
              tabIndex={0}
              onMouseEnter={() => setHover(s.id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => {
                const st = useEditor.getState();
                st.openScreen(s.id);
                st.setTab("design");
              }}
              className={`group absolute flex cursor-pointer flex-col rounded-lg border bg-panel p-3 text-left shadow-card transition-colors hover:border-line-strong ${
                s.id === current ? "border-accent ring-2 ring-accent/30" : link && link.from !== s.id ? "border-accent/60" : "border-line"
              }`}
              style={{ left: p.x, top: p.y, width: W, height: H }}
            >
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent-soft text-accent-ink">
                  <Icon name={s.id === project.screens[0].id ? "home" : "smartphone"} size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold">{s.title || s.name}</span>
                  <span className="block truncate font-mono text-[11px] text-muted">{s.name}</span>
                </span>
              </div>
              <div className="mt-auto flex gap-3 text-[11.5px] text-muted">
                <span className="flex items-center gap-1">
                  <Icon name="widgets" size={13} /> {widgets}
                </span>
                <span className="flex items-center gap-1">
                  <Icon name="bolt" size={13} /> {events}
                </span>
                <span className="flex items-center gap-1">
                  <Icon name="call_made" size={13} /> {out.length}
                </span>
              </div>
              {out.length > 0 && <div className="mt-1 truncate text-[11px] text-faint">{out.map((e) => e.label).join(" · ")}</div>}
              <span
                title={t("Drag to another screen to link them")}
                onPointerDown={(e) => startLink(s.id, e)}
                onClick={(e) => e.stopPropagation()}
                className="absolute -right-[9px] top-1/2 grid h-[18px] w-[18px] -translate-y-1/2 cursor-crosshair place-items-center rounded-full border-2 border-accent bg-panel opacity-0 transition group-hover:opacity-100"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              </span>
            </div>
          );
        })}
      </div>
      {pick && <LinkPicker from={pick.from} to={pick.to} onClose={() => setPick(null)} />}
    </div>
  );
}

/** After dragging A → B: choose what on A opens B (a button, a card, a list item …). */
function LinkPicker({ from, to, onClose }: { from: string; to: string; onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const src = project.screens.find((s) => s.id === from)!;
  const dst = project.screens.find((s) => s.id === to)!;
  const items = tappables(src.root);
  const add = (nodeId: string, event: string) => {
    const key = `${nodeId}:${event}`;
    useEditor.getState().mutate((p) => {
      const s = p.screens.find((x) => x.id === from)!;
      const nav: Block = { id: newId(), type: "navigate", fields: { screen: to }, inputs: {}, stacks: {} };
      s.events[key] = [...(s.events[key] ?? []), nav];
    });
    onClose();
  };
  return (
    <Modal title={t("What opens “{to}”?", { to: dst.title || dst.name })} width={440} onClose={onClose}>
      <p className="mb-3 text-[13px] text-muted">{t("Pick an element on “{from}”. Tapping it will open the other screen.", { from: src.title || src.name })}</p>
      {items.length === 0 && <p className="rounded-md bg-panel-2 p-4 text-center text-[13px] text-muted">{t("This screen has no buttons or tappable elements yet.")}</p>}
      <div className="max-h-[50vh] overflow-auto">
        {items.map(({ node, event }) => {
          const label = String(node.props.text ?? node.props.label ?? node.props.icon ?? "");
          return (
            <button key={node.id} onClick={() => add(node.id, event)} className="flex h-10 w-full items-center gap-3 rounded-md px-2.5 text-left text-[13px] hover:bg-panel-3">
              <span className="w-24 shrink-0 truncate text-[12px] text-faint">{specOf(node.type).label}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{node.name}</span>
              {label && <span className="max-w-[40%] truncate text-[12px] text-muted">{label}</span>}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
