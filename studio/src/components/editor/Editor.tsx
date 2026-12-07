"use client";

import { bridge } from "@/lib/bridge";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { DEVICES, GROUP_ICON, deviceOf, type DeviceGroup } from "@/lib/devices";
import { t } from "@/lib/i18n";
import { comboOf, keysFor, useKeymap } from "@/lib/keymap";
import { findNode, modeOf, walk } from "@/lib/model";
import { useEditor, type Tab } from "@/lib/store";
import * as tree from "@/lib/tree";

import PrefsMenu from "../PrefsMenu";
import { Button, Icon, IconButton, Logo } from "../ui";
import BuildModal, { BuildPill } from "./BuildModal";
import CommandPalette, { type Command } from "./CommandPalette";
import ContextMenu from "./ContextMenu";
import KeymapModal from "./KeymapModal";
import PackageModal from "./PackageModal";
import WhatsNewModal, { useWhatsNew } from "./WhatsNew";
import MobileEditor from "./MobileEditor";
import { AgentModeEditor, ModeMenu, UiExportModal } from "./Modes";
import { BoardToolbar } from "./Board";
import MultiBar from "./MultiBar";
import DataSchema from "./DataSchema";
import DataManager from "./DataManager";
import CommentsPanel from "./Comments";
import DesignSystemModal from "./DesignSystem";
import { Palette, TreePanel, TreeToggleButton, endAllDrags } from "./DesignPanels";
import { SimpleEmptyState, SimpleInsertMenu, SimplePalette } from "./SimpleMode";
import PreviewHost, { PreviewSlot } from "./PreviewHost";
import PagesPanel, { useThumbCapture } from "./PagesPanel";
import PropsPanel from "./PropsPanel";
import { ProblemsButton } from "./ProblemsPanel";
import WidgetCodeHost from "./WidgetCode";
import { ProjectSettingsModal, ScreenMenu } from "./ProjectMenus";
import { DevicesView, GROUP_LABEL, HistoryModal, ShareModal, WebExportModal } from "./ProjectTools";
import RunPanel from "./RunPanel";
import ScreenMap from "./ScreenMap";
import StoreRelease from "./StoreRelease";
import StoreShots from "./StoreShots";
import TasksBoard from "./TasksBoard";
import { FigmaImportModal, PhoneTestModal } from "./Extras";

const LogicEditor = dynamic(() => import("../logic/LogicEditor"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full gap-4 bg-bg p-5" aria-busy="true" aria-label={t("Loading blocks…")}>
      <div className="flex w-52 shrink-0 flex-col gap-2.5">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="shimmer h-8 rounded-lg" />
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-3">
        <div className="shimmer h-10 w-64 rounded-lg" />
        <div className="shimmer flex-1 rounded-xl" />
      </div>
    </div>
  ),
});
const CodeView = dynamic(() => import("../code/CodeView"), { ssr: false });
const AgentPanel = dynamic(() => import("../agent/AgentPanel"), { ssr: false });

const TREE_KEY = "fs.ui.tree";
type Tool = null | "history" | "share" | "web" | "devices" | "phone" | "figma" | "store" | "release" | "uiExport" | "system" | "package";

/** Ask the AI agent from anywhere (e.g. "Fix with AI" in the console). */
export const askAgent = (text: string, images?: string[]) =>
  window.dispatchEvent(new CustomEvent("fs:agent", { detail: images?.length ? { text, images } : text }));

