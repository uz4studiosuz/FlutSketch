"use client";

// Figma-style Variables: color variables with Light / Dark mode values and number
// variables (spacing, radius, sizes). Props link to them as "@name"; the exported
// app gets them as AppColors / AppSpacing in lib/theme/app_tokens.dart.
import { useState } from "react";

import { t } from "@/lib/i18n";
import { walk, walkBlocks, type Project } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Button, IconButton } from "../ui";

const css = (v: string) => (v.length === 9 ? `#${v.slice(3)}` : v);
const cleanName = (s: string) => s.trim().replace(/[^A-Za-z0-9_/-]/g, "");

/** Ready spacing / radius scale (8-pt grid). */
export const DEFAULT_NUMBER_TOKENS: Record<string, number> = {
  "space-xs": 4,
  "space-sm": 8,
  "space-md": 16,
  "space-lg": 24,
  "space-xl": 32,
  "radius-sm": 8,
  "radius-md": 12,
  "radius-lg": 20,
};

/** A starter palette with light and dark values. */
const DEFAULT_COLORS: [string, string, string][] = [
  ["primary", "#4F46E5", "#A5B4FC"],
  ["surface", "#FFFFFF", "#1C1B1F"],
  ["surface-alt", "#F4F4F5", "#2B2930"],
  ["text", "#18181B", "#F4F4F5"],
  ["text-muted", "#71717A", "#A1A1AA"],
  ["border", "#E4E4E7", "#3F3F46"],
  ["success", "#16A34A", "#4ADE80"],
  ["danger", "#DC2626", "#F87171"],
];

/** Every prop / block field that links to "@from" now links to "@to" (null — unlinks: keeps [fallback]). */
function relink(p: Project, from: string, to: string | null, fallback: string | number | undefined, isColor: boolean) {
  const old = `@${from}`;
  const fix = (o: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(o)) {
      if (v === old) {
        if (to) o[k] = `@${to}`;
        else if (fallback !== undefined) o[k] = fallback;
        else delete o[k];
      } else if (v && typeof v === "object" && !Array.isArray(v) && (k === "@tablet" || k === "@desktop")) fix(v as Record<string, unknown>);
    }
  };
  for (const s of p.screens) {
    for (const n of walk(s.root)) fix(n.props);
    for (const stack of Object.values(s.events)) for (const b of stack) for (const x of walkBlocks(b)) fix(x.fields as Record<string, unknown>);
  }
  if (isColor) for (const st of Object.values(p.textStyles ?? {})) fix(st as Record<string, unknown>);
}

/** How many props link to "@name". */
function usesOf(p: Project, name: string) {
  const ref = `@${name}`;
  let c = 0;
  const count = (o: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(o)) {
      if (v === ref) c++;
      else if (v && typeof v === "object" && (k === "@tablet" || k === "@desktop")) count(v as Record<string, unknown>);
    }
  };
  for (const s of p.screens) for (const n of walk(s.root)) count(n.props);
  for (const st of Object.values(p.textStyles ?? {})) count(st as Record<string, unknown>);
  return c;
}

