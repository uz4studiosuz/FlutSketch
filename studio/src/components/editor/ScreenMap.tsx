"use client";

import { useMemo, useState } from "react";

import { t } from "@/lib/i18n";
import { walk, type Block, type Project } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Icon } from "../ui";

interface Edge {
  from: string;
  to: string;
  kind: "navigate" | "nav" | "drawer";
  label: string;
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
          out.push({ from: s.id, to: target, kind: "navigate", label: w ? `${w.name}.${ev}` : ev });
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
    const k = `${e.from}>${e.to}>${e.kind}`;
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
  const edges = useMemo(() => screenEdges(project), [project]);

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
      <div className="relative" style={{ width, height }}>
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
                <path d={d} fill="none" stroke={color[e.kind]} strokeWidth={2} strokeDasharray={e.kind === "navigate" ? undefined : "5 4"} markerEnd={`url(#arr-${e.kind})`} />
              </g>
            );
          })}
        </svg>
        {project.screens.map((s) => {
          const p = pos.get(s.id)!;
          const widgets = [...walk(s.root)].length - 1;
          const events = Object.keys(s.events).length;
          const out = edges.filter((e) => e.from === s.id);
          return (
            <button
              key={s.id}
              onMouseEnter={() => setHover(s.id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => {
                const st = useEditor.getState();
                st.openScreen(s.id);
                st.setTab("design");
              }}
              className={`absolute flex flex-col rounded-xl border bg-panel p-3 text-left shadow-card transition hover:-translate-y-0.5 hover:shadow-pop ${
                s.id === current ? "border-accent ring-2 ring-accent/30" : "border-line"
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
            </button>
          );
        })}
      </div>
    </div>
  );
}