export default function Editor() {
  const project = useEditor((s) => s.project)!;
  const tab = useEditor((s) => s.tab);
  const running = useEditor((s) => s.running);
  const canUndo = useEditor((s) => s.undoStack.length > 0);
  const canRedo = useEditor((s) => s.redoStack.length > 0);
  const { setTab, setRunning, undo, redo, restart, reloadPreview, closeComponent } = useEditor.getState();
  const screenId = useEditor((s) => s.screenId);
  const [tool, setTool] = useState<Tool>(null);
  const [more, setMore] = useState(false);
  const [building, setBuildingState] = useState(false);
  const [buildOpened, setBuildOpened] = useState(false);
  const setBuilding = (v: boolean) => {
    if (v) setBuildOpened(true);
    setBuildingState(v);
  };
  const [agent, setAgent] = useState(false);
  const [comments, setComments] = useState(false);
  const openComments = useEditor((s) => (s.project?.comments ?? []).filter((c) => !c.resolved).length);
  const [palette, setPalette] = useState(false);
  const [gotoMode, setGotoMode] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [whatsNew, setWhatsNew] = useWhatsNew();
  const [treeOpen, setTreeOpen] = useState(true);
  type LeftPage = "pages" | "widgets" | "tree";
  const [leftPage, setLeftPageState] = useState<LeftPage>(() => {
    const v = typeof window !== "undefined" ? localStorage.getItem("fs.ui.leftPage") : null;
    return v === "tree" || v === "pages" ? v : "widgets";
  });
  const setLeftPage = (v: LeftPage) => {
    setLeftPageState(v);
    localStorage.setItem("fs.ui.leftPage", v);
  };
  const [left, setLeft] = usePanelWidth("fs.ui.left", 288, 220, 460);
  const [right, setRight] = usePanelWidth("fs.ui.right", 320, 260, 520);
  const [logicRight, setLogicRight] = usePanelWidth("fs.ui.logicRight", 380, 300, 640);
  const dragType = useEditor((s) => s.dragType);
  const narrow = useNarrow();

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the user's layout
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

  // "Fix with AI" and other requests for the agent.
  useEffect(() => {
    const on = (e: Event) => {
      setAgent(true);
      const d = (e as CustomEvent<string | { text: string; images: string[] }>).detail;
      const text = typeof d === "string" ? d : d.text;
      const images = typeof d === "string" ? undefined : d.images;
      import("@/lib/agent/store").then(({ useAgent }) => setTimeout(() => useAgent.getState().send(text, images), 300));
    };
    const phone = () => setTool("phone");
    window.addEventListener("fs:agent", on);
    window.addEventListener("fs:phoneTest", phone);
    return () => {
      window.removeEventListener("fs:agent", on);
      window.removeEventListener("fs:phoneTest", phone);
    };
  }, []);

  const coreActions = (): Command[] => [
    { id: "palette", label: t("Command palette"), group: t("Actions"), icon: "terminal", typing: true, hidden: true, run: () => (setGotoMode(false), setPalette((v) => !v)) },
    { id: "goto", label: t("Go to screen, element or variable"), group: t("Actions"), icon: "search", typing: true, run: () => (setGotoMode(true), setPalette(true)) },
    { id: "restart", label: t("Restart preview"), group: t("Actions"), icon: "restart_alt", typing: true, run: () => useEditor.getState().restart() },
    { id: "undo", label: t("Undo"), group: t("Edit"), icon: "undo", run: () => useEditor.getState().undo() },
    { id: "redo", label: t("Redo"), group: t("Edit"), icon: "redo", run: () => useEditor.getState().redo() },
    { id: "delete", label: t("Delete selected widget"), group: t("Edit"), icon: "delete", hidden: true, when: () => designSel(), run: deleteSelection },
    { id: "duplicate", label: t("Duplicate selected widget"), group: t("Edit"), icon: "content_copy", when: () => designSel(), run: duplicateSelection },
    {
      id: "escape",
      label: t("Stop preview / clear selection"),
      group: t("Edit"),
      icon: "close",
      hidden: true,
      run: () => {
        const st = useEditor.getState();
        if (st.running) st.setRunning(false);
        else st.select(null);
      },
    },
  ];
  useThumbCapture();

  // Drop outside the studio still ends the drag; suppress native browser right-click menu outside text inputs.
  useEffect(() => {
    const end = () => setTimeout(endAllDrags, 0);
    const noCtx = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable=true]")) return;
      e.preventDefault();
    };
    window.addEventListener("dragend", end);
    window.addEventListener("drop", end);
    window.addEventListener("contextmenu", noCtx);
    return () => {
      window.removeEventListener("dragend", end);
      window.removeEventListener("drop", end);
      window.removeEventListener("contextmenu", noCtx);
    };
  }, []);

  const commands = useMemo<Command[]>(
    () => [
      { id: "tab:design", label: t("Design"), group: t("Go to"), icon: "design_services", run: () => setTab("design") },
      { id: "tab:logic", label: t("Logic"), group: t("Go to"), icon: "extension", run: () => setTab("logic") },
      { id: "tab:code", label: t("Code"), group: t("Go to"), icon: "code", run: () => setTab("code") },
      { id: "tab:map", label: t("Screen map"), group: t("Go to"), icon: "account_tree", run: () => setTab("map") },
      { id: "tab:tasks", label: t("Tasks"), group: t("Go to"), icon: "view_kanban", run: () => setTab("tasks") },
      { id: "tab:data", label: t("Data & assets"), group: t("Go to"), icon: "database", run: () => setTab("data") },
      { id: "tab:schema", label: t("Data Schema"), group: t("Go to"), icon: "schema", run: () => setTab("schema") },
      { id: "tab:settings", label: t("App Settings"), group: t("Go to"), icon: "settings", run: () => setTab("settings") },
      { id: "run", label: t("Run / stop"), group: t("Actions"), icon: "play_arrow", run: () => { const r = useEditor.getState().running; setTab("design"); setRunning(!r); } },
      { id: "apk", label: t("Build APK"), group: t("Actions"), icon: "android", run: () => setBuilding(true) },
      { id: "agent", label: "SketchAgent", group: t("Actions"), icon: "auto_awesome", typing: true, run: () => setAgent((v) => !v) },
      { id: "phone", label: t("Test on your phone (QR)"), group: t("Actions"), icon: "qr_code_2", run: () => setTool("phone") },
      { id: "figma", label: t("Import from Figma"), group: t("Actions"), icon: "deployed_code", run: () => setTool("figma") },
      { id: "store", label: t("Store screenshots"), group: t("Actions"), icon: "photo_library", run: () => setTool("store") },
      { id: "release", label: t("Publish to Google Play"), group: t("Actions"), icon: "storefront", run: () => setTool("release") },
      { id: "history", label: t("Version history"), group: t("Actions"), icon: "history", run: () => setTool("history") },
      { id: "share", label: t("Share via link"), group: t("Actions"), icon: "share", run: () => setTool("share") },
      { id: "web", label: t("Export as web app"), group: t("Actions"), icon: "language", run: () => setTool("web") },
      { id: "devices", label: t("Device preview"), group: t("Actions"), icon: "devices", run: () => setTool("devices") },
      { id: "system", label: t("Design system"), group: t("Actions"), icon: "palette", run: () => setTab("system") },
      { id: "comments", label: t("Comments"), group: t("Actions"), icon: "forum", run: () => setComments(true) },
      { id: "shortcuts", label: t("Keyboard shortcuts"), group: t("Actions"), icon: "keyboard", typing: true, run: () => setShortcuts(true) },
      { id: "packages", label: t("Import / export a package"), group: t("Actions"), icon: "inventory_2", run: () => setTool("package") },
      { id: "whatsnew", label: t("What's new"), group: t("Actions"), icon: "campaign", run: () => setWhatsNew(true) },
      ...coreActions(),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the other setters are stable state setters
    [setTab, setRunning],
  );
  useActionKeys(commands);

  const mode = modeOf(project);
  const designer = mode === "designer";
  const simple = mode === "simple";
  const curScreen = project.screens.find((s) => s.id === screenId) ?? project.screens[0];
  const editingComponent = !designer && curScreen?.kind === "component";
  // Designer has no logic tab; Simple mode keeps Design, Data & Settings only.
  useEffect(() => {
    if (designer && tab === "logic") setTab("design");
    if (simple && !["design", "data", "settings"].includes(tab)) setTab("design");
  }, [designer, simple, tab, setTab]);

  if (mode === "agent") return <AgentModeEditor mobile={narrow} />;
  // Phones and narrow screens: Sketchware-style mobile editor.
  if (narrow) return <MobileEditor />;

  const ACTIVITY: [Tab, string, string][] = simple
    ? [
        ["design", "design_services", t("Design")],
        ["data", "database", t("Data & assets")],
      ]
    : (
        [
          ["design", "design_services", t("Design")],
          ["logic", "extension", t("Logic")],
          ["code", "code", t("Code")],
          ["data", "database", t("Data & assets")],
          ["schema", "schema", t("Data Schema")],
          ["map", "account_tree", t("Screen map")],
          ["tasks", "view_kanban", t("Tasks")],
        ] as [Tab, string, string][]
      ).filter(([k]) => !(designer && k === "logic"));

  return (
    <div className="flex h-full flex-col bg-frame">
      <div className="flex min-h-0 flex-1">
        {/* Activity bar */}
        <nav className="flex w-[52px] shrink-0 flex-col items-center gap-1 py-2.5">
          <Link href="/projects" title={t("Projects")} className="mb-2.5 transition hover:opacity-80">
            <Logo size={32} />
          </Link>
          {editingComponent ? (
            <>
              <ActivityButton icon="design_services" label={t("Design")} active onClick={() => {}} />
              <div className="flex-1" />
              <PrefsMenu placement="right-end" themeOnly />
              <ActivityButton icon="arrow_back" label={t("Done & back")} active={false} onClick={closeComponent} />
            </>
          ) : (
            <>
              {ACTIVITY.map(([k, icon, label]) =>
                k === "design" && !simple ? (
                  (
                    [
                      ["widgets", "add_box", t("Widgets")],
                      ...(designer ? [] : ([["pages", "description", t("Pages")]] as const)),
                      ["tree", "account_tree", t("Widget Tree")],
                    ] as const
                  ).map(([page, pIcon, pLabel]) => (
                    <ActivityButton
                      key={page}
                      icon={pIcon}
                      label={pLabel}
                      active={tab === "design" && leftPage === page}
                      onClick={() => {
                        setLeftPage(page);
                        setTab("design");
                      }}
                    />
                  ))
                ) : (
                  <ActivityButton key={k} icon={icon} label={label} active={tab === k} onClick={() => setTab(k)} />
                ),
              )}
              <div className="my-1 h-px w-7 bg-line" />
              <ActivityButton icon="auto_awesome" label="SketchAgent" active={agent} onClick={() => setAgent(!agent)} />
              {!simple && (
                <>
                  <div className="relative">
                    <ActivityButton icon="forum" label={t("Comments")} active={comments} onClick={() => setComments(!comments)} />
                    {openComments > 0 && (
                      <span className="pointer-events-none absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-fg">
                        {openComments}
                      </span>
                    )}
                  </div>
                  <ActivityButton icon="palette" label={t("Design system")} active={tab === "system"} onClick={() => setTab("system")} />
                </>
              )}
              <div className="flex-1" />
              <ActivityButton icon="settings" label={t("App Settings")} active={tab === "settings"} onClick={() => setTab("settings")} />
              <PrefsMenu placement="right-end" themeOnly />
              <Link href="/projects" title={t("Back to projects")} className="grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-panel-3 hover:text-text">
                <Icon name="logout" size={19} />
              </Link>
            </>
          )}
        </nav>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Title bar */}
          <header className="flex h-12 shrink-0 items-center gap-2 pl-1 pr-2">
            {editingComponent ? (
              <>
                <button
                  type="button"
                  onClick={closeComponent}
                  className="flex h-8 items-center gap-1.5 rounded-lg border border-line bg-panel-2 px-2.5 text-[12.5px] font-medium text-text transition hover:border-line-strong hover:bg-panel-3"
                >
                  <Icon name="arrow_back" size={16} />
                  {t("Done & back")}
                </button>
                <div className="flex items-center gap-1.5 text-[13px]">
                  <span className="text-purple-500">◆</span>
                  <span className="font-semibold">{curScreen.name}</span>
                  <span className="rounded-md bg-purple-500/15 px-1.5 py-0.5 text-[11px] font-medium text-purple-600 dark:text-purple-300">
                    {t("Custom widget")}
                  </span>
                </div>
                <div className="flex-1" />
                <div className="flex items-center gap-0.5">
                  <IconButton icon="undo" title={t("Undo (Ctrl+Z)")} onClick={undo} disabled={!canUndo} size={34} />
                  <IconButton icon="redo" title={t("Redo (Ctrl+Y)")} onClick={redo} disabled={!canRedo} size={34} />
                  <TreeToggleButton open={treeOpen} onClick={toggleTree} />
                  <IconButton icon="refresh" title={t("Reload preview")} onClick={reloadPreview} size={34} />
                </div>
                <button
                  type="button"
                  onClick={closeComponent}
                  className="flex h-8 items-center gap-1.5 rounded-lg bg-purple-600 px-3 text-[12.5px] font-semibold text-white transition hover:brightness-110"
                >
                  <Icon name="check" size={16} />
                  {t("Done & back")}
                </button>
              </>
            ) : (
            <>
            <nav className="flex min-w-0 items-center gap-1.5 text-[13px]">
              <span className="truncate font-semibold">{project.name}</span>
              <span className="text-faint">/</span>
              <ScreenMenu />
            </nav>
            <div className="flex-1" />
            {!simple && (
              <button
                onClick={() => (setGotoMode(false), setPalette(true))}
                className="hidden h-8 w-[260px] items-center gap-2 rounded-lg border border-line bg-panel-2 px-2.5 text-[12.5px] text-faint hover:border-line-strong xl:flex"
              >
                <Icon name="search" size={16} />
                <span className="flex-1 text-left">{t("Search commands…")}</span>
                <kbd className="rounded border border-line px-1 text-[10px]">Ctrl K</kbd>
              </button>
            )}
            <div className="flex-1" />
            <ModeMenu />
            <div className="flex items-center gap-0.5">
              <IconButton icon="undo" title={t("Undo (Ctrl+Z)")} onClick={undo} disabled={!canUndo} size={34} />
              <IconButton icon="redo" title={t("Redo (Ctrl+Y)")} onClick={redo} disabled={!canRedo} size={34} />
              {tab === "logic" && <DeviceMenu onDevices={() => setTool("devices")} />}
              <IconButton icon="refresh" title={t("Reload preview")} onClick={reloadPreview} size={34} />
              <IconButton icon="qr_code_2" title={t("Test on your phone (QR)")} onClick={() => setTool("phone")} size={34} />
              <div className="relative">
                <IconButton icon="more_horiz" title={t("More")} onClick={() => setMore(!more)} active={more} size={34} />
                {more && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setMore(false)} />
                    <div className="absolute right-0 top-10 z-40 w-64 rounded-xl border border-line bg-panel p-1 shadow-pop">
                      {commands
                        .filter((c) =>
                          (simple
                            ? ["history", "share", "web", "devices"]
                            : ["release", "system", "figma", "store", "history", "share", "web", "devices"]
                          ).includes(c.id),
                        )
                        .map((c) => (
                          <button
                            key={c.id}
                            onClick={() => {
                              setMore(false);
                              c.run();
                            }}
                            className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-[13.5px] hover:bg-panel-3"
                          >
                            <Icon name={c.icon} size={19} className="text-muted" />
                            {c.label}
                          </button>
                        ))}
                    </div>
                  </>
                )}
              </div>
            </div>
            <div className="mx-1 h-6 w-px bg-line" />
            {tab === "design" &&
              (running ? (
                <Button icon="stop" onClick={() => setRunning(false)} className="shrink-0 whitespace-nowrap">
                  {t("Stop")}
                </Button>
              ) : (
                <Button icon="play_arrow" onClick={() => setRunning(true)} className="shrink-0 whitespace-nowrap">
                  {t("Run")}
                </Button>
              ))}
            {designer ? (
              <Button variant="primary" icon="ios_share" onClick={() => setTool("uiExport")} className="shrink-0 whitespace-nowrap">
                {t("Export UI")}
              </Button>
            ) : (
              <Button variant="primary" icon="android" onClick={() => setBuilding(true)} className="shrink-0 whitespace-nowrap">
                {t("Build APK")}
              </Button>
            )}
            </>
            )}
          </header>

          {/* Body */}
          <div className="flex min-h-0 flex-1 pr-1.5">
            {tab === "design" && running && (
              <>
                <main className="island dots relative flex min-w-0 flex-1 flex-col">
                  <div className="flex shrink-0 justify-center px-4 pt-3 pb-1">
                    <div className="flex items-center gap-2 rounded-full border border-line bg-panel/95 py-1.5 pl-3.5 pr-1.5 shadow-pop backdrop-blur">
                      <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
                      </span>
                      <span className="text-[12.5px] font-semibold">{t("Preview running")}</span>
                      <button
                        type="button"
                        onClick={restart}
                        title={t("Restart (F5)")}
                        className="grid h-7 w-7 place-items-center rounded-full text-muted transition hover:bg-panel-3 hover:text-text"
                      >
                        <Icon name="restart_alt" size={17} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRunning(false)}
                        className="flex h-7 items-center gap-1 rounded-full bg-danger px-3 text-[12px] font-semibold text-white transition hover:brightness-110"
                      >
                        <Icon name="stop" size={15} fill />
                        {t("Stop & edit")}
                      </button>
                    </div>
                  </div>
                  <PreviewSlot className="min-h-0 min-w-0 flex-1" />
                  <PreviewBar onDevices={() => setTool("devices")} />
                </main>
                <Resizer width={right} sign={-1} onChange={setRight} />
                <aside className="island flex shrink-0 flex-col" style={{ width: Math.max(right, 340) }}>
                  <RunPanel />
                </aside>
              </>
            )}
            {tab === "design" && !running && (
              <>
                <aside className="island flex shrink-0 flex-col" style={{ width: left }}>
                  {/* While a new widget is dragged the palette hides — the whole tree is visible. */}
                  {simple ? (
                    <>
                      {!editingComponent && (
                        <div className="shrink-0 border-b border-line">
                          <PagesPanel simple />
                        </div>
                      )}
                      <SimplePalette />
                    </>
                  ) : (
                    <>
                  {leftPage === "pages" && !editingComponent && !designer ? (
                    <PagesPanel page />
                  ) : leftPage === "tree" ? (
                    <TreePanel page open onToggle={() => {}} />
                  ) : (
                    <>
                  <div className={`flex min-h-0 flex-col ${dragType ? "hidden" : treeOpen ? "flex-[1.15]" : "flex-1"}`}>
                    <Palette />
                  </div>
                  {dragType && (
                    <div className="flex items-center gap-2 border-b border-line bg-accent-soft px-4 py-2.5 text-[12px] font-medium text-accent-ink">
                      <Icon name="ads_click" size={16} /> {t("Drop onto the canvas or a spot in the tree")}
                    </div>
                  )}
                  <TreePanel open={treeOpen || dragType !== null} onToggle={toggleTree} />
                    </>
                  )}
                    </>
                  )}
                </aside>
                <Resizer width={left} sign={1} onChange={setLeft} />
                {designer || editingComponent ? (
                  // Above the fixed preview (z-10) so the toolbar shows; clicks pass through to the board.
                  <main className="pointer-events-none relative z-[11] flex min-w-0 flex-1 flex-col">
                    <PreviewSlot board solo={editingComponent} className="flex-1" />
                    {!editingComponent && <BoardToolbar />}
                    <MultiBar />
                  </main>
                ) : (
                  <main className="island dots relative flex min-w-0 flex-1 flex-col">
                    <PreviewSlot className="min-h-0 flex-1" />
                    <PreviewBar onDevices={() => setTool("devices")} />
                    <div className="pointer-events-none absolute inset-0 z-[11]">
                      <MultiBar />
                    </div>
                    {simple && <SimpleEmptyState />}
                    {simple && <SimpleInsertMenu />}
                  </main>
                )}
                <Resizer width={right} sign={-1} onChange={setRight} />
                <aside className="flex shrink-0 flex-col gap-1.5" style={{ width: right }}>
                  <div className="island min-h-0 flex-1">
                    <PropsPanel />
                  </div>
                </aside>
              </>
            )}
            {tab === "logic" && (
              <>
                <main className="island min-w-0 flex-1">
                  <LogicEditor />
                </main>
                <Resizer width={logicRight} sign={-1} onChange={setLogicRight} />
                <aside className="island flex shrink-0 flex-col" style={{ width: logicRight }}>
                  <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-4 text-[13px]">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-50" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
                    </span>
                    <span className="flex-1 font-semibold">{t("Live preview")}</span>
                    <IconButton icon="restart_alt" title={t("Restart (F5)")} onClick={restart} size={30} />
                  </div>
                  <PreviewSlot className="dots min-h-[300px] flex-[1.4]" />
                  <div className="min-h-0 flex-1 border-t border-line">
                    <RunPanel compact />
                  </div>
                </aside>
              </>
            )}
            {tab !== "design" && tab !== "logic" && tab !== "settings" && (
              <div className="island flex min-w-0 flex-1">
                {tab === "code" && <CodeView />}
                {tab === "map" && <ScreenMap />}
                {tab === "tasks" && <TasksBoard />}
                {tab === "data" && <DataManager />}
                {tab === "schema" && <DataSchema />}
                {tab === "system" && <DesignSystemModal page onClose={() => setTab("design")} />}
              </div>
            )}
            {tab === "settings" && (
              <div className="island min-w-0 flex-1">
                <ProjectSettingsModal page onClose={() => setTab("design")} onBuild={() => setBuilding(true)} />
              </div>
            )}
          </div>
        </div>
      </div>

      <StatusBar onPalette={() => setPalette(true)} />

      <PreviewHost />
      <WidgetCodeHost />
      {agent && (
        <aside className="fixed inset-y-0 right-0 z-[55] w-[420px] max-w-full border-l border-line shadow-pop">
          <AgentPanel onClose={() => setAgent(false)} />
        </aside>
      )}
      {comments && !agent && (
        <aside className="fixed inset-y-0 right-0 z-[55] w-[360px] max-w-full border-l border-line shadow-pop">
          <CommentsPanel onClose={() => setComments(false)} />
        </aside>
      )}
      {tool === "system" && <DesignSystemModal onClose={() => setTool(null)} />}
      {buildOpened && <BuildModal hidden={!building} onClose={() => setBuilding(false)} />}
      {buildOpened && !building && <BuildPill onOpen={() => setBuilding(true)} />}
      {tool === "history" && <HistoryModal onClose={() => setTool(null)} />}
      {tool === "share" && <ShareModal onClose={() => setTool(null)} />}
      {tool === "web" && <WebExportModal onClose={() => setTool(null)} />}
      {tool === "devices" && <DevicesView onClose={() => setTool(null)} />}
      {tool === "phone" && <PhoneTestModal onClose={() => setTool(null)} />}
      {tool === "figma" && <FigmaImportModal onClose={() => setTool(null)} />}
      {tool === "store" && <StoreShots onClose={() => setTool(null)} />}
      {tool === "release" && (
        <StoreRelease
          onClose={() => setTool(null)}
          onShots={() => setTool("store")}
          onBuild={() => {
            setTool(null);
            setBuilding(true);
          }}
        />
      )}
      {tool === "uiExport" && <UiExportModal onClose={() => setTool(null)} />}
      {tool === "package" && <PackageModal onClose={() => setTool(null)} />}
      {shortcuts && <KeymapModal actions={commands} onClose={() => setShortcuts(false)} />}
      {whatsNew && <WhatsNewModal onClose={() => setWhatsNew(false)} />}
      <CommandPalette open={palette} goto={gotoMode} onClose={() => setPalette(false)} extra={commands} />
      <ContextMenu />
    </div>
  );
}

