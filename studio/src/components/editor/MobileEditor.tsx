"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { specOf, symbolName } from "@/lib/catalog";
import { findNode, modeOf, parentOf } from "@/lib/model";
import { haptic, isSoundOn, setSoundOn } from "@/lib/haptics";
import { useEditor, useScreen, type Tab } from "@/lib/store";
import * as tree from "@/lib/tree";
import { openWidgetCode } from "@/lib/widgetCode";

import { Icon, IconButton } from "../ui";
import BuildModal, { BuildPill } from "./BuildModal";
import { PhoneTestModal } from "./Extras";
import ConsolePanel from "./ConsolePanel";
import { Palette, TreePanel } from "./DesignPanels";
import PreviewHost, { PreviewSlot } from "./PreviewHost";
import { ModeMenu, UiExportModal } from "./Modes";
import { BoardToolbar } from "./Board";
import DataManager from "./DataManager";
import CommentsPanel from "./Comments";
import DesignSystemModal from "./DesignSystem";
import PropsPanel from "./PropsPanel";
import WidgetCodeHost from "./WidgetCode";
import { ProjectSettingsModal, ScreenMenu } from "./ProjectMenus";
import { HistoryModal, ShareModal, WebExportModal } from "./ProjectTools";

import { LANGS, lang, setLang, t } from "@/lib/i18n";
import { setThemePref, themePref, useDark, type ThemePref } from "@/lib/theme";

const themeName: Record<ThemePref, string> = { light: "Light", dark: "Dark", system: "System" };
const themeNext: Record<ThemePref, ThemePref> = { system: "light", light: "dark", dark: "system" };
const LogicEditor = dynamic(() => import("../logic/LogicEditor"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-[13px] text-muted">{t("Loading blocks…")}</div>,
});
const CodeView = dynamic(() => import("../code/CodeView"), { ssr: false });
const AgentPanel = dynamic(() => import("../agent/AgentPanel"), { ssr: false });
const EventList = dynamic(() => import("../logic/EventList"), { ssr: false });

type Sheet = "palette" | "tree" | "props" | "preview" | null;

