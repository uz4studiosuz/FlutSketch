"use client";

import * as Blockly from "blockly/core";
import * as Uz from "blockly/msg/uz";
import { useEffect, useRef, useState } from "react";

import { specOf, symbolName } from "@/lib/catalog";
import { SCREEN_INIT, walk } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import { usedNames } from "@/lib/tree";
import { validateIdentifier } from "@/lib/model";

import { Button, Icon, IconButton, Modal } from "../ui";
import { buildToolbox, ctx, defineBlocks, eventLabel, stackToWorkspaceState, workspaceToStack } from "./blocks";

Blockly.setLocale(Uz as unknown as Record<string, string>);

const theme = Blockly.Theme.defineTheme("fsDark", {
  name: "fsDark",
  base: Blockly.Themes.Classic,
  componentStyles: {
    workspaceBackgroundColour: "#0f1115",
    toolboxBackgroundColour: "#161920",
    toolboxForegroundColour: "#e6e8ee",
    flyoutBackgroundColour: "#1c2029",
    flyoutForegroundColour: "#c8ccd6",
    flyoutOpacity: 1,
    scrollbarColour: "#3a4050",
    insertionMarkerColour: "#ffffff",
    insertionMarkerOpacity: 0.3,
    scrollbarOpacity: 0.6,
    cursorColour: "#d0d0d0",
  },
  fontStyle: { family: "Geist, system-ui, sans-serif", weight: "600", size: 11 },
});

const stateKey = (screenId: string, eventKey: string) => `${screenId}|${eventKey}`;

