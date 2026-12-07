"use client";

import { useEffect, useRef, useState } from "react";
import { ComponentPalette, SectionPalette, componentDrag, makeComponentInstance } from "./Components";

import { bridge } from "@/lib/bridge";
import { haptic } from "@/lib/haptics";
import { attachLongPressDrag } from "@/lib/touchDrag";
import { catalog, specOf, symbolName } from "@/lib/catalog";
import { modeOf, walk, type WidgetNode } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import * as tree from "@/lib/tree";

import { Icon, IconButton, SectionTitle } from "../ui";
import { toPreviewPoint } from "./PreviewHost";

import { t } from "@/lib/i18n";
/** Daraxt ichida ko'chirilayotgan tugun (dragover paytida data o'qib bo'lmaydi). */
let movingId: string | null = null;

function currentPayload(): tree.DropPayload | null {
  const t = useEditor.getState().dragType;
  if (t) return { newType: t };
  if (movingId) return { moveId: movingId };
  return null;
}

/** Sudrash paytida katta kartochka o'rniga kichik "ikonka + nom" ko'rinadi. */
export function setSmallDragImage(e: React.DragEvent, icon: string, label: string) {
  const el = document.createElement("div");
  el.style.cssText =
    "position:fixed;top:-100px;left:-100px;display:flex;align-items:center;gap:6px;padding:5px 10px 5px 7px;" +
    "border-radius:9px;background:#17171c;color:#fff;font:500 12px Inter,system-ui,sans-serif;" +
    "box-shadow:0 6px 16px rgb(0 0 0/.18);white-space:nowrap";
  el.innerHTML = `<span class="icon" style="font-size:16px">${icon}</span>`;
  el.appendChild(document.createTextNode(label));
  document.body.appendChild(el);
  e.dataTransfer.setDragImage(el, 14, 14);
  setTimeout(() => el.remove(), 0);
}

/** Daraxtdan ko'chirishni boshlash. */
function beginMove(id: string) {
  movingId = id;
}

/** Sudrash holatini tozalash (drop har doim ham manbaga dragend bermaydi). */
export function endAllDrags() {
  movingId = null;
  const st = useEditor.getState();
  if (st.dragType) st.setDragType(null);
  if (st.dragMoveId) st.setDragMoveId(null);
  bridge.send({ type: "dragLeave" });
}

const shortLabel = (label: string) => label.replace(/\s*\(.*\)$/, "");

// ------------------------------------------------------------------ Palitra

/** Telefon palitrasi uchun: uzoq bosib sudrash boshlanganda/tugaganda. */
export interface TouchPaletteHooks {
  onDragStart: () => void;
  onDragEnd: () => void;
}

