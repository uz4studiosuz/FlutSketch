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
    <div className={`flex flex-col bg-[#0b0d11] ${className}`}>
      <div className="flex h-8 shrink-0 items-center gap-2 border-b border-line px-3 text-[12px] text-muted">
        <Icon name="terminal" size={16} />
        <span className="flex-1">Konsol</span>
        <button onClick={clear} className="hover:text-text">
          tozalash
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-3 py-2 font-mono text-[12px] leading-relaxed">
        {lines.length === 0 ? (
          <div className="text-[#4b5263]">&quot;konsolga yoz&quot; bloki natijalari va xatolar shu yerda</div>
        ) : (
          lines.map((l, i) => (
            <div key={i} className={l.error ? "text-red-400" : "text-[#c8ccd6]"}>
              <span className="mr-2 text-[#4b5263]">{new Date(l.time).toLocaleTimeString("uz-UZ")}</span>
              {l.text}
            </div>
          ))
        )}
        <div ref={end} />
      </div>
    </div>
  );
}
