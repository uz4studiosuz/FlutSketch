"use client";

import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, type Completion, type CompletionContext } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, HighlightStyle, indentOnInput, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, placeholder as cmPlaceholder } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { useEffect, useRef } from "react";

import { compileScript } from "@/lib/agent/script";
import { catalog, customSpecs, type BlockSpec } from "@/lib/catalog";

/** Names the editor suggests besides the blocks: widgets on the screen, variables, screens. */
export interface ScriptNames {
  widgets: { name: string; type: string }[];
  vars: string[];
  screens: string[];
}

const KEYWORDS = new Set(["if", "elif", "else", "for", "in", "while", "repeat", "and", "or", "not", "true", "false", "range", "yes", "no", "do", "then", "catch", "error", "done"]);

/** FlutScript tokens: # comments, "strings", numbers, keywords, block calls name(…), names. */
const flutScript = StreamLanguage.define<{ widgets: Set<string> }>({
  name: "flutscript",
  startState: () => ({ widgets: new Set() }),
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.peek() === "#") {
      stream.skipToEnd();
      return "comment";
    }
    const q = stream.peek();
    if (q === '"' || q === "'") {
      stream.next();
      let esc = false;
      for (let c = stream.next(); c != null; c = stream.next()) {
        if (c === q && !esc) break;
        esc = c === "\\" && !esc;
      }
      return "string";
    }
    if (stream.match(/^-?\d+(\.\d+)?/)) return "number";
    const word = stream.match(/^[A-Za-z_]\w*/) as RegExpMatchArray | null;
    if (word) {
      const w = word[0];
      if (KEYWORDS.has(w)) return w === "true" || w === "false" ? "atom" : "keyword";
      if (stream.peek() === "(" || /^\s*\(/.test(stream.string.slice(stream.pos))) return "function";
      if (stream.peek() === ".") return "propertyName";
      return "variableName";
    }
    if (stream.match(/^(==|!=|<=|>=|\+=|-=|[-+*/%<>=])/)) return "operator";
    stream.next();
    return null;
  },
  languageData: { commentTokens: { line: "#" } },
});

const highlight = HighlightStyle.define([
  { tag: tags.keyword, color: "var(--accent)", fontWeight: "600" },
  { tag: tags.comment, color: "var(--faint)", fontStyle: "italic" },
  { tag: tags.string, color: "#16a05a" },
  { tag: [tags.number, tags.atom], color: "#c2410c" },
  { tag: tags.function(tags.variableName), color: "var(--text)", fontWeight: "600" },
  { tag: tags.propertyName, color: "#7c3aed" },
  { tag: tags.operator, color: "var(--muted)" },
]);

const theme = EditorView.theme({
  "&": { fontSize: "12px", backgroundColor: "var(--panel-2)", color: "var(--text)", borderRadius: "6px", border: "1px solid var(--line)" },
  "&.cm-focused": { outline: "none", borderColor: "var(--accent)" },
  ".cm-scroller": { fontFamily: "var(--font-code), ui-monospace, monospace", lineHeight: "1.6" },
  ".cm-content": { padding: "6px 0", caretColor: "var(--accent)" },
  ".cm-gutters": { backgroundColor: "transparent", border: "none", color: "var(--code-num)" },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 6px 0 8px", minWidth: "26px" },
  ".cm-activeLine": { backgroundColor: "transparent" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { backgroundColor: "var(--accent-soft) !important" },
  ".cm-placeholder": { color: "var(--faint)" },
  ".cm-tooltip": { backgroundColor: "var(--panel)", border: "1px solid var(--line)", borderRadius: "8px", boxShadow: "var(--sh-pop)", overflow: "hidden" },
  ".cm-tooltip-autocomplete > ul": { fontFamily: "var(--font-code), monospace", fontSize: "12px", maxHeight: "16em" },
  ".cm-tooltip-autocomplete > ul > li": { padding: "3px 8px !important" },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "var(--accent)", color: "var(--accent-fg)" },
  ".cm-completionDetail": { opacity: "0.65", fontStyle: "normal", marginLeft: "8px" },
  ".cm-completionInfo": { fontFamily: "var(--font-ui), sans-serif", fontSize: "12px", padding: "6px 10px", maxWidth: "280px" },
  ".cm-diagnostic-error": { borderLeft: "3px solid var(--danger)" },
  ".cm-lintRange-error": { backgroundImage: "none", textDecoration: "underline wavy var(--danger)", textUnderlineOffset: "3px" },
  ".cm-gutter-lint": { width: "10px" },
});

