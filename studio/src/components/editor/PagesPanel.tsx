"use client";

import { useEffect, useRef, useState } from "react";
import { create } from "zustand";

import { bridge } from "@/lib/bridge";
import { t } from "@/lib/i18n";
import { newId, walk, walkBlocks, type Project, type ScreenModel } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Icon } from "../ui";
import { NewScreenModal } from "./ProjectMenus";

/** Small screenshots of each page (captured from the live preview while you edit). */
export const useThumbs = create<{ map: Record<string, string>; projectId: string }>(() => ({ map: {}, projectId: "" }));

const thumbKey = (id: string) => `fs.thumbs.${id}`;

/** Thumbnails survive a reload: kept per project in localStorage (the last project's only, to stay small). */
function loadThumbs(projectId: string) {
  let map: Record<string, string> = {};
  try {
    map = JSON.parse(localStorage.getItem(thumbKey(projectId)) ?? "{}") as Record<string, string>;
  } catch {}
  useThumbs.setState({ map, projectId });
}

function saveThumb(projectId: string, screenId: string, png: string) {
  const map = { ...useThumbs.getState().map, [screenId]: `data:image/png;base64,${png}` };
  useThumbs.setState({ map });
  try {
    localStorage.setItem(thumbKey(projectId), JSON.stringify(map));
  } catch {}
}

const OPEN_KEY = "fs.ui.pages";

/** Keeps the current page's thumbnail fresh: captures the preview shortly after edits settle. */
export function useThumbCapture() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        const st = useEditor.getState();
        if (!st.project || st.running || st.tab !== "design" || !bridge.isReady) return;
        const id = st.screenId;
        const png = await bridge.capture(0.4);
        if (png && useEditor.getState().screenId === id) saveThumb(st.project.id, id, png);
      }, 1600);
    };
    const pid = useEditor.getState().project?.id;
    if (pid && useThumbs.getState().projectId !== pid) loadThumbs(pid);
    schedule();
    const off = useEditor.subscribe((s, prev) => {
      if (s.project !== prev.project || s.screenId !== prev.screenId || s.tab !== prev.tab || s.running !== prev.running) schedule();
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, []);
}

const pages = (p: Project) => p.screens.filter((s) => s.kind !== "component");

function duplicate(p: Project, src: ScreenModel): ScreenModel {
  const s = structuredClone(src);
  s.id = newId();
  const taken = new Set(p.screens.map((x) => x.name));
  let n = 2;
  while (taken.has(`${src.name}${n}`)) n++;
  s.name = `${src.name}${n}`;
  s.title = `${src.title || src.name} (${t("copy")})`;
  const ids = new Map<string, string>();
  for (const w of walk(s.root)) {
    const id = newId();
    ids.set(w.id, id);
    w.id = id;
  }
  s.events = Object.fromEntries(
    Object.entries(s.events).map(([k, stack]) => {
      const [nid, ev] = k.split(":");
      return [ids.has(nid) ? `${ids.get(nid)}:${ev}` : k, stack];
    }),
  );
  return s;
}

function removePage(id: string) {
  const st = useEditor.getState();
  if (!confirm(t("Delete the screen and its logic?"))) return;
  st.mutate((p) => {
    p.screens = p.screens.filter((s) => s.id !== id);
    p.navItems = (p.navItems ?? []).filter((x) => x.screen !== id);
    p.drawerItems = (p.drawerItems ?? []).filter((x) => x.screen !== id);
    for (const s of p.screens)
      for (const stack of Object.values(s.events))
        for (const b of stack.flatMap((x) => [...walkBlocks(x)])) if (b.type === "navigate" && b.fields.screen === id) delete b.fields.screen;
  });
  const p = useEditor.getState().project!;
  if (st.screenId === id) st.openScreen(pages(p)[0]?.id ?? p.screens[0].id);
}

/**
 * Pages manager (right panel, above the properties): every screen with a live thumbnail. Click to open, double-click to
 * rename, drag to reorder (the first page is where the app starts), ⋯ for more.
 */
