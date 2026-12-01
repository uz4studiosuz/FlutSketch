"use client";

import * as Blockly from "blockly/core";
import { useEffect, useRef, useState } from "react";

import { catalog, setCustomBlocks, specOf, symbolName } from "@/lib/catalog";
import { SCREEN_FAB, SCREEN_INIT, allVars, removeVariable, walk } from "@/lib/model";
import { haptic } from "@/lib/haptics";
import { useEditor, useScreen } from "@/lib/store";
import { isDark, useDark } from "@/lib/theme";
import { useDebug } from "@/lib/debug";

import { Icon, IconButton } from "../ui";
import { BlockMakerModal, CodeEditModal } from "./BlockMaker";
import ActionFlow from "./ActionFlow";
import AddVarModal from "./AddVarModal";
import BlocklyDialogs from "./BlocklyDialogs";
import EventCodePanel from "./EventCodePanel";
import {
  RENDERER,
  blocklyTheme,
  buildFlyout,
  buildToolbox,
  defineCustomBlocks,
  ctx,
  defineBlocks,
  eventLabel,
  eventTitle,
  registerRenderer,
  stackToWorkspaceState,
  workspaceToStack,
} from "./blocks";
import { FsFlyout, FsMetrics, attachFlyoutPan, attachTouchLongPress, flyoutLayout, lastHoldAt, panFlyout, showFlyout } from "./touchBlocks";

import { t } from "@/lib/i18n";

let breakpointMenu = false;
/** "Add breakpoint" in the block context menu (debugger). */
function registerBreakpointMenu() {
  if (breakpointMenu) return;
  breakpointMenu = true;
  Blockly.ContextMenuRegistry.registry.register({
    id: "fs_breakpoint",
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: (scope) => (useDebug.getState().breakpoints.includes(scope.block?.id ?? "") ? `● ${t("Remove breakpoint")}` : `● ${t("Add breakpoint")}`),
    preconditionFn: (scope) => (scope.block && scope.block.type !== "fs_event" && !scope.block.outputConnection ? "enabled" : "hidden"),
    callback: (scope) => {
      if (scope.block) useDebug.getState().toggleBreakpoint(scope.block.id);
    },
    weight: 300,
  });
}

type DropZone = "duplicate" | "delete" | "collection";

const stateKey = (screenId: string, eventKey: string) => `${screenId}|${eventKey}`;

/** `compact` — telefon: chap panel o'rniga tepada hodisa tanlovi. */
/** Telefon palitrasi: o'ngdagi kategoriyalar ustuni kengligi. */
const CAT_W = 128;

