// Telefon uchun Blockly qo'shimchalari:
//  1. Sketchware palitrasi — o'ng tomonda doim ochiq, tepasida kategoriyalar
//     joylashgan, kengligi cheklangan blok ro'yxati (FsFlyout).
//  2. Bloklarni faqat uzoq bosib sudrash: tasodifiy tegish bloklarni surib
//     yubormaydi, tez sudrash esa maydonni (yoki palitrani) aylantiradi.
import * as Blockly from "blockly/core";

/** Palitra geometriyasi (piksel): tepada kategoriyalar uchun joy va kenglik. */
export const flyoutLayout = { top: 0, width: 200 };

export class FsFlyout extends Blockly.VerticalFlyout {
  override getWidth(): number {
    return this.isVisible() ? flyoutLayout.width : 0;
  }

  override getY(): number {
    return flyoutLayout.top;
  }

  override position(): void {
    if (!this.isVisible() || !this.targetWorkspace.isVisible()) return;
    const view = this.targetWorkspace.getMetricsManager().getViewMetrics();
    const h = Math.max(0, view.height - flyoutLayout.top);
    this.height_ = h;
    // setBackgroundPath — VerticalFlyout ning xususiy metodi (fon shakli).
    (this as unknown as { setBackgroundPath(w: number, h: number): void }).setBackgroundPath(
      this.getWidth() - this.CORNER_RADIUS,
      h - 2 * this.CORNER_RADIUS,
    );
    this.positionAt_(this.getWidth(), h, this.getX(), this.getY());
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
