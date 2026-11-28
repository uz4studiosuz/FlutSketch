// Telefon uchun Blockly qo'shimchalari:
//  1. Sketchware palitrasi — pastki panel: chapda blok ro'yxati (FsFlyout),
//     o'ngda kategoriyalar ustuni (React); sudrash paytida yashiriladi.
//  2. Bloklarni faqat uzoq bosib sudrash: tasodifiy tegish bloklarni surib
//     yubormaydi, tez sudrash esa maydonni (yoki palitrani) aylantiradi.
import * as Blockly from "blockly/core";

/**
 * Sketchware palitrasi geometriyasi (piksel): pastki panel — chapda bloklar
 * (flyout), o'ngda kategoriyalar ustuni (React). `hidden` — sudrash paytida.
 */
export const flyoutLayout = { width: 240, height: 260, hidden: false };

/** Flyout maydon ustida turadi: asosiy workspace uni joy egallagan deb hisoblamaydi. */
export class FsMetrics extends Blockly.MetricsManager {
  override getFlyoutMetrics(): Blockly.MetricsManager.ToolboxMetrics {
    return { width: 0, height: 0, position: this.workspace_.toolboxPosition };
  }
}

export class FsFlyout extends Blockly.VerticalFlyout {
  override getWidth(): number {
    return this.isVisible() ? flyoutLayout.width : 0;
  }

  override getX(): number {
    return 0;
  }

  override getY(): number {
    const view = this.targetWorkspace.getMetricsManager().getViewMetrics();
    return Math.max(0, view.height - flyoutLayout.height);
  }

  override position(): void {
    if (!this.isVisible() || !this.targetWorkspace.isVisible()) return;
    const h = flyoutLayout.height;
    this.height_ = h;
    // setBackgroundPath — VerticalFlyout ning xususiy metodi (fon shakli).
    (this as unknown as { setBackgroundPath(w: number, h: number): void }).setBackgroundPath(
      this.getWidth() - this.CORNER_RADIUS,
      h - 2 * this.CORNER_RADIUS,
    );
    this.positionAt_(this.getWidth(), h, this.getX(), this.getY());
  }

  /** O'chirish zonasi — faqat palitraning o'zi (ko'rinib turganda). */
  override getClientRect(): Blockly.utils.Rect | null {
    if (flyoutLayout.hidden || !this.isVisible() || !this.svgGroup_) return null;
    const r = this.svgGroup_.getBoundingClientRect();
    return new Blockly.utils.Rect(r.top, r.bottom, r.left, r.right);
  }

  /** Kenglik doim bir xil: keng bloklar o'ngdan qirqiladi (Sketchware kabi). */
  protected override reflowInternal_(): void {
    super.reflowInternal_();
    if (this.width_ !== flyoutLayout.width) {
      this.width_ = flyoutLayout.width;
      this.position();
    }
  }
}

/**
 * Palitrani (bloklar va uning scrollbar ini) ko'rsatish/yashirish. Flyout
 * scrollbar i alohida element — yashirilmasa maydonda kulrang chiziq qoladi.
 */
export function showFlyout(f: Blockly.IFlyout | null | undefined, shown: boolean) {
  const x = f as unknown as { svgGroup_?: SVGElement | null } | null;
  if (!f || !x) return;
  if (x.svgGroup_) x.svgGroup_.style.visibility = shown ? "" : "hidden";
  const sb = f.getWorkspace().scrollbar;
  sb?.setContainerVisible(shown);
  // Scrollbar o'z SVG elementida — ehtiyot uchun to'g'ridan-to'g'ri ham yashiramiz.
  const el = (sb as unknown as { vScroll?: { outerSvg?: SVGElement | null } } | null)?.vScroll?.outerSvg;
  if (el) el.style.visibility = shown ? "" : "hidden";
}

const HOLD_MS = 360;
const SLOP = 9;

/** Oxirgi uzoq bosish vaqti (blok olinganda ikki marta tebranmasligi uchun). */
export let lastHoldAt = 0;

/**
 * Blokka barmoq tekkanda Blockly ga darhol bermaymiz: ~0.36s ushlab turilsa —
 * blok shu nuqtadan sudraladi; undan oldin siljisa — maydon/palitra aylanadi;
 * shunchaki tegilsa — oddiy bosish (maydon tahriri, dropdown). Mantiq: asl
 * pointerdown ushlab qolinadi va keyin kerakli joyga qayta yuboriladi.
 */
