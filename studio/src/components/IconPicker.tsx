"use client";

import { useMemo, useState } from "react";

import { t } from "@/lib/i18n";
import { glyphOf, searchIcons, type IconStyle } from "@/lib/icons";

import { Icon, Modal } from "./ui";

/** Renders a Flutter icon name with the studio's Material Symbols font. */
export function FlutterIcon({ name, size = 20, className = "" }: { name: string; size?: number; className?: string }) {
  const g = glyphOf(name);
  return <Icon name={g.glyph} size={size} fill={g.fill} className={className} />;
}

const STYLES: [IconStyle | "all", string][] = [
  ["all", "All"],
  ["filled", "Filled"],
  ["outlined", "Outlined"],
  ["rounded", "Rounded"],
];

/** Searchable Material icon library (6,600+ icons). */
export function IconPicker({
  value,
  onPick,
  onClose,
  allowNone = false,
}: {
  value?: string;
  onPick: (name: string) => void;
  onClose: () => void;
  allowNone?: boolean;
}) {
  const [q, setQ] = useState("");
  const [style, setStyle] = useState<IconStyle | "all">("all");
  const [limit, setLimit] = useState(240);
  const list = useMemo(() => searchIcons(q, style), [q, style]);

  return (
    <Modal title={t("Icon library")} onClose={onClose} width={640}>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input
            autoFocus
            className="field !pl-9"
            placeholder={t("Search {n} icons…", { n: list.length.toLocaleString() })}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setLimit(240);
            }}
          />
        </div>
        <div className="flex rounded-md bg-panel-3 p-0.5 text-[12px]">
          {STYLES.map(([k, l]) => (
            <button
              key={k}
              onClick={() => setStyle(k)}
              className={`rounded-lg px-2.5 font-medium ${style === k ? "bg-panel text-text shadow-card" : "text-muted hover:text-text"}`}
            >
              {t(l)}
            </button>
          ))}
        </div>
      </div>
      <div className="grid max-h-[52vh] grid-cols-[repeat(auto-fill,minmax(72px,1fr))] gap-1 overflow-auto pr-1">
        {allowNone && (
          <button
            onClick={() => onPick("")}
            className={`flex flex-col items-center gap-1 rounded-xl p-2 text-[10px] ${!value ? "bg-accent text-accent-fg" : "text-muted hover:bg-panel-3"}`}
          >
            <Icon name="block" size={24} />
            {t("None")}
          </button>
        )}
        {list.slice(0, limit).map((n) => (
          <button
            key={n}
            title={n}
            onClick={() => onPick(n)}
            className={`flex min-w-0 flex-col items-center gap-1 overflow-hidden rounded-xl p-2 text-[10px] transition ${
              value === n ? "bg-accent text-accent-fg" : "text-muted hover:bg-panel-3 hover:text-text"
            }`}
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden">
              <FlutterIcon name={n} size={24} />
            </span>
            <span className="w-full truncate text-center">{n}</span>
          </button>
        ))}
      </div>
      {list.length > limit && (
        <button onClick={() => setLimit(limit + 480)} className="self-center text-[12.5px] font-medium text-accent hover:underline">
          {t("Show more ({n})", { n: (list.length - limit).toLocaleString() })}
        </button>
      )}
      {list.length === 0 && <p className="py-6 text-center text-[13px] text-muted">{t("Nothing found.")}</p>}
    </Modal>
  );
}

/** A field that shows the chosen icon and opens the library. */
export function IconField({ value, onChange, allowNone = false }: { value: string; onChange: (v: string) => void; allowNone?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="field flex items-center gap-2 text-left">
        {value ? <FlutterIcon name={value} size={18} /> : <Icon name="block" size={18} className="text-faint" />}
        <span className={`min-w-0 flex-1 truncate ${value ? "" : "text-faint"}`}>{value || t("— none —")}</span>
        <Icon name="apps" size={16} className="text-faint" />
      </button>
      {open && (
        <IconPicker
          value={value}
          allowNone={allowNone}
          onClose={() => setOpen(false)}
          onPick={(n) => {
            onChange(n);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
