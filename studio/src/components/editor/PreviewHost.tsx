"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { create } from "zustand";

import { bridge } from "@/lib/bridge";
import { handleDebugMessage, useDebug } from "@/lib/debug";
import { haptic, type HapticKind } from "@/lib/haptics";
import { deviceOf, keyboardHeight, type DeviceSpec } from "@/lib/devices";
import { execTool } from "@/lib/agent/tools";
import { findNode, modeOf, newId, parentOf } from "@/lib/model";
import { simpleDrag, useInsertMenu } from "@/lib/insertMenu";
import { simpleCanvasLabels } from "@/lib/simpleLabels";
import { SECTIONS, sectionDrag } from "@/lib/sections";
import { componentDrag, makeComponentInstance } from "./Components";
import { useEditor } from "@/lib/store";
import { useDark } from "@/lib/theme";

import { Icon } from "../ui";

import { t } from "@/lib/i18n";
/** Joriy iframe (barmoq bilan sudrashda koordinatalarni o'girish uchun). */
let frameEl: HTMLIFrameElement | null = null;

/**
 * Sahifa koordinatasi -> preview ichidagi koordinata. Nuqta ekrandan
 * tashqarida bo'lsa null.
 */
export function toPreviewPoint(clientX: number, clientY: number): { x: number; y: number } | null {
  if (!frameEl) return null;
  const r = frameEl.getBoundingClientRect();
  if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return null;
  const scale = r.width / (frameEl.offsetWidth || r.width);
  return { x: (clientX - r.left) / scale, y: (clientY - r.top) / scale };
}

/** Sensorli ekran (telefon/planshet) — kanvasda uzoq bosib sudrash. */
const isTouch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/** Insets the Flutter app sees for the current device (status bar, home indicator). */
const ROTATABLE = new Set(["phone", "tablet"]);

/** A phone or tablet turned sideways: the frame picture turned 90° (or a plain bezel), width and height swapped. */
function turned(d: DeviceSpec, landscape: boolean, frameless: boolean): DeviceSpec {
  if (!landscape || !ROTATABLE.has(d.group)) return d;
  if (d.image && !frameless)
    // Turning the portrait frame left: a point (x, y) goes to (y, frameW − x).
    return {
      ...d,
      ios: false,
      rotated: true,
      w: d.h,
      h: d.w,
      frameW: d.frameH,
      frameH: d.frameW,
      screenX: d.screenY,
      screenY: d.frameW - d.screenX - d.w,
      safeTop: 0,
      safeBottom: 0,
    };
  const bezel = frameless ? 0 : 14;
  return {
    ...d,
    image: undefined,
    ios: false,
    w: d.h,
    h: d.w,
    frameW: d.h + bezel * 2,
    frameH: d.w + bezel * 2,
    screenX: bezel,
    screenY: bezel,
    radius: frameless ? 0 : Math.max(0, d.radius - bezel),
    safeTop: 0,
    safeBottom: 0,
  };
}

export const deviceInsets = (key: string) => {
  const d = deviceOf(key);
  return { safeTop: d.safeTop, safeBottom: d.safeBottom };
};

/** Preview qayerda ko'rinishi kerakligini belgilaydigan joy (slot). */
const useSlot = create<{ el: HTMLElement | null; bare: boolean; board: boolean; solo: boolean; set: (el: HTMLElement | null, bare?: boolean, board?: boolean, solo?: boolean) => void }>((set) => ({
  el: null,
  bare: false,
  board: false,
  solo: false,
  set: (el, bare = false, board = false, solo = false) => set({ el, bare, board, solo }),
}));

/** Designer board (infinite canvas): the iframe fills the slot, Flutter draws every screen as a frame. */
let boardMode = false;
let boardSoloMode = false;

/** Board zoom (percent) reported by the preview, and commands to it. */
export const useBoard = create<{ zoom: number; links: boolean }>(() => ({ zoom: 100, links: true }));
export const boardCommand = (action: "in" | "out" | "fit" | "reset" | "focus", screenId?: string) =>
  bridge.send({ type: "board", action, ...(screenId ? { screenId } : {}) });