/** `page` — the whole left panel (its own tab), else a collapsible section. */
export default function PagesPanel({ simple = false, page = false }: { simple?: boolean; page?: boolean }) {
  const project = useEditor((s) => s.project)!;
  const screenId = useEditor((s) => s.screenId);
  const thumbs = useThumbs((s) => s.map);
  const [open, setOpen] = useState(true);
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<{ from: number; over: number | null } | null>(null);
  const list = pages(project);
  const nav = new Set((project.navItems ?? []).map((x) => x.screen));
  const drawer = new Set((project.drawerItems ?? []).map((x) => x.screen));

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the user's layout
      if (localStorage.getItem(OPEN_KEY) === "0") setOpen(false);
    } catch {}
  }, []);
  const toggle = () =>
    setOpen((v) => {
      try {
        localStorage.setItem(OPEN_KEY, v ? "0" : "1");
      } catch {}
      return !v;
    });

  const reorder = (from: number, to: number) => {
    if (from === to || from + 1 === to) return;
    useEditor.getState().mutate((p) => {
      const ordered = pages(p);
      const [moved] = ordered.splice(from, 1);
      ordered.splice(to > from ? to - 1 : to, 0, moved);
      p.screens = [...ordered, ...p.screens.filter((s) => s.kind === "component")];
    });
  };

  const openPage = (id: string) => {
    const st = useEditor.getState();
    st.openScreen(id);
    if (st.tab !== "design") st.setTab("design");
  };

  const shown = open || page;
  return (
    <section className={page ? "flex min-h-0 flex-1 flex-col" : "shrink-0"}>
      <div className="flex h-10 shrink-0 items-center gap-1.5 pl-4 pr-2">
        <button onClick={page ? undefined : toggle} className="flex flex-1 items-center gap-1.5 text-left text-[11.5px] font-semibold uppercase tracking-wider text-muted hover:text-text">
          {!page && <Icon name={open ? "expand_more" : "chevron_right"} size={16} />}
          {t("Pages")}
          <span className="font-normal normal-case tracking-normal text-faint">{list.length}</span>
        </button>
        <button
          onClick={() => setCreating(true)}
          title={t("New screen")}
          className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-panel-3 hover:text-text"
        >
          <Icon name="add" size={18} />
        </button>
      </div>
      {shown && (
        <ul
          className={`${page ? "min-h-0 flex-1" : "max-h-[232px]"} overflow-auto px-2 pb-2`}
          onDragOver={(e) => drag && e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (drag && drag.over !== null) reorder(drag.from, drag.over);
            setDrag(null);
          }}
        >
          {list.map((s, i) => {
            const active = s.id === screenId;
            const label = s.title || s.name;
            return (
              <li
                key={s.id}
                draggable={renaming !== s.id}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", s.id);
                  setDrag({ from: i, over: null });
                }}
                onDragEnd={() => setDrag(null)}
                onDragOver={(e) => {
                  if (!drag) return;
                  e.preventDefault();
                  const r = e.currentTarget.getBoundingClientRect();
                  const over = e.clientY < r.top + r.height / 2 ? i : i + 1;
                  if (over !== drag.over) setDrag({ ...drag, over });
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu({ id: s.id, x: e.clientX, y: e.clientY });
                }}
                className="relative"
              >
                {drag && drag.over === i && <span className="absolute inset-x-1 -top-px h-0.5 rounded bg-accent" />}
                {drag && drag.over === list.length && i === list.length - 1 && <span className="absolute inset-x-1 -bottom-px h-0.5 rounded bg-accent" />}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => openPage(s.id)}
                  onDoubleClick={() => setRenaming(s.id)}
                  onKeyDown={(e) => e.key === "Enter" && openPage(s.id)}
                  className={`group flex cursor-pointer items-center gap-2.5 rounded-md px-1.5 py-1 ${active ? "bg-accent-soft" : "hover:bg-panel-3"} ${drag?.from === i ? "opacity-40" : ""}`}
                >
                  <span className={`grid h-[46px] w-[26px] shrink-0 place-items-center overflow-hidden rounded-[4px] border bg-panel-2 ${active ? "border-accent" : "border-line"}`}>
                    {thumbs[s.id] ? (
                      // eslint-disable-next-line @next/next/no-img-element -- data URL thumbnail
                      <img src={thumbs[s.id]} alt="" className="h-full w-full object-cover object-top" />
                    ) : (
                      <Icon name="smartphone" size={14} className="text-faint" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    {renaming === s.id ? (
                      <RenameInput
                        value={label}
                        onDone={(v) => {
                          setRenaming(null);
                          if (v && v !== label) useEditor.getState().mutate((p) => void (p.screens.find((x) => x.id === s.id)!.title = v));
                        }}
                      />
                    ) : (
                      <span className={`block truncate text-[13px] ${active ? "font-semibold text-accent-ink" : ""}`}>{label}</span>
                    )}
                    <span className="flex items-center gap-1.5 text-[11px] text-faint">
                      {!simple && <span className="truncate font-mono">{s.name}</span>}
                      {i === 0 && (
                        <span title={t("The app starts here")} className="flex items-center gap-0.5">
                          <Icon name="home" size={12} /> {simple && t("Start")}
                        </span>
                      )}
                      {nav.has(s.id) && <span title={t("In the bottom bar")}><Icon name="dock_to_bottom" size={12} /></span>}
                      {drawer.has(s.id) && <span title={t("In the side menu")}><Icon name="menu" size={12} /></span>}
                    </span>
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      const r = e.currentTarget.getBoundingClientRect();
                      setMenu({ id: s.id, x: r.right, y: r.bottom });
                    }}
                    title={t("More")}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded text-muted opacity-0 hover:bg-panel hover:text-text group-hover:opacity-100"
                  >
                    <Icon name="more_horiz" size={16} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {menu && <PageMenu id={menu.id} x={menu.x} y={menu.y} onRename={() => setRenaming(menu.id)} onClose={() => setMenu(null)} />}
      {creating && <NewScreenModal onClose={() => setCreating(false)} />}
    </section>
  );
}

function RenameInput({ value, onDone }: { value: string; onDone: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.select(), []);
  return (
    <input
      ref={ref}
      defaultValue={value}
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => onDone(e.target.value.trim())}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") onDone(value);
      }}
      className="h-6 w-full rounded border border-accent bg-panel px-1 text-[13px] outline-none"
    />
  );
}