export function attachTouchLongPress(host: HTMLElement, onHold: () => void): () => void {
  let pending: {
    id: number;
    target: Element;
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    inFlyout: boolean;
    timer: ReturnType<typeof setTimeout>;
  } | null = null;
  let replaying = false;

  const replay = (target: Element | null, id: number, x: number, y: number) => {
    if (!target) return;
    replaying = true;
    try {
      target.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerId: id,
          pointerType: "touch",
          isPrimary: true,
          clientX: x,
          clientY: y,
          screenX: x,
          screenY: y,
          button: 0,
          buttons: 1,
          width: 1,
          height: 1,
          pressure: 0.5,
        }),
      );
    } finally {
      replaying = false;
    }
  };

  const background = (p: NonNullable<typeof pending>) =>
    p.inFlyout ? host.querySelector(".blocklyFlyoutBackground") : host.querySelector(".blocklyMainBackground");

  const stop = () => {
    if (!pending) return null;
    const p = pending;
    clearTimeout(p.timer);
    pending = null;
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", onCancel, true);
    return p;
  };

  function onMove(e: PointerEvent) {
    if (!pending || e.pointerId !== pending.id) return;
    pending.lastX = e.clientX;
    pending.lastY = e.clientY;
    if (Math.hypot(e.clientX - pending.x, e.clientY - pending.y) <= SLOP) return;
    // Ushlab turilmay siljitildi — bu aylantirish: fon bosilgandek davom etamiz.
    const p = stop()!;
    replay(background(p), p.id, p.x, p.y);
  }

  function onUp(e: PointerEvent) {
    if (!pending || e.pointerId !== pending.id) return;
    // Oddiy tegish: pointerdown ni hozir beramiz, pointerup o'zi davom etadi -> "click".
    const p = stop()!;
    replay(p.target, p.id, p.x, p.y);
  }

  function onCancel(e: PointerEvent) {
    if (pending && e.pointerId === pending.id) stop();
  }

  const onDown = (e: PointerEvent) => {
    if (replaying || e.pointerType !== "touch") return;
    if (pending) {
      // Ikkinchi barmoq (pinch-zoom): birinchisini maydonga beramiz, bu esa o'zi o'tadi.
      const p = stop()!;
      replay(background(p), p.id, p.x, p.y);
      return;
    }
    const target = e.target as Element | null;
    if (!target?.closest("g[data-id]")) return; // bo'sh joy — Blockly ning o'zi
    e.stopPropagation();
    e.preventDefault();
    const id = e.pointerId;
    pending = {
      id,
      target,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      inFlyout: !!target.closest(".blocklyFlyout"),
      timer: setTimeout(() => {
        const p = stop();
        if (!p) return;
        lastHoldAt = Date.now();
        onHold();
        replay(p.target, p.id, p.lastX, p.lastY);
      }, HOLD_MS),
    };
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onCancel, true);
  };

  host.addEventListener("pointerdown", onDown, true);
  return () => {
    stop();
    host.removeEventListener("pointerdown", onDown, true);
  };
}

/**
 * Phone palette: long blocks are wider than the flyout — swipe sideways on the
 * palette background (or use the arrow buttons) to see the rest.
 */
export function panFlyout(ws: Blockly.WorkspaceSvg | null, dx: number) {
  const flyout = ws?.getFlyout();
  const fw = flyout?.getWorkspace();
  if (!fw) return;
  const box = fw.getBlocksBoundingBox();
  const content = (box.right - Math.min(0, box.left)) * fw.scale + 24;
  const visible = flyoutLayout.width;
  const minX = Math.min(0, visible - content);
  const next = Math.max(minX, Math.min(0, (fw.scrollX ?? 0) + dx));
  const delta = next - (fw.scrollX ?? 0);
  if (!delta) return;
  fw.scrollX = next;
  const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(fw.getCanvas().getAttribute("transform") ?? "");
  const x = m ? Number(m[1]) : 0;
  const y = m ? Number(m[2]) : 0;
  fw.translate(x + delta, y);
}

export function attachFlyoutPan(host: HTMLElement, getWs: () => Blockly.WorkspaceSvg | null): () => void {
  let start: { x: number; y: number; id: number } | null = null;
  let panning = false;
  const down = (e: PointerEvent) => {
    const t = e.target as Element;
    if (!t.closest(".blocklyFlyout") || t.closest(".blocklyDraggable")) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    panning = false;
  };
  const move = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!panning && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) panning = true;
    if (panning) {
      panFlyout(getWs(), dx);
      start = { ...start, x: e.clientX, y: e.clientY };
    }
  };
  const up = () => {
    start = null;
    panning = false;
  };
  host.addEventListener("pointerdown", down, true);
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointerup", up, true);
  return () => {
    host.removeEventListener("pointerdown", down, true);
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", up, true);
  };
}