/** Ramkasiz (telefonda sinash) rejimi: tepada soxta status bar, ilova uning ostidan boshlanadi. */
let bareMode = false;
const BARE_STATUS = 32;

/**
 * `elevated` — slot pastdan chiquvchi panel (bottom sheet) ichida: preview uning ustida turadi.
 * `bare` — telefon ramkasisiz, slotni to'liq egallaydi (telefonda sinash rejimi).
 */
export function PreviewSlot({
  className = "",
  elevated = false,
  bare = false,
  board = false,
  solo = false,
}: {
  className?: string;
  elevated?: boolean;
  bare?: boolean;
  board?: boolean;
  solo?: boolean;
}) {
  const setEl = useSlot((s) => s.set);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    setEl(ref.current, bare, board, solo);
    return () => setEl(null);
  }, [setEl, bare, board, solo]);
  return (
    <div ref={ref} data-elevated={elevated ? "1" : undefined} className={`${bare ? "" : "relative "}min-h-0 min-w-0 ${className}`} />
  );
}

/**
 * Yagona Flutter iframe. Tab almashganda qayta yuklanmasligi uchun DOM da
 * bir joyda turadi va joriy slot ustiga joylashtiriladi.
 */
/** A ready section dropped on the canvas: built from its UI script, then moved to the drop position. */
function dropSection(key: string, targetId: string, pos: "before" | "after" | "inside") {
  const sec = SECTIONS.find((x) => x.key === key);
  const st = useEditor.getState();
  const s = st.project?.screens.find((x) => x.id === st.screenId);
  const target = s ? findNode(s, targetId) : null;
  if (!sec || !s || !target) return;
  const parent = pos === "inside" ? target : parentOf(s, targetId);
  if (!parent) return;
  const before = new Set(parent.children.map((c) => c.id));
  const r = execTool("add_ui_script", { script: sec.script, ...(parent.id === s.root.id ? {} : { parent: parent.name }) }, `section:${newId()}`);
  if (!r.ok) return st.log(String(r.result), true);
  const fresh = useEditor.getState().project!.screens.find((x) => x.id === st.screenId)!;
  const added = findNode(fresh, parent.id)?.children.find((c) => !before.has(c.id));
  if (added && pos !== "inside") useEditor.getState().applyDrop(targetId, { moveId: added.id }, pos);
}

/** Automatic iframe reloads used by the boot watchdog (per page load). */
let autoReloads = 0;