/** "name(a, b)" from a block's inputs and fields, in the order positional arguments take them. */
function signature(b: BlockSpec): string {
  const args = b.parts.filter((p) => p.kind === "input" || p.kind === "field").map((p) => p.name);
  return `(${args.join(", ")})`;
}

const blockCompletions = (): Completion[] =>
  [...catalog.blocks, ...customSpecs()]
    .filter((b) => b.shape !== "cblock" || !["if", "while", "repeat", "for_each", "for_range"].includes(b.type))
    .map((b) => ({
      label: b.type,
      type: b.shape === "statement" || b.shape === "cblock" ? "function" : "method",
      detail: signature(b),
      info: b.help || undefined,
      apply: b.parts.some((p) => p.kind === "input" || p.kind === "field") ? `${b.type}(` : b.type,
      boost: -1,
    }));

/**
 * FlutScript editor (CodeMirror): highlighting, completion of blocks, widgets, variables and screens,
 * and the compiler's error shown on its line while you type. Ctrl+Enter saves.
 */
export default function ScriptEditor({
  value,
  onChange,
  onSave,
  names,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  onSave: () => void;
  names: ScriptNames;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const cb = useRef({ onChange, onSave, names });
  useEffect(() => {
    cb.current = { onChange, onSave, names };
  });

  useEffect(() => {
    const blocks = blockCompletions();
    const complete = (ctx: CompletionContext) => {
      const word = ctx.matchBefore(/[A-Za-z_]\w*/);
      if (!word || (word.from === word.to && !ctx.explicit)) return null;
      const { widgets, vars, screens } = cb.current.names;
      const options: Completion[] = [
        ...widgets.map((w) => ({ label: w.name, type: "variable", detail: w.type, boost: 2 })),
        ...vars.map((v) => ({ label: v, type: "variable", detail: "var", boost: 1 })),
        ...screens.map((s) => ({ label: s, type: "class", detail: "screen" })),
        ...[...KEYWORDS].map((k) => ({ label: k, type: "keyword" })),
        ...blocks,
      ];
      return { from: word.from, options, validFor: /^\w*$/ };
    };
    const lint = linter(
      (v) => {
        const src = v.state.doc.toString();
        if (!src.trim()) return [];
        try {
          compileScript(src);
          return [];
        } catch (e) {
          const msg = (e as Error).message;
          const n = Number(/^(\d+)-qator/.exec(msg)?.[1] ?? 1);
          const line = v.state.doc.line(Math.min(Math.max(n, 1), v.state.doc.lines));
          return [{ from: line.from, to: Math.max(line.to, line.from + 1), severity: "error", message: msg } satisfies Diagnostic];
        }
      },
      { delay: 400 },
    );
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          history(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          flutScript,
          syntaxHighlighting(highlight),
          autocompletion({ override: [complete], icons: false }),
          lint,
          lintGutter(),
          cmPlaceholder(placeholder ?? ""),
          EditorView.lineWrapping,
          theme,
          keymap.of([
            { key: "Mod-Enter", run: () => (cb.current.onSave(), true) },
            ...closeBracketsKeymap,
            ...completionKeymap,
            ...historyKeymap,
            indentWithTab,
            ...defaultKeymap,
          ]),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) cb.current.onChange(u.state.doc.toString());
          }),
        ],
      }),
    });
    view.current = v;
    if (autoFocus) v.focus();
    return () => v.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the view is created once; value syncs below
  }, []);

  // Outside changes (Cancel, undo, the Logic tab) replace the text.
  useEffect(() => {
    const v = view.current;
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
  }, [value]);

  return <div ref={host} className="max-h-[340px] min-h-[96px] overflow-auto [&_.cm-editor]:min-h-[96px]" />;
}
