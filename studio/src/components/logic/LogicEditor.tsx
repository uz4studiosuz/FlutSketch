"use client";

import * as Blockly from "blockly/core";
import * as Uz from "blockly/msg/uz";
import { useEffect, useRef, useState } from "react";

import { catalog, specOf, symbolName } from "@/lib/catalog";
import { SCREEN_INIT, walk } from "@/lib/model";
import { haptic } from "@/lib/haptics";
import { useEditor, useScreen } from "@/lib/store";
import { usedNames } from "@/lib/tree";
import { validateIdentifier } from "@/lib/model";

import { Button, Icon, IconButton, Modal } from "../ui";
import EventCodePanel from "./EventCodePanel";
import {
  RENDERER,
  buildFlyout,
  buildToolbox,
  ctx,
  defineBlocks,
  eventLabel,
  eventTitle,
  registerRenderer,
  stackToWorkspaceState,
  workspaceToStack,
} from "./blocks";
import { FsFlyout, attachTouchLongPress, flyoutLayout, lastHoldAt } from "./touchBlocks";

Blockly.setLocale(Uz as unknown as Record<string, string>);

const theme = Blockly.Theme.defineTheme("fsLight", {
  name: "fsLight",
  base: Blockly.Themes.Classic,
  componentStyles: {
    workspaceBackgroundColour: "#ffffff",
    toolboxBackgroundColour: "#ffffff",
    toolboxForegroundColour: "#17171c",
    flyoutBackgroundColour: "#f5f5f7",
    flyoutForegroundColour: "#74747f",
    flyoutOpacity: 1,
    scrollbarColour: "#c9c9d2",
    scrollbarOpacity: 0.7,
    insertionMarkerColour: "#000000",
    insertionMarkerOpacity: 0.2,
    cursorColour: "#6e56f8",
  },
  fontStyle: { family: "Inter, 'Segoe UI', Roboto, sans-serif", weight: "600", size: 10.5 },
});
const stateKey = (screenId: string, eventKey: string) => `${screenId}|${eventKey}`;

