"use client";

import { useEffect, useRef, useState } from "react";

import { blocksToScript } from "@/lib/agent/script";
import { execTool } from "@/lib/agent/tools";
import { t } from "@/lib/i18n";
import { findNode } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Icon } from "../ui";

/**
 * An event of the selected widget, editable right in the properties panel as FlutScript
 * (the short text form of blocks). "Blocks" opens the same event in the Logic tab.
 */
export default function EventInline({ label, eventKey, widget, event }: { label: string; eventKey: string; widget: string; event: string }) {
  const project = useEditor((s) => s.project)!;
  const screenId = useEditor((s) => s.screenId);
  const screen = project.screens.find((s) => s.id === screenId) ?? project.screens[0];
  const blocks = screen.events[eventKey] ?? [];
  const script = blocks.length
    ? blocksToScript(blocks, (id, kind) => (kind === "screen" ? project.screens.find((x) => x.id === id)?.name : findNode(screen, id)?.name) ?? id)
    : "";
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(script);
  const [error, setError] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const dirty = draft !== script;

  // Follow outside changes (undo, Logic tab) while there are no local edits.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mirror the project's script when not editing
    if (!dirty || !open) setDraft(script);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the stored script changes
  }, [script, eventKey]);

  const save = () => {
    setError(null);
    if (!draft.trim()) {
      useEditor.getState().mutate((_, s) => void delete s.events[eventKey], "inline-event");
      return;
    }
    const r = execTool("set_event_script", { screen: screen.name, widget, event, script: draft, mode: "replace" }, "inline-event");
    if (!r.ok) {
      let msg = r.summary;
      try {
        msg = JSON.parse(r.result).error ?? msg;
      } catch {}
      setError(String(msg).replace(/^✕\s*/, ""));
    }
  };

  return (
    <div className={`rounded-lg border ${open ? "border-line-strong" : "border-line"} bg-panel`}>
      <div className="flex items-center gap-2 px-3 py-2">
        <button onClick={() => (setOpen(!open), setTimeout(() => area.current?.focus(), 0))} className="flex min-w-0 flex-1 items-center gap-2 text-left text-[13px] font-medium">
          <Icon name="bolt" size={17} fill={blocks.length > 0} className={blocks.length ? "text-amber-500" : "text-faint"} />
          <span className="flex-1 truncate">{label}</span>
          {blocks.length > 0 && <span className="text-[11px] font-normal tabular-nums text-faint">{t("{n} steps", { n: blocks.length })}</span>}
          <Icon name={open ? "expand_less" : "expand_more"} size={18} className="text-faint" />
        </button>
        <button onClick={() => useEditor.getState().openEvent(eventKey)} title={t("Open as blocks")} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-panel-3 hover:text-text">
          <Icon name="extension" size={16} />
        </button>
      </div>
      {!open && blocks.length > 0 && (
        <pre className="mx-3 mb-2.5 max-h-20 overflow-hidden whitespace-pre-wrap font-mono text-[11.5px] leading-[1.5] text-muted">{script}</pre>
      )}
      {open && (
        <div className="border-t border-line p-2.5">
          <textarea
            ref={area}
            value={draft}
            spellCheck={false}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                save();
              } else if (e.key === "Tab") {
                e.preventDefault();
                const el = e.currentTarget;
                const a = el.selectionStart;
                setDraft(draft.slice(0, a) + "  " + draft.slice(el.selectionEnd));
                setTimeout(() => el.setSelectionRange(a + 2, a + 2), 0);
              }
            }}
            placeholder={'snackbar("Saved")\nnavigate(details)'}
            rows={Math.min(14, Math.max(4, draft.split("\n").length + 1))}
            className="w-full resize-y rounded-md border border-line bg-panel-2 p-2 font-mono text-[12px] leading-[1.55] outline-none focus:border-accent"
          />
          {error && <p className="mt-1.5 rounded bg-danger/10 px-2 py-1 text-[12px] text-danger">{error}</p>}
          <div className="mt-2 flex items-center gap-2">
            <span className="flex-1 text-[11px] text-faint">{t("Ctrl+Enter to save")}</span>
            {dirty && (
              <button onClick={() => (setDraft(script), setError(null))} className="h-7 rounded-md px-2.5 text-[12px] text-muted hover:bg-panel-3">
                {t("Cancel")}
              </button>
            )}
            <button onClick={save} disabled={!dirty} className="h-7 rounded-md bg-accent px-3 text-[12px] font-medium text-accent-fg hover:bg-accent-ink disabled:opacity-40">
              {t("Save")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