export default function LogicEditor() {
  const screen = useScreen();
  const project = useEditor((s) => s.project)!;
  const eventKey = useEditor((s) => s.eventKey);
  const [addVar, setAddVar] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const ws = useRef<Blockly.WorkspaceSvg | null>(null);
  const loading = useRef(false);
  const lastWritten = useRef<string>("");
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<(() => void) | null>(null);

  const key = stateKey(screen.id, eventKey);
  const validEvent = eventKey === SCREEN_INIT || [...walk(screen.root)].some((n) => n.id === eventKey.split(":")[0]);

  // Dropdownlar uchun kontekst
  ctx.project = project;
  ctx.screen = screen;
  ctx.eventLabel = eventLabel(screen, eventKey);

  // Ish maydonini bir marta yaratish
  useEffect(() => {
    defineBlocks();
    const w = Blockly.inject(host.current!, {
      toolbox: buildToolbox(),
      renderer: "zelos",
      theme,
      trashcan: true,
      sounds: false,
      move: { scrollbars: true, drag: true, wheel: true },
      zoom: { controls: true, wheel: false, startScale: 0.8, maxScale: 2, minScale: 0.4, scaleSpeed: 1.15, pinch: true },
      grid: { spacing: 24, length: 2, colour: "#2a3040", snap: true },
    });
    w.registerButtonCallback("ADD_VAR", () => setAddVar(true));
    w.addChangeListener((e) => {
      if (loading.current || e.isUiEvent) return;
      // Hodisa kaliti o'zgarish paytida olinadi (keyin boshqa hodisaga o'tilsa ham to'g'ri saqlansin).
      const st = useEditor.getState();
      const target = { screenId: st.screenId, eventKey: st.eventKey };
      clearTimeout(saveTimer.current);
      pending.current = () => save(target);
      saveTimer.current = setTimeout(flushPending, 120);
    });
    ws.current = w;
    return () => {
      clearTimeout(saveTimer.current);
      w.dispose();
      ws.current = null;
    };
  }, []);

  function flushPending() {
    clearTimeout(saveTimer.current);
    const fn = pending.current;
    pending.current = null;
    fn?.();
  }

  function save(target: { screenId: string; eventKey: string }) {
    const w = ws.current;
    if (!w) return;
    const k = stateKey(target.screenId, target.eventKey);
    const state = Blockly.serialization.workspaces.save(w);
    const stack = workspaceToStack(w);
    lastWritten.current = JSON.stringify(state);
    useEditor.getState().mutate((p) => {
      const s = p.screens.find((x) => x.id === target.screenId);
      if (!s) return;
      s.events[target.eventKey] = stack;
      p.blockly = { ...(p.blockly ?? {}), [k]: state };
    }, `blockly:${k}`);
  }

  // Hodisa/ekran almashganda yoki tashqaridan (undo) o'zgarganda yuklash
  const saved = project.blockly?.[key];
  const stack = screen.events[eventKey];
  useEffect(() => {
    const w = ws.current;
    if (!w || !validEvent) return;
    // Oldingi hodisadagi saqlanmagan o'zgarish bo'lsa — avval o'shani yozamiz.
    const hadPending = pending.current !== null;
    flushPending();
    const json = saved ? JSON.stringify(saved) : "";
    if (hadPending && json === lastWritten.current) return;
    if (json && json === lastWritten.current) return;
    loading.current = true;
    try {
      Blockly.Events.disable();
      w.clear();
      Blockly.serialization.workspaces.load((saved as object) ?? stackToWorkspaceState(stack ?? []), w);
      // Shlyapa yozuvi har doim joriy nomni ko'rsatsin.
      w.getBlockById("hat")?.setFieldValue(eventLabel(screen, eventKey), "LABEL");
      w.getTopBlocks(false).find((b) => b.type === "fs_event")?.setFieldValue(eventLabel(screen, eventKey), "LABEL");
    } finally {
      Blockly.Events.enable();
      loading.current = false;
    }
    lastWritten.current = json;
    // Hodisa sarlavhasini ko'rinadigan maydonning yuqori-chap burchagiga qo'yamiz.
    const hatBlock = w.getTopBlocks(false).find((b) => b.type === "fs_event");
    if (hatBlock) {
      const xy = hatBlock.getRelativeToSurfaceXY();
      w.scroll(32 - xy.x * w.scale, 32 - xy.y * w.scale);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, saved, validEvent]);

  // Toolbox dagi dropdownlar yangi o'zgaruvchi/widgetlarni ko'rsatsin
  useEffect(() => {
    ws.current?.refreshToolboxSelection();
  }, [screen.variables, screen.root]);

  // Panel o'lchami o'zgarganda
  useEffect(() => {
    const el = host.current!;
    const ro = new ResizeObserver(() => ws.current && Blockly.svgResize(ws.current));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="flex h-full">
      <EventsPanel onAddVar={() => setAddVar(true)} />
      <div className="relative min-w-0 flex-1">
        <div ref={host} className="absolute inset-0" />
        {!validEvent && (
          <div className="absolute inset-0 grid place-items-center bg-bg text-muted">Chapdan hodisani tanlang</div>
        )}
      </div>
      {addVar && <AddVarModal onClose={() => setAddVar(false)} />}
    </div>
  );
}

function EventsPanel({ onAddVar }: { onAddVar: () => void }) {
  const screen = useScreen();
  const eventKey = useEditor((s) => s.eventKey);
  const { openEvent, mutate } = useEditor.getState();
  const items: [string, string, string][] = [[SCREEN_INIT, "Ekran ochilganda", "smartphone"]];
  for (const n of walk(screen.root))
    for (const e of specOf(n.type).events) items.push([`${n.id}:${e.key}`, `${n.name} · ${e.label}`, symbolName(specOf(n.type).icon)]);

  const typeLabel: Record<string, string> = { number: "son", text: "matn", bool: "ha/yo'q", list: "ro'yxat" };

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-panel">
      <div className="flex h-9 items-center gap-2 border-b border-line px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
        <Icon name="bolt" size={16} /> Hodisalar
      </div>
      <div className="min-h-0 flex-1 overflow-auto py-1">
        {items.map(([k, label, icon]) => {
          const count = screen.events[k]?.length ?? 0;
          return (
            <button
              key={k}
              onClick={() => openEvent(k)}
              className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13px] ${
                eventKey === k ? "bg-accent/20 text-text" : "text-text/85 hover:bg-panel-3"
              }`}
            >
              <Icon name={icon} size={16} className="text-muted" />
              <span className="flex-1 truncate">{label}</span>
              {count > 0 && (
                <span className="rounded-full bg-amber-400/15 px-1.5 text-[11px] text-amber-300">{count}</span>
              )}
            </button>
          );
        })}
      </div>
      <div className="max-h-[40%] overflow-auto border-t border-line">
        <div className="flex h-9 items-center gap-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
          <Icon name="data_object" size={16} />
          <span className="flex-1">O&apos;zgaruvchilar</span>
          <IconButton icon="add" title="O'zgaruvchi qo'shish" onClick={onAddVar} />
        </div>
        {screen.variables.length === 0 && <p className="px-3 pb-3 text-[12px] text-muted">Hali yo&apos;q</p>}
        {screen.variables.map((v) => (
          <div key={v.name} className="group flex items-center gap-2 px-3 py-1 text-[13px]">
            <span className="h-2 w-2 rounded-full bg-[#F08C2E]" />
            <span className="flex-1 truncate">
              {v.name} <span className="text-[11px] text-muted">{typeLabel[v.type]} = {v.initial || "—"}</span>
            </span>
            <button
              title="O'chirish"
              className="hidden text-muted hover:text-red-400 group-hover:block"
              onClick={() =>
                mutate((p, s) => {
                  s.variables = s.variables.filter((x) => x.name !== v.name);
                  for (const st of Object.values(s.events))
                    for (const b of st) {
                      const visit = (x: typeof b) => {
                        if (x.fields.var === v.name) delete x.fields.var;
                        Object.values(x.inputs).forEach(visit);
                        Object.values(x.stacks).forEach((l) => l.forEach(visit));
                      };
                      visit(b);
                    }
                  // Blockly holatlari stekdan qayta quriladi.
                  if (p.blockly) for (const k of Object.keys(p.blockly)) if (k.startsWith(`${s.id}|`)) delete p.blockly[k];
                })
              }
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
      </div>
    </aside>
  );
}

function AddVarModal({ onClose }: { onClose: () => void }) {
  const screen = useScreen();
  const [name, setName] = useState("");
  const [type, setType] = useState("number");
  const [initial, setInitial] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const hints: Record<string, string> = { number: "0", text: "Salom", bool: "true yoki false", list: "olma, nok, 3" };
  const submit = () => {
    const n = name.trim();
    const e = validateIdentifier(n) ?? (usedNames(screen).has(n) ? "Bu nom band" : null);
    if (e) return setErr(e);
    useEditor.getState().mutate((_, s) => void s.variables.push({ name: n, type, initial: initial.trim() }));
    onClose();
  };
  return (
    <Modal
      title="Yangi o'zgaruvchi"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Bekor</Button>
          <Button variant="primary" onClick={submit}>Qo&apos;shish</Button>
        </>
      }
    >
      <label className="block">
        <span className="field-label">Nomi</span>
        <input className="field" value={name} autoFocus onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
        {err && <span className="mt-1 block text-[12px] text-red-400">{err}</span>}
      </label>
      <div className="grid grid-cols-4 gap-1 rounded-lg bg-panel-2 p-1">
        {(
          [
            ["number", "Son"],
            ["text", "Matn"],
            ["bool", "Ha/Yo'q"],
            ["list", "Ro'yxat"],
          ] as const
        ).map(([t, l]) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`rounded-md py-1.5 text-[13px] ${type === t ? "bg-accent text-white" : "text-muted hover:text-text"}`}
          >
            {l}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="field-label">Boshlang&apos;ich qiymat</span>
        <input className="field" value={initial} placeholder={hints[type]} onChange={(e) => setInitial(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      </label>
    </Modal>
  );
}