/** Sensorli kartochka: tegish — maslahat, uzoq bosish — kanvasga sudrash. */
function TouchTile({ type, icon, label, hooks, onHint }: {
  type: string;
  icon: string;
  label: string;
  hooks: TouchPaletteHooks;
  onHint: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const hooksRef = useRef(hooks);
  useEffect(() => {
    hooksRef.current = hooks;
  });
  useEffect(() => {
    const el = ref.current!;
    let lastInside = false;
    return attachLongPressDrag(el, {
      ghost: { icon, label },
      onStart: () => {
        haptic("pick");
        hooksRef.current.onDragStart();
      },
      onMove: (x, y) => {
        const p = toPreviewPoint(x, y);
        if (p) bridge.send({ type: "dragHover", ...p, newType: type });
        else if (lastInside) bridge.send({ type: "dragLeave" });
        if (!!p !== lastInside) haptic("snap");
        lastInside = !!p;
      },
      onDrop: (x, y) => {
        const p = toPreviewPoint(x, y);
        if (p) {
          bridge.send({ type: "dragDrop", ...p, newType: type });
          haptic("drop");
        } else {
          bridge.send({ type: "dragLeave" });
          haptic("cancel");
        }
        hooksRef.current.onDragEnd();
      },
      onCancel: () => {
        bridge.send({ type: "dragLeave" });
        hooksRef.current.onDragEnd();
      },
      onTap: () => {
        haptic("tap");
        onHint();
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- bir marta ulanadi, hooks ref orqali yangilanadi
  }, [type]);
  return (
    <button
      ref={ref}
      type="button"
      className="no-callout flex touch-manipulation flex-col items-center gap-2 rounded-xl bg-panel-2 px-2 pb-3 pt-3.5 text-center text-[12px] font-medium text-text active:scale-[0.97] active:bg-panel-3"
    >
      <span className="grid h-10 w-10 place-items-center rounded-lg bg-panel text-accent shadow-card ring-1 ring-line">
        <Icon name={icon} size={22} />
      </span>
      {label}
    </button>
  );
}

const NO_COMPONENTS: never[] = [];

const ESSENTIAL_WIDGETS = new Set([
  "column", "row", "card", "container", "spacer", "divider", "tabs", "listview", "grid",
  "text", "button", "iconbutton", "image", "icon", "listtile", "avatar",
  "youtube", "video",
  "textfield", "switch", "dropdown", "slider",
]);

const COLLAPSE_KEY = "fs.palette.collapsed";

function loadCollapsed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(COLLAPSE_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

/** Screen-level parts as palette items: tap to turn on and edit them in the right panel. */
function PageElements({ query, listView }: { query: string; listView: boolean }) {
  const screen = useScreen();
  const selectedId = useEditor((s) => s.selectedId);
  const hasNav = useEditor((s) => (s.project?.navItems?.length ?? 0) > 0);
  const hasDrawer = useEditor((s) => (s.project?.drawerItems?.length ?? 0) > 0);
  const [open, setOpen] = useState(true);
  const items: [string, string, string, boolean, () => void, (() => void) | null][] = [
    [screen.root.id, "smartphone", "HomePage", true, () => {}, null],
    [
      "__appbar",
      "web_asset",
      "AppBar",
      screen.showAppBar,
      () => useEditor.getState().mutate((_, s) => void (s.showAppBar = true)),
      () => useEditor.getState().mutate((_, s) => void (s.showAppBar = false)),
    ],
    [
      "__fab",
      "add_circle",
      "FAB",
      !!screen.fabIcon,
      () => useEditor.getState().mutate((_, s) => void (s.fabIcon ||= "add")),
      () =>
        useEditor.getState().mutate((_, s) => {
          s.fabIcon = "";
          s.fabLabel = "";
        }),
    ],
    [
      "__nav",
      "call_to_action",
      "BottomNav",
      hasNav,
      () =>
        useEditor.getState().mutate((p) => {
          if ((p.navItems ?? []).length) return;
          const screens = p.screens.filter((x) => x.kind !== "component").slice(0, 3);
          p.navItems = screens.map((x, i) => ({ label: x.title || x.name, icon: ["home", "search", "person"][i] ?? "circle", screen: x.id }));
        }),
      () => useEditor.getState().mutate((p) => void (p.navItems = [])),
    ],
    [
      "__drawer",
      "menu",
      "Drawer",
      hasDrawer,
      () =>
        useEditor.getState().mutate((p, s) => {
          if ((p.drawerItems ?? []).length) return;
          p.drawerItems = p.screens.filter((x) => x.kind !== "component").map((x) => ({ label: x.title || x.name, icon: "circle", screen: x.id }));
          s.showAppBar = true;
        }),
      () => useEditor.getState().mutate((p) => void (p.drawerItems = [])),
    ],
  ];
  const q = query.trim().toLowerCase();
  const shown = q ? items.filter(([, , label]) => label.toLowerCase().includes(q)) : items;
  if (shown.length === 0) return null;
  return (
    <div className="mb-4">
      <button
        type="button"
        className="flex w-full items-center gap-1.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-faint transition hover:text-text"
        onClick={() => setOpen(!open)}
      >
        <span>{t("Page elements")}</span>
        <span className="font-mono text-[10px] font-normal opacity-70">{shown.length}</span>
        <Icon name={open || !!q ? "expand_less" : "expand_more"} size={15} className="ml-auto" />
      </button>
      {(open || !!q) && (
        <div className={listView ? "mt-1.5 space-y-1" : "mt-2 grid grid-cols-3 gap-1.5"}>
          {shown.map(([id, icon, label, on, enable, disable]) => {
            const active = selectedId === id;
            return (
              <div key={id} className="group relative min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    enable();
                    useEditor.getState().select(id);
                  }}
                  title={on ? t("{name} — edit in the right panel", { name: label }) : t("Add {name} to this screen", { name: label })}
                  className={`flex w-full min-w-0 items-center transition ${
                    listView
                      ? "h-9 gap-2.5 rounded-lg border px-2.5 text-left text-[12px] font-medium"
                      : "min-h-[66px] flex-col justify-center gap-1.5 rounded-lg border px-1.5 py-2 text-center text-[11px] font-medium"
                  } ${
                    active
                      ? "border-accent bg-accent-soft text-accent-ink"
                      : on
                      ? "border-line-strong bg-panel-2 text-text hover:border-accent/50"
                      : "border-line bg-panel-2/60 text-muted hover:border-line-strong hover:bg-panel-2 hover:text-text"
                  }`}
                >
                  <Icon name={icon} size={listView ? 18 : 20} className={active || on ? "text-accent" : "text-muted group-hover:text-text"} />
                  <span className={listView ? "flex-1 truncate" : "w-full truncate"}>{label}</span>
                  {on && id !== screen.root.id && (
                    <span className={listView ? "h-1.5 w-1.5 rounded-full bg-accent group-hover:opacity-0" : "absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent group-hover:opacity-0"} />
                  )}
                </button>
                {on && disable && (
                  <button
                    type="button"
                    title={t("Remove")}
                    onClick={(e) => {
                      e.stopPropagation();
                      disable();
                      if (selectedId === id) useEditor.getState().select(null);
                    }}
                    className={`absolute grid h-5 w-5 place-items-center rounded-full bg-panel text-muted opacity-0 shadow-card ring-1 ring-line transition hover:text-danger group-hover:opacity-100 ${
                      listView ? "right-1.5 top-1/2 -translate-y-1/2" : "right-1 top-1"
                    }`}
                  >
                    <Icon name="close" size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Palette({ touch }: { touch?: TouchPaletteHooks } = {}) {
  const [query, setQuery] = useState("");
  const [listView, setListView] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(loadCollapsed);
  const simple = useEditor((s) => modeOf(s.project) === "simple");
  const isCompScreen = useScreen().kind === "component";
  const toggleCat = (cat: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(cat)) next.add(cat);
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify([...next]));
      } catch {}
      return next;
    });
  /** A category header that folds its widgets (remembered in this browser). */
  const CategoryTitle = ({ cat, count }: { cat: string; count: number }) => (
    <button
      type="button"
      className="flex w-full items-center gap-1.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-faint transition hover:text-text"
      onClick={() => toggleCat(cat)}
    >
      <span>{cat}</span>
      <span className="font-mono text-[10px] font-normal opacity-70">{count}</span>
      <Icon name={collapsed.has(cat) && !query ? "expand_more" : "expand_less"} size={15} className="ml-auto" />
    </button>
  );
  const [hint, setHint] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const setDragType = useEditor((s) => s.setDragType);
  const allWidgets = catalog.widgets.filter((w) => w.type !== "component");
  const groups = new Map<string, typeof catalog.widgets>();
  for (const w of allWidgets) {
    if (simple && !showAll && !query && !ESSENTIAL_WIDGETS.has(w.type)) continue;
    const q = query.toLowerCase();
    if (query && !w.label.toLowerCase().includes(q) && !(w.hint ?? "").toLowerCase().includes(q)) continue;
    groups.set(w.category, [...(groups.get(w.category) ?? []), w]);
  }

  const add = (type: string) => {
    const st = useEditor.getState();
    let added: string | null = null;
    st.mutate((_, s) => {
      added = tree.addSmart(s, st.selectedId, type);
    });
    if (added) st.select(added);
  };
  const components = useEditor((s) => s.project?.components) ?? NO_COMPONENTS;
  const addComponent = (id: string) => {
    const st = useEditor.getState();
    const c = st.project?.components?.find((x) => x.id === id);
    if (!c) return;
    let added: string | null = null;
    st.mutate((_, s) => {
      added = tree.addSmart(s, st.selectedId, tree.instantiate(s, c.node));
    });
    if (added) st.select(added);
  };
  const shownComponents = components.filter((c) => !query || c.name.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1.5 px-3.5 pb-3 pt-3.5">
        <div className="relative min-w-0 flex-1">
          <Icon name="search" size={17} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
          <input
            className="field !h-8 !pl-8 !text-[12.5px]"
            placeholder={t("Search widgets")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {!touch && (
          <div className="flex shrink-0 items-center rounded-md border border-line bg-panel-2 p-0.5">
            <button
              type="button"
              onClick={() => setListView(false)}
              title="Grid"
              className={`grid h-7 w-7 place-items-center rounded text-muted transition ${!listView ? "bg-panel text-text shadow-card" : "hover:text-text"}`}
            >
              <Icon name="grid_view" size={16} />
            </button>
            <button
              type="button"
              onClick={() => setListView(true)}
              title="List"
              className={`grid h-7 w-7 place-items-center rounded text-muted transition ${listView ? "bg-panel text-text shadow-card" : "hover:text-text"}`}
            >
              <Icon name="view_list" size={16} />
            </button>
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-3.5 pb-4">
        {!isCompScreen && <PageElements query={query} listView={listView && !touch} />}
        <SectionPalette query={query} touch={!!touch} />
        {!simple && !isCompScreen && <ComponentPalette query={query} touch={!!touch} />}
        {shownComponents.length > 0 && (
          <div className="mb-4">
            <SectionTitle>{t("My components")}</SectionTitle>
            <div className={`mt-2.5 grid gap-2 ${touch ? "grid-cols-3" : "grid-cols-2"}`}>
              {shownComponents.map((c) => (
                <div key={c.id} className="group relative">
                  <button
                    onClick={() => addComponent(c.id)}
                    title={t("{name} — tap to add", { name: c.name })}
                    className="flex w-full flex-col items-center gap-2 rounded-xl bg-accent-soft px-2 pb-3 pt-3.5 text-center text-[12px] font-medium text-accent-ink transition hover:brightness-95"
                  >
                    <span className="grid h-9 w-9 place-items-center rounded-md bg-panel text-accent shadow-card ring-1 ring-line">
                      <Icon name="widgets" size={20} />
                    </span>
                    <span className="w-full truncate">{c.name}</span>
                  </button>
                  <button
                    title={t("Delete component")}
                    onClick={() =>
                      useEditor.getState().mutate((p) => {
                        p.components = (p.components ?? []).filter((x) => x.id !== c.id);
                      })
                    }
                    className={`absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-panel text-muted shadow-card hover:text-danger ${touch ? "" : "opacity-0 group-hover:opacity-100"}`}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        {[...groups.entries()].map(([cat, items]) => (
          <div key={cat} className="mb-4">
            <CategoryTitle cat={cat} count={items.length} />
            {(!collapsed.has(cat) || !!query) && (
            <div className={listView && !touch ? "mt-1.5 space-y-1" : "mt-2 grid grid-cols-3 gap-1.5"}>
              {items.map((w) => {
                const wLabel = shortLabel(simple && w.hint ? w.hint : w.label);
                return touch ? (
                  <TouchTile
                    key={w.type}
                    type={w.type}
                    icon={symbolName(w.icon)}
                    label={wLabel}
                    hooks={touch}
                    onHint={() => {
                      setHint(true);
                      clearTimeout(hintTimer.current);
                      hintTimer.current = setTimeout(() => setHint(false), 1800);
                    }}
                  />
                ) : (
                <button
                  key={w.type}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", w.type);
                    e.dataTransfer.effectAllowed = "copy";
                    setSmallDragImage(e, symbolName(w.icon), wLabel);
                    // DOM ni dragstart ichida o'zgartirish drag ni to'xtatishi mumkin — keyingi tikda.
                    setTimeout(() => setDragType(w.type), 0);
                  }}
                  onDragEnd={endAllDrags}
                  onClick={() => add(w.type)}
                  title={t("{name} — drag or tap", { name: simple && w.hint ? w.hint : w.label })}
                  className={
                    listView
                      ? "group flex h-9 w-full cursor-grab items-center gap-2.5 rounded-lg border border-line bg-panel-2 px-2.5 text-left text-[12px] font-medium text-text transition hover:border-line-strong hover:bg-panel-3 active:cursor-grabbing"
                      : "group relative flex min-h-[66px] min-w-0 cursor-grab flex-col items-center justify-center gap-1.5 rounded-lg border border-line bg-panel-2 px-1.5 py-2 text-center text-[11px] font-medium text-text transition hover:border-line-strong hover:bg-panel-3 active:cursor-grabbing"
                  }
                >
                  <Icon name={symbolName(w.icon)} size={listView ? 18 : 21} className="text-muted transition group-hover:text-accent" />
                  <span className={listView ? "flex-1 truncate" : "w-full truncate"}>{wLabel}</span>
                </button>
                );
              })}
            </div>
            )}
          </div>
        ))}
        {simple && !query && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong py-2 text-[12px] font-medium text-muted transition hover:border-text hover:text-text"
          >
            <Icon name={showAll ? "expand_less" : "expand_more"} size={16} />
            {showAll ? t("Show essentials only") : t("Show all widgets ({n})", { n: allWidgets.length })}
          </button>
        )}
      </div>
      {touch && (
        <div
          className={`pointer-events-none fixed inset-x-0 bottom-8 z-[60] flex justify-center transition ${
            hint ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
          }`}
        >
          <span className="flex items-center gap-2 rounded-full bg-text px-4 py-2.5 text-[13px] font-medium text-bg shadow-pop">
            <Icon name="touch_app" size={18} /> {t("Press and hold, then drag onto the canvas")}
          </span>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Daraxt

interface Hover {
  id: string;
  pos: tree.DropPos;
}

const INDENT = 16;

export function TreePanel({ open, onToggle, page = false }: { open: boolean; onToggle: () => void; page?: boolean }) {
  const screen = useScreen();
  const [q, setQ] = useState("");
  const selectedId = useEditor((s) => s.selectedId);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<Hover | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const count = [...walk(screen.root)].length - 1;

  // Kanvasda tanlangan tugunning ota-onalarini ochib, ko'rinadigan qilamiz.
  useEffect(() => {
    if (!selectedId) return;
    const path: string[] = [];
    const find = (n: WidgetNode): boolean => {
      if (n.id === selectedId) return true;
      for (const c of n.children) if (find(c)) return path.push(n.id), true;
      return false;
    };
    find(screen.root);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tashqi tanlovga moslash
    setCollapsed((prev) => (path.some((id) => prev.has(id)) ? new Set([...prev].filter((x) => !path.includes(x))) : prev));
    requestAnimationFrame(() =>
      listRef.current?.querySelector(`[data-node="${selectedId}"]`)?.scrollIntoView({ block: "nearest" }),
    );
  }, [selectedId, screen.root]);

  const rows: { node: WidgetNode; depth: number; parent: WidgetNode | null }[] = [];
  const ql = q.trim().toLowerCase();
  const hits = (n: WidgetNode): boolean => `${n.name} ${n.type} ${specOf(n.type).label}`.toLowerCase().includes(ql) || n.children.some(hits);
  const add = (n: WidgetNode, depth: number, parent: WidgetNode | null) => {
    if (ql && !hits(n)) return;
    rows.push({ node: n, depth, parent });
    if (ql || !collapsed.has(n.id)) n.children.forEach((c) => add(c, depth + 1, n));
  };
  add(screen.root, 0, null);
  const collapseAll = () => setCollapsed(new Set([...walk(screen.root)].filter((n) => n.children.length > 0 && n.id !== screen.root.id).map((n) => n.id)));

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const list = (
    <div ref={listRef} className="min-h-0 flex-1 overflow-auto px-2 pb-3" onDragLeave={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) setHover(null);
    }}>
      {rows.map((r) => (
        <TreeRow
          key={r.node.id}
          node={r.node}
          depth={r.depth}
          isRoot={r.node.id === screen.root.id}
          rootLabel={page ? screen.name : undefined}
          showType={page}
          collapsed={!ql && collapsed.has(r.node.id)}
          onToggle={() => toggle(r.node.id)}
          hover={hover?.id === r.node.id ? hover.pos : null}
          setHover={setHover}
          onDropped={(id, pos) => {
            if (pos === "inside") setCollapsed((prev) => new Set([...prev].filter((x) => x !== id)));
          }}
        />
      ))}
      {ql && rows.length === 0 && <p className="px-3 py-6 text-center text-[12.5px] text-muted">{t("No widget matches “{q}”", { q })}</p>}
    </div>
  );

  if (page)
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex h-11 shrink-0 items-center gap-1 px-4">
          <Icon name="account_tree" size={18} className="text-muted" />
          <span className="flex-1 text-[13px] font-semibold">{t("Widget Tree")}</span>
          <span className="rounded-md bg-panel-3 px-1.5 text-[11px] font-medium text-muted">{count}</span>
          <IconButton icon="unfold_more" title={t("Expand all")} size={28} onClick={() => setCollapsed(new Set())} />
          <IconButton icon="unfold_less" title={t("Collapse all")} size={28} onClick={collapseAll} />
        </div>
        <div className="px-3 pb-2">
          <div className="relative">
            <Icon name="search" size={16} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
            <input className="field !h-8 !pl-8 !text-[12.5px]" placeholder={t("Search for widget…")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        {list}
      </div>
    );

  return (
    <div className={`flex flex-col border-t border-line ${open ? "min-h-0 flex-1" : ""}`}>
      <button onClick={onToggle} className="flex h-11 shrink-0 items-center gap-2 px-4 hover:bg-panel-2">
        <Icon name={open ? "expand_more" : "chevron_right"} size={18} className="text-muted" />
        <span className="flex-1 text-left text-[13px] font-semibold">{t("Tree")}</span>
        <span className="rounded-md bg-panel-3 px-1.5 text-[11px] font-medium text-muted">{count}</span>
        {open && (
          <span
            role="button"
            title={t("Collapse all")}
            onClick={(e) => {
              e.stopPropagation();
              collapseAll();
            }}
            className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-panel-3 hover:text-text"
          >
            <Icon name="unfold_less" size={16} />
          </span>
        )}
      </button>
      {open && list}
    </div>
  );
}

function TreeRow({
  node,
  depth,
  isRoot,
  rootLabel,
  showType = false,
  collapsed,
  onToggle,
  hover,
  setHover,
  onDropped,
}: {
  node: WidgetNode;
  depth: number;
  isRoot: boolean;
  rootLabel?: string;
  showType?: boolean;
  collapsed: boolean;
  onToggle: () => void;
  hover: tree.DropPos | null;
  setHover: (h: Hover | null) => void;
  onDropped: (id: string, pos: tree.DropPos) => void;
}) {
  const screen = useScreen();
  const selected = useEditor((s) => s.selectedId === node.id || s.multi.includes(node.id));
  const spec = specOf(node.type);
  const container = spec.maxChildren !== 0;
  const hasLogic = Object.entries(screen.events).some(([k, v]) => k.startsWith(`${node.id}:`) && v.length > 0);
  const hidden = node.props.visible === false;

  /** Kursor qatorning qaysi qismida: tepa — oldiga, past — keyiniga, o'rta — ichiga. */
  const posAt = (e: React.DragEvent): tree.DropPos | null => {
    const p = currentPayload();
    if (!p) return null;
    if (isRoot) return tree.canDrop(screen, node.id, p, "inside") ? "inside" : null;
    const r = e.currentTarget.getBoundingClientRect();
    const f = (e.clientY - r.top) / r.height;
    const order: tree.DropPos[] =
      container && f > 0.28 && f < 0.72 ? ["inside", f < 0.5 ? "before" : "after"] : [f < 0.5 ? "before" : "after", "inside"];
    return order.find((pos) => tree.canDrop(screen, node.id, p, pos)) ?? null;
  };

  const left = 8 + depth * INDENT;

  return (
    <div
      data-node={node.id}
      draggable={!isRoot}
      onDragStart={(e) => {
        beginMove(node.id);
        e.dataTransfer.setData("text/plain", node.id);
        e.dataTransfer.effectAllowed = "move";
        setSmallDragImage(e, symbolName(spec.icon), node.name);
        // Kanvasga ham tashlash mumkin bo'lsin (preview ustida overlay chiqadi).
        setTimeout(() => useEditor.getState().setDragMoveId(node.id), 0);
      }}
      onDragEnd={() => {
        setHover(null);
        endAllDrags();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        useEditor.getState().openMenu(node.id, e.clientX, e.clientY);
      }}
      onDragOver={(e) => {
        const pos = posAt(e);
        if (pos) {
          e.preventDefault();
          e.dataTransfer.dropEffect = movingId ? "move" : "copy";
        }
        setHover(pos ? { id: node.id, pos } : null);
      }}
      onDrop={(e) => {
        e.preventDefault();
        const pos = posAt(e);
        const p = currentPayload();
        setHover(null);
        endAllDrags();
        if (p && pos) {
          if ("newType" in p && p.newType === "component" && componentDrag.id) {
            const inst = makeComponentInstance(screen, componentDrag.id, componentDrag.name ?? "component");
            componentDrag.id = null;
            componentDrag.name = null;
            useEditor.getState().applyDrop(node.id, { node: inst }, pos);
          } else {
            useEditor.getState().applyDrop(node.id, p, pos);
          }
          onDropped(node.id, pos);
        }
      }}
      onClick={(e) => (e.shiftKey || e.metaKey || e.ctrlKey ? useEditor.getState().toggleMulti(node.id) : useEditor.getState().select(node.id))}
      className={`group relative flex h-8 cursor-pointer items-center gap-1.5 rounded-lg pr-2 text-[13px] transition-colors ${
        hover === "inside"
          ? "bg-accent-soft ring-1 ring-accent"
          : selected
            ? "bg-accent-soft text-accent-ink"
            : "hover:bg-panel-3"
      }`}
      style={{ paddingLeft: left }}
    >
      {/* Chuqurlik chiziqlari */}
      {Array.from({ length: depth }, (_, i) => (
        <span key={i} className="pointer-events-none absolute bottom-0 top-0 w-px bg-line" style={{ left: 8 + i * INDENT + 8 }} />
      ))}

      {node.children.length > 0 ? (
        <span
          role="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          className="relative z-[1] grid h-5 w-5 place-items-center rounded text-muted hover:bg-panel-3 hover:text-text"
        >
          <Icon name={collapsed ? "chevron_right" : "expand_more"} size={16} />
        </span>
      ) : (
        <span className="w-5" />
      )}
      {node.type === "component" ? (
        <span className="grid h-[17px] w-[17px] shrink-0 place-items-center text-[13px] font-bold text-purple-500">◆</span>
      ) : (
        <Icon name={symbolName(spec.icon)} size={17} className={selected ? "text-accent" : "text-muted"} />
      )}
      <span
        className={`flex-1 truncate ${hidden ? "text-faint line-through" : ""} ${
          node.type === "component" ? "font-medium text-purple-600 dark:text-purple-300" : selected ? "font-medium" : ""
        }`}
      >
        {isRoot ? (rootLabel ?? t("Screen")) : node.name}
      </span>
      {showType && !isRoot && node.name.toLowerCase() !== spec.label.toLowerCase() && <span className="shrink-0 text-[11px] text-faint">{spec.label}</span>}
      {hasLogic && <Icon name="bolt" size={15} fill className="text-amber-500" />}
      {!isRoot && (
        <span
          role="button"
          title={t("Delete")}
          onClick={(e) => {
            e.stopPropagation();
            const st = useEditor.getState();
            let next: string | null = null;
            st.mutate((_, s) => {
              next = tree.deleteNode(s, node.id);
            });
            st.select(next);
          }}
          className="hidden h-6 w-6 place-items-center rounded-md text-faint hover:bg-panel hover:text-danger group-hover:grid"
        >
          <Icon name="delete" size={15} />
        </span>
      )}

      {/* "Shu yerga tushadi" chizig'i */}
      {(hover === "before" || hover === "after") && (
        <span
          className="pointer-events-none absolute right-1 z-[2] h-[2px] rounded-full bg-accent"
          style={{ left: left + 20, [hover === "before" ? "top" : "bottom"]: -1 }}
        >
          <span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full border-2 border-accent bg-panel" />
        </span>
      )}
    </div>
  );
}

export function TreeToggleButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return <IconButton icon="account_tree" title={open ? t("Hide tree") : t("Show tree")} active={open} onClick={onClick} />;
}
