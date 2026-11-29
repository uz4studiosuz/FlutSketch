"use client";

import { useMemo, useState } from "react";

import { callModel, loadConfig } from "@/lib/agent/providers";
import { t } from "@/lib/i18n";
import { walk, type Project } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Button, Icon } from "../ui";

export type L10n = NonNullable<Project["l10n"]>;

export const LANGS: [string, string][] = [
  ["uz", "O'zbekcha"],
  ["ru", "Русский"],
  ["en", "English"],
  ["kk", "Қазақша"],
  ["ky", "Кыргызча"],
  ["tg", "Тоҷикӣ"],
  ["tr", "Türkçe"],
  ["ar", "العربية"],
  ["de", "Deutsch"],
  ["fr", "Français"],
  ["es", "Español"],
  ["zh", "中文"],
];
const langName = (c: string) => LANGS.find((l) => l[0] === c)?.[1] ?? c;

/** Text-bearing props per widget type (what the user sees). */
const TEXT_PROPS: Record<string, string[]> = {
  text: ["text"],
  button: ["text"],
  textfield: ["label", "hint"],
  listtile: ["text", "subtitle"],
  chip: ["label"],
  checkbox: ["label"],
  switch: ["label"],
  badge: ["text"],
  expansion: ["title"],
  tooltip: ["message"],
  dropdown: ["hint"],
  datefield: ["label"],
  avatar: [],
};

/** Every visible text of the project (screen titles, widget texts, navigation labels), in order. */
export function collectTexts(p: Project): { text: string; where: string }[] {
  const out = new Map<string, string>();
  const add = (v: unknown, where: string) => {
    const s = typeof v === "string" ? v.trim() : "";
    // Skip empty texts, pure {variables} and texts without letters (numbers, emoji, symbols).
    if (!s || /^\{[^}]+\}$/.test(s) || !/\p{L}/u.test(s.replace(/\{[^}]*\}/g, ""))) return;
    if (!out.has(s)) out.set(s, where);
  };
  for (const s of p.screens) {
    if (s.kind !== "component") add(s.title, s.name);
    for (const n of walk(s.root)) for (const k of TEXT_PROPS[n.type] ?? []) add(n.props[k], `${s.name} · ${n.name}`);
  }
  for (const i of [...(p.navItems ?? []), ...(p.drawerItems ?? [])]) add(i.label, t("Navigation"));
  return [...out].map(([text, where]) => ({ text, where }));
}