/** Click-to-rename variable name. */
function NameCell({ name, onRename }: { name: string; onRename: (to: string) => void }) {
  const [edit, setEdit] = useState<string | null>(null);
  if (edit !== null)
    return (
      <input
        autoFocus
        className="field !h-7 min-w-0 flex-1 !px-1.5 font-mono text-[12px]"
        value={edit}
        onChange={(e) => setEdit(e.target.value)}
        onBlur={() => {
          const n = cleanName(edit);
          if (n && n !== name) onRename(n);
          setEdit(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setEdit(null);
        }}
      />
    );
  return (
    <button className="min-w-0 flex-1 truncate text-left font-mono text-[12.5px] hover:text-accent" title={t("Rename")} onClick={() => setEdit(name)}>
      {name}
    </button>
  );
}

function Swatch({ value, placeholder, onChange, onClear }: { value: string; placeholder?: string; onChange: (v: string) => void; onClear?: () => void }) {
  const shown = value || placeholder || "";
  return (
    <div className="group flex min-w-0 flex-1 items-center gap-1.5">
      <label
        className={`relative h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-md border ${value ? "border-black/10" : "border-dashed border-line-strong opacity-60"}`}
        style={{ background: css(shown) }}
      >
        <input type="color" className="absolute inset-0 opacity-0" value={css(shown || "#000000").slice(0, 7)} onChange={(e) => onChange(e.target.value.toUpperCase())} />
      </label>
      <span className={`truncate font-mono text-[11px] ${value ? "text-muted" : "text-faint"}`}>{value || t("same")}</span>
      {value && onClear && (
        <button className="ml-auto hidden text-[11px] text-faint hover:text-danger group-hover:block" title={t("Use the light value")} onClick={onClear}>
          ×
        </button>
      )}
    </div>
  );
}

const head = "text-[11px] font-semibold uppercase tracking-wider text-faint";

/** Color variables: one row per token, a column per mode (Light / Dark). */
export function ColorVariables() {
  const light = useEditor((s) => s.project?.colorTokens) ?? {};
  const darkVals = useEditor((s) => s.project?.colorTokensDark) ?? {};
  const isDark = useEditor((s) => s.project?.dark ?? false);
  const mutate = useEditor((s) => s.mutate);
  const project = useEditor((s) => s.project)!;
  const [newName, setNewName] = useState("");

  const rename = (from: string, to: string) =>
    mutate((p) => {
      if (p.colorTokens?.[to] !== undefined) return;
      const re = <T,>(o: Record<string, T> | undefined) => (o ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k === from ? to : k, v])) : o);
      p.colorTokens = re(p.colorTokens);
      p.colorTokensDark = re(p.colorTokensDark);
      relink(p, from, to, undefined, true);
    });
  const remove = (name: string) =>
    mutate((p) => {
      const value = p.colorTokens?.[name];
      const next = { ...(p.colorTokens ?? {}) };
      delete next[name];
      p.colorTokens = next;
      if (p.colorTokensDark) {
        const d = { ...p.colorTokensDark };
        delete d[name];
        p.colorTokensDark = d;
      }
      relink(p, name, null, value, true);
    });
  const mode = (dark: boolean) => (
    <button
      className={`flex flex-1 items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left ${head} ${isDark === dark ? "bg-accent-soft !text-accent" : "hover:bg-panel-3"}`}
      title={t("Preview this mode on the canvas")}
      onClick={() => mutate((p) => void (p.dark = dark), "theme")}
    >
      {dark ? "☾" : "☀"} {dark ? t("Dark") : t("Light")}
    </button>
  );

  return (
    <section id="ds-colors">
      <div className="mb-2 flex items-center gap-2">
        <h3 className={head}>{t("Color variables")}</h3>
        {!Object.keys(light).length && (
          <button
            className="text-[12px] font-medium text-accent"
            onClick={() =>
              mutate((p) => {
                p.colorTokens = Object.fromEntries(DEFAULT_COLORS.map(([n, l]) => [n, l]));
                p.colorTokensDark = Object.fromEntries(DEFAULT_COLORS.map(([n, , d]) => [n, d]));
              })
            }
          >
            + {t("Add a starter palette (light + dark)")}
          </button>
        )}
      </div>
      {Object.keys(light).length > 0 && (
        <div className="overflow-hidden rounded-xl border border-line">
          <div className="flex items-center gap-2 border-b border-line bg-panel-2 px-2 py-1.5">
            <span className={`flex-1 px-1.5 ${head}`}>{t("Name")}</span>
            {mode(false)}
            {mode(true)}
            <span className="w-[30px]" />
          </div>
          {Object.entries(light).map(([name, color]) => (
            <div key={name} className="flex items-center gap-2 border-b border-line px-2 py-1.5 last:border-b-0">
              <span className="flex min-w-0 flex-1 items-center gap-1.5 px-1.5">
                <span className="text-accent">◆</span>
                <NameCell name={name} onRename={(to) => rename(name, to)} />
                <span className="shrink-0 text-[10.5px] text-faint">{usesOf(project, name) || ""}</span>
              </span>
              <Swatch value={color} onChange={(v) => mutate((p) => void ((p.colorTokens ??= {})[name] = v), `token.${name}`)} />
              <Swatch
                value={darkVals[name] ?? ""}
                placeholder={color}
                onChange={(v) => mutate((p) => void ((p.colorTokensDark ??= {})[name] = v), `token.dark.${name}`)}
                onClear={() =>
                  mutate((p) => {
                    const d = { ...(p.colorTokensDark ?? {}) };
                    delete d[name];
                    p.colorTokensDark = d;
                  })
                }
              />
              <IconButton icon="delete" title={t("Delete")} size={30} onClick={() => remove(name)} />
            </div>
          ))}
        </div>
      )}
      <form
        className="mt-2 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = cleanName(newName);
          if (!n || light[n] !== undefined) return;
          mutate((p) => void ((p.colorTokens ??= {})[n] = "#6366F1"));
          setNewName("");
        }}
      >
        <input className="field !h-8 flex-1" placeholder={t("e.g. brand")} value={newName} onChange={(e) => setNewName(e.target.value)} />
        <Button icon="add">{t("Add")}</Button>
      </form>
    </section>
  );
}

