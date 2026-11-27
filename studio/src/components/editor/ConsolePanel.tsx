"use client";

import { useEffect, useRef } from "react";

import { useEditor } from "@/lib/store";

import { Icon } from "../ui";

export default function ConsolePanel({ className = "" }: { className?: string }) {
  const lines = useEditor((s) => s.console);
  const clear = useEditor((s) => s.clearConsole);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Yangi brauzerlarda scrollIntoView Promise qaytaradi — effect dan qaytarmaymiz.
    end.current?.scrollIntoView({ block: "end" });
  }, [lines]);

  return (
    <div className={`flex flex-col bg-panel ${className}`}>
      <div className="flex h-9 shrink-0 items-center gap-2 px-4 text-[12px] font-medium text-muted">
        <Icon name="terminal" size={16} />
        <span className="flex-1">Konsol</span>
        {lines.length > 0 && (
          <button onClick={clear} className="rounded-md px-1.5 py-0.5 hover:bg-panel-3 hover:text-text">
            Tozalash
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-4 pb-2 font-mono text-[12px] leading-[1.7]">
        {lines.length === 0 ? (
          <div className="text-faint">&quot;konsolga yoz&quot; bloki natijalari va xatolar shu yerda</div>
        ) : (
          lines.map((l, i) => (
            <div key={i} className={`flex gap-3 ${l.error ? "text-danger" : "text-text"}`}>
              <span className="shrink-0 text-faint">{new Date(l.time).toLocaleTimeString("uz-UZ")}</span>
              <span className="break-all">{l.text}</span>
            </div>
          ))
        )}
        <div ref={end} />
      </div>
    </div>
  );
}