export default function LogicEditor({
  compact = false,
  onPreview,
  onBack,
}: { compact?: boolean; onPreview?: () => void; onBack?: () => void } = {}) {
  const screen = useScreen();
  const project = useEditor((s) => s.project)!;
  const eventKey = useEditor((s) => s.eventKey);
  const [addVar, setAddVar] = useState(false);
  const [maker, setMaker] = useState(false);
  const [codeEdit, setCodeEdit] = useState<{ value: string; done: (v: string) => void } | null>(null);
  // Hodisa kodi paneli: holat eslab qolinadi.
  const [showCode, setShowCode] = useState(() => {
    try {
      // Telefonda kod to'liq ekranda ochiladi — o'z-o'zidan ochilmasin.
      return !compact && localStorage.getItem("fs.ui.eventCode") === "1";
    } catch {
      return false;
    }
  });
  const toggleCode = (v: boolean) => {
    setShowCode(v);
    if (compact) return;
    try {
      localStorage.setItem("fs.ui.eventCode", v ? "1" : "0");
    } catch {}
  };
  const host = useRef<HTMLDivElement>(null);
  const ws = useRef<Blockly.WorkspaceSvg | null>(null);
  const [view, setViewState] = useState<"blocks" | "flow">(() => {
    try {
      return localStorage.getItem("fs.ui.logicView") === "flow" ? "flow" : "blocks";
    } catch {
      return "blocks";
    }
  });
  const setView = (v: "blocks" | "flow") => {
    setViewState(v);
    try {
      localStorage.setItem("fs.ui.logicView", v);
    } catch {}
  };
  const dark = useDark();
  useEffect(() => {
    ws.current?.setTheme(blocklyTheme(dark));
  }, [dark]);

  // Debugger: highlight the block that is running / paused; mark breakpoints.
  const trace = useDebug((s) => (s.enabled || s.paused ? s.trace : null));
  const breakpoints = useDebug((s) => s.breakpoints);
  const eventKeyForMarks = useEditor((s) => `${s.screenId}|${s.eventKey}`);
  useEffect(() => {
    const w = ws.current;
    if (!w) return;
    w.highlightBlock(trace && w.getBlockById(trace) ? trace : null);
  }, [trace]);
  useEffect(() => {
    const w = ws.current;
    if (!w) return;
    for (const b of w.getAllBlocks(false)) {
      const svg = (b as Blockly.BlockSvg).getSvgRoot?.();
      svg?.classList.toggle("fs-breakpoint", breakpoints.includes(b.id));
    }
  }, [breakpoints, eventKeyForMarks]);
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
  const [panelH, setPanelH] = useState(260);
  // Blok sudralayotganda palitra yashiriladi (Sketchware kabi).
  const [dragHide, setDragHide] = useState(false);
  const lastPointer = useRef<{ x: number; y: number }>({ x: -1, y: -1 });
  const zonesRef = useRef<HTMLDivElement>(null);
  const [overZone, setOverZone] = useState<DropZone | null>(null);

  // Track the pointer while a block is dragged (for the action zones).
  useEffect(() => {
    if (!dragHide) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the hover when the drag ends
      setOverZone(null);
      return;
    }
    const move = (e: PointerEvent) => {
      lastPointer.current = { x: e.clientX, y: e.clientY };
      setOverZone(zoneAt(lastPointer.current));
    };
    window.addEventListener("pointermove", move, true);
    return () => window.removeEventListener("pointermove", move, true);
  }, [dragHide]);

  /** Which action zone is under the point (null — none). */
  const zoneAt = (pt: { x: number; y: number }): DropZone | null => {
    const root = zonesRef.current;
    if (!root) return null;
    for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-zone]"))) {
      const r = el.getBoundingClientRect();
      if (pt.x >= r.left && pt.x <= r.right && pt.y >= r.top && pt.y <= r.bottom) return el.dataset.zone as DropZone;
    }
    return null;
  };

  /** Where the dragged block was before the drag (to put it back after Duplicate / Save). */
  const dragOrigin = useRef<{ id: string; parentId?: string; input?: string; xy?: Blockly.utils.Coordinate } | null>(null);

  const restoreOrigin = (w: Blockly.WorkspaceSvg, block: Blockly.BlockSvg) => {
    const o = dragOrigin.current;
    if (!o || o.id !== block.id) return;
    const parent = o.parentId ? w.getBlockById(o.parentId) : null;
    const conn = parent ? (o.input ? parent.getInput(o.input)?.connection : parent.nextConnection) : null;
    const own = block.outputConnection ?? block.previousConnection;
    if (conn && own && !conn.targetBlock()) conn.connect(own);
    else if (o.xy) block.moveTo(o.xy);
  };

  const dropAction = (w: Blockly.WorkspaceSvg, id: string, zone: DropZone) => {
    const block = w.getBlockById(id);
    if (!block || block.type === "fs_event") return;
    Blockly.Events.setGroup(true);
    try {
      if (zone === "delete") {
        // The whole dragged stack goes.
        block.dispose(false, true);
        haptic("drop");
        return;
      }
      // Whole dragged stack (the block and everything under it).
      const state = Blockly.serialization.blocks.save(block, { addNextBlocks: true, saveIds: false, addCoordinates: false });
      restoreOrigin(w, block);
      if (!state) return;
      if (zone === "duplicate") {
        const copy = Blockly.serialization.blocks.append(state, w) as Blockly.BlockSvg;
        // Under the original's stack, then scrolled into view.
        const root = block.getRootBlock();
        const rb = root.getBoundingRectangle();
        copy.moveTo(new Blockly.utils.Coordinate(block.getRelativeToSurfaceXY().x, rb.bottom + 32));
        copy.select();
        w.scrollBoundsIntoView(copy.getBoundingRectangle(), 24);
        haptic("snap");
      } else {
        useEditor.getState().mutate((p) => void (p.blockCollection ??= []).push({ id: Date.now().toString(36), state: state as unknown as Record<string, unknown> }));
        useEditor.getState().log(t("Saved to your collection — find it under \"My blocks\""));
        haptic("snap");
      }
    } finally {
      Blockly.Events.setGroup(false);
    }
  };

  const key = stateKey(screen.id, eventKey);
  const validEvent =
    eventKey === SCREEN_INIT ||
    (eventKey === SCREEN_FAB && !!screen.fabIcon) ||
    [...walk(screen.root)].some((n) => n.id === eventKey.split(":")[0]);

  // Dropdownlar uchun kontekst
  ctx.project = project;
  ctx.screen = screen;
  ctx.eventLabel = eventLabel(screen, eventKey);
  ctx.editCode = (value, done) => setCodeEdit({ value, done });
  // Block Maker bloklari ish maydoni yuklanishidan oldin aniqlanishi kerak.
  if (setCustomBlocks(project.customBlocks)) defineCustomBlocks(project.customBlocks);

  // Ish maydonini bir marta yaratish
  useEffect(() => {
    registerRenderer();
    registerBreakpointMenu();
    defineBlocks();
    // Ingichka scrollbar (aks holda bo'sh maydonda katta kulrang ustun bo'lib ko'rinadi).
    Blockly.Scrollbar.scrollbarThickness = 8;
    if (compact) {
      flyoutLayout.width = Math.max(120, host.current!.clientWidth - CAT_W);
      flyoutLayout.height = Math.round(Math.min(Math.max(host.current!.clientHeight * 0.42, 200), 340));
      flyoutLayout.hidden = false;
    }
    const w = Blockly.inject(host.current!, {
      toolbox: compact ? buildFlyout(catRef.current) : buildToolbox(),
      ...(compact ? { toolboxPosition: "end", plugins: { flyoutsVerticalToolbox: FsFlyout, metricsManager: FsMetrics } } : {}),
      renderer: RENDERER,
      theme: blocklyTheme(isDark()),
      // Trash can / zoom buttons replaced by the drag action bar (and pinch / Ctrl+wheel zoom).
      trashcan: false,
      media: "/blockly-media/",
      maxTrashcanContents: 0,
      sounds: false,
      move: { scrollbars: true, drag: true, wheel: true },
      zoom: { controls: false, wheel: !compact, startScale: compact ? 0.85 : 1, maxScale: 2, minScale: 0.4, scaleSpeed: 1.15, pinch: true },
      grid: { spacing: 20, length: 2, colour: "#e3e3e9", snap: true },
    });
    w.registerButtonCallback("ADD_VAR", () => setAddVar(true));
    w.registerButtonCallback("MAKE_BLOCK", () => setMaker(true));
    w.addChangeListener((e) => {
      if (loading.current) return;
      // Sezgi: blok olinganda — tiq, boshqa blokka ulanganda — chiq.
      if (e.type === Blockly.Events.BLOCK_DRAG) {
        const de = e as Blockly.Events.BlockDrag;
        const start = !!de.isStart;
        if (start && Date.now() - lastHoldAt > 1500) haptic("pick");
        if (start && de.blockId) dragOrigin.current = { id: de.blockId };
        // Dropped on one of the action zones (Duplicate / Delete / Save to collection)?
        if (!start && de.blockId) {
          const zone = zoneAt(lastPointer.current);
          if (zone) setTimeout(() => dropAction(w, de.blockId!, zone), 0);
        }
      }
      if (e.type === Blockly.Events.BLOCK_MOVE) {
        const me = e as Blockly.Events.BlockMove;
        if (me.reason?.includes("connect")) haptic("snap");
        // First move of the dragged block = where it came from.
        const o = dragOrigin.current;
        if (o && o.id === me.blockId && !o.parentId && !o.xy) {
          if (me.oldParentId) Object.assign(o, { parentId: me.oldParentId, input: me.oldInputName });
          else if (me.oldCoordinate) o.xy = me.oldCoordinate;
        }
      }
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
    const detachPan = compact ? attachFlyoutPan(host.current!, () => ws.current) : () => {};
    return () => {
      detach();
      detachPan();
      clearTimeout(saveTimer.current);
      w.dispose();
      ws.current = null;
    };
    // The workspace is created once per layout; dropAction only reads refs and stores.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compact]);

  // Palitra: kategoriya almashganda ro'yxatni yangilash.
  useEffect(() => {
    const w = ws.current;
    if (!w || !compact) return;
    w.updateToolbox(buildFlyout(cat));
    w.getFlyout()?.scrollToStart();
  }, [cat, compact]);

  // Palitra: pastki panel o'lchami (maydon balandligiga qarab), ochish/yopish.
  useEffect(() => {
    const w = ws.current;
    const el = host.current;
    if (!w || !el || !compact) return;
    const sync = () => {
      flyoutLayout.width = Math.max(120, el.clientWidth - CAT_W);
      flyoutLayout.height = Math.round(Math.min(Math.max(el.clientHeight * 0.42, 200), 340));
      setPanelH(flyoutLayout.height);
      const f = w.getFlyout();
      if (f) {
        if (f.isVisible() !== paletteOpen) {
          f.setVisible(paletteOpen);
          if (paletteOpen) w.updateToolbox(buildFlyout(catRef.current));
        }
        showFlyout(f, paletteOpen && !flyoutLayout.hidden);
        f.position();
      }
      Blockly.svgResize(w);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [paletteOpen, compact]);

  // Sudrash boshlanishi/tugashi: Blockly sudralayotgan blokka `blocklyDragging` klassini qo'yadi.
  // On desktop too: the action zones (duplicate / save / delete) show while a block is dragged.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const mo = new MutationObserver(() => setDragHide(!!el.querySelector(".blocklyDragging")));
    mo.observe(el, { subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);

  // Sudrash paytida palitrani ko'rinmas qilamiz (o'chirish zonasi ham o'chadi).
  useEffect(() => {
    if (!compact) return;
    flyoutLayout.hidden = dragHide;
    showFlyout(ws.current?.getFlyout(), paletteOpen && !dragHide);
  }, [dragHide, compact, paletteOpen]);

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
  }, [screen.variables, screen.root, project.globals, compact]);

  // Block Maker bloklari o'zgarganda toolbox ni yangilash.
  useEffect(() => {
    const w = ws.current;
    if (!w) return;
    w.updateToolbox(compact ? buildFlyout(catRef.current) : buildToolbox());
  }, [project.customBlocks, project.blockCollection, compact]);

  // Panel o'lchami o'zgarganda
  useEffect(() => {
    const el = host.current!;
    // Panels opening / closing (live preview, code) change the size: re-measure (next frame too —
    // the layout settles after the panel animates), so the scrollbars stay at the edge.
    const resize = () => {
      if (!ws.current) return;
      Blockly.svgResize(ws.current);
      requestAnimationFrame(() => ws.current && Blockly.svgResize(ws.current));
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    if (el.parentElement) ro.observe(el.parentElement);
    window.addEventListener("resize", resize);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div className={`flex h-full ${compact ? "min-h-0 flex-1 flex-col" : ""}`}>
      {compact ? (
        <EventPicker onAddVar={() => setAddVar(true)} onCode={() => toggleCode(true)} onPreview={onPreview} onBack={onBack} />
      ) : (
        <EventsPanel onAddVar={() => setAddVar(true)} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* isolate: Blockly ichki z-index lari (toolbox 70) modal va panellar ustiga chiqmasin */}
        <div className="relative isolate min-h-0 flex-1">
          <div ref={host} className="absolute inset-0" />
          {/* Drag action bar: drop a block on a zone to duplicate, delete or save it. */}
          <div
            ref={zonesRef}
            className={`pointer-events-none absolute inset-x-0 top-0 z-[95] flex justify-center p-2 transition duration-150 ${dragHide ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"}`}
          >
            <div className="flex w-full max-w-md gap-1 rounded-lg border border-line bg-panel/95 p-1 shadow-sm backdrop-blur">
              {(
                [
                  ["duplicate", "content_copy", t("Duplicate")],
                  ["collection", "bookmark_add", t("Save to collection")],
                  ["delete", "delete", t("Delete")],
                ] as const
              ).map(([k, icon, label]) => (
                <div
                  key={k}
                  data-zone={k}
                  className={`flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md border text-[12px] font-medium transition-colors ${
                    overZone === k
                      ? k === "delete"
                        ? "border-danger/50 bg-danger/10 text-danger"
                        : "border-text/30 bg-panel-3 text-text"
                      : "border-transparent text-muted"
                  }`}
                >
                  <Icon name={icon} size={17} />
                  <span className="truncate">{label}</span>
                </div>
              ))}
            </div>
          </div>
          {!validEvent && (
            <div className="absolute inset-0 grid place-items-center bg-bg text-muted">{t("Choose an event on the left")}</div>
          )}
          {validEvent && view === "flow" && <ActionFlow onOpenBlocks={() => setView("blocks")} />}
          {validEvent && (
            <div className="absolute left-1/2 top-2 z-[90] flex -translate-x-1/2 md:top-3 rounded-md border border-line bg-panel p-0.5 text-[12px] font-medium shadow-card">
              {(
                [
                  ["blocks", "extension", t("Blocks")],
                  ["flow", "account_tree", t("Action flow")],
                ] as const
              ).map(([k, icon, label]) => (
                <button
                  key={k}
                  onClick={() => setView(k)}
                  className={`flex h-7 items-center gap-1.5 rounded-lg px-2.5 ${view === k ? "bg-panel-3 text-text" : "text-muted hover:text-text"}`}
                >
                  <Icon name={icon} size={15} />
                  {label}
                </button>
              ))}
            </div>
          )}
          {validEvent && !showCode && !compact && (
            <button
              onClick={() => toggleCode(true)}
              className="absolute right-4 top-3 z-10 flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-panel px-3 text-[12px] font-medium shadow-card hover:bg-panel-2"
            >
              <Icon name="code" size={17} className="text-accent" /> {t("View code")}
            </button>
          )}
          {compact && validEvent && (
            <BlockPalette
              open={paletteOpen}
              hidden={dragHide}
              height={panelH}
              cat={cat}
              onCat={(k) => {
                haptic("tap");
                setCat(k);
              }}
              onToggle={() => setPaletteOpen(!paletteOpen)}
              onPan={(dx) => panFlyout(ws.current, dx)}
            />
          )}
        </div>
        {validEvent && showCode && !compact && (
          <div className="h-[38%] min-h-[180px] shrink-0">
            <EventCodePanel onClose={() => toggleCode(false)} />
          </div>
        )}
        {/* Telefonda kod to'liq ekranda ochiladi. */}
        {validEvent && showCode && compact && (
          <div className="fixed inset-0 z-[57] flex flex-col bg-panel pt-[env(safe-area-inset-top)]">
            <EventCodePanel onClose={() => toggleCode(false)} />
          </div>
        )}
      </div>
      {addVar && <AddVarModal onClose={() => setAddVar(false)} />}
      <BlocklyDialogs />
      {maker && <BlockMakerModal onClose={() => setMaker(false)} />}
      {codeEdit && <CodeEditModal value={codeEdit.value} onSave={codeEdit.done} onClose={() => setCodeEdit(null)} />}
    </div>
  );
}

/**
 * Sketchware uslubidagi palitra: pastki panel, chapda bloklar ro'yxati
 * (Blockly flyout — FsFlyout), o'ngda rangli kategoriyalar ustuni va
 * palitrani ochib-yopuvchi "pazl" tugmasi.
 */
function BlockPalette({
  open,
  hidden,
  height,
  cat,
  onCat,
  onToggle,
  onPan,
}: {
  open: boolean;
  hidden: boolean;
  height: number;
  cat: string;
  onCat: (k: string) => void;
  onToggle: () => void;
  onPan: (dx: number) => void;
}) {
  const shown = open && !hidden;
  return (
    <>
      {!hidden && (
        <button
          onClick={onToggle}
          aria-label={open ? t("Close palette") : t("Block palette")}
          className="absolute right-4 z-10 grid h-12 w-12 place-items-center rounded-full bg-[#1e88e5] text-white shadow-[0_6px_18px_rgb(30_136_229/0.45)] transition-[bottom] duration-200 active:scale-95"
          style={{ bottom: (open ? height : 0) + 16 }}
        >
          <Icon name={open ? "keyboard_arrow_down" : "extension"} size={24} fill />
        </button>
      )}
      {shown && (
        <>
          <div className="pointer-events-none absolute inset-x-0 z-10 border-t border-line-strong" style={{ bottom: height }} />
          {/* Sideways scroll for long blocks */}
          <div className="absolute z-[60] flex gap-1" style={{ bottom: 8, right: CAT_W + 8 }}>
            {([[120, "chevron_left"], [-120, "chevron_right"]] as const).map(([dx, icon]) => (
              <button
                key={icon}
                onClick={() => onPan(dx)}
                className="grid h-8 w-8 place-items-center rounded-full border border-line bg-panel/90 text-muted shadow-card backdrop-blur active:scale-95"
              >
                <Icon name={icon} size={20} />
              </button>
            ))}
          </div>
          <div
            className="absolute bottom-0 right-0 z-10 overflow-y-auto overscroll-contain border-l border-line bg-panel py-1"
            style={{ width: CAT_W, height }}
          >
            {catalog.blockCategories.map((c) => {
              const active = c.key === cat;
              return (
                <button
                  key={c.key}
                  onClick={() => onCat(c.key)}
                  className={`flex h-[30px] w-full items-center gap-2 pl-2 pr-1.5 text-left text-[12.5px] transition-colors ${
                    active ? "font-semibold text-white" : "text-text active:bg-panel-3"
                  }`}
                  style={active ? { background: c.color } : undefined}
                >
                  <span className="h-[18px] w-[3px] shrink-0 rounded-full" style={{ background: active ? "rgb(255 255 255 / 0.85)" : c.color }} />
                  <span className="truncate">{c.label}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

/** Telefon: bloklar muharriri sarlavhasi — orqaga (hodisalar ro'yxati), hodisa nomi va amallar. */
function EventPicker({
  onAddVar,
  onCode,
  onPreview,
  onBack,
}: {
  onAddVar: () => void;
  onCode: () => void;
  onPreview?: () => void;
  onBack?: () => void;
}) {
  const screen = useScreen();
  const eventKey = useEditor((s) => s.eventKey);
  const count = screen.events[eventKey]?.length ?? 0;
  return (
    <div className="flex h-[52px] shrink-0 items-center gap-1 border-b border-line bg-panel pl-1 pr-2">
      {onBack && <IconButton icon="arrow_back" title={t("Events")} onClick={onBack} size={40} />}
      <Icon name="bolt" size={18} className="ml-1 shrink-0 text-amber-500" fill />
      <div className="min-w-0 flex-1 pl-1">
        <div className="truncate text-[14px] font-semibold leading-tight">{eventTitle(screen, eventKey)}</div>
        <div className="truncate text-[11px] text-muted">
          {screen.name} · {count} blok
        </div>
      </div>
      <IconButton icon="data_object" title={t("Add variable")} onClick={onAddVar} size={38} />
      <IconButton icon="code" title={t("View code")} onClick={onCode} size={38} />
      {onPreview && (
        <button onClick={onPreview} aria-label="Preview" className="ml-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-md bg-text text-bg">
          <Icon name="play_arrow" size={21} fill />
        </button>
      )}
    </div>
  );
}

function EventsPanel({ onAddVar }: { onAddVar: () => void }) {
  const screen = useScreen();
  const eventKey = useEditor((s) => s.eventKey);
  const { openEvent, mutate } = useEditor.getState();
  const items: [string, string, string][] = [[SCREEN_INIT, eventTitle(screen, SCREEN_INIT), "smartphone"]];
  if (screen.fabIcon) items.push([SCREEN_FAB, eventTitle(screen, SCREEN_FAB), "add_circle"]);
  for (const n of walk(screen.root))
    for (const e of specOf(n.type).events)
      items.push([`${n.id}:${e.key}`, eventTitle(screen, `${n.id}:${e.key}`), symbolName(specOf(n.type).icon)]);

  const typeLabel: Record<string, string> = { number: "Number", text: "String", bool: "Boolean", list: "List" };
  const project = useEditor((s) => s.project);
  const vars = allVars(project, screen);

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-panel">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4 text-[13px] font-semibold">
        <Icon name="bolt" size={18} className="text-muted" /> {t("Events")}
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
          <span className="flex-1">{t("Variables")}</span>
          <IconButton icon="add" title={t("Add variable")} onClick={onAddVar} size={28} />
        </div>
        {vars.length === 0 && <p className="px-2 pb-2 text-[12px] text-muted">{t("None yet")}</p>}
        {vars.map((v) => (
          <div key={v.name} className="group flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] hover:bg-panel-3">
            <span className="rounded bg-[#EE7D16] px-1.5 py-px text-[10px] font-semibold text-white">{typeLabel[v.type]}</span>
            <span className="flex-1 truncate font-medium">
              {v.global && <Icon name="public" size={13} className="mr-1 align-[-2px] text-accent" />}
              {v.name} <span className="font-normal text-muted">= {v.initial || "—"}</span>
            </span>
            <button
              title={t("Delete")}
              className="hidden text-muted hover:text-danger group-hover:block"
              onClick={() => mutate((p, s) => removeVariable(p, s, v.name, !!v.global))}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
      </div>
    </aside>
  );
}
