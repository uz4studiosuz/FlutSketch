"use client";

import { useMemo, useState } from "react";

import { actionCategories, type ActionEntry } from "@/lib/actionCatalog";
import { t } from "@/lib/i18n";

import { Icon } from "../ui";

/**
 * The FlutterFlow-style action list: a search box, then categories (Navigation, Backend…);
 * a category opens its actions. Searching shows matches from every category.
 */
export default function ActionPicker({ onPick, initialCategory, autoFocus = true }: { onPick: (e: ActionEntry) => void; initialCategory?: string; autoFocus?: boolean }) {
  const cats = useMemo(() => actionCategories(), []);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(initialCategory ?? null);
  const ql = q.trim().toLowerCase();
  const cat = cats.find((c) => c.key === open);
  const hits = ql ? cats.flatMap((c) => c.items.filter((i) => `${i.label} ${i.type} ${c.label}`.toLowerCase().includes(ql)).map((i) => ({ i, c }))) : [];

  const row = (i: ActionEntry, sub?: string) => (
    <button key={i.id} onClick={() => onPick(i)} className="flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px] hover:bg-panel-3">
      <Icon name={i.icon} size={17} className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate">{i.label}</span>
      {sub && <span className="shrink-0 text-[11px] text-faint">{sub}</span>}
    </button>
  );

  return (
    <div className="flex min-h-0 flex-col">
      <div className="p-2">
        <div className="flex h-9 items-center gap-2 rounded-lg border border-accent/60 bg-panel-2 px-2.5 ring-2 ring-accent/15">
          <Icon name="search" size={17} className="text-faint" />
          <input
            autoFocus={autoFocus}
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none"
            placeholder={t("Search for action…")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-1.5 pb-1.5">
        {ql ? (
          hits.length ? (
            hits.map(({ i, c }) => row(i, c.label))
          ) : (
            <p className="px-3 py-6 text-center text-[12.5px] text-muted">{t("No action matches “{q}”", { q })}</p>
          )
        ) : cat ? (
          <>
            <button onClick={() => setOpen(null)} className="mb-1 flex h-8 w-full items-center gap-1.5 rounded-md px-2 text-[12px] font-semibold text-muted hover:bg-panel-3 hover:text-text">
              <Icon name="chevron_left" size={18} />
              <Icon name={cat.icon} size={16} />
              {cat.label}
            </button>
            {cat.items.map((i) => row(i))}
          </>
        ) : (
          cats.map((c) => (
            <button key={c.key} onClick={() => setOpen(c.key)} className="flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px] font-medium hover:bg-panel-3">
              <Icon name={c.icon} size={17} className="shrink-0 text-muted" />
              <span className="flex-1">{c.label}</span>
              <span className="text-[11px] tabular-nums text-faint">{c.items.length}</span>
              <Icon name="chevron_right" size={18} className="text-faint" />
            </button>
          ))
        )}
      </div>
    </div>
  );
}
