"use client";

import { useEffect, useState } from "react";

import { bridge } from "@/lib/bridge";
import { highlight } from "@/lib/highlight";
import { useEditor } from "@/lib/store";

import { Icon, IconButton } from "../ui";

import { t } from "@/lib/i18n";
/**
 * Tanlangan hodisaning Dart kodi — bloklar o'zgarganda jonli yangilanadi.
 * Kodni preview ichidagi Dart generatori yaratadi (eksport bilan bir xil).
 */
export default function EventCodePanel({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project);
  const screenId = useEditor((s) => s.screenId);
  const eventKey = useEditor((s) => s.eventKey);
  const [code, setCode] = useState("");
  const [html, setHtml] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      const r = await bridge.generateEvent(screenId, eventKey);
      if (!alive) return;
      setCode(r.code);
      setWarnings(r.warnings);
      const h = await highlight(r.code);
      if (alive) setHtml(h);
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [project, screenId, eventKey]);

  const lines = code ? code.split("\n").length : 0;

  return (
    <div className="flex h-full flex-col border-t border-line bg-panel">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-4 text-[12px]">
        <Icon name="code" size={17} className="text-accent" />
        <span className="font-semibold">{t("Event code")}</span>
        <span className="text-muted">Dart · {lines} qator</span>
        {warnings.length > 0 && (
          <span className="flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-amber-700" title={warnings.join("\n")}>
            <Icon name="warning" size={14} /> {warnings[0]}
          </span>
        )}
        <div className="flex-1" />
        <button
          onClick={() => {
            navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
          className="flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-muted hover:bg-panel-3 hover:text-text"
        >
          <Icon name={copied ? "check" : "content_copy"} size={15} />
          {copied ? t("Copied") : t("Copy")}
        </button>
        <IconButton icon="close" title={t("Close")} onClick={onClose} size={28} />
      </div>
      <div className="code-view min-h-0 flex-1 overflow-auto px-2 py-2" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
