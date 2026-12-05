"use client";

// Flutter preview iframe bilan postMessage aloqasi.
// Protokol: `lib/preview/preview_state.dart` dagi izohga qarang.

export interface GeneratedFile {
  path: string;
  content: string;
}

type Msg = Record<string, unknown> & { type: string };
type Listener = (m: Msg) => void;

class PreviewBridge {
  private frame: HTMLIFrameElement | null = null;
  private ready = false;
  private queue: Msg[] = [];
  private listeners = new Set<Listener>();
  private reqId = 0;
  private pending = new Map<number, (v: { files: GeneratedFile[]; warnings: string[] }) => void>();
  private pendingEvent = new Map<number, (v: { code: string; warnings: string[] }) => void>();
  private pendingWidget = new Map<number, (v: { code: string; warnings: string[] }) => void>();
  private pendingCapture = new Map<number, (png: string | null) => void>();
  private bound = false;

  attach(frame: HTMLIFrameElement | null) {
    if (this.frame !== frame) this.ready = false;
    this.frame = frame;
    if (!this.bound && typeof window !== "undefined") {
      window.addEventListener("message", this.onMessage);
      this.bound = true;
    }
  }

  /** Asks the preview to re-announce 'ready' (posted even before the handshake). */
  ping() {
    this.frame?.contentWindow?.postMessage(JSON.stringify({ type: "ping", fs: true }), window.location.origin);
  }

  get isReady() {
    return this.ready;
  }

  on(l: Listener) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  send(m: Msg) {
    if (!this.ready || !this.frame?.contentWindow) {
      // sync xabarlaridan faqat oxirgisi kerak.
      if (m.type === "sync") this.queue = this.queue.filter((q) => q.type !== "sync");
      if (m.type === "sync" || m.type === "generate" || m.type === "generateEvent" || m.type === "generateWidget") this.queue.push(m);
      return;
    }
    this.frame.contentWindow.postMessage(JSON.stringify({ ...m, fs: true }), window.location.origin);
  }

  /** Dart kod generatori orqali loyiha fayllarini olish. */
  generate(): Promise<{ files: GeneratedFile[]; warnings: string[] }> {
    const reqId = ++this.reqId;
    return new Promise((resolve) => {
      this.pending.set(reqId, resolve);
      this.send({ type: "generate", reqId });
    });
  }

  /** Bitta hodisaning Dart kodi (Mantiq muharriridagi Kod paneli). */
  generateEvent(screenId: string, eventKey: string): Promise<{ code: string; warnings: string[] }> {
    const reqId = ++this.reqId;
    return new Promise((resolve) => {
      this.pendingEvent.set(reqId, resolve);
      this.send({ type: "generateEvent", reqId, screenId, eventKey });
    });
  }

  /** One widget's Dart code; `props` previews an edit without changing the project. */
  generateWidget(screenId: string, nodeId: string, props?: Record<string, unknown>): Promise<{ code: string; warnings: string[] }> {
    const reqId = ++this.reqId;
    return new Promise((resolve) => {
      this.pendingWidget.set(reqId, resolve);
      this.send({ type: "generateWidget", reqId, screenId, nodeId, ...(props ? { props } : {}) });
    });
  }

  /** Renders one designer board frame (a screen) to a PNG (base64). */
  captureFrame(screenId: string, ratio = 2): Promise<string | null> {
    const reqId = ++this.reqId;
    return new Promise((resolve) => {
      this.pendingCapture.set(reqId, resolve);
      this.send({ type: "captureFrame", reqId, ratio, screenId });
      setTimeout(() => {
        if (this.pendingCapture.delete(reqId)) resolve(null);
      }, 15000);
    });
  }

  /** Renders the current preview to a PNG (base64, no data: prefix). */
  capture(ratio = 3): Promise<string | null> {
    const reqId = ++this.reqId;
    return new Promise((resolve) => {
      this.pendingCapture.set(reqId, resolve);
      this.send({ type: "capture", reqId, ratio });
      setTimeout(() => {
        if (this.pendingCapture.delete(reqId)) resolve(null);
      }, 15000);
    });
  }

  private onMessage = (e: MessageEvent) => {
    if (e.origin !== window.location.origin) return;
    if (!this.frame || e.source !== this.frame.contentWindow) return;
    if (typeof e.data !== "string") return;
    let m: Msg;
    try {
      m = JSON.parse(e.data);
    } catch {
      return;
    }
    if ((m as { fs?: boolean }).fs !== true) return;
    if (m.type === "ready") {
      this.ready = true;
      const q = this.queue;
      this.queue = [];
      for (const x of q) this.send(x);
    }
    if (m.type === "captured") {
      const resolve = this.pendingCapture.get(m.reqId as number);
      this.pendingCapture.delete(m.reqId as number);
      resolve?.(typeof m.png === "string" ? m.png : null);
    }
    if (m.type === "generated") {
      const resolve = this.pending.get(m.reqId as number);
      this.pending.delete(m.reqId as number);
      resolve?.({ files: m.files as GeneratedFile[], warnings: m.warnings as string[] });
    }
    if (m.type === "generatedWidget") {
      const resolve = this.pendingWidget.get(m.reqId as number);
      this.pendingWidget.delete(m.reqId as number);
      resolve?.({ code: m.code as string, warnings: m.warnings as string[] });
    }
    if (m.type === "generatedEvent") {
      const resolve = this.pendingEvent.get(m.reqId as number);
      this.pendingEvent.delete(m.reqId as number);
      resolve?.({ code: m.code as string, warnings: m.warnings as string[] });
    }
    for (const l of this.listeners) l(m);
  };
}

export const bridge = new PreviewBridge();
