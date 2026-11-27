"use client";

import { useState } from "react";

import { bridge } from "@/lib/bridge";
import { catalog, specOf, symbolName } from "@/lib/catalog";
import { walk, type WidgetNode } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import * as tree from "@/lib/tree";

import { Icon, PanelHeader } from "../ui";

/** Daraxt ichida ko'chirilayotgan tugun (dragover paytida data o'qib bo'lmaydi). */
let movingId: string | null = null;

function currentPayload(): tree.DropPayload | null {
  const t = useEditor.getState().dragType;
  if (t) return { newType: t };
  if (movingId) return { moveId: movingId };
  return null;
}

export function Palette() {
  const [query, setQuery] = useState("");
  const setDragType = useEditor((s) => s.setDragType);
  const groups = new Map<string, typeof catalog.widgets>();
  for (const w of catalog.widgets) {
    if (query && !w.label.toLowerCase().includes(query.toLowerCase())) continue;
    groups.set(w.category, [...(groups.get(w.category) ?? []), w]);
  }

  const addToSelection = (type: string) => {
    const st = useEditor.getState();
    let added: string | null = null;
    st.mutate((_, s) => {
      const target = st.selectedId ?? s.root.id;
      added =
        tree.drop(s, target, { newType: type }) ??
        (tree.hasRoom(s.root) ? tree.drop(s, s.root.id, { newType: type }) : null);
    });
    if (added) st.select(added);
  };

  return (
    <div className="flex min-h-0 flex-[3] flex-col">
      <PanelHeader icon="widgets" title="Widgetlar" />
      <div className="px-3 pt-3">
        <input className="field" placeholder="Qidirish…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-3 pb-3">
        {[...groups.entries()].map(([cat, items]) => (
          <div key={cat}>
            <div className="mb-1.5 mt-4 text-[10px] font-semibold uppercase tracking-widest text-muted">{cat}</div>
            <div className="grid grid-cols-2 gap-1.5">
              {items.map((w) => (
                <button
                  key={w.type}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", w.type);
                    e.dataTransfer.effectAllowed = "copy";
                    setDragType(w.type);
                  }}
                  onDragEnd={() => {
                    setDragType(null);
                    bridge.send({ type: "dragLeave" });
                  }}
                  onClick={() => addToSelection(w.type)}
                  title={`${w.label} — sudrang yoki bosing`}
                  className="flex cursor-grab flex-col items-center gap-1 rounded-lg border border-line bg-panel-2 px-1 py-2.5 text-center text-[11px] leading-tight text-text/90 transition hover:border-accent/60 hover:bg-panel-3 active:cursor-grabbing"
                >
                  <Icon name={symbolName(w.icon)} className="text-accent" />
                  {w.label.replace(/\s*\(.*\)$/, "")}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TreePanel() {
  const screen = useScreen();
  const rows: { node: WidgetNode; depth: number }[] = [];
  const add = (n: WidgetNode, depth: number) => {
    rows.push({ node: n, depth });
    n.children.forEach((c) => add(c, depth + 1));
  };
  add(screen.root, 0);

  return (
    <div className="flex min-h-0 flex-[2] flex-col border-t border-line">
      <PanelHeader icon="account_tree" title="Daraxt" right={<span className="normal-case tracking-normal">{rows.length - 1}</span>} />
      <div className="min-h-0 flex-1 overflow-auto py-1">
        {rows.map((r) => (
          <TreeRow key={r.node.id} node={r.node} depth={r.depth} />
        ))}
      </div>
    </div>
  );
}

function TreeRow({ node, depth }: { node: WidgetNode; depth: number }) {
  const screen = useScreen();
  const selected = useEditor((s) => s.selectedId === node.id);
  const [over, setOver] = useState<"ok" | "no" | null>(null);
  const isRoot = node.id === screen.root.id;
  const spec = specOf(node.type);
  const hasLogic = Object.entries(screen.events).some(([k, v]) => k.startsWith(`${node.id}:`) && v.length > 0);
  const childCount = [...walk(node)].length - 1;

  return (
    <div
      draggable={!isRoot}
      onDragStart={(e) => {
        movingId = node.id;
        e.dataTransfer.setData("text/plain", node.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragEnd={() => {
        movingId = null;
        setOver(null);
      }}
      onDragOver={(e) => {
        const p = currentPayload();
        const ok = !!p && tree.canDrop(screen, node.id, p);
        if (ok) e.preventDefault();
        setOver(ok ? "ok" : "no");
      }}
      onDragLeave={() => setOver(null)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(null);
        const p = currentPayload();
        movingId = null;
        useEditor.getState().setDragType(null);
        if (p) useEditor.getState().applyDrop(node.id, p);
      }}
      onClick={() => useEditor.getState().select(node.id)}
      className={`flex cursor-pointer items-center gap-1.5 py-1 pr-2 text-[13px] ${
        over === "ok"
          ? "bg-emerald-500/15"
          : selected
            ? "bg-accent/20 text-text"
            : "text-text/85 hover:bg-panel-3"
      }`}
      style={{ paddingLeft: 10 + depth * 14 }}
    >
      <Icon name={symbolName(spec.icon)} size={16} className={selected ? "text-accent" : "text-muted"} />
      <span className="flex-1 truncate">{isRoot ? "Ekran (root)" : node.name}</span>
      {hasLogic && <Icon name="bolt" size={14} className="text-amber-400" />}
      {spec.maxChildren !== 0 && !isRoot && childCount === 0 && (
        <span className="text-[10px] text-muted">bo&apos;sh</span>
      )}
    </div>
  );
}
