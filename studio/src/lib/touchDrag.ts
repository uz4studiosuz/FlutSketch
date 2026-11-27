"use client";

// Telefon uchun "uzoq bosib sudrash": barmoq ~0.4s ushlab turilsa sudrash
// boshlanadi (tebranish + tiq), aks holda oddiy scroll ishlaydi.

export interface TouchDragHandlers {
  /** Sudrash boshlandi. */
  onStart: () => void;
  onMove: (x: number, y: number) => void;
  /** Qo'yib yuborildi (koordinatalar — sahifada). */
  onDrop: (x: number, y: number) => void;
  onCancel: () => void;
  /** Uzoq bosilmay, shunchaki tegilganda. */
  onTap?: () => void;
  /** Sudrash paytida barmoq ostida ko'rinadigan yorliq. */
  ghost: { icon: string; label: string };
}

const HOLD_MS = 380;
const SLOP = 10;

export function attachLongPressDrag(el: HTMLElement, h: TouchDragHandlers): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start: { x: number; y: number } | null = null;
  let last = { x: 0, y: 0 };
  let active = false;
  let moved = false;
  let ghost: HTMLDivElement | null = null;

  const placeGhost = () => {
    if (ghost) ghost.style.transform = `translate(${last.x - 20}px, ${last.y - 64}px)`;
  };

  const begin = () => {
    active = true;
    ghost = document.createElement("div");
    ghost.style.cssText =
      "position:fixed;left:0;top:0;z-index:100;pointer-events:none;display:flex;align-items:center;gap:6px;" +
      "padding:8px 12px 8px 9px;border-radius:12px;background:#17171c;color:#fff;" +
      "font:600 13px Inter,system-ui,sans-serif;box-shadow:0 10px 28px rgb(0 0 0/.28);white-space:nowrap;" +
      "transition:transform 40ms linear";
    ghost.innerHTML = `<span class="icon" style="font-size:18px">${h.ghost.icon}</span>`;
    ghost.appendChild(document.createTextNode(h.ghost.label));
    document.body.appendChild(ghost);
    placeGhost();
    h.onStart();
    h.onMove(last.x, last.y);
  };

  const cleanup = () => {
    clearTimeout(timer);
    ghost?.remove();
    ghost = null;
    active = false;
    start = null;
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    start = { x: t.clientX, y: t.clientY };
    last = { ...start };
    moved = false;
    timer = setTimeout(begin, HOLD_MS);
  };

  const onTouchMove = (e: TouchEvent) => {
    if (!start) return;
    const t = e.touches[0];
    last = { x: t.clientX, y: t.clientY };
    if (!active) {
      // Ushlab turilmay siljitildi — bu scroll, sudrash emas.
      if (Math.hypot(last.x - start.x, last.y - start.y) > SLOP) {
        moved = true;
        clearTimeout(timer);
        start = null;
      }
      return;
    }
    e.preventDefault();
    placeGhost();
    h.onMove(last.x, last.y);
  };

  const onTouchEnd = (e: TouchEvent) => {
    if (active) {
      e.preventDefault();
      const p = { ...last };
      cleanup();
      h.onDrop(p.x, p.y);
      return;
    }
    const wasTap = start !== null && !moved;
    cleanup();
    if (wasTap) h.onTap?.();
  };

  const onTouchCancel = () => {
    const wasActive = active;
    cleanup();
    if (wasActive) h.onCancel();
  };

  const noMenu = (e: Event) => e.preventDefault();

  el.addEventListener("touchstart", onTouchStart, { passive: true });
  el.addEventListener("touchmove", onTouchMove, { passive: false });
  el.addEventListener("touchend", onTouchEnd, { passive: false });
  el.addEventListener("touchcancel", onTouchCancel);
  el.addEventListener("contextmenu", noMenu);
  return () => {
    cleanup();
    el.removeEventListener("touchstart", onTouchStart);
    el.removeEventListener("touchmove", onTouchMove);
    el.removeEventListener("touchend", onTouchEnd);
    el.removeEventListener("touchcancel", onTouchCancel);
    el.removeEventListener("contextmenu", noMenu);
  };
}
