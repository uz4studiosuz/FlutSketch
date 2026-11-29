"use client";

// "</> Code" for one widget: view and edit its Dart code in place.
import { useEffect, useRef, useState } from "react";

import { bridge } from "@/lib/bridge";
import { specOf } from "@/lib/catalog";
import { highlight } from "@/lib/highlight";
import { t } from "@/lib/i18n";
import { findNode, newId, parentOf, type WidgetNode } from "@/lib/model";
import { useEditor } from "@/lib/store";
import * as tree from "@/lib/tree";
import { propsFromEdit } from "@/lib/widgetCode";

import { Button, Icon, IconButton } from "../ui";

/** Listens for openWidgetCode(id) and shows the editor. */
export default function WidgetCodeHost() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setId((e as CustomEvent<string>).detail);
    window.addEventListener("fs:widgetCode", on);
    return () => window.removeEventListener("fs:widgetCode", on);
  }, []);
  return id ? <WidgetCodeModal key={id} id={id} onClose={() => setId(null)} /> : null;
}

function WidgetCodeModal({ id, onClose }: { id: string; onClose: () => void }) {
  const screenId = useEditor((s) => s.screenId);
  const node = useEditor((s) => {
    const sc = s.project?.screens.find((x) => x.id === s.screenId);
    return sc ? findNode(sc, id) : null;
  });
  const isCode = node?.type === "code";
  const [original, setOriginal] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [html, setHtml] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const pre = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!node) return;
    if (node.type === "code") {
      const c = String(node.props.code ?? "");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- load once per open
      setOriginal(c);
      setText(c);
      return;
    }
    bridge.generateWidget(screenId, node.id).then(({ code }) => {
      setOriginal(code);
      setText(code);
    });
    // Only on open: later project changes come from this editor itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let live = true;
    highlight(text.endsWith("\n") ? `${text} ` : text).then((h) => live && setHtml(h));
    return () => {
      live = false;
    };
  }, [text]);

  if (!node) return null;
  const spec = specOf(node.type);

  const save = async () => {
    if (original === null) return;
    if (text === original) return onClose();
    setBusy(true);
    setNote(null);
    const st = useEditor.getState();
    if (isCode) {
      st.mutate((_, s) => {
        const n = findNode(s, id);
        if (n) n.props.code = text;
      });
      setBusy(false);
      return onClose();
    }
    const props = await propsFromEdit(screenId, node, original, text);
    if (props) {
      st.mutate((_, s) => {
        const n = findNode(s, id);
        if (n) n.props = props;
      });
      st.log(t("\"{name}\" updated from code", { name: node.name }));
    } else {
      // Structural edit: the widget becomes custom Dart code; the original stays inside for the preview.
      let codeId: string | null = null;
      st.mutate((_, s) => {
        const parent = parentOf(s, id);
        const n = findNode(s, id);
        if (!parent || !n) return;
        const c: WidgetNode = { id: newId(), type: "code", name: tree.uniqueName(s, `${n.name}Code`), props: { code: text }, children: [n] };
        parent.children[parent.children.indexOf(n)] = c;
        codeId = c.id;
      });
      if (codeId) st.select(codeId);
      st.log(t("\"{name}\" now uses your Dart code (shown with </> on the canvas). The preview shows the original look.", { name: node.name }));
    }
    setBusy(false);
    onClose();
  };

  const revert = () => {
    const st = useEditor.getState();
    let back: string | null = null;
    st.mutate((_, s) => {
      const parent = parentOf(s, id);
      const n = findNode(s, id);
      if (!parent || !n || !n.children[0]) return;
      parent.children[parent.children.indexOf(n)] = n.children[0];
      back = n.children[0].id;
    });
    if (back) st.select(back);
    onClose();
  };

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.currentTarget;
      const a = el.selectionStart;
      setText(text.slice(0, a) + "  " + text.slice(el.selectionEnd));
      requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2));
    } else if (e.key === "s" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      save();
    } else if (e.key === "Escape") {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-3 max-md:items-end max-md:p-0" onClick={onClose}>
      <div
        className="flex h-[min(720px,90dvh)] w-[min(860px,100%)] flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-pop max-md:h-[88dvh] max-md:rounded-b-none"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-3">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent-soft text-accent">
            <Icon name="code" size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13.5px] font-semibold">
              {node.name} <span className="font-normal text-muted">· {spec.label}</span>
            </div>
          </div>
          <IconButton icon="close" title={t("Close")} onClick={onClose} />
        </header>
        <p className="border-b border-line bg-panel-2 px-4 py-2 text-[12px] leading-snug text-muted">
          {isCode
            ? t("This widget is your own Dart code. It goes into the exported app exactly as written.")
            : t("Change values (text, numbers, colors, icons) and they update the widget. Bigger changes turn it into a Dart code widget.")}
        </p>
        <div className="relative min-h-0 flex-1 overflow-hidden bg-panel">
          {original === null ? (
            <div className="grid h-full place-items-center text-[13px] text-muted">{t("Generating…")}</div>
          ) : (
            <>
              <div
                ref={pre}
                aria-hidden
                className="code-edit pointer-events-none absolute inset-0 overflow-hidden"
                dangerouslySetInnerHTML={{ __html: html }}
              />
              <textarea
                ref={area}
                autoFocus
                spellCheck={false}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKey}
                onScroll={(e) => {
                  if (pre.current) {
                    pre.current.scrollTop = e.currentTarget.scrollTop;
                    pre.current.scrollLeft = e.currentTarget.scrollLeft;
                  }
                }}
                className="code-edit absolute inset-0 resize-none overflow-auto bg-transparent text-transparent caret-[var(--color-text,#888)] outline-none selection:bg-accent/30"
              />
            </>
          )}
        </div>
        {note && <p className="px-4 py-2 text-[12px] text-danger">{note}</p>}
        <footer className="flex shrink-0 items-center gap-2 border-t border-line px-3 py-2.5 pb-[max(10px,env(safe-area-inset-bottom))]">
          {isCode && node.children[0] && (
            <Button variant="ghost" icon="restart_alt" onClick={revert}>
              {t("Back to visual")}
            </Button>
          )}
          <span className="hidden text-[11px] text-faint sm:inline">Ctrl+S</span>
          <div className="flex-1" />
          <Button variant="ghost" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" icon="check" onClick={save} disabled={busy || original === null}>
            {t("Save")}
          </Button>
        </footer>
      </div>
    </div>
  );
}
