"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useEditor, type Tab } from "@/lib/store";
import * as tree from "@/lib/tree";

import { Button, Icon, IconButton } from "../ui";
import BuildModal from "./BuildModal";
import ConsolePanel from "./ConsolePanel";
import ContextMenu from "./ContextMenu";
import { Palette, TreePanel, TreeToggleButton, endAllDrags } from "./DesignPanels";
import PreviewHost, { PreviewSlot } from "./PreviewHost";
import PropsPanel from "./PropsPanel";
import { ProjectSettingsModal, ScreenMenu } from "./ProjectMenus";

const LogicEditor = dynamic(() => import("../logic/LogicEditor"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-[13px] text-muted">Bloklar yuklanmoqda…</div>,
});
const CodeView = dynamic(() => import("../code/CodeView"), { ssr: false });

const TREE_KEY = "fs.ui.tree";

export default function Editor() {
  const project = useEditor((s) => s.project)!;
  const tab = useEditor((s) => s.tab);
  const running = useEditor((s) => s.running);
  const device = useEditor((s) => s.device);
  const saved = useEditor((s) => s.saved);
  const canUndo = useEditor((s) => s.undoStack.length > 0);
  const canRedo = useEditor((s) => s.redoStack.length > 0);
  const { setTab, setRunning, setDevice, undo, redo, restart } = useEditor.getState();
  const [settings, setSettings] = useState(false);
  const [building, setBuilding] = useState(false);
  const [treeOpen, setTreeOpen] = useState(true);
  const dragType = useEditor((s) => s.dragType);
  const narrow = useNarrow();

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- foydalanuvchi sozlamasini tiklash
      if (localStorage.getItem(TREE_KEY) === "0") setTreeOpen(false);
    } catch {}
  }, []);
  const toggleTree = () => {
    setTreeOpen((v) => {
      try {
        localStorage.setItem(TREE_KEY, v ? "0" : "1");
      } catch {}
      return !v;
    });
  };

  useShortcuts();

  // Drop studiyadan tashqarida bo'lsa ham drag holati tozalansin.
  useEffect(() => {
    const end = () => setTimeout(endAllDrags, 0);
    window.addEventListener("dragend", end);
    window.addEventListener("drop", end);
    return () => {
      window.removeEventListener("dragend", end);
      window.removeEventListener("drop", end);
    };
  }, []);

  return (
    <div className="flex h-full bg-bg">
      {/* Ikonkalar paneli */}
      <nav className="flex w-[60px] shrink-0 flex-col items-center gap-1 border-r border-line bg-panel py-3">
        <Link
          href="/"
          title="Loyihalar"
          className="mb-3 grid h-9 w-9 place-items-center rounded-[11px] bg-text text-white transition hover:bg-accent"
        >
          <Icon name="widgets" size={20} fill />
        </Link>
        {(
          [
            ["design", "design_services", "Dizayn"],
            ["logic", "extension", "Mantiq"],
            ["code", "code", "Kod"],
          ] as [Tab, string, string][]
        ).map(([t, icon, label]) => (
          <button
            key={t}
            title={label}
            onClick={() => setTab(t)}
            className={`group flex w-12 flex-col items-center gap-0.5 rounded-xl py-2 text-[10px] font-medium transition ${
              tab === t ? "bg-accent-soft text-accent" : "text-muted hover:bg-panel-3 hover:text-text"
            }`}
          >
            <Icon name={icon} size={21} fill={tab === t} />
            {label}
          </button>
        ))}
        <div className="flex-1" />
        <IconButton icon="settings" title="Loyiha sozlamalari" onClick={() => setSettings(true)} size={36} />
        <Link href="/" title="Loyihalarga qaytish" className="grid h-9 w-9 place-items-center rounded-[9px] text-muted hover:bg-panel-3 hover:text-text">
          <Icon name="logout" size={19} />
        </Link>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sarlavha */}
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-panel px-4">
          <nav className="flex min-w-0 items-center gap-2 text-[13px]">
            <Link href="/" className="flex items-center gap-1 font-medium text-text hover:text-accent">
              <Icon name="arrow_back" size={17} /> Loyihalar
            </Link>
            <span className="text-faint">/</span>
            <span className="flex min-w-0 items-center gap-1.5 text-muted">
              <Icon name="smartphone" size={16} />
              <span className="truncate">{project.name}</span>
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${saved ? "bg-ok" : "bg-amber-400"}`}
                title={saved ? "Saqlangan" : "Saqlanmoqda…"}
              />
            </span>
            <span className="text-faint">/</span>
            <ScreenMenu />
          </nav>

          <div className="flex-1" />

          <div className="flex items-center gap-0.5">
            <IconButton icon="undo" title="Bekor qilish (Ctrl+Z)" onClick={undo} disabled={!canUndo} />
            <IconButton icon="redo" title="Qaytarish (Ctrl+Y)" onClick={redo} disabled={!canRedo} />
            {tab === "design" && <TreeToggleButton open={treeOpen} onClick={toggleTree} />}
            <IconButton
              icon={device === "phone" ? "tablet_mac" : "smartphone"}
              title={device === "phone" ? "Planshet ko'rinishi" : "Telefon ko'rinishi"}
              onClick={() => setDevice(device === "phone" ? "tablet" : "phone")}
            />
          </div>
          <div className="h-6 w-px bg-line" />
          {tab === "design" &&
            (running ? (
              <Button icon="stop" onClick={() => setRunning(false)}>
                To&apos;xtatish
              </Button>
            ) : (
              <Button icon="play_arrow" onClick={() => setRunning(true)}>
                Sinab ko&apos;rish
              </Button>
            ))}
          <Button variant="primary" icon="android" onClick={() => setBuilding(true)}>
            APK yig&apos;ish
          </Button>
        </header>

        {/* Tana */}
        <div className="flex min-h-0 flex-1">
          {tab === "design" && (
            <>
              <aside className="flex w-[288px] shrink-0 flex-col border-r border-line bg-panel">
                {/* Yangi widget sudralayotganda palitra yashiriladi — daraxt to'liq ko'rinadi. */}
                <div
                  className={`flex min-h-0 flex-col ${dragType ? "hidden" : treeOpen ? "flex-[1.15]" : "flex-1"}`}
                >
                  <Palette />
                </div>
                {dragType && (
                  <div className="flex items-center gap-2 border-b border-line bg-accent-soft px-4 py-2.5 text-[12px] font-medium text-accent-ink">
                    <Icon name="ads_click" size={16} /> Kanvasga yoki daraxtdagi joyga tashlang
                  </div>
                )}
                <TreePanel open={treeOpen || dragType !== null} onToggle={toggleTree} />
              </aside>
              <main className="dots flex min-w-0 flex-1 flex-col">
                <PreviewSlot className="flex-1" />
                {running && <ConsolePanel className="h-40 border-t border-line" />}
              </main>
              <aside className="w-[320px] shrink-0 border-l border-line bg-panel">
                <PropsPanel />
              </aside>
            </>
          )}
          {tab === "logic" && (
            <>
              <main className="min-w-0 flex-1">
                <LogicEditor />
              </main>
              <aside className="flex w-[380px] shrink-0 flex-col border-l border-line bg-panel">
                <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4 text-[13px]">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-50" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
                  </span>
                  <span className="flex-1 font-semibold">Jonli preview</span>
                  <IconButton icon="restart_alt" title="Qayta ishga tushirish (F5)" onClick={restart} />
                </div>
                <PreviewSlot className="dots flex-1" />
                <ConsolePanel className="h-40 border-t border-line" />
              </aside>
            </>
          )}
          {tab === "code" && <CodeView />}
        </div>
      </div>

      <PreviewHost />
      {settings && <ProjectSettingsModal onClose={() => setSettings(false)} />}
      {building && <BuildModal onClose={() => setBuilding(false)} />}
      <ContextMenu />
      {narrow && <NarrowScreen />}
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

/** Muharrir uchun kamida 1024px kenglik kerak. */
function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1023px)");
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return narrow;
}

function NarrowScreen() {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-bg px-8 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-panel text-accent shadow-card ring-1 ring-line">
        <Icon name="desktop_windows" size={28} />
      </span>
      <h2 className="mt-5 text-[20px] font-semibold tracking-tight">Katta ekran kerak</h2>
      <p className="mt-2 max-w-sm text-[14px] leading-relaxed text-muted">
        Muharrir kompyuter yoki planshet (kamida 1024px kenglik) uchun mo&apos;ljallangan. Oynani kattalashtiring yoki
        kompyuterdan oching.
      </p>
      <Link href="/" className="mt-6 inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-line-strong bg-panel px-4 text-[13px] font-medium shadow-card">
        <Icon name="arrow_back" size={18} /> Loyihalarga qaytish
      </Link>
    </div>
  );
}
