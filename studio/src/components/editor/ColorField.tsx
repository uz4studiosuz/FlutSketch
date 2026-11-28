"use client";

import { useState } from "react";

import { Icon } from "../ui";

import { t } from "@/lib/i18n";
const SWATCHES = [
  "#FFFFFF", "#000000", "#9E9E9E", "#F44336", "#E91E63", "#9C27B0", "#673AB7", "#3F51B5",
  "#2196F3", "#03A9F4", "#00BCD4", "#009688", "#4CAF50", "#8BC34A", "#CDDC39", "#FFEB3B",
  "#FFC107", "#FF9800", "#FF5722", "#795548", "#607D8B", "#E8EAF6", "#FCE4EC", "#E0F2F1",
];

const valid = (v: string) => v === "" || /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v);

/** Rang: tayyor ranglar, hex va tizim tanlagichi. Bo'sh — tema rangi. */
export default function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [hex, setHex] = useState(value);
  const css = value && value.length === 9 ? `#${value.slice(3)}` : value;

  return (
    <div className="relative">
      <span className="field-label">{label}</span>
      <button
        type="button"
        onClick={() => {
          setHex(value);
          setOpen(!open);
        }}
        className="field flex items-center gap-2 text-left"
      >
        <span
          className="grid h-5 w-5 place-items-center rounded-full border border-line-strong"
          style={{ background: css || "transparent" }}
        >
          {!value && <Icon name="format_color_reset" size={14} className="text-muted" />}
        </span>
        {value || t("Theme color")}
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded-xl border border-line bg-panel p-3 shadow-pop">
          <div className="grid grid-cols-8 gap-1.5">
            <button
              title={t("Theme color")}
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
              className="grid aspect-square place-items-center rounded-full border border-line"
            >
              <Icon name="format_color_reset" size={14} className="text-muted" />
            </button>
            {SWATCHES.map((s) => (
              <button
                key={s}
                title={s}
                onClick={() => {
                  onChange(s);
                  setOpen(false);
                }}
                className={`aspect-square rounded-full border ${s === value ? "border-accent ring-2 ring-accent" : "border-black/10"}`}
                style={{ background: s }}
              />
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <input
              type="color"
              value={css && css.length === 7 ? css : "#3f51b5"}
              onChange={(e) => setHex(e.target.value.toUpperCase())}
              className="h-8 w-10 cursor-pointer rounded border border-line bg-transparent"
            />
            <input
              className="field font-mono"
              value={hex}
              onChange={(e) => setHex(e.target.value.trim().toUpperCase())}
              placeholder="#RRGGBB"
            />
            <button
              disabled={!valid(hex)}
              onClick={() => {
                onChange(hex);
                setOpen(false);
              }}
              className="rounded-[10px] bg-accent px-3 text-[13px] font-medium text-white disabled:opacity-40"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