function ActivityButton({ icon, label, active, onClick }: { icon: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      title={label}
      onClick={onClick}
      className={`relative grid h-10 w-10 place-items-center rounded-md transition ${active ? "bg-accent-soft text-accent-ink" : "text-muted hover:bg-panel-3 hover:text-text"}`}
    >
      {active && <span className="absolute -left-[6px] top-2 h-6 w-[3px] rounded-r-full bg-accent" />}
      <Icon name={icon} size={21} fill={active} />
    </button>
  );
}

/** Drag handle between panels (VS Code sash). */
function Resizer({ width, sign, onChange }: { width: number; sign: 1 | -1; onChange: (w: number) => void }) {
  return (
    <div
      className="group relative z-20 w-1.5 shrink-0 cursor-col-resize touch-none"
      onPointerDown={(e) => {
        e.preventDefault();
        // Width is computed from the start point — no drift while dragging.
        const startX = e.clientX;
        const startW = width;
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        el.dataset.active = "1";
        const move = (ev: PointerEvent) => onChange(startW + sign * (ev.clientX - startX));
        const up = () => {
          delete el.dataset.active;
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerup", up);
          el.removeEventListener("pointercancel", up);
          document.body.style.cursor = "";
          document.body.style.userSelect = "";
        };
        document.body.style.cursor = "col-resize";
        document.body.style.userSelect = "none";
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
      }}
    >
      <div className="absolute inset-y-3 left-1/2 w-0.5 -translate-x-1/2 rounded-full transition group-hover:bg-accent/50 group-data-[active]:bg-accent" />
    </div>
  );
}

