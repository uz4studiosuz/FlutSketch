"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { create } from "zustand";

import { bridge } from "@/lib/bridge";
import { useEditor } from "@/lib/store";

const DEVICE = { phone: { w: 390, h: 800 }, tablet: { w: 820, h: 1100 } } as const;
const BEZEL = 12;

/** Preview qayerda ko'rinishi kerakligini belgilaydigan joy (slot). */
const useSlot = create<{ el: HTMLElement | null; set: (el: HTMLElement | null) => void }>((set) => ({
  el: null,
  set: (el) => set({ el }),
}));

export function PreviewSlot({ className = "" }: { className?: string }) {
  const setEl = useSlot((s) => s.set);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    setEl(ref.current);
    return () => setEl(null);
  }, [setEl]);
  return <div ref={ref} className={`relative min-h-0 min-w-0 ${className}`} />;
}

/**
 * Yagona Flutter iframe. Tab almashganda qayta yuklanmasligi uchun DOM da
 * bir joyda turadi va joriy slot ustiga joylashtiriladi.
 */
export default function PreviewHost() {
  const slot = useSlot((s) => s.el);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [ready, setReady] = useState(false);
  const device = useEditor((s) => s.device);
  const dragType = useEditor((s) => s.dragType);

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

  // Bridge ulanishi va xabarlar
  useEffect(() => {
    bridge.attach(frameRef.current);
    const off = bridge.on((m) => {
      const st = useEditor.getState();
      switch (m.type) {
        case "ready":
          setReady(true);
          sync();
          break;
        case "select":
          st.select((m.nodeId as string) ?? null);
          break;
        case "dropIntent":
          st.applyDrop(
            m.targetId as string,
            m.moveId ? { moveId: m.moveId as string } : { newType: m.newType as string },
            (m.position as "before" | "after" | "inside") ?? "inside",
          );
          break;
        case "console":
          st.log(m.text as string, m.error as boolean);
          break;
      }
    });
    return () => {
      off();
    };
  }, []);

  // Holat o'zgarganda preview ni sinxronlash
  useEffect(() => useEditor.subscribe((s, prev) => {
    if (
      s.project !== prev.project ||
      s.screenId !== prev.screenId ||
      s.selectedId !== prev.selectedId ||
      s.runKey !== prev.runKey ||
      s.tab !== prev.tab ||
      s.running !== prev.running
    ) {
      sync(s.project !== prev.project);
    }
  }), []);

  const d = DEVICE[device];
  const visible = rect !== null && rect.width > 0;
  const scale = visible ? Math.min((rect.width - 32) / (d.w + BEZEL * 2), (rect.height - 32) / (d.h + BEZEL * 2), 1) : 1;
  const fw = (d.w + BEZEL * 2) * scale;
  const fh = (d.h + BEZEL * 2) * scale;

  const toLocal = (e: React.DragEvent) => {
    const r = frameRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };

  return (
    <div
      className="fixed z-10"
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
          className="origin-top-left rounded-[40px] bg-[#05060a] shadow-2xl shadow-black/60 ring-1 ring-white/10"
          style={{ width: d.w + BEZEL * 2, height: d.h + BEZEL * 2, padding: BEZEL, transform: `scale(${scale})` }}
        >
          <div className="relative h-full w-full overflow-hidden rounded-[28px] bg-white">
            <iframe
              ref={frameRef}
              src="/preview/index.html"
              title="Flutter preview"
              className="block border-0"
              style={{ width: d.w, height: d.h }}
            />
            {!ready && (
              <div className="absolute inset-0 grid place-items-center bg-[#f4f5f8] text-[13px] text-slate-500">
                Flutter preview yuklanmoqda…
              </div>
            )}
            {dragType && (
              <div
                className="absolute inset-0"
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "copy";
                  bridge.send({ type: "dragHover", ...toLocal(e), newType: dragType });
                }}
                onDragLeave={() => bridge.send({ type: "dragLeave" })}
                onDrop={(e) => {
                  e.preventDefault();
                  bridge.send({ type: "dragDrop", ...toLocal(e), newType: dragType });
                  useEditor.getState().setDragType(null);
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function sync(withProject = true) {
  const s = useEditor.getState();
  if (!s.project) return;
  const mode = s.tab === "logic" || (s.tab === "design" && s.running) ? "run" : "design";
  bridge.send({
    type: "sync",
    ...(withProject ? { project: s.project } : {}),
    screenId: s.screenId,
    mode,
    selectedId: s.selectedId,
    runKey: s.runKey,
  });
}