/** Number variables: spacing, radius and sizes. */
export function NumberVariables() {
  const tokens = useEditor((s) => s.project?.numberTokens) ?? {};
  const mutate = useEditor((s) => s.mutate);
  const project = useEditor((s) => s.project)!;
  const [newName, setNewName] = useState("");

  const rename = (from: string, to: string) =>
    mutate((p) => {
      if (p.numberTokens?.[to] !== undefined) return;
      p.numberTokens = Object.fromEntries(Object.entries(p.numberTokens ?? {}).map(([k, v]) => [k === from ? to : k, v]));
      relink(p, from, to, undefined, false);
    });
  const remove = (name: string) =>
    mutate((p) => {
      const value = p.numberTokens?.[name];
      const next = { ...(p.numberTokens ?? {}) };
      delete next[name];
      p.numberTokens = next;
      relink(p, name, null, value, false);
    });

  return (
    <section id="ds-numbers">
      <div className="mb-2 flex items-center gap-2">
        <h3 className={head}>{t("Number variables")}</h3>
        {!Object.keys(tokens).length && (
          <button className="text-[12px] font-medium text-accent" onClick={() => mutate((p) => void (p.numberTokens = { ...DEFAULT_NUMBER_TOKENS }))}>
            + {t("Add a spacing & radius scale")}
          </button>
        )}
      </div>
      {Object.keys(tokens).length > 0 && (
        <div className="grid gap-1.5 sm:grid-cols-2">
          {Object.entries(tokens).map(([name, v]) => (
            <div key={name} className="flex items-center gap-2 rounded-xl border border-line px-2 py-1.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-panel-3 text-[11px] font-semibold text-muted">#</span>
              <NameCell name={name} onRename={(to) => rename(name, to)} />
              <span className="shrink-0 text-[10.5px] text-faint">{usesOf(project, name) || ""}</span>
              <input
                type="number"
                className="field !h-7 !w-16 !px-1.5 text-center tabular-nums"
                value={v}
                onChange={(e) => e.target.value !== "" && mutate((p) => void ((p.numberTokens ??= {})[name] = Number(e.target.value)), `num.${name}`)}
              />
              <IconButton icon="delete" title={t("Delete")} size={28} onClick={() => remove(name)} />
            </div>
          ))}
        </div>
      )}
      <form
        className="mt-2 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = cleanName(newName);
          if (!n || tokens[n] !== undefined) return;
          mutate((p) => void ((p.numberTokens ??= {})[n] = 16));
          setNewName("");
        }}
      >
        <input className="field !h-8 flex-1" placeholder={t("e.g. gap")} value={newName} onChange={(e) => setNewName(e.target.value)} />
        <Button icon="add">{t("Add")}</Button>
      </form>
    </section>
  );
}
