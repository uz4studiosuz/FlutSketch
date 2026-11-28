"use client";

import type { HighlighterGeneric } from "shiki";

// Shiki og'ir — faqat kerak bo'lganda bir marta yuklanadi.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let highlighter: Promise<HighlighterGeneric<any, any>> | null = null;

export function getHighlighter() {
  highlighter ??= import("shiki").then((m) =>
    m.createHighlighter({ themes: ["github-light-default", "github-dark-default"], langs: ["dart", "yaml", "markdown"] }),
  );
  return highlighter;
}

export async function highlight(code: string, lang: "dart" | "yaml" | "markdown" = "dart") {
  const h = await getHighlighter();
  return h.codeToHtml(code, { lang, themes: { light: "github-light-default", dark: "github-dark-default" }, defaultColor: "light" });
}