/** Pastdan chiquvchi panel (telefon uchun). */
function BottomSheet({
  title,
  onClose,
  children,
  tall,
  hidden,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  tall?: boolean;
  /** Sudrash paytida panel yashiriladi (lekin o'chirilmaydi — barmoq hodisalari davom etadi). */
  hidden?: boolean;
}) {
  return (
    <div
      className={`fixed inset-0 z-40 flex flex-col justify-end ${
        hidden ? "pointer-events-none bg-transparent" : "bg-[#17171c]/30"
      }`}
      onClick={onClose}
    >
      {/* Sudrashda panel animatsiyasiz darhol yashiriladi: transition kadrlari kechiksa,
          panel barmoq ostida ochiq qolib, kanvasni to'sib qo'yardi. */}
      <div
        className={`flex flex-col rounded-t-[22px] bg-panel shadow-pop ${tall ? "h-[88dvh]" : "max-h-[78dvh]"} ${
          hidden ? "invisible translate-y-full" : ""
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 flex-col items-center pt-2">
          <span className="h-1 w-10 rounded-full bg-line-strong" />
        </div>
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
          <span className="flex-1 text-[15px] font-semibold">{title}</span>
          <IconButton icon="close" title={t("Close")} onClick={onClose} />
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-auto pb-[env(safe-area-inset-bottom)]">{children}</div>
      </div>
    </div>
  );
}

/** To'liq ekranli sinash rejimi boshqaruvlari: qayta ishga tushirish, konsol, chiqish. */
function RunControls({ onStop, onRestart }: { onStop: () => void; onRestart: () => void }) {
  const [log, setLog] = useState(false);
  const count = useEditor((s) => s.console.length);
  const pill = "grid h-[26px] w-[34px] place-items-center rounded-full bg-black/55 text-white backdrop-blur active:scale-95";
  return (
    <>
      <div className="fixed right-2 top-[calc(env(safe-area-inset-top)+3px)] z-[62] flex gap-1">
        <button className={pill} onClick={onRestart} aria-label={t("Restart")}>
          <Icon name="restart_alt" size={17} />
        </button>
        <button className={`${pill} relative`} onClick={() => setLog(!log)} aria-label={t("Console")}>
          <Icon name="terminal" size={16} />
          {count > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-amber-400" />}
        </button>
        <button className={pill} onClick={onStop} aria-label={t("Stop running")}>
          <Icon name="close" size={18} />
        </button>
      </div>
      {log && (
        <div className="fixed inset-x-0 bottom-0 z-[62] h-[38dvh] overflow-hidden rounded-t-2xl border-t border-line bg-panel shadow-pop">
          <ConsolePanel className="h-full" />
        </div>
      )}
    </>
  );
}

/**
 * Telefon uchun muharrir (Sketchware uslubida): to'liq ekran kanvas,
 * pastki navigatsiya, widget qo'shish uchun "+" tugmasi, tanlangan widget
 * uchun amallar paneli va pastdan chiquvchi panellar.
 */
export default function MobileEditor() {
  const project = useEditor((s) => s.project)!;
  const tab = useEditor((s) => s.tab);
  const running = useEditor((s) => s.running);
  const saved = useEditor((s) => s.saved);
  const selectedId = useEditor((s) => s.selectedId);
  const canUndo = useEditor((s) => s.undoStack.length > 0);
  const canRedo = useEditor((s) => s.redoStack.length > 0);
  const { setTab, setRunning, undo, redo, restart, select, mutate, openEvent } = useEditor.getState();
  const screen = useScreen();
  const router = useRouter();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [menu, setMenu] = useState(false);
  const dark = useDark();
  const [settings, setSettings] = useState(false);
  const [tool, setTool] = useState<null | "history" | "share" | "web" | "phone">(null);
  const [uiExport, setUiExport] = useState(false);
  const [system, setSystem] = useState(false);
  const [comments, setComments] = useState(false);
  const [agent, setAgent] = useState(false);
  useEffect(() => {
    const phone = () => setTool("phone");
    // Requests for the agent (Editor sends them) open the agent sheet here.
    const agentOpen = () => setAgent(true);
    window.addEventListener("fs:phoneTest", phone);
    window.addEventListener("fs:agent", agentOpen);
    return () => {
      window.removeEventListener("fs:phoneTest", phone);
      window.removeEventListener("fs:agent", agentOpen);
    };
  }, []);
  const [building, setBuildingState] = useState(false);
  const [buildOpened, setBuildOpened] = useState(false);
  const setBuilding = (v: boolean) => {
    if (v) setBuildOpened(true);
    setBuildingState(v);
  };
  // Mantiq: hodisalar ro'yxati yoki tanlangan hodisaning bloklar muharriri.
  const [logicOpen, setLogicOpen] = useState(false);
  const eventOpenSeq = useEditor((s) => s.eventOpenSeq);
  const [seenSeq, setSeenSeq] = useState(eventOpenSeq);
  if (eventOpenSeq !== seenSeq) {
    // openEvent (widget "Mantiq" tugmasi, hodisalar ro'yxati) — muharrirni ochadi.
    setSeenSeq(eventOpenSeq);
    setLogicOpen(true);
    // An event picked in the properties sheet opens the logic editor — close the sheet.
    setSheet(null);
  }
  const [dragging, setDragging] = useState(false);
  const [sound, setSound] = useState(isSoundOn);

  const stopRun = () => setRunning(false);

  // Telefonda doim telefon ramkasi.
  useEffect(() => {
    if (useEditor.getState().device !== "phone") useEditor.getState().setDevice("phone");
  }, []);

  const node = findNode(screen, selectedId);
  const selected = node && node.id !== screen.root.id ? node : null;
  const spec = selected ? specOf(selected.type) : null;
  const horizontal = selected ? parentOf(screen, selected.id)?.type === "row" : false;

  const act = (fn: (s: typeof screen) => string | null | boolean) => {
    let res: string | null | boolean = null;
    mutate((_, s) => {
      res = fn(s);
    });
    if (typeof res === "string") select(res);
  };

  // Palitradan bosilganda yangi widget qo'shilib, panel yopiladi.
  useEffect(() => {
    if (sheet !== "palette") return;
    const before = useEditor.getState().project;
    return useEditor.subscribe((s) => {
      if (s.project !== before && s.selectedId) setSheet(null);
    });
  }, [sheet]);

  const mode = modeOf(project);
  const designer = mode === "designer";
  const simple = mode === "simple";
  const tabs: [Tab, string, string][] = simple
    ? [
        ["design", "design_services", t("Design")],
        ["data", "database", t("Data & assets")],
      ]
    : (
        [
          ["design", "design_services", t("Design")],
          ["logic", "extension", t("Logic")],
          ["code", "code", t("Code")],
        ] as [Tab, string, string][]
      ).filter(([k]) => !(designer && k === "logic"));

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden overscroll-none bg-bg">
      {/* Sarlavha */}
      <header className="relative z-30 flex h-14 shrink-0 items-center gap-1 border-b border-line bg-panel px-2 pt-[env(safe-area-inset-top)]">
        <Link href="/projects" className="grid h-10 w-10 place-items-center rounded-xl text-text" aria-label={t("Projects")}>
          <Icon name="arrow_back" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 truncate text-[14px] font-semibold">
            {project.name}
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${saved ? "bg-ok" : "bg-amber-400"}`} />
          </div>
          <div className="-ml-2 -mt-1">
            <ScreenMenu compact />
          </div>
        </div>
        <ModeMenu compact />
        <button
          onClick={() => setAgent(true)}
          aria-label="SketchAgent"
          className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-md border border-line bg-panel text-text active:scale-95"
        >
          <Icon name="auto_awesome" size={20} fill />
        </button>
        <IconButton icon="undo" title={t("Undo")} onClick={undo} disabled={!canUndo} size={38} />
        <IconButton icon="redo" title={t("Redo")} onClick={redo} disabled={!canRedo} size={38} />
        <div className="relative">
          <IconButton icon="more_vert" title={t("Menu")} onClick={() => setMenu(!menu)} size={38} active={menu} />
          {menu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
              <div className="absolute right-0 top-11 z-40 w-56 rounded-xl border border-line bg-panel p-1 shadow-pop">
                {(
                  [
                    designer
                      ? ["ios_share", t("Export UI"), () => setUiExport(true)]
                      : ["android", t("Build APK"), () => setBuilding(true)],
                    ["bolt", t("Test on this phone (Player)"), () => setTool("phone")],
                    ["settings", t("Project settings"), () => setSettings(true)],
                    ["forum", t("Comments"), () => setComments(true)],
                    ["database", t("Data & assets"), () => setTab("data")],
                    ["palette", t("Design system"), () => setSystem(true)],
                    ["history", t("Version history"), () => setTool("history")],
                    ["share", t("Share via link"), () => setTool("share")],
                    ["language", t("Web export"), () => setTool("web")],
                    [
                      sound ? "volume_up" : "volume_off",
                      sound ? t("Sound & haptics: on") : t("Sound: off"),
                      () => {
                        setSoundOn(!sound);
                        setSound(!sound);
                        if (!sound) haptic("tap");
                      },
                    ],
                    [
                      dark ? "dark_mode" : "light_mode",
                      t("Theme: {name}", { name: t(themeName[themePref()]) }),
                      () => setThemePref(themeNext[themePref()]),
                    ],
                    ["translate", `${t("Language")}: ${LANGS.find((l) => l.code === lang)?.name}`, () => setLang(lang === "en" ? "uz" : "en")],
                    ["home", t("Back to projects"), () => router.push("/projects")],
                  ] as [string, string, () => void][]
                ).map(([icon, label, fn]) => (
                  <button
                    key={label}
                    onClick={() => {
                      setMenu(false);
                      fn();
                    }}
                    className="flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-[14px] hover:bg-panel-3"
                  >
                    <Icon name={icon} size={20} className="text-muted" />
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </header>

      {/* Tana */}
      <main className="relative min-h-0 flex-1">
        {tab === "design" && (
          <div className="dots relative flex h-full flex-col">
            <div className="flex shrink-0 items-center gap-2 px-3 pt-2">
              <button
                onClick={() => setSheet("tree")}
                className="flex h-9 items-center gap-1.5 rounded-full border border-line bg-panel px-3 text-[13px] font-medium shadow-card"
              >
                <Icon name="account_tree" size={18} className="text-muted" /> {t("Tree")}
              </button>
              {/* Screen settings: AppBar, title, background, FAB … (the properties of the screen itself). */}
              <button
                onClick={() => {
                  select(null);
                  setSheet("props");
                }}
                className="flex h-9 items-center gap-1.5 rounded-full border border-line bg-panel px-3 text-[13px] font-medium shadow-card"
              >
                <Icon name="tune" size={18} className="text-muted" /> {t("Screen")}
              </button>
              <div className="flex-1" />
              <button
                onClick={() => setRunning(true)}
                className="flex h-9 items-center gap-1.5 rounded-full bg-text px-3.5 text-[13px] font-medium text-bg shadow-card"
              >
                <Icon name="play_arrow" size={18} fill /> {t("Run")}
              </button>
            </div>
            {/* Sinash rejimida xuddi shu slot butun ekranni egallaydi (iframe qayta yuklanmaydi). */}
            <PreviewSlot className={running ? "fixed inset-0 z-[60] bg-black" : "flex-1"} bare={running} board={designer && !running} />
            {designer && !running && <BoardToolbar compact />}
            {running && <RunControls onStop={stopRun} onRestart={restart} />}
          </div>
        )}

        {tab === "logic" && (
          <div className="flex h-full flex-col">
            {logicOpen ? (
              <LogicEditor compact onPreview={() => setSheet("preview")} onBack={() => setLogicOpen(false)} />
            ) : (
              <EventList onOpen={(k) => openEvent(k)} />
            )}
          </div>
        )}

        {tab === "code" && <CodeView compact />}
        {tab === "data" && (
          <div className="flex h-full flex-col">
            <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-3 text-[14px] font-semibold">
              <button onClick={() => setTab("design")} className="grid h-8 w-8 place-items-center rounded-lg">
                <Icon name="arrow_back" size={19} />
              </button>
              {t("Data & assets")}
            </div>
            <div className="flex min-h-0 flex-1">
              <DataManager />
            </div>
          </div>
        )}
        {tab === "settings" && (
          <div className="absolute inset-0 overflow-hidden">
            <ProjectSettingsModal page onClose={() => setTab("design")} onBuild={() => setBuilding(true)} />
          </div>
        )}

        {/* Widget qo'shish */}
        {tab === "design" && !running && !selected && (
          <button
            onClick={() => setSheet("palette")}
            aria-label={t("Add widget")}
            className="absolute bottom-5 right-5 z-20 grid h-14 w-14 place-items-center rounded-full bg-accent text-accent-fg shadow-pop active:scale-95"
          >
            <Icon name="add" size={28} />
          </button>
        )}

        {/* Tanlangan widget amallari */}
        {tab === "design" && !running && selected && spec && (
          <div className="absolute inset-x-3 bottom-3 z-20 rounded-2xl border border-line bg-panel p-2 shadow-pop">
            <div className="flex items-center gap-2 px-1 pb-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-accent-fg">
                <Icon name={symbolName(spec.icon)} size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-semibold">{selected.name}</div>
                <div className="truncate text-[11px] text-muted">{spec.label}</div>
              </div>
              <IconButton icon="close" title={t("Clear selection")} onClick={() => select(null)} size={34} />
            </div>
            <div className="grid grid-flow-col gap-1" style={{ gridAutoColumns: "minmax(0, 1fr)" }}>
              {(
                [
                  ["tune", t("Configure"), () => setSheet("props")],
                  ...(designer || simple
                    ? []
                    : ([
                        [
                          "bolt",
                          t("Logic"),
                          () => openEvent(spec.events.length ? `${selected.id}:${spec.events[0].key}` : "screen:init"),
                        ],
                      ] as [string, string, () => void][])),
                  [horizontal ? "arrow_back" : "arrow_upward", horizontal ? t("Left") : t("Up"), () => act((s) => tree.moveNode(s, selected.id, -1))],
                  [horizontal ? "arrow_forward" : "arrow_downward", horizontal ? t("Right") : t("Down"), () => act((s) => tree.moveNode(s, selected.id, 1))],
                  ...(simple ? [] : ([["code", t("Code"), () => openWidgetCode(selected.id)]] as [string, string, () => void][])),
                  ["content_copy", t("Copy"), () => act((s) => tree.duplicateNode(s, selected.id))],
                  ["delete", t("Delete"), () => act((s) => tree.deleteNode(s, selected.id))],
                ] as [string, string, () => void][]
              ).map(([icon, label, fn]) => (
                <button
                  key={label}
                  onClick={fn}
                  className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10.5px] font-medium active:bg-panel-3 ${
                    icon === "delete" ? "text-danger" : "text-text"
                  }`}
                >
                  <Icon name={icon} size={21} />
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Pastki navigatsiya */}
      <nav className={`grid shrink-0 ${designer || simple ? "grid-cols-3" : "grid-cols-4"} border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]`}>
        {tabs.map(([t, icon, label]) => (
          <button
            key={t}
            onClick={() => {
              setSheet(null);
              if (t === "logic") setLogicOpen(false);
              setTab(t);
            }}
            className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              tab === t ? "text-accent" : "text-muted"
            }`}
          >
            <span className={`grid h-7 w-14 place-items-center rounded-full ${tab === t ? "bg-accent-soft" : ""}`}>
              <Icon name={icon} size={21} fill={tab === t} />
            </span>
            {label}
          </button>
        ))}
        <button
          onClick={() => {
            setSheet(null);
            setTab("settings");
          }}
          className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${tab === "settings" ? "text-accent" : "text-muted"}`}
        >
          <span className={`grid h-7 w-14 place-items-center rounded-full ${tab === "settings" ? "bg-accent-soft" : ""}`}>
            <Icon name="settings" size={21} fill={tab === "settings"} />
          </span>
          {t("Settings")}
        </button>
      </nav>

      {sheet === "palette" && (
        <BottomSheet title={t("Add widget")} onClose={() => setSheet(null)} tall hidden={dragging}>
          <p className="flex items-center gap-1.5 px-4 pt-3 text-[12px] text-muted">
            <Icon name="touch_app" size={16} /> {t("Press and hold, then drag to a spot on the canvas.")}
          </p>
          <Palette
            touch={{
              onDragStart: () => setDragging(true),
              onDragEnd: () => {
                setDragging(false);
                setSheet(null);
              },
            }}
          />
        </BottomSheet>
      )}
      {sheet === "tree" && (
        <BottomSheet title={t("Widget tree")} onClose={() => setSheet(null)} tall>
          <TreePanel open onToggle={() => setSheet(null)} />
        </BottomSheet>
      )}
      {sheet === "props" && (
        <BottomSheet title={t("Properties")} onClose={() => setSheet(null)} tall>
          <PropsPanel />
        </BottomSheet>
      )}
      {sheet === "preview" && (
        <BottomSheet title={t("Live preview")} onClose={() => setSheet(null)} tall>
          <div className="flex items-center justify-end px-3 pt-2">
            <button onClick={restart} className="flex items-center gap-1 rounded-lg px-2 py-1 text-[13px] text-muted">
              <Icon name="restart_alt" size={18} /> {t("Retry")}
            </button>
          </div>
          <PreviewSlot className="dots min-h-[60dvh] flex-1" elevated />
          <ConsolePanel className="h-28 shrink-0 border-t border-line" />
        </BottomSheet>
      )}

      <PreviewHost />
      <WidgetCodeHost />
      {uiExport && <UiExportModal onClose={() => setUiExport(false)} />}
      {system && <DesignSystemModal onClose={() => setSystem(false)} />}
      {comments && (
        <div className="fixed inset-0 z-[70] pt-[env(safe-area-inset-top)]">
          <CommentsPanel onClose={() => setComments(false)} />
        </div>
      )}
      {agent && (
        <div className="fixed inset-0 z-[58]">
          <AgentPanel mobile onClose={() => setAgent(false)} />
        </div>
      )}
      {settings && <ProjectSettingsModal onClose={() => setSettings(false)} />}
      {tool === "history" && <HistoryModal onClose={() => setTool(null)} />}
      {tool === "share" && <ShareModal onClose={() => setTool(null)} />}
      {tool === "web" && <WebExportModal onClose={() => setTool(null)} />}
      {tool === "phone" && <PhoneTestModal onClose={() => setTool(null)} />}
      {buildOpened && <BuildModal hidden={!building} onClose={() => setBuilding(false)} />}
      {buildOpened && !building && <BuildPill onOpen={() => setBuilding(true)} mobile />}
    </div>
  );
}