/** `compact` — telefon: chap panel o'rniga tepada hodisa tanlovi. */
export default function LogicEditor({ compact = false }: { compact?: boolean } = {}) {
  const screen = useScreen();
  const project = useEditor((s) => s.project)!;
  const eventKey = useEditor((s) => s.eventKey);
  const [addVar, setAddVar] = useState(false);
  // Hodisa kodi paneli: holat eslab qolinadi.
  const [showCode, setShowCode] = useState(() => {
    try {
      return localStorage.getItem("fs.ui.eventCode") === "1";
    } catch {
      return false;
    }
  });
  const toggleCode = (v: boolean) => {
    setShowCode(v);
    try {
      localStorage.setItem("fs.ui.eventCode", v ? "1" : "0");
    } catch {}
  };
  const host = useRef<HTMLDivElement>(null);
  const ws = useRef<Blockly.WorkspaceSvg | null>(null);
  const loading = useRef(false);
  const lastWritten = useRef<string>("");
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<(() => void) | null>(null);
  // Telefon palitrasi: tanlangan kategoriya va ochiq/yopiq holat.
  const [cat, setCat] = useState(catalog.blockCategories[0].key);
  const [paletteOpen, setPaletteOpen] = useState(true);
  const catRef = useRef(cat);
  useEffect(() => {
    catRef.current = cat;
  }, [cat]);
  const paletteRef = useRef<HTMLDivElement>(null);
  const [paletteW, setPaletteW] = useState(200);

  const key = stateKey(screen.id, eventKey);
  const validEvent = eventKey === SCREEN_INIT || [...walk(screen.root)].some((n) => n.id === eventKey.split(":")[0]);

  // Dropdownlar uchun kontekst
  ctx.project = project;
  ctx.screen = screen;
  ctx.eventLabel = eventLabel(screen, eventKey);

  // Ish maydonini bir marta yaratish
  useEffect(() => {
    registerRenderer();
    defineBlocks();
    // Ingichka scrollbar (aks holda bo'sh maydonda katta kulrang ustun bo'lib ko'rinadi).
    Blockly.Scrollbar.scrollbarThickness = 8;
    if (compact) {
      flyoutLayout.width = Math.round(Math.min(Math.max(host.current!.clientWidth * 0.5, 160), 280));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- kenglik DOM dan bir marta o'lchanadi
      setPaletteW(flyoutLayout.width);
    }
    const w = Blockly.inject(host.current!, {
      toolbox: compact ? buildFlyout(catRef.current) : buildToolbox(),
      ...(compact ? { toolboxPosition: "end", plugins: { flyoutsVerticalToolbox: FsFlyout } } : {}),
      renderer: RENDERER,
      theme,
      trashcan: true,
      maxTrashcanContents: 0,
      sounds: false,
      move: { scrollbars: true, drag: true, wheel: true },
      zoom: { controls: true, wheel: false, startScale: compact ? 0.85 : 1, maxScale: 2, minScale: 0.4, scaleSpeed: 1.15, pinch: true },
      grid: { spacing: 20, length: 2, colour: "#e3e3e9", snap: true },
    });
    w.registerButtonCallback("ADD_VAR", () => setAddVar(true));
    w.addChangeListener((e) => {
      if (loading.current) return;
      // Sezgi: blok olinganda — tiq, boshqa blokka ulanganda — chiq.
      if (e.type === Blockly.Events.BLOCK_DRAG && (e as Blockly.Events.BlockDrag).isStart && Date.now() - lastHoldAt > 1500)
        haptic("pick");
      if (e.type === Blockly.Events.BLOCK_MOVE && (e as Blockly.Events.BlockMove).reason?.includes("connect")) haptic("snap");
      if (e.isUiEvent) return;
      // Hodisa kaliti o'zgarish paytida olinadi (keyin boshqa hodisaga o'tilsa ham to'g'ri saqlansin).
      const st = useEditor.getState();
      const target = { screenId: st.screenId, eventKey: st.eventKey };
      clearTimeout(saveTimer.current);
      pending.current = () => save(target);
      saveTimer.current = setTimeout(flushPending, 120);
    });
    ws.current = w;
    // Telefonda bloklar faqat uzoq bosib sudraladi.
    const detach = compact ? attachTouchLongPress(host.current!, () => haptic("pick")) : () => {};
    return () => {
      detach();
      clearTimeout(saveTimer.current);
      w.dispose();
      ws.current = null;
    };
  }, [compact]);

  // Palitra: kategoriya almashganda ro'yxatni yangilash.
  useEffect(() => {
    const w = ws.current;
    if (!w || !compact) return;
    w.updateToolbox(buildFlyout(cat));
    w.getFlyout()?.scrollToStart();
  }, [cat, compact]);

  // Palitra: kategoriyalar paneli balandligi -> flyout tepasi; ochish/yopish.
  useEffect(() => {
    const w = ws.current;
    if (!w || !compact) return;
    const sync = () => {
      flyoutLayout.top = paletteOpen ? (paletteRef.current?.offsetHeight ?? 0) : 0;
      const f = w.getFlyout();
      if (f) {
        if (f.isVisible() !== paletteOpen) {
          f.setVisible(paletteOpen);
          if (paletteOpen) w.updateToolbox(buildFlyout(catRef.current));
        }
        f.position();
      }
      Blockly.svgResize(w);
    };
    sync();
    const ro = new ResizeObserver(sync);
    if (paletteRef.current) ro.observe(paletteRef.current);
    return () => ro.disconnect();
  }, [paletteOpen, compact]);

  function flushPending() {
    clearTimeout(saveTimer.current);
    const fn = pending.current;
    pending.current = null;
    fn?.();
  }

  function save(target: { screenId: string; eventKey: string }) {
    const w = ws.current;
    if (!w) return;
    const k = stateKey(target.screenId, target.eventKey);
    const state = Blockly.serialization.workspaces.save(w);
    const stack = workspaceToStack(w);
    lastWritten.current = JSON.stringify(state);
    useEditor.getState().mutate((p) => {
      const s = p.screens.find((x) => x.id === target.screenId);
      if (!s) return;
      s.events[target.eventKey] = stack;
      p.blockly = { ...(p.blockly ?? {}), [k]: state };
    }, `blockly:${k}`);
  }

  // Hodisa/ekran almashganda yoki tashqaridan (undo) o'zgarganda yuklash
  const saved = project.blockly?.[key];
  const stack = screen.events[eventKey];
  useEffect(() => {
    const w = ws.current;
    if (!w || !validEvent) return;
    // Oldingi hodisadagi saqlanmagan o'zgarish bo'lsa — avval o'shani yozamiz.
    const hadPending = pending.current !== null;
    flushPending();
    const json = saved ? JSON.stringify(saved) : "";
    if (hadPending && json === lastWritten.current) return;
    if (json && json === lastWritten.current) return;
    loading.current = true;
    try {
      Blockly.Events.disable();
      w.clear();
      Blockly.serialization.workspaces.load((saved as object) ?? stackToWorkspaceState(stack ?? []), w);
      // Shlyapa yozuvi har doim joriy nomni ko'rsatsin.
      w.getBlockById("hat")?.setFieldValue(eventLabel(screen, eventKey), "LABEL");
      w.getTopBlocks(false).find((b) => b.type === "fs_event")?.setFieldValue(eventLabel(screen, eventKey), "LABEL");
    } finally {
      Blockly.Events.enable();
      loading.current = false;
    }
    lastWritten.current = json;
    // Hodisa sarlavhasini ko'rinadigan maydonning yuqori-chap burchagiga qo'yamiz.
    const hatBlock = w.getTopBlocks(false).find((b) => b.type === "fs_event");
    if (hatBlock) {
      const xy = hatBlock.getRelativeToSurfaceXY();
      w.scroll(32 - xy.x * w.scale, 32 - xy.y * w.scale);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, saved, validEvent]);

  // Toolbox dagi dropdownlar yangi o'zgaruvchi/widgetlarni ko'rsatsin
  useEffect(() => {
    if (compact) ws.current?.updateToolbox(buildFlyout(catRef.current));
    else ws.current?.refreshToolboxSelection();
  }, [screen.variables, screen.root, compact]);

  // Panel o'lchami o'zgarganda
  useEffect(() => {
    const el = host.current!;
    const ro = new ResizeObserver(() => ws.current && Blockly.svgResize(ws.current));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className={`flex h-full ${compact ? "min-h-0 flex-1 flex-col" : ""}`}>
      {compact ? (
        <EventPicker onAddVar={() => setAddVar(true)} codeOpen={showCode} onCode={() => toggleCode(!showCode)} />
      ) : (
        <EventsPanel onAddVar={() => setAddVar(true)} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* isolate: Blockly ichki z-index lari (toolbox 70) modal va panellar ustiga chiqmasin */}
        <div className="relative isolate min-h-0 flex-1">
          <div ref={host} className="absolute inset-0" />
          {!validEvent && (
            <div className="absolute inset-0 grid place-items-center bg-bg text-muted">Chapdan hodisani tanlang</div>
          )}
          {validEvent && !showCode && !compact && (
            <button
              onClick={() => toggleCode(true)}
              className="absolute right-4 top-3 z-10 flex h-8 items-center gap-1.5 rounded-[10px] border border-line-strong bg-panel px-3 text-[12px] font-medium shadow-card hover:bg-panel-2"
            >
              <Icon name="code" size={17} className="text-accent" /> Kodni ko&apos;rish
            </button>
          )}
          {compact && validEvent && (
            <BlockPalette
              ref={paletteRef}
              open={paletteOpen}
              width={paletteW}
              cat={cat}
              onCat={(k) => {
                haptic("tap");
                setCat(k);
              }}
              onToggle={() => setPaletteOpen(!paletteOpen)}
            />
          )}
        </div>
        {validEvent && showCode && (
          <div className="h-[38%] min-h-[180px] shrink-0">
            <EventCodePanel onClose={() => toggleCode(false)} />
          </div>
        )}
      </div>
      {addVar && <AddVarModal onClose={() => setAddVar(false)} />}
    </div>
  );
}

/**
 * Sketchware uslubidagi palitra sarlavhasi: o'ng tomonda, rangli kategoriyalar
 * to'ri. Ostidagi bloklar ro'yxati — Blockly flyout (FsFlyout).
 */
function BlockPalette({
  ref,
  open,
  width,
  cat,
  onCat,
  onToggle,
}: {
  ref: React.Ref<HTMLDivElement>;
  open: boolean;
  width: number;
  cat: string;
  onCat: (k: string) => void;
  onToggle: () => void;
}) {
  if (!open) {
    return (
      <button
        onClick={onToggle}
        className="absolute right-3 top-3 z-10 flex h-9 items-center gap-1.5 rounded-full bg-text px-3.5 text-[12px] font-semibold text-white shadow-pop"
      >
        <Icon name="extension" size={17} fill /> Bloklar
      </button>
    );
  }
  return (
    <div ref={ref} className="absolute right-0 top-0 z-10 border-b border-l border-line bg-[#f5f5f7] p-1.5" style={{ width }}>
      <div className="mb-1 flex items-center pl-1">
        <span className="flex-1 text-[11px] font-semibold uppercase tracking-wide text-muted">Bloklar</span>
        <button onClick={onToggle} title="Palitrani yopish" className="grid h-6 w-6 place-items-center rounded-md text-muted active:bg-panel-3">
          <Icon name="chevron_right" size={18} />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {catalog.blockCategories.map((c) => {
          const active = c.key === cat;
          return (
            <button
              key={c.key}
              onClick={() => onCat(c.key)}
              className={`flex h-8 min-w-0 items-center gap-1 rounded-md pl-1 pr-1 text-left text-[11px] font-semibold leading-tight tracking-[-0.01em] transition active:scale-[0.97] ${
                active ? "text-white shadow-card" : "bg-panel text-text"
              }`}
              style={active ? { background: c.color } : undefined}
            >
              <span className="h-5 w-1 shrink-0 rounded-full" style={{ background: active ? "rgb(255 255 255 / 0.7)" : c.color }} />
              <span className="truncate">{c.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Telefon uchun: hodisa tanlash ro'yxati va o'zgaruvchi qo'shish. */
function EventPicker({ onAddVar, codeOpen, onCode }: { onAddVar: () => void; codeOpen: boolean; onCode: () => void }) {
  const screen = useScreen();
  const eventKey = useEditor((s) => s.eventKey);
  const openEvent = useEditor((s) => s.openEvent);
  const items: [string, string][] = [[SCREEN_INIT, eventTitle(screen, SCREEN_INIT)]];
  for (const n of walk(screen.root))
    for (const e of specOf(n.type).events) items.push([`${n.id}:${e.key}`, eventTitle(screen, `${n.id}:${e.key}`)]);
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-line bg-panel px-3 py-2">
      <Icon name="bolt" size={20} className="shrink-0 text-amber-500" fill />
      <select className="field !h-10 min-w-0 flex-1" value={eventKey} onChange={(e) => openEvent(e.target.value)}>
        {items.map(([k, label]) => (
          <option key={k} value={k}>
            {label}
            {screen.events[k]?.length ? ` (${screen.events[k].length})` : ""}
          </option>
        ))}
      </select>
      <IconButton icon="data_object" title="O'zgaruvchi qo'shish" onClick={onAddVar} size={40} className="border border-line-strong" />
      <IconButton icon="code" title="Hodisa kodi" onClick={onCode} active={codeOpen} size={40} className="border border-line-strong" />
    </div>
  );
}

function EventsPanel({ onAddVar }: { onAddVar: () => void }) {
  const screen = useScreen();
  const eventKey = useEditor((s) => s.eventKey);
  const { openEvent, mutate } = useEditor.getState();
  const items: [string, string, string][] = [[SCREEN_INIT, eventTitle(screen, SCREEN_INIT), "smartphone"]];
  for (const n of walk(screen.root))
    for (const e of specOf(n.type).events)
      items.push([`${n.id}:${e.key}`, eventTitle(screen, `${n.id}:${e.key}`), symbolName(specOf(n.type).icon)]);

  const typeLabel: Record<string, string> = { number: "Number", text: "String", bool: "Boolean", list: "List" };

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-panel">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4 text-[13px] font-semibold">
        <Icon name="bolt" size={18} className="text-muted" /> Hodisalar
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-2">
        {items.map(([k, label, icon]) => {
          const count = screen.events[k]?.length ?? 0;
          return (
            <button
              key={k}
              onClick={() => openEvent(k)}
              className={`flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
                eventKey === k ? "bg-accent-soft font-medium text-accent-ink" : "text-text hover:bg-panel-3"
              }`}
            >
              <Icon name={icon} size={17} className={eventKey === k ? "text-accent" : "text-muted"} />
              <span className="flex-1 truncate">{label}</span>
              {count > 0 && <span className="rounded-md bg-amber-50 px-1.5 text-[11px] font-medium text-amber-600">{count}</span>}
            </button>
          );
        })}
      </div>
      <div className="max-h-[42%] overflow-auto border-t border-line p-2">
        <div className="flex h-8 items-center gap-2 px-2 text-[13px] font-semibold">
          <span className="flex-1">O&apos;zgaruvchilar</span>
          <IconButton icon="add" title="O'zgaruvchi qo'shish" onClick={onAddVar} size={28} />
        </div>
        {screen.variables.length === 0 && <p className="px-2 pb-2 text-[12px] text-muted">Hali yo&apos;q</p>}
        {screen.variables.map((v) => (
          <div key={v.name} className="group flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] hover:bg-panel-3">
            <span className="rounded bg-[#EE7D16] px-1.5 py-px text-[10px] font-semibold text-white">{typeLabel[v.type]}</span>
            <span className="flex-1 truncate font-medium">
              {v.name} <span className="font-normal text-muted">= {v.initial || "—"}</span>
            </span>
            <button
              title="O'chirish"
              className="hidden text-muted hover:text-danger group-hover:block"
              onClick={() =>
                mutate((p, s) => {
                  s.variables = s.variables.filter((x) => x.name !== v.name);
                  for (const st of Object.values(s.events))
                    for (const b of st) {
                      const visit = (x: typeof b) => {
                        if (x.fields.var === v.name) delete x.fields.var;
                        Object.values(x.inputs).forEach(visit);
                        Object.values(x.stacks).forEach((l) => l.forEach(visit));
                      };
                      visit(b);
                    }
                  // Blockly holatlari stekdan qayta quriladi.
                  if (p.blockly) for (const k of Object.keys(p.blockly)) if (k.startsWith(`${s.id}|`)) delete p.blockly[k];
                })
              }
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
      </div>
    </aside>
  );
}

function AddVarModal({ onClose }: { onClose: () => void }) {
  const screen = useScreen();
  const [name, setName] = useState("");
  const [type, setType] = useState("number");
  const [initial, setInitial] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const hints: Record<string, string> = { number: "0", text: "Salom", bool: "true yoki false", list: "olma, nok, 3" };
  const submit = () => {
    const n = name.trim();
    const e = validateIdentifier(n) ?? (usedNames(screen).has(n) ? "Bu nom band" : null);
    if (e) return setErr(e);
    useEditor.getState().mutate((_, s) => void s.variables.push({ name: n, type, initial: initial.trim() }));
    onClose();
  };
  return (
    <Modal
      title="Yangi o'zgaruvchi"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Bekor</Button>
          <Button variant="primary" onClick={submit}>Qo&apos;shish</Button>
        </>
      }
    >
      <label className="block">
        <span className="field-label">Nomi</span>
        <input className="field" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        {err && <span className="mt-1 block text-[12px] text-danger">{err}</span>}
      </label>
      <div className="grid grid-cols-4 gap-1 rounded-lg bg-panel-2 p-1">
        {(
          [
            ["number", "Son"],
            ["text", "Matn"],
            ["bool", "Ha/Yo'q"],
            ["list", "Ro'yxat"],
          ] as const
        ).map(([t, l]) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`rounded-md py-1.5 text-[13px] ${type === t ? "bg-accent text-white" : "text-muted hover:text-text"}`}
          >
            {l}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="field-label">Boshlang&apos;ich qiymat</span>
        <input className="field" value={initial} placeholder={hints[type]} onChange={(e) => setInitial(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      </label>
    </Modal>
  );
}