function usePanelWidth(key: string, def: number, min: number, max: number): [number, (w: number) => void] {
  const [w, setW] = useState(def);
  useEffect(() => {
    try {
      const v = Number(localStorage.getItem(key));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore the user's layout
      if (v) setW(Math.min(max, Math.max(min, v)));
    } catch {}
  }, [key, min, max]);
  const set = (x: number) => {
    const v = Math.round(Math.min(max, Math.max(min, x)));
    setW(v);
    try {
      localStorage.setItem(key, String(v));
    } catch {}
  };
  return [w, set];
}

/** Device picker + frame / keyboard toggles (FlutterFlow-style). */
/** The device toolbar as a small pill under the phone (FlutterFlow-style), out of the crowded top bar. */
function PreviewBar({ onDevices }: { onDevices: () => void }) {
  return (
    <div className="relative z-[12] flex shrink-0 justify-center pb-2.5 pt-1">
      <div className="rounded-full border border-line bg-panel/95 px-1 shadow-pop backdrop-blur">
        <DeviceMenu onDevices={onDevices} up />
      </div>
    </div>
  );
}

function DeviceMenu({ onDevices, up = false }: { onDevices: () => void; up?: boolean }) {
  const device = useEditor((s) => s.device);
  const frameless = useEditor((s) => s.frameless);
  const keyboard = useEditor((s) => s.keyboard);
  const sampleData = useEditor((s) => s.sampleData);
  const landscape = useEditor((s) => s.landscape);
  const previewDark = useEditor((s) => s.previewDark);
  const { setDevice, setFrameless, setKeyboard, setSampleData, setLandscape, setPreviewDark } = useEditor.getState();
  const [shot, setShot] = useState(false);
  const screenshot = async () => {
    setShot(true);
    // The picture shows the screen as the user sees it — without the selection outline.
    const st0 = useEditor.getState();
    const sel = { id: st0.selectedId, multi: st0.multi };
    if (sel.id || sel.multi.length) {
      st0.select(null);
      await new Promise((r) => setTimeout(r, 250));
    }
    try {
      const png = await bridge.capture(2);
      if (!png) return;
      const st = useEditor.getState();
      const name = st.project?.screens.find((x) => x.id === st.screenId)?.name ?? "screen";
      const a = document.createElement("a");
      a.href = `data:image/png;base64,${png}`;
      a.download = `${name}.png`;
      a.click();
    } finally {
      if (sel.id) useEditor.getState().select(sel.id);
      for (const id of sel.multi) if (id !== sel.id) useEditor.getState().toggleMulti(id);
      setShot(false);
    }
  };
  const [open, setOpen] = useState(false);
  const d = deviceOf(device);
  const groups: DeviceGroup[] = ["phone", "tablet", "desktop", "watch"];
  return (
    <div className="relative flex items-center">
      <button
        onClick={() => setOpen(!open)}
        className={`flex h-[34px] items-center gap-1.5 rounded-md px-2 text-[12.5px] font-medium transition ${open ? "bg-panel-3" : "text-muted hover:bg-panel-3 hover:text-text"}`}
      >
        <Icon name={GROUP_ICON[d.group]} size={18} />
        <span className="hidden max-w-[110px] truncate 2xl:inline">{d.label}</span>
        <Icon name="expand_more" size={16} />
      </button>
      <IconButton icon={frameless ? "fullscreen_exit" : "fit_screen"} title={frameless ? t("Show device frame") : t("Hide device frame")} onClick={() => setFrameless(!frameless)} active={frameless} size={34} />
      {(d.group === "phone" || d.group === "tablet") && (
        <IconButton icon="screen_rotation" title={landscape ? t("Portrait") : t("Rotate to landscape")} onClick={() => setLandscape(!landscape)} active={landscape} size={34} />
      )}
      <IconButton icon="keyboard" title={t("Show keyboard")} onClick={() => setKeyboard(!keyboard)} active={keyboard} size={34} />
      <IconButton
        icon={previewDark === true ? "dark_mode" : previewDark === false ? "light_mode" : "contrast"}
        title={previewDark === null ? t("Preview in dark mode") : previewDark ? t("Preview in light mode") : t("Use the project's theme")}
        onClick={() => setPreviewDark(previewDark === null ? true : previewDark ? false : null)}
        active={previewDark !== null}
        size={34}
      />
      <IconButton icon={shot ? "hourglass_empty" : "photo_camera"} title={t("Screenshot of this screen (PNG)")} onClick={() => void screenshot()} size={34} />
      <IconButton
        icon={sampleData ? "dataset" : "check_box_outline_blank"}
        title={sampleData ? t("Design shows sample data — click for the empty state") : t("Design shows the empty state — click for sample data")}
        onClick={() => setSampleData(!sampleData)}
        active={!sampleData}
        size={34}
      />
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className={`absolute z-40 max-h-[70vh] w-72 overflow-auto rounded-xl border border-line bg-panel p-1.5 shadow-pop ${up ? "bottom-11 left-0" : "right-0 top-10"}`}>
            {groups.map((g) => (
              <div key={g}>
                <div className="flex items-center gap-1.5 px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
                  <Icon name={GROUP_ICON[g]} size={14} /> {t(GROUP_LABEL[g])}
                </div>
                {DEVICES.filter((x) => x.group === g).map((x) => (
                  <button
                    key={x.key}
                    onClick={() => {
                      setDevice(x.key);
                      setOpen(false);
                    }}
                    className={`flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] ${x.key === device ? "bg-accent-soft text-accent-ink" : "hover:bg-panel-3"}`}
                  >
                    <span className="flex-1 truncate">{x.label}</span>
                    <span className="font-mono text-[11px] text-faint">
                      {x.w}×{x.h}
                    </span>
                  </button>
                ))}
              </div>
            ))}
            <div className="my-1.5 h-px bg-line" />
            <button
              onClick={() => {
                setOpen(false);
                onDevices();
              }}
              className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] hover:bg-panel-3"
            >
              <Icon name="devices" size={17} className="text-muted" /> {t("Preview on several devices")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Returns the ancestor chain from root down to `id` (e.g. [root, column1, container1, iconButton1]). */
function pathToNode(root: ReturnType<typeof findNode>, id: string | null): NonNullable<ReturnType<typeof findNode>>[] {
  if (!root || !id) return [];
  if (root.id === id) return [root];
  for (const c of root.children) {
    const sub = pathToNode(c, id);
    if (sub.length) return [root, ...sub];
  }
  return [];
}

const PART_LABELS: Record<string, string> = {
  __appbar: "AppBar",
  __fab: "FAB",
  __nav: "BottomNav",
  __drawer: "Drawer",
};

/** Bottom status bar: save state, screen, clickable ancestor breadcrumbs, device, problems. */
function StatusBar({ onPalette }: { onPalette: () => void }) {
  const saved = useEditor((s) => s.saved);
  const project = useEditor((s) => s.project)!;
  const screenId = useEditor((s) => s.screenId);
  const selectedId = useEditor((s) => s.selectedId);
  const select = useEditor((s) => s.select);
  const device = useEditor((s) => s.device);
  const errors = useEditor((s) => s.console.filter((l) => l.error).length);
  const running = useEditor((s) => s.running);
  const screen = project.screens.find((s) => s.id === screenId) ?? project.screens[0];
  const widgets = [...walk(screen.root)].length - 1;
  const trail = selectedId && !selectedId.startsWith("__") ? pathToNode(screen.root, selectedId) : [];
  const partLabel = selectedId && selectedId.startsWith("__") ? PART_LABELS[selectedId] ?? selectedId : null;
  const d = deviceOf(device);
  const simple = modeOf(project) === "simple";
  return (
    <footer className="flex h-7 shrink-0 items-center gap-3 px-3 text-[11.5px] text-muted">
      <span className={`flex shrink-0 items-center gap-1 ${saved ? "" : "text-amber-500"}`}>
        <Icon name={saved ? "cloud_done" : "sync"} size={14} /> {saved ? t("Saved") : t("Saving…")}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <Icon name="smartphone" size={14} /> {simple ? screen.title || screen.name : screen.name}
      </span>
      <span className="shrink-0">{t("{n} widgets", { n: widgets })}</span>
      {trail.length > 0 && (
        <nav aria-label={t("Selection path")} className="flex min-w-0 items-center gap-0.5 overflow-x-auto whitespace-nowrap">
          <Icon name="ads_click" size={13} className="mr-0.5 shrink-0 text-accent" />
          {trail.map((n, i) => {
            const last = i === trail.length - 1;
            return (
              <span key={n.id} className="flex items-center gap-0.5">
                {i > 0 && <Icon name="chevron_right" size={13} className="text-faint" />}
                <button
                  type="button"
                  onClick={() => select(n.id)}
                  className={`rounded px-1 transition hover:bg-panel-3 hover:text-text ${last ? "font-semibold text-accent-ink" : "text-muted"}`}
                >
                  {n.name}
                </button>
              </span>
            );
          })}
        </nav>
      )}
      {partLabel && (
        <span className="flex shrink-0 items-center gap-1 font-semibold text-accent-ink">
          <Icon name="ads_click" size={13} className="text-accent" /> {screen.name} › {partLabel}
        </span>
      )}
      {running && (
        <span className="flex shrink-0 items-center gap-1 text-ok">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ok" /> {t("Running")}
        </span>
      )}
      <span className="flex-1" />
      <ProblemsButton />
      {!simple && (
        <span title={t("Console errors")} className={`flex shrink-0 items-center gap-1 ${errors ? "text-danger" : ""}`}>
          <Icon name="error" size={14} /> {errors}
        </span>
      )}
      <span className="shrink-0">
        {d.label} · {d.w}×{d.h}
      </span>
      {!simple && (
        <>
          <span className="shrink-0">Flutter 3.44</span>
          <button onClick={onPalette} className="shrink-0 hover:text-text">
            Ctrl K
          </button>
        </>
      )}
    </footer>
  );
}

const designSel = () => {
  const st = useEditor.getState();
  return st.tab === "design" && !!st.selectedId && !st.selectedId.startsWith("__");
};

function deleteSelection() {
  const st = useEditor.getState();
  if (!st.selectedId) return;
  if (st.multi.length) {
    const ids = [st.selectedId, ...st.multi];
    st.mutate((_, s) => void ids.forEach((id) => findNode(s, id) && tree.deleteNode(s, id)));
    st.select(null);
    return;
  }
  const id = st.selectedId;
  let next: string | null = null;
  st.mutate((_, s) => {
    next = tree.deleteNode(s, id);
  });
  st.select(next);
}

function duplicateSelection() {
  const st = useEditor.getState();
  const id = st.selectedId;
  if (!id) return;
  let copy: string | null = null;
  st.mutate((_, s) => {
    copy = tree.duplicateNode(s, id);
  });
  if (copy) st.select(copy);
}

/** One key listener for every action: the key → action id map comes from the keymap (defaults + the user's own). */
function useActionKeys(actions: Command[]) {
  const ref = useRef(actions);
  useEffect(() => {
    ref.current = actions;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useKeymap.getState().recording) return;
      const combo = comboOf(e);
      if (!combo) return;
      const typing = !!(e.target as HTMLElement).closest("input, textarea, select, [contenteditable=true], .cm-editor, .blocklyDiv, .blocklyWidgetDiv");
      for (const a of ref.current) {
        if (!keysFor(a.id).includes(combo)) continue;
        if (typing && !a.typing) continue;
        if (a.when && !a.when()) continue;
        e.preventDefault();
        a.run();
        return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/** Narrower than 1024px — the mobile editor. */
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
