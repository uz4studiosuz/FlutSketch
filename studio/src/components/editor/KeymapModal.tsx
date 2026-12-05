"use client";

import { useEffect, useState } from "react";

import { t } from "@/lib/i18n";
import { comboOf, formatCombo, KEY_DEFAULTS, keysFor, useKeymap } from "@/lib/keymap";

import { Button, Icon, Modal } from "../ui";
import type { Command } from "./CommandPalette";

/** Keyboard shortcuts: every studio action with its keys; click a row to record a new key. */
export default function KeymapModal({ actions, onClose }: { actions: Command[]; onClose: () => void }) {
  const overrides = useKeymap((s) => s.overrides);
  const { setKeys, reset, setRecording } = useKeymap.getState();
  const [q, setQ] = useState("");
  const [recording, setRec] = useState<string | null>(null);

  // While recording, the next key press (with its modifiers) becomes the action's key.
  useEffect(() => {
    if (!recording) return;
    setRecording(true);
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") return setRec(null);
      const c = comboOf(e);
      if (!c) return;
      setKeys(recording, [c]);
      setRec(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      setRecording(false);
    };
  }, [recording, setKeys, setRecording]);

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = actions.filter((a) => words.every((w) => `${a.label} ${a.group} ${keysFor(a.id).join(" ")}`.toLowerCase().includes(w)));
  const groups = [...new Set(list.map((a) => a.group))];

  return (
    <Modal
      title={t("Keyboard shortcuts")}
      onClose={onClose}
      width={620}
      footer={
        <>
          <span className="mr-auto text-[12px] text-faint">{t("Click a row, then press the new keys. Esc cancels.")}</span>
          <Button icon="restart_alt" onClick={() => reset()}>
            {t("Reset all")}
          </Button>
        </>
      }
    >
      <div className="-mx-1 mb-3 flex h-9 items-center gap-2 rounded-lg border border-line bg-panel-2 px-2.5">
        <Icon name="search" size={17} className="text-faint" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search actions or keys")} className="h-full flex-1 bg-transparent text-[13px] outline-none" />
      </div>
      <div className="-mx-1 max-h-[56vh] overflow-auto">
        {groups.map((g) => (
          <div key={g} className="mb-3">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-faint">{g}</div>
            {list
              .filter((a) => a.group === g)
              .map((a) => {
                const keys = keysFor(a.id);
                const custom = a.id in overrides;
                const rec = recording === a.id;
                return (
                  <div
                    key={a.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setRec(rec ? null : a.id)}
                    className={`group flex h-9 cursor-pointer items-center gap-3 rounded-lg px-2 text-[13px] ${rec ? "bg-accent-soft" : "hover:bg-panel-3"}`}
                  >
                    <Icon name={a.icon} size={16} className="text-muted" />
                    <span className="min-w-0 flex-1 truncate">{a.label}</span>
                    {custom && <span className="h-1.5 w-1.5 rounded-full bg-accent" title={t("Changed by you")} />}
                    {rec ? (
                      <span className="text-[12px] font-medium text-accent-ink">{t("Press keys…")}</span>
                    ) : keys.length ? (
                      <span className="flex gap-1">
                        {keys.map((k) => (
                          <kbd key={k} className="rounded border border-line bg-panel px-1.5 font-mono text-[11px] text-muted">
                            {formatCombo(k)}
                          </kbd>
                        ))}
                      </span>
                    ) : (
                      <span className="text-[12px] text-faint opacity-0 group-hover:opacity-100">{t("Set a key")}</span>
                    )}
                    {custom && !rec && (
                      <button
                        title={t("Back to default") + (KEY_DEFAULTS[a.id] ? ` (${KEY_DEFAULTS[a.id].map(formatCombo).join(", ")})` : "")}
                        onClick={(e) => (e.stopPropagation(), reset(a.id))}
                        className="grid h-6 w-6 place-items-center rounded text-faint hover:bg-panel hover:text-text"
                      >
                        <Icon name="undo" size={15} />
                      </button>
                    )}
                  </div>
                );
              })}
          </div>
        ))}
      </div>
    </Modal>
  );
}