export default function Localization() {
  const project = useEditor((s) => s.project)!;
  const mutate = useEditor((s) => s.mutate);
  const l10n: L10n = project.l10n ?? { langs: [], default: "uz", strings: {} };
  const texts = useMemo(() => collectTexts(project), [project]);
  const [add, setAdd] = useState("ru");
  const [filter, setFilter] = useState<"all" | "missing">("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const set = (patch: Partial<L10n>) => mutate((p) => void (p.l10n = { ...(p.l10n ?? { langs: [], default: "uz", strings: {} }), ...patch }));
  const setText = (src: string, lang: string, v: string) =>
    mutate((p) => {
      const l = (p.l10n ??= { langs: [], default: "uz", strings: {} });
      l.strings = { ...l.strings, [src]: { ...(l.strings[src] ?? {}), [lang]: v } };
    }, `l10n.${lang}.${src}`);

  if (!l10n.langs.length) {
    return (
      <div className="grid h-full place-items-center p-8 text-center">
        <div className="max-w-md space-y-3">
          <Icon name="translate" size={42} className="text-accent" />
          <p className="text-[15px] font-semibold">{t("Make the app multilingual")}</p>
          <p className="text-[13px] text-muted">
            {t("All texts of the app are collected here automatically ({n} now). Add languages, translate (or let the AI do it), and add a “set language” block to a button. The choice is remembered.", { n: texts.length })}
          </p>
          <div className="flex items-center justify-center gap-2">
            <span className="text-[13px] text-muted">{t("The app is written in")}</span>
            <select className="field !h-9 !w-40" value={l10n.default} onChange={(e) => set({ default: e.target.value })}>
              {LANGS.map(([c, n]) => (
                <option key={c} value={c}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <Button variant="primary" icon="add" onClick={() => set({ langs: [l10n.default, l10n.default === "ru" ? "en" : "ru"], strings: l10n.strings })}>
            {t("Start translating")}
          </Button>
        </div>
      </div>
    );
  }

  const others = l10n.langs.filter((l) => l !== l10n.default);
  const done = (lang: string) => texts.filter((x) => l10n.strings[x.text]?.[lang]?.trim()).length;
  const rows = filter === "missing" ? texts.filter((x) => others.some((l) => !l10n.strings[x.text]?.[l]?.trim())) : texts;

  /** Translates the missing texts with the AI agent's model (settings of the agent panel). */
  const translateAI = async (lang: string) => {
    const cfg = loadConfig();
    if (!cfg.key && cfg.provider !== "custom") return setErr(t("Set up the AI agent first (provider and key) — the same model translates."));
    const todo = texts.filter((x) => !l10n.strings[x.text]?.[lang]?.trim()).map((x) => x.text);
    if (!todo.length) return;
    setErr(null);
    try {
      for (let i = 0; i < todo.length; i += 60) {
        const part = todo.slice(i, i + 60);
        setBusy(t("Translating to {lang}… {n}/{total}", { lang: langName(lang), n: i, total: todo.length }));
        const system =
          "You translate mobile app UI texts. Keep {placeholders} exactly as they are, keep emoji and punctuation, use short natural UI wording. " +
          'Answer ONLY with a JSON object: {"source text": "translation", ...}.';
        const reply = await callModel(cfg, system, [{ role: "user", text: `From ${langName(l10n.default)} (${l10n.default}) to ${langName(lang)} (${lang}):\n${JSON.stringify(part)}` }], []);
        const m = /\{[\s\S]*\}/.exec(reply.text ?? "");
        if (!m) throw new Error(t("The model did not return JSON"));
        const map = JSON.parse(m[0]) as Record<string, unknown>;
        mutate((p) => {
          const l = (p.l10n ??= { langs: [], default: "uz", strings: {} });
          const strings = { ...l.strings };
          for (const src of part) if (typeof map[src] === "string" && map[src]) strings[src] = { ...(strings[src] ?? {}), [lang]: String(map[src]) };
          l.strings = strings;
        });
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Icon name="translate" size={20} className="text-accent" />
        <span className="text-[15px] font-semibold">{t("Translations")}</span>
        <span className="text-[12px] text-muted">{t("{n} texts", { n: texts.length })}</span>
        <div className="flex-1" />
        <span className="text-[12px] text-muted">{t("Preview in")}</span>
        <div className="flex rounded-lg bg-panel-2 p-0.5">
          {l10n.langs.map((l) => (
            <button
              key={l}
              onClick={() => set({ preview: l })}
              className={`h-7 rounded-md px-2.5 font-mono text-[12px] uppercase ${(l10n.preview ?? l10n.default) === l ? "bg-panel font-semibold shadow-card" : "text-muted"}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-panel-2 p-3 text-[12.5px]">
        <span className="text-muted">{t("Main language")}:</span>
        <b>{langName(l10n.default)}</b>
        {others.map((l) => (
          <span key={l} className="flex items-center gap-1.5 rounded-full border border-line bg-panel px-2.5 py-1">
            {langName(l)}
            <span className="text-[11px] text-muted">
              {done(l)}/{texts.length}
            </span>
            <button className="text-accent" title={t("Translate the missing texts with AI")} disabled={!!busy} onClick={() => void translateAI(l)}>
              <Icon name="auto_awesome" size={15} />
            </button>
            <button className="text-faint hover:text-danger" title={t("Remove language")} onClick={() => set({ langs: l10n.langs.filter((x) => x !== l), preview: l10n.preview === l ? undefined : l10n.preview })}>
              <Icon name="close" size={14} />
            </button>
          </span>
        ))}
        <select className="field !h-8 !w-36" value={add} onChange={(e) => setAdd(e.target.value)}>
          {LANGS.filter(([c]) => !l10n.langs.includes(c)).map(([c, n]) => (
            <option key={c} value={c}>
              {n}
            </option>
          ))}
        </select>
        <Button icon="add" onClick={() => !l10n.langs.includes(add) && set({ langs: [...l10n.langs, add] })}>
          {t("Add language")}
        </Button>
        <div className="flex-1" />
        <label className="flex items-center gap-1.5 text-muted">
          <input type="checkbox" checked={filter === "missing"} onChange={(e) => setFilter(e.target.checked ? "missing" : "all")} /> {t("Only untranslated")}
        </label>
      </div>
      {busy && (
        <p className="mb-3 flex items-center gap-2 rounded-lg bg-accent/10 px-3 py-2 text-[12.5px] text-accent">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent" /> {busy}
        </p>
      )}
      {err && <p className="mb-3 rounded-lg bg-red-500/10 px-3 py-2 text-[12.5px] text-danger">{err}</p>}
      <p className="mb-3 text-[12px] text-muted">
        {t("In the app: Blocks → Actions → “setLanguage” (e.g. on a button: set language “ru”). {var} placeholders must stay in the translation.")}
      </p>

      <div className="overflow-hidden rounded-xl border border-line">
        <table className="w-full border-collapse text-[13px]">
          <thead className="bg-panel-2 text-left text-[11.5px] uppercase tracking-wide text-faint">
            <tr>
              <th className="w-[34%] px-3 py-2 font-semibold">
                {langName(l10n.default)} <span className="normal-case text-faint">({t("source")})</span>
              </th>
              {others.map((l) => (
                <th key={l} className="px-3 py-2 font-semibold">
                  {langName(l)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.text} className="border-t border-line align-top">
                <td className="px-3 py-2">
                  <div className="whitespace-pre-wrap break-words">{x.text}</div>
                  <div className="mt-0.5 truncate text-[11px] text-faint">{x.where}</div>
                </td>
                {others.map((l) => (
                  <td key={l} className="px-2 py-1.5">
                    <textarea
                      rows={Math.min(4, Math.max(1, Math.ceil(x.text.length / 38)))}
                      className={`w-full resize-y rounded-md border bg-panel px-2 py-1.5 text-[13px] ${l10n.strings[x.text]?.[l]?.trim() ? "border-line" : "border-amber-400/60"}`}
                      value={l10n.strings[x.text]?.[l] ?? ""}
                      placeholder={x.text}
                      onChange={(e) => setText(x.text, l, e.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
