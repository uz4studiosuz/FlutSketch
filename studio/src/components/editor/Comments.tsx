"use client";

// Comments: notes pinned to a screen or a widget, with replies and "resolve".
// Stored in the project, so they travel with sharing links and exports.
import { useState } from "react";

import { t } from "@/lib/i18n";
import { findNode, newId, type ProjectComment } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Button, Icon, IconButton } from "../ui";
import { boardCommand } from "./PreviewHost";

const NAME_KEY = "fs.commentName";
const NO_COMMENTS: ProjectComment[] = [];

function myName(): string {
  try {
    return localStorage.getItem(NAME_KEY) || "";
  } catch {
    return "";
  }
}

function ago(at: number): string {
  const m = Math.floor((Date.now() - at) / 60000);
  if (m < 1) return t("just now");
  if (m < 60) return t("{n} min ago", { n: m });
  const h = Math.floor(m / 60);
  return h < 24 ? t("{n} h ago", { n: h }) : new Date(at).toLocaleDateString();
}

export default function CommentsPanel({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const screenId = useEditor((s) => s.screenId);
  const selectedId = useEditor((s) => s.selectedId);
  const comments = useEditor((s) => s.project?.comments) ?? NO_COMMENTS;
  const mutate = useEditor((s) => s.mutate);
  const [text, setText] = useState("");
  const [name, setName] = useState(myName);
  const [showResolved, setShowResolved] = useState(false);
  const [reply, setReply] = useState<Record<string, string>>({});
  const screen = project.screens.find((s) => s.id === screenId)!;
  const target = selectedId ? findNode(screen, selectedId) : null;

  const author = () => {
    const n = name.trim() || t("Guest");
    try {
      localStorage.setItem(NAME_KEY, n);
    } catch {}
    return n;
  };
  const add = () => {
    const body = text.trim();
    if (!body) return;
    const c: ProjectComment = { id: newId(), screenId, nodeId: target?.id, author: author(), text: body, at: Date.now(), replies: [] };
    mutate((p) => void (p.comments = [...(p.comments ?? []), c]));
    setText("");
  };
  const update = (id: string, fn: (c: ProjectComment) => void) =>
    mutate((p) => {
      p.comments = (p.comments ?? []).map((c) => {
        if (c.id !== id) return c;
        const x = structuredClone(c);
        fn(x);
        return x;
      });
    });
  const shown = comments.filter((c) => showResolved || !c.resolved).sort((a, b) => b.at - a.at);

  return (
    <div className="flex h-full flex-col bg-panel">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-3">
        <Icon name="forum" size={19} className="text-accent" />
        <span className="flex-1 text-[14px] font-semibold">{t("Comments")}</span>
        <button className={`rounded-full px-2 py-0.5 text-[11.5px] ${showResolved ? "bg-accent-soft text-accent-ink" : "text-muted hover:text-text"}`} onClick={() => setShowResolved(!showResolved)}>
          {t("Resolved")}
        </button>
        <IconButton icon="close" title={t("Close")} onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 space-y-3 overflow-auto p-3">
        {shown.length === 0 && <p className="py-6 text-center text-[13px] text-muted">{t("No comments yet. Select a widget and write a note for your team.")}</p>}
        {shown.map((c) => {
          const s = project.screens.find((x) => x.id === c.screenId);
          const node = s && c.nodeId ? findNode(s, c.nodeId) : null;
          return (
            <div key={c.id} className={`rounded-xl border p-3 ${c.resolved ? "border-line opacity-60" : "border-line-strong"}`}>
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-[12px] font-semibold text-accent-fg">{c.author.slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{c.author}</span>
                  <span className="block text-[11px] text-muted">{ago(c.at)}</span>
                </span>
                <IconButton
                  icon={c.resolved ? "replay" : "check_circle"}
                  title={c.resolved ? t("Reopen") : t("Resolve")}
                  size={30}
                  onClick={() => update(c.id, (x) => void (x.resolved = !x.resolved))}
                />
                <IconButton icon="delete" title={t("Delete")} size={30} onClick={() => mutate((p) => void (p.comments = (p.comments ?? []).filter((x) => x.id !== c.id)))} />
              </div>
              <button
                className="mt-2 flex items-center gap-1 text-[11.5px] text-accent hover:underline"
                onClick={() => {
                  const st = useEditor.getState();
                  if (s && s.id !== st.screenId) st.openScreen(s.id);
                  if (node) setTimeout(() => useEditor.getState().select(node.id), 50);
                  if (s) setTimeout(() => boardCommand("focus", s.id), 200);
                }}
              >
                <Icon name="location_on" size={13} /> {s?.name ?? "?"}
                {node ? ` › ${node.name}` : ""}
              </button>
              <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed">{c.text}</p>
              {c.replies.map((r) => (
                <div key={r.at} className="mt-2 border-l-2 border-line pl-2.5 text-[12.5px]">
                  <b>{r.author}</b> <span className="text-[11px] text-muted">{ago(r.at)}</span>
                  <p className="whitespace-pre-wrap">{r.text}</p>
                </div>
              ))}
              {!c.resolved && (
                <form
                  className="mt-2 flex gap-1.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const body = (reply[c.id] ?? "").trim();
                    if (!body) return;
                    const a = author();
                    update(c.id, (x) => void x.replies.push({ author: a, text: body, at: Date.now() }));
                    setReply({ ...reply, [c.id]: "" });
                  }}
                >
                  <input className="field !h-8 flex-1" placeholder={t("Reply…")} value={reply[c.id] ?? ""} onChange={(e) => setReply({ ...reply, [c.id]: e.target.value })} />
                </form>
              )}
            </div>
          );
        })}
      </div>
      <div className="shrink-0 space-y-2 border-t border-line p-3">
        <div className="flex items-center gap-1.5 text-[11.5px] text-muted">
          <Icon name="location_on" size={13} /> {screen.name}
          {target ? ` › ${target.name}` : ` (${t("whole screen")})`}
        </div>
        <textarea
          className="field min-h-[64px] resize-none py-2"
          placeholder={t("Write a comment…")}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) add();
          }}
        />
        <div className="flex items-center gap-2">
          <input className="field !h-8 flex-1" placeholder={t("Your name")} value={name} onChange={(e) => setName(e.target.value)} />
          <Button variant="primary" icon="send" onClick={add}>
            {t("Send")}
          </Button>
        </div>
      </div>
    </div>
  );
}