export default function PreviewHost() {
  const slot = useSlot((s) => s.el);
  const slotBare = useSlot((s) => s.bare);
  const slotBoard = useSlot((s) => s.board);
  const slotSolo = useSlot((s) => s.solo);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [ready, setReady] = useState(false);
  const device = useEditor((s) => s.device);
  const frameless = useEditor((s) => s.frameless);
  const keyboard = useEditor((s) => s.keyboard);
  const landscape = useEditor((s) => s.landscape);
  const previewEpoch = useEditor((s) => s.previewEpoch);
  const dragType = useEditor((s) => s.dragType);
  const dragMoveId = useEditor((s) => s.dragMoveId);
  const dark = useEditor((s) => s.project?.dark ?? false);
  // Preview ekran foniga qarab aytadi: status bar ikonkalari oq yoki qora.
  const [statusLight, setStatusLight] = useState<boolean | null>(null);
  const [inlineEdit, setInlineEdit] = useState<{
    nodeId: string;
    prop: string;
    initial: string;
    value: string;
    rect: { x: number; y: number; w: number; h: number };
  } | null>(null);
  const now = useClock();
  const darkUi = useDark();
  const boardLinks = useBoard((s) => s.links);
  useEffect(() => {
    if (boardMode) sync(false);
  }, [darkUi, boardLinks]);

  // Slot o'lchamini kuzatish
  useEffect(() => {
    if (!slot) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- slot yo'qolganda preview yashiriladi
      setRect(null);
      return;
    }
    const update = () => setRect(slot.getBoundingClientRect());
    update();
    const ro = new ResizeObserver(update);
    ro.observe(slot);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [slot]);

  // Bridge ulanishi va xabarlar (previewEpoch o'zgarsa iframe yangidan ulanadi).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reload preview shows shimmer until ready
    setReady(false);
    bridge.attach(frameRef.current);
    frameEl = frameRef.current;
    const off = bridge.on((m) => {
      const st = useEditor.getState();
      if (handleDebugMessage(m)) return;
      switch (m.type) {
        case "ready":
          setReady(true);
          sync();
          useDebug.getState().push();
          break;
        case "select":
          setInlineEdit(null);
          if (m.add === true && typeof m.nodeId === "string") {
            st.toggleMulti(m.nodeId);
            break;
          }
          if (typeof m.screenId === "string" && m.screenId !== st.screenId) st.openScreen(m.screenId);
          st.select((m.nodeId as string) ?? null);
          break;
        case "inlineEdit": {
          if (typeof m.screenId === "string" && m.screenId !== st.screenId) st.openScreen(m.screenId);
          if (typeof m.nodeId === "string") st.select(m.nodeId);
          const r = m.rect as { x: number; y: number; w: number; h: number } | undefined;
          if (typeof m.nodeId === "string" && typeof m.prop === "string" && r) {
            const val = String(m.value ?? "");
            setInlineEdit({ nodeId: m.nodeId, prop: m.prop, initial: val, value: val, rect: r });
          }
          break;
        }
        case "canvasMove": {
          const moves = (m.moves as { id: string; x: number; y: number }[]) ?? [];
          st.mutate((_, s) => {
            for (const mv of moves) {
              const n = findNode(s, mv.id);
              if (!n) continue;
              n.props.stX = mv.x;
              n.props.stY = mv.y;
            }
          });
          break;
        }
        case "frameMoved": {
          const id = m.screenId as string;
          st.mutate((p) => {
            const sc = p.screens.find((x) => x.id === id);
            if (sc) sc.board = { ...sc.board, x: m.x as number, y: m.y as number };
          });
          break;
        }
        case "boardZoom":
          useBoard.setState({ zoom: m.zoom as number });
          break;
        case "contextMenu": {
          if (typeof m.screenId === "string" && m.screenId !== st.screenId) st.openScreen(m.screenId);
          const r = frameRef.current?.getBoundingClientRect();
          if (!r) break;
          // Iframe CSS transform bilan kichraytirilgan: haqiqiy / asl kenglik.
          const s = r.width / (frameRef.current?.offsetWidth || r.width);
          st.openMenu(m.nodeId as string, r.left + (m.x as number) * s, r.top + (m.y as number) * s);
          break;
        }
        case "dropIntent":
          if (typeof m.screenId === "string" && m.screenId !== st.screenId) st.openScreen(m.screenId);
          if (sectionDrag.key && m.newType) {
            dropSection(sectionDrag.key, m.targetId as string, (m.position as "before" | "after" | "inside") ?? "inside");
            sectionDrag.key = null;
            break;
          }
          if (simpleDrag.id && simpleDrag.place && m.newType) {
            simpleDrag.place(simpleDrag.id, m.targetId as string, (m.position as "before" | "after" | "inside") ?? "inside");
            simpleDrag.id = null;
            break;
          }
          if (componentDrag.id && m.newType === "component") {
            const cur = st.project?.screens.find((x) => x.id === st.screenId);
            if (cur) {
              const inst = makeComponentInstance(cur, componentDrag.id, componentDrag.name ?? "component");
              st.applyDrop(m.targetId as string, { node: inst }, (m.position as "before" | "after" | "inside") ?? "inside");
            }
            componentDrag.id = null;
            componentDrag.name = null;
            break;
          }
          st.applyDrop(
            m.targetId as string,
            m.moveId ? { moveId: m.moveId as string } : { newType: m.newType as string },
            (m.position as "before" | "after" | "inside") ?? "inside",
          );
          break;
        case "haptic":
          haptic(m.kind as HapticKind);
          break;
        case "insertAt": {
          // Simple mode "+" on the canvas: open the element menu at that spot (page coordinates).
          const r = frameEl?.getBoundingClientRect();
          if (!r || !frameEl) break;
          const scale = r.width / (frameEl.offsetWidth || r.width);
          useInsertMenu.getState().open({
            id: m.id as string,
            pos: m.pos === "before" ? "before" : "after",
            x: r.left + Number(m.x) * scale,
            y: r.top + Number(m.y) * scale,
          });
          break;
        }
        case "console":
          st.log(m.text as string, m.error as boolean);
          break;
        case "statusInk":
          setStatusLight(m.light === true);
          break;
      }
    });
    const wake = () => {
      if (document.visibilityState === "visible") {
        bridge.send({ type: "repaint" });
        sync(false);
      }
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      off();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
  }, [previewEpoch]);

  // Watchdog: the Flutter boot occasionally misses the handshake (e.g. 'ready' posted before the
  // studio attached, or a stalled engine load). Ping every second; after a while offer a reload,
  // and reload the iframe automatically (twice at most) instead of waiting forever.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (ready) return;
    const started = Date.now();
    const id = window.setInterval(() => {
      const ms = Date.now() - started;
      bridge.ping();
      if (ms > 6000) setSlow(true);
      if (ms > 15000 && autoReloads < 2) {
        autoReloads++;
        window.clearInterval(id);
        useEditor.getState().reloadPreview();
      }
    }, 1000);
    return () => {
      window.clearInterval(id);
      setSlow(false);
    };
  }, [ready, previewEpoch]);

  // Holat o'zgarganda preview ni sinxronlash
  useEffect(
    () =>
      useEditor.subscribe((s, prev) => {
        if (
          s.project !== prev.project ||
          s.screenId !== prev.screenId ||
          s.selectedId !== prev.selectedId ||
          s.multi !== prev.multi ||
          s.runKey !== prev.runKey ||
          s.tab !== prev.tab ||
          s.running !== prev.running ||
          s.device !== prev.device ||
          s.frameless !== prev.frameless ||
          s.keyboard !== prev.keyboard ||
          s.landscape !== prev.landscape ||
          s.previewDark !== prev.previewDark ||
          s.sampleData !== prev.sampleData
        ) {
          sync(s.project !== prev.project);
        }
      }),
    [],
  );

  const visible = rect !== null && rect.width > 0;
  const bare = (slotBare || slotBoard) && visible;
  const board = slotBoard && visible;
  const solo = slotSolo && board;
  // Ramkasiz rejim: "qurilma" — slotning o'zi.
  const spec = turned(deviceOf(device), landscape, frameless);
  const d: DeviceSpec = bare
    ? { ...spec, frameW: rect!.width, frameH: rect!.height, screenX: 0, screenY: 0, w: rect!.width, h: rect!.height, radius: 0, safeTop: 0, safeBottom: 0, image: undefined, ios: false }
    : frameless
      ? { ...spec, frameW: spec.w, frameH: spec.h, screenX: 0, screenY: 0, radius: spec.group === "watch" ? spec.radius : 0, image: undefined }
      : spec;
  // Soft keyboard: the app area shrinks like a real phone (resizeToAvoidBottomInset).
  const kb = keyboard && !bare && (d.group === "phone" || d.group === "tablet") ? keyboardHeight(d.w) : 0;
  const pad = visible && rect.width < 520 ? 16 : 40;
  const scale = bare ? 1 : visible ? Math.min((rect.width - pad) / d.frameW, (rect.height - pad) / d.frameH, 1) : 1;

  useEffect(() => {
    if (bareMode === bare && boardMode === board && boardSoloMode === solo) return;
    bareMode = bare;
    boardMode = board;
    boardSoloMode = solo;
    sync(false);
  }, [bare, board, solo]);
  const fw = d.frameW * scale;
  const fh = d.frameH * scale;
  const dragging = dragType !== null || dragMoveId !== null;

  const toLocal = (e: React.DragEvent) => {
    const r = frameRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };
  const payload = () => (dragMoveId ? { moveId: dragMoveId } : { newType: dragType });
  const ink = (statusLight ?? dark) ? "#ffffff" : "#000000";
  const clock = `${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`;

  return (
    <div
      className={`fixed ${bare && !board ? "z-[61]" : slot?.dataset.elevated ? "z-[45]" : "z-10"}`}
      // Ramkadan tashqariga bosilsa — tanlov bekor qilinadi (ekran ichidagi bosishlar iframe ga ketadi).
      onMouseDown={(e) => {
        if (e.button === 0) useEditor.getState().select(null);
      }}
      style={
        visible
          ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
          : { left: -10000, top: 0, width: d.w, height: d.h, visibility: "hidden" }
      }
    >
      <div
        className="absolute"
        style={{ left: (visible ? rect.width - fw : 0) / 2, top: (visible ? rect.height - fh : 0) / 2, width: fw, height: fh }}
      >
        <div
          className={`relative origin-top-left ${d.image || bare ? "" : frameless ? "shadow-pop ring-1 ring-line" : "rounded-[44px] bg-[#121214] shadow-pop ring-1 ring-black/10"}`}
          style={{
            width: d.frameW,
            height: d.frameH,
            transform: `scale(${scale})`,
            filter: d.image ? "drop-shadow(0 24px 40px rgb(16 16 24 / 0.18))" : undefined,
          }}
        >
          <div
            className={`absolute overflow-hidden ${board ? "bg-transparent" : "bg-white"}`}
            style={{ left: d.screenX, top: d.screenY, width: d.w, height: d.h, borderRadius: d.radius }}
          >
            <iframe
              key={previewEpoch}
              ref={frameRef}
              src={previewEpoch ? `/preview/index.html?r=${previewEpoch}` : "/preview/index.html"}
              title="Flutter preview"
              allow="camera; clipboard-write"
              className="block border-0"
              style={{ width: d.w, height: d.h - kb }}
            />
            {kb > 0 && <SoftKeyboard width={d.w} height={kb} dark={dark} ios={d.ios === true} />}

            {inlineEdit && !board && (
              <div
                className="absolute inset-0 z-20"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setInlineEdit(null);
                }}
              >
                <div
                  className="absolute"
                  style={{
                    left: Math.max(6, Math.min(inlineEdit.rect.x, d.w - Math.min(Math.max(inlineEdit.rect.w + 16, 160), d.w - 12) - 6)),
                    top: Math.max(6, Math.min(inlineEdit.rect.y, d.h - 46)),
                    width: Math.min(Math.max(inlineEdit.rect.w + 16, 160), d.w - 12),
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <input
                    autoFocus
                    className="w-full rounded-lg border-2 border-accent bg-panel px-2.5 py-1.5 text-[14px] font-medium text-text shadow-pop outline-none"
                    value={inlineEdit.value}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const v = e.target.value;
                      setInlineEdit((cur) => (cur ? { ...cur, value: v } : null));
                      useEditor.getState().mutate((_, s) => {
                        if (inlineEdit.nodeId === "__appbar") {
                          s.title = v;
                        } else {
                          const n = findNode(s, inlineEdit.nodeId);
                          if (n) n.props[inlineEdit.prop] = v;
                        }
                      }, `inline.${inlineEdit.nodeId}.${inlineEdit.prop}`);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        setInlineEdit(null);
                      } else if (e.key === "Escape") {
                        e.preventDefault();
                        const orig = inlineEdit.initial;
                        useEditor.getState().mutate((_, s) => {
                          if (inlineEdit.nodeId === "__appbar") {
                            s.title = orig;
                          } else {
                            const n = findNode(s, inlineEdit.nodeId);
                            if (n) n.props[inlineEdit.prop] = orig;
                          }
                        });
                        setInlineEdit(null);
                      }
                    }}
                  />
                </div>
              </div>
            )}

            {/* Status bar va home indicator (faqat bezak) */}
            {d.ios && !bare && !frameless && (
              <>
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 flex h-[54px] items-center justify-between pl-[52px] pr-[30px] pt-[6px] text-[16px] font-semibold tracking-tight"
                  style={{ color: ink }}
                >
                  <span className="tabular-nums">{clock}</span>
                  <span className="flex items-center gap-[5px]">
                    <Icon name="signal_cellular_alt" size={17} fill />
                    <Icon name="wifi" size={17} fill />
                    <Icon name="battery_full" size={20} fill className="rotate-90" />
                  </span>
                </div>
                <div
                  className="pointer-events-none absolute bottom-[8px] left-1/2 h-[5px] w-[134px] -translate-x-1/2 rounded-full"
                  style={{ background: ink }}
                />
              </>
            )}

            {!board && (bare || (!d.ios && d.safeTop > 0)) && <BareStatusBar ink={ink} now={now} height={bare ? BARE_STATUS : d.safeTop} />}

            {!ready && (
              <div
                className="absolute inset-0 flex flex-col gap-3.5 bg-panel p-5 pt-14"
                aria-busy="true"
                aria-label={t("Loading Flutter preview…")}
              >
                <div className="shimmer h-10 w-full rounded-xl" />
                <div className="shimmer h-36 w-full rounded-2xl" />
                <div className="shimmer h-4 w-3/4 rounded" />
                <div className="shimmer h-3.5 w-1/2 rounded" />
                <div className="mt-1 grid grid-cols-2 gap-3">
                  <div className="shimmer h-20 rounded-xl" />
                  <div className="shimmer h-20 rounded-xl" />
                </div>
                <div className="mt-auto flex flex-col items-center justify-center gap-2 pb-2 text-[12px] text-faint">
                  {t("Loading Flutter preview…")}
                  {slow && (
                    <button
                      onClick={() => useEditor.getState().reloadPreview()}
                      className="rounded-md border border-line bg-panel-2 px-3 py-1.5 text-[12px] font-medium text-text hover:border-line-strong"
                    >
                      {t("Taking too long? Reload")}
                    </button>
                  )}
                </div>
              </div>
            )}

            {dragging && (
              <div
                className="absolute inset-0"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = dragMoveId ? "move" : "copy";
                  bridge.send({ type: "dragHover", ...toLocal(e), ...payload() });
                }}
                onDragLeave={() => bridge.send({ type: "dragLeave" })}
                onDrop={(e) => {
                  e.preventDefault();
                  bridge.send({ type: "dragDrop", ...toLocal(e), ...payload() });
                  const st = useEditor.getState();
                  st.setDragType(null);
                  st.setDragMoveId(null);
                }}
              />
            )}
          </div>

          {d.image && !bare && (
            // eslint-disable-next-line @next/next/no-img-element -- statik SVG ramka, optimizatsiya kerak emas
            <img
              src={d.image}
              alt=""
              draggable={false}
              className={`pointer-events-none absolute select-none ${d.rotated ? "left-0 origin-top-left" : "inset-0 h-full w-full"}`}
              style={d.rotated ? { width: d.frameH, height: d.frameW, top: d.frameH, transform: "rotate(-90deg)" } : undefined}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** Telefonda sinash rejimi uchun status bar: joriy vaqt va belgilar (o'ngda boshqaruv tugmalari turadi). */
/** Haqiqiy vaqt (SSR da 9:41 — gidratsiya mos kelishi uchun). */
function useClock() {
  const [now, setNow] = useState(() => new Date(2024, 0, 1, 9, 41));
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  return now;
}

function BareStatusBar({ ink, now, height }: { ink: string; now: Date; height: number }) {
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 flex items-center pl-4 text-[13px] font-semibold tabular-nums"
      style={{ height, color: ink }}
    >
      {String(now.getHours()).padStart(2, "0")}:{String(now.getMinutes()).padStart(2, "0")}
      <span className="ml-2 flex items-center gap-[3px] opacity-80">
        <Icon name="signal_cellular_alt" size={14} fill />
        <Icon name="wifi" size={14} fill />
        <Icon name="battery_full" size={15} fill className="rotate-90" />
      </span>
    </div>
  );
}

function sync(withProject = true) {
  const s = useEditor.getState();
  if (!s.project) return;
  const mode = s.tab === "logic" || (s.tab === "design" && s.running) ? "run" : boardMode ? "board" : "design";
  bridge.send({
    type: "sync",
    ...(withProject ? { project: s.project } : {}),
    screenId: s.screenId,
    mode,
    selectedId: s.selectedId,
    multi: s.multi,
    runKey: s.runKey,
    ...(boardMode
      ? { safeTop: 0, safeBottom: 0, boardDark: document.documentElement.classList.contains("dark"), boardLinks: useBoard.getState().links, boardSolo: boardSoloMode }
      : bareMode
      ? { safeTop: BARE_STATUS, safeBottom: 0 }
      : s.landscape && ROTATABLE.has(deviceOf(s.device).group)
        ? { safeTop: 0, safeBottom: 0 }
        : { ...deviceInsets(s.device), ...(s.keyboard && ["phone", "tablet"].includes(deviceOf(s.device).group) ? { safeBottom: 0 } : {}) }),
    ...(s.previewDark !== null ? { previewDark: s.previewDark } : {}),
    touch: isTouch(),
    sampleData: s.sampleData,
    ...(modeOf(s.project) === "simple" ? { simple: true, labels: simpleCanvasLabels() } : {}),
  });
}

const KB_ROWS = [
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
  ["⇧", "z", "x", "c", "v", "b", "n", "m", "⌫"],
];

/** Decorative soft keyboard (FlutterFlow-style) — shows how the layout behaves when typing. */
function SoftKeyboard({ width, height, dark, ios }: { width: number; height: number; dark: boolean; ios: boolean }) {
  const bg = dark ? "#2b2b2f" : ios ? "#d1d3d9" : "#e8eaed";
  const key = dark ? "#545458" : "#ffffff";
  const ink = dark ? "#fff" : "#111";
  const unit = (width - 12) / 10;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-[9px] px-[3px] pt-[8px]" style={{ height, background: bg }}>
      <div className="flex h-[30px] items-center justify-around text-[14px]" style={{ color: ink, opacity: 0.7 }}>
        <span>the</span>
        <span>I</span>
        <span>and</span>
      </div>
      {KB_ROWS.map((row, i) => (
        <div key={i} className="flex justify-center gap-[6px]">
          {row.map((k) => (
            <span
              key={k}
              className="grid place-items-center rounded-[5px] text-[17px] shadow-[0_1px_0_rgb(0_0_0/0.3)]"
              style={{ width: k.length > 1 || "⇧⌫".includes(k) ? unit * 1.3 : unit - 6, height: 40, background: key, color: ink }}
            >
              {k}
            </span>
          ))}
        </div>
      ))}
      <div className="flex justify-center gap-[6px]">
        <span className="grid place-items-center rounded-[5px] text-[14px]" style={{ width: unit * 2.4, height: 40, background: key, color: ink, opacity: 0.85 }}>
          123
        </span>
        <span className="rounded-[5px]" style={{ width: unit * 5.2, height: 40, background: key }} />
        <span className="grid place-items-center rounded-[5px] text-[14px]" style={{ width: unit * 2.4, height: 40, background: key, color: ink, opacity: 0.85 }}>
          return
        </span>
      </div>
    </div>
  );
}