function PageMenu({ id, x, y, onRename, onClose }: { id: string; x: number; y: number; onRename: () => void; onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const s = project.screens.find((x) => x.id === id);
  if (!s) return null;
  const list = pages(project);
  const index = list.indexOf(s);
  const inNav = (project.navItems ?? []).some((x) => x.screen === id);
  const mutate = useEditor.getState().mutate;
  const items: [string, string, () => void, boolean?][] = [
    ["edit", t("Rename"), onRename],
    [
      "content_copy",
      t("Duplicate"),
      () => {
        let copyId = "";
        mutate((p) => {
          const c = duplicate(p, s);
          copyId = c.id;
          p.screens.splice(p.screens.indexOf(p.screens.find((x) => x.id === id)!) + 1, 0, c);
        });
        useEditor.getState().openScreen(copyId);
      },
    ],
    [
      "home",
      t("Make it the start page"),
      () =>
        mutate((p) => {
          const page = p.screens.find((x) => x.id === id)!;
          p.screens = [page, ...p.screens.filter((x) => x !== page)];
        }),
      index === 0,
    ],
    [
      "dock_to_bottom",
      inNav ? t("Remove from the bottom bar") : t("Add to the bottom bar"),
      () =>
        mutate((p) => {
          const nav = p.navItems ?? [];
          if (inNav) p.navItems = nav.filter((x) => x.screen !== id);
          else {
            // A bottom bar needs at least two items: start with the first page when it is empty.
            const first = pages(p)[0];
            const base = nav.length === 0 && first && first.id !== id ? [{ label: first.title || first.name, icon: "home", screen: first.id }] : nav;
            p.navItems = [...base, { label: s.title || s.name, icon: "circle", screen: id }];
          }
        }),
    ],
    ["delete", t("Delete"), () => removePage(id), list.length <= 1],
  ];
  return (
    <>
      <div className="fixed inset-0 z-[70]" onClick={onClose} onContextMenu={(e) => (e.preventDefault(), onClose())} />
      <div className="fixed z-[71] w-56 rounded-lg border border-line bg-panel p-1 shadow-pop" style={{ left: Math.min(x, window.innerWidth - 232), top: Math.min(y, window.innerHeight - 220) }}>
        {items.map(([icon, label, run, disabled]) => (
          <button
            key={icon}
            disabled={disabled}
            onClick={() => {
              onClose();
              run();
            }}
            className={`flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px] disabled:opacity-40 ${icon === "delete" ? "text-danger hover:bg-danger/10" : "hover:bg-panel-3"}`}
          >
            <Icon name={icon} size={16} className={icon === "delete" ? "" : "text-muted"} />
            {label}
          </button>
        ))}
      </div>
    </>
  );
}
