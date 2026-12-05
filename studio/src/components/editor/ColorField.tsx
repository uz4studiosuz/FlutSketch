"use client";

import { useState } from "react";

import { useEditor } from "@/lib/store";

import { Icon } from "../ui";

import { t } from "@/lib/i18n";
const SWATCHES = [
  "#FFFFFF", "#000000", "#9E9E9E", "#F44336", "#E91E63", "#9C27B0", "#673AB7", "#3F51B5",
  "#2196F3", "#03A9F4", "#00BCD4", "#009688", "#4CAF50", "#8BC34A", "#CDDC39", "#FFEB3B",
  "#FFC107", "#FF9800", "#FF5722", "#795548", "#607D8B", "#E8EAF6", "#FCE4EC", "#E0F2F1",
];

const valid = (v: string) => v === "" || /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v);
const NO_TOKENS: Record<string, string> = {};
const cssOf = (v: string) => (v && v.length === 9 ? `#${v.slice(3)}` : v);

/** Rang: tayyor ranglar, hex va tizim tanlagichi. Bo'sh — tema rangi. */
export default function ColorField({
  label,
  value: raw,
  onChange,
}: {
  label: string;
  value: string | undefined;
  onChange: (v: string) => void;
}) {
  const value = typeof raw === "string" ? raw : "";
  const [open, setOpen] = useState(false);
  const tokens = useEditor((s) => s.project?.colorTokens) ?? NO_TOKENS;
  const token = value.startsWith("@") ? value.slice(1) : null;
  const darkVals = useEditor((s) => (s.project?.dark ? s.project.colorTokensDark : undefined));
  const resolved = token ? (darkVals?.[token] || tokens[token] || "") : value;
  const [hex, setHex] = useState(resolved);
  const [naming, setNaming] = useState<string | null>(null);
  const css = cssOf(resolved);
  const saveToken = (name: string, color: string) =>
    useEditor.getState().mutate((p) => void ((p.colorTokens ??= {})[name] = color));

  return (
    <div className="relative">
      <span className="field-label">{label}</span>
      <button
        type="button"
        onClick={() => {
          setHex(resolved);
          setNaming(null);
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
        {token ? (
          <span className="flex items-center gap-1">
            <span className="text-accent">◆</span> {token}
          </span>
        ) : (
          value || t("Theme color")
        )}
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded-xl border border-line bg-panel p-3 shadow-pop">
          {Object.keys(tokens).length > 0 && (
            <div className="mb-3">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Color styles")}</div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(tokens).map(([name, c]) => (
                  <button
                    key={name}
                    title={`${name} · ${c}`}
                    onClick={() => {
                      onChange(`@${name}`);
                      setOpen(false);
                    }}
                    className={`flex h-7 items-center gap-1.5 rounded-full border pl-1 pr-2.5 text-[12px] ${token === name ? "border-accent ring-1 ring-accent" : "border-line hover:border-line-strong"}`}
                  >
                    <span className="h-5 w-5 rounded-full border border-black/10" style={{ background: cssOf(c) }} />
                    {name}
                  </button>
                ))}
              </div>
            </div>
          )}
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
              className="rounded-md bg-accent px-3 text-[13px] font-medium text-accent-fg disabled:opacity-40"
            >
              OK
            </button>
          </div>
          {hex && valid(hex) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[12px]">
              {token && (
                <button
                  className="flex items-center gap-1 font-medium text-accent hover:underline"
                  onClick={() => {
                    saveToken(token, hex);
                    setOpen(false);
                  }}
                  title={t("Every widget using this style changes")}
                >
                  <Icon name="sync" size={14} /> {t("Update style “{name}”", { name: token })}
                </button>
              )}
              {naming === null ? (
                <button className="flex items-center gap-1 font-medium text-accent hover:underline" onClick={() => setNaming("")}>
                  <Icon name="bookmark_add" size={14} /> {t("Save as color style")}
                </button>
              ) : (
                <form
                  className="flex flex-1 items-center gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = naming.trim().replace(/[^A-Za-z0-9_-]/g, "");
                    if (!n) return;
                    saveToken(n, hex);
                    onChange(`@${n}`);
                    setOpen(false);
                  }}
                >
                  <input autoFocus className="field !h-7 flex-1" placeholder={t("e.g. brand")} value={naming} onChange={(e) => setNaming(e.target.value)} />
                  <button className="rounded-md bg-accent px-2.5 py-1 text-[12px] font-medium text-accent-fg">{t("Save")}</button>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
