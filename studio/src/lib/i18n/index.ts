/**
 * FlutterSketch i18n — tiny, dependency-free.
 *
 * Source strings in the code are English: `t("Save")`. Each other language is a
 * dictionary file `src/locales/<code>.ts` mapping English -> translation. A missing
 * entry falls back to English, so a partial translation never breaks the UI.
 *
 * Placeholders: `t("{n} min ago", { n: 3 })`.
 *
 * Adding a language: see `src/locales/README.md`.
 */
import { createElement, Fragment, type ReactNode } from "react";

import uz from "@/locales/uz";
import catalogEn from "@/locales/catalog.en";

export type Lang = "en" | "uz";

/** Languages shown in the switcher (native names). */
export const LANGS: { code: Lang; name: string }[] = [
  { code: "en", name: "English" },
  { code: "uz", name: "O‘zbekcha" },
];

const DICTS: Record<Lang, Record<string, string> | null> = { en: null, uz };

const KEY = "fs.lang";

function detect(): Lang {
  if (typeof window === "undefined") return "en";
  try {
    const v = localStorage.getItem(KEY);
    if (v && v in DICTS) return v as Lang;
  } catch {}
  // First visit: Uzbek browsers get Uzbek, everyone else English.
  return navigator.language?.toLowerCase().startsWith("uz") ? "uz" : "en";
}

/**
 * Current language. Fixed for the page's lifetime (switching reloads), so
 * module-level constants that call `t()` are always correct. The studio UI is
 * rendered on the client only (see `I18nRoot`), so the server never needs it.
 */
export const lang: Lang = detect();

if (typeof document !== "undefined") document.documentElement.lang = lang;

export function t(text: string, vars?: Record<string, string | number>): string {
  const d = DICTS[lang];
  let s = (d && d[text]) || text;
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]));
  return s;
}

/**
 * Catalog strings (widget/block labels) come from the Dart catalog, which is
 * written in Uzbek. English uses `locales/catalog.en.ts`; other languages
 * translate that English text through their normal dictionary.
 */
export function tc(text: string): string {
  if (!text || lang === "uz") return text;
  const en = catalogEn[text] ?? text;
  return lang === "en" ? en : t(en);
}

export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
  } catch {}
  window.location.reload();
}

/** BCP-47 locale for dates and numbers. */
export const locale = lang === "uz" ? "uz-UZ" : "en-US";

/**
 * Translated text with inline elements: `rich(t("In {file} change {from} to {to}."), { file: <code>…</code>, … })`.
 * Keeps whole sentences translatable (word order differs between languages).
 */
export function rich(text: string, parts: Record<string, ReactNode>): ReactNode[] {
  return text.split(/(\{\w+\})/).map((chunk, i) => {
    const m = /^\{(\w+)\}$/.exec(chunk);
    return createElement(Fragment, { key: i }, m && m[1] in parts ? parts[m[1]] : chunk);
  });
}
