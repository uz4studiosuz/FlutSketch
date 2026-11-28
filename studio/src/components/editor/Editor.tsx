"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";

import { useEditor, type Tab } from "@/lib/store";
import * as tree from "@/lib/tree";

import PrefsMenu from "../PrefsMenu";
import { Button, Icon, IconButton } from "../ui";
import BuildModal from "./BuildModal";
import ConsolePanel from "./ConsolePanel";
import ContextMenu from "./ContextMenu";
import MobileEditor from "./MobileEditor";
import { Palette, TreePanel, TreeToggleButton, endAllDrags } from "./DesignPanels";
import PreviewHost, { PreviewSlot } from "./PreviewHost";
import PropsPanel from "./PropsPanel";
import { ProjectSettingsModal, ScreenMenu } from "./ProjectMenus";
import { DevicesView, HistoryModal, ShareModal, WebExportModal } from "./ProjectTools";

import { t } from "@/lib/i18n";
const LogicEditor = dynamic(() => import("../logic/LogicEditor"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-[13px] text-muted">{t("Loading blocks…")}</div>,
});
const CodeView = dynamic(() => import("../code/CodeView"), { ssr: false });
const AgentPanel = dynamic(() => import("../agent/AgentPanel"), { ssr: false });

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
  const [tool, setTool] = useState<null | "history" | "share" | "web" | "devices">(null);
  const [more, setMore] = useState(false);
  const [building, setBuilding] = useState(false);
  const [agent, setAgent] = useState(false);
  const [treeOpen, setTreeOpen] = useState(true);
  const [consoleOpen, setConsoleOpen] = useState(true);
  const consoleCount = useEditor((s) => s.console.length);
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

  // Telefon va tor ekranlar: Sketchware uslubidagi mobil muharrir.
  if (narrow) return <MobileEditor />;

  return (
    <div className="flex h-full bg-bg">
      {/* Ikonkalar paneli */}
      <nav className="flex w-[60px] shrink-0 flex-col items-center gap-1 border-r border-line bg-panel py-3">
        <Link
          href="/"
          title={t("Projects")}
          className="mb-3 grid h-9 w-9 place-items-center rounded-[11px] bg-text text-bg transition hover:bg-accent"
        >
          <Icon name="widgets" size={20} fill />
        </Link>
        {(
          [
            ["design", "design_services", t("Design")],
            ["logic", "extension", t("Logic")],
            ["code", "code", t("Code")],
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
        <PrefsMenu placement="right-end" />
        <IconButton icon="settings" title={t("Project settings")} onClick={() => setSettings(true)} size={36} />
        <Link href="/" title={t("Back to projects")} className="grid h-9 w-9 place-items-center rounded-[9px] text-muted hover:bg-panel-3 hover:text-text">
          <Icon name="logout" size={19} />
        </Link>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sarlavha */}
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-panel px-4">
          <nav className="flex min-w-0 items-center gap-2 text-[13px]">
            <Link href="/" className="flex items-center gap-1 font-medium text-text hover:text-accent">
              <Icon name="arrow_back" size={17} /> {t("Projects")}
            </Link>
            <span className="text-faint">/</span>
            <span className="flex min-w-0 items-center gap-1.5 text-muted">
              <Icon name="smartphone" size={16} />
              <span className="truncate">{project.name}</span>
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${saved ? "bg-ok" : "bg-amber-400"}`}
                title={saved ? t("Saved") : t("Saving…")}
              />
            </span>
            <span className="text-faint">/</span>
            <ScreenMenu />
          </nav>

          <div className="flex-1" />

          <div className="flex items-center gap-0.5">
            <IconButton icon="undo" title={t("Undo (Ctrl+Z)")} onClick={undo} disabled={!canUndo} />
            <IconButton icon="redo" title={t("Redo (Ctrl+Y)")} onClick={redo} disabled={!canRedo} />
            {tab === "design" && <TreeToggleButton open={treeOpen} onClick={toggleTree} />}
            <IconButton
              icon={device === "phone" ? "tablet_mac" : "smartphone"}
              title={device === "phone" ? t("Tablet view") : t("Phone view")}
              onClick={() => setDevice(device === "phone" ? "tablet" : "phone")}
            />
            <IconButton icon="devices" title={t("Preview on several devices")} onClick={() => setTool("devices")} />
            <div className="relative">
              <IconButton icon="more_horiz" title={t("More")} onClick={() => setMore(!more)} active={more} />
              {more && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMore(false)} />
                  <div className="absolute right-0 top-10 z-40 w-60 rounded-xl border border-line bg-panel p-1 shadow-pop">
                    {(
                      [
                        ["history", t("Version history"), () => setTool("history")],
                        ["share", t("Share via link"), () => setTool("share")],
                        ["language", t("Export as web app"), () => setTool("web")],
                        ["devices", t("Device preview"), () => setTool("devices")],
                      ] as [string, string, () => void][]
                    ).map(([icon, label, fn]) => (
                      <button
                        key={label}
                        onClick={() => {
                          setMore(false);
                          fn();
                        }}
                        className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-[13.5px] hover:bg-panel-3"
                      >
                        <Icon name={icon} size={19} className="text-muted" />
                        {label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="h-6 w-px bg-line" />
          {tab === "design" &&
            (running ? (
              <Button icon="stop" onClick={() => setRunning(false)}>
                {t("Stop")}
              </Button>
            ) : (
              <Button icon="play_arrow" onClick={() => setRunning(true)}>
                {t("Run")}
              </Button>
            ))}
          <button
            onClick={() => setAgent(!agent)}
            className={`flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium transition ${
              agent ? "bg-text text-bg" : "border border-line-strong bg-panel text-text shadow-card hover:bg-panel-2"
            }`}
          >
            <Icon name="auto_awesome" size={18} fill={agent} className={agent ? "" : "text-accent"} /> SketchAgent
          </button>
          <Button variant="primary" icon="android" onClick={() => setBuilding(true)}>
            {t("Build APK")}
          </Button>
        </header>

        {/* Tana */}
        <div className="flex min-h-0 flex-1">
          {tab === "design" && running && (
            // Sinash rejimi: panellar yashiriladi — telefon katta, konsol o'ngda (yig'iladi).
            <main className="dots relative flex min-w-0 flex-1">
              <PreviewSlot className="min-w-0 flex-1" />
              {consoleOpen ? (
                <aside className="flex w-[360px] shrink-0 flex-col border-l border-line bg-panel">
                  <ConsolePanel className="min-h-0 flex-1" onHide={() => setConsoleOpen(false)} />
                </aside>
              ) : (
                <button
                  onClick={() => setConsoleOpen(true)}
                  className="absolute bottom-4 right-4 z-10 flex h-9 items-center gap-1.5 rounded-full border border-line bg-panel px-3.5 text-[12.5px] font-medium shadow-pop hover:bg-panel-2"
                >
                  <Icon name="terminal" size={16} /> {t("Console")}{consoleCount > 0 ? ` (${consoleCount})` : ""}
                </button>
              )}
            </main>
          )}
          {tab === "design" && !running && (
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
                    <Icon name="ads_click" size={16} /> {t("Drop onto the canvas or a spot in the tree")}
                  </div>
                )}
                <TreePanel open={treeOpen || dragType !== null} onToggle={toggleTree} />
              </aside>
              <main className="dots flex min-w-0 flex-1 flex-col">
                <PreviewSlot className="flex-1" />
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
                  <span className="flex-1 font-semibold">{t("Live preview")}</span>
                  <IconButton icon="restart_alt" title={t("Restart (F5)")} onClick={restart} />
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
      {agent && (
        <aside className="fixed inset-y-0 right-0 z-[55] w-[400px] max-w-full border-l border-line shadow-pop">
          <AgentPanel onClose={() => setAgent(false)} />
        </aside>
      )}
      {settings && <ProjectSettingsModal onClose={() => setSettings(false)} />}
      {building && <BuildModal onClose={() => setBuilding(false)} />}
      {tool === "history" && <HistoryModal onClose={() => setTool(null)} />}
      {tool === "share" && <ShareModal onClose={() => setTool(null)} />}
      {tool === "web" && <WebExportModal onClose={() => setTool(null)} />}
      {tool === "devices" && <DevicesView onClose={() => setTool(null)} />}
      <ContextMenu />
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

/** 1024px dan tor ekran — mobil muharrir. */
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
