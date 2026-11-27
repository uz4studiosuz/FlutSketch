"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useEditor } from "@/lib/store";
import * as tree from "@/lib/tree";

import { Button, Icon, IconButton } from "../ui";
import ConsolePanel from "./ConsolePanel";
import { Palette, TreePanel } from "./DesignPanels";
import PreviewHost, { PreviewSlot } from "./PreviewHost";
import PropsPanel from "./PropsPanel";
import { ProjectSettingsModal, ScreenMenu } from "./ProjectMenus";

const LogicEditor = dynamic(() => import("../logic/LogicEditor"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-muted">Bloklar yuklanmoqda…</div>,
});
const CodeView = dynamic(() => import("../code/CodeView"), { ssr: false });

export default function Editor() {
  const project = useEditor((s) => s.project)!;
  const tab = useEditor((s) => s.tab);
  const running = useEditor((s) => s.running);
  const device = useEditor((s) => s.device);
  const saved = useEditor((s) => s.saved);
  const canUndo = useEditor((s) => s.undoStack.length > 0);
  const canRedo = useEditor((s) => s.redoStack.length > 0);
  const { setTab, setRunning, setDevice, undo, redo } = useEditor.getState();
  const [settings, setSettings] = useState(false);

  useShortcuts();

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
        <Link href="/" title="Loyihalar" className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-panel-3 hover:text-text">
          <Icon name="arrow_back" />
        </Link>
        <div className="min-w-0">
          <div className="flex items-center gap-2 truncate text-[14px] font-semibold">
            {project.name}
            <span
              className={`h-1.5 w-1.5 rounded-full ${saved ? "bg-emerald-500" : "bg-amber-400"}`}
              title={saved ? "Saqlangan" : "Saqlanmoqda…"}
            />
          </div>
          <div className="truncate text-[11px] text-muted">{project.packageId}</div>
        </div>
        <div className="ml-3">
          <ScreenMenu />
        </div>
        <IconButton icon="undo" title="Bekor qilish (Ctrl+Z)" onClick={undo} disabled={!canUndo} />
        <IconButton icon="redo" title="Qaytarish (Ctrl+Y)" onClick={redo} disabled={!canRedo} />

        <div className="mx-auto flex rounded-xl bg-panel-2 p-1">
          {(
            [
              ["design", "design_services", "Dizayn"],
              ["logic", "extension", "Mantiq"],
              ["code", "code", "Kod"],
            ] as const
          ).map(([t, icon, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-[13px] font-medium transition ${
                tab === t ? "bg-panel-3 text-text shadow" : "text-muted hover:text-text"
              }`}
            >
              <Icon name={icon} size={18} />
              {label}
            </button>
          ))}
        </div>

        <IconButton
          icon={device === "phone" ? "tablet_mac" : "smartphone"}
          title={device === "phone" ? "Planshet ko'rinishi" : "Telefon ko'rinishi"}
          onClick={() => setDevice(device === "phone" ? "tablet" : "phone")}
        />
        {tab === "design" &&
          (running ? (
            <Button icon="stop" onClick={() => setRunning(false)}>
              To&apos;xtatish
            </Button>
          ) : (
            <Button variant="success" icon="play_arrow" onClick={() => setRunning(true)}>
              Ishga tushirish
            </Button>
          ))}
        <IconButton icon="settings" title="Loyiha sozlamalari" onClick={() => setSettings(true)} />
      </header>

      {/* Tana */}
      <div className="flex min-h-0 flex-1">
        {tab === "design" && (
          <>
            <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-panel">
              <Palette />
              <TreePanel />
            </aside>
            <main className="flex min-w-0 flex-1 flex-col bg-bg [background-image:radial-gradient(#ffffff0d_1px,transparent_1px)] [background-size:20px_20px]">
              <PreviewSlot className="flex-1" />
              {running && <ConsolePanel className="h-36 border-t border-line" />}
            </main>
            <aside className="w-80 shrink-0 border-l border-line bg-panel">
              <PropsPanel />
            </aside>
          </>
        )}
        {tab === "logic" && (
          <>
            <main className="min-w-0 flex-1">
              <LogicEditor />
            </main>
            <aside className="flex w-[400px] shrink-0 flex-col border-l border-line bg-bg">
              <div className="flex h-9 items-center gap-2 border-b border-line bg-panel px-3 text-[12px]">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="flex-1 font-medium">Jonli preview</span>
                <IconButton icon="restart_alt" title="Qayta ishga tushirish (F5)" onClick={() => useEditor.getState().restart()} />
              </div>
              <PreviewSlot className="flex-1" />
              <ConsolePanel className="h-40 border-t border-line" />
            </aside>
          </>
        )}
        {tab === "code" && <CodeView />}
      </div>

      <PreviewHost />
      {settings && <ProjectSettingsModal onClose={() => setSettings(false)} />}
    </div>
  );
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.closest("input, textarea, select, [contenteditable=true], .blocklyDiv, .blocklyWidgetDiv");
      const st = useEditor.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "F5") {
        e.preventDefault();
        st.restart();
        return;
      }
      if (typing) return;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) st.redo();
        else st.undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        st.redo();
      } else if (st.tab === "design" && st.selectedId && (e.key === "Delete" || e.key === "Backspace")) {
        e.preventDefault();
        const id = st.selectedId;
        let next: string | null = null;
        st.mutate((_, s) => {
          next = tree.deleteNode(s, id);
        });
        st.select(next);
      } else if (st.tab === "design" && st.selectedId && mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        const id = st.selectedId;
        let copy: string | null = null;
        st.mutate((_, s) => {
          copy = tree.duplicateNode(s, id);
        });
        if (copy) st.select(copy);
      } else if (e.key === "Escape") {
        st.select(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
