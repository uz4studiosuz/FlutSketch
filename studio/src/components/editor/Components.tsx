"use client";

// Components (Figma-style): a component is a screen with kind "component". Its text / number /
// bool variables are its parameters; instances ("component" widgets) can override them.
import { useState } from "react";

import { t } from "@/lib/i18n";
import { createScreen, findNode, newId, parentOf, validateIdentifier, type ScreenModel, type VariableDef, type WidgetNode } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import * as tree from "@/lib/tree";

import { Icon, IconButton } from "../ui";
import { boardCommand } from "./PreviewHost";

export const isParam = (v: VariableDef) => v.type === "text" || v.type === "number" || v.type === "bool";

function uniqueComponentName(screens: ScreenModel[], base: string): string {
  const clean = base.replace(/[^A-Za-z0-9_]/g, "") || "component";
  const b = /^[a-z]/.test(clean) ? clean : `c${clean}`;
  if (!screens.some((s) => s.name === b)) return b;
  for (let i = 2; ; i++) if (!screens.some((s) => s.name === `${b}${i}`)) return `${b}${i}`;
}

/** Same placement rule as `boardFrames` in lib/preview/board_view.dart. */
export function nextFrameX(screens: ScreenModel[]): number {
  let x = 0;
  for (const s of screens) {
    const w = s.board?.w ?? (s.kind === "component" ? 360 : 393);
    x = Math.max(x, (s.board?.x ?? x) + w + 120);
  }
  return x;
}

function newComponentScreen(screens: ScreenModel[], name: string, w = 360, h = 240): ScreenModel {
  const s = createScreen(uniqueComponentName(screens, name), "");
  s.kind = "component";
  s.showAppBar = false;
  s.scrollable = false;
  s.root.props = { padding: 16, spacing: 8, crossAxis: "start" };
  s.board = { w, h, x: nextFrameX(screens), y: 0 };
  return s;
}

/** A new, empty component frame on the board. */
export function addComponentFrame() {
  const st = useEditor.getState();
  const s = newComponentScreen(st.project!.screens, "card");
  st.mutate((p) => void p.screens.push(s));
  st.openScreen(s.id);
  setTimeout(() => boardCommand("focus", s.id), 400);
}

/** Turns the selected widget into a component; the widget is replaced by an instance of it. */
export function convertToComponent(nodeId: string) {
  const st = useEditor.getState();
  const p = st.project!;
  const screen = p.screens.find((s) => s.id === st.screenId)!;
  const node = findNode(screen, nodeId);
  if (!node) return;
  const comp = newComponentScreen(p.screens, node.name);
  comp.root.props = { padding: 0, spacing: 0, crossAxis: "stretch" };
  let instanceId: string | null = null;
  st.mutate((pp, s) => {
    const n = findNode(s, nodeId);
    const parent = parentOf(s, nodeId);
    if (!n || !parent) return;
    comp.root.children = [structuredClone(n)];
    pp.screens.push(comp);
    const inst: WidgetNode = { id: newId(), type: "component", name: tree.uniqueName(s, `${n.name}Instance`), props: { ref: comp.id }, children: [] };
    parent.children[parent.children.indexOf(n)] = inst;
    instanceId = inst.id;
  });
  if (instanceId) st.select(instanceId);
  st.log(t("\"{name}\" is now a component — edit it on its own frame; every instance updates.", { name: comp.name }));
}

/** Palette section: the project's components (tap to add an instance). */
export function ComponentPalette({ query, touch }: { query: string; touch: boolean }) {
  const screens = useEditor((s) => s.project?.screens);
  const current = useEditor((s) => s.screenId);
  const comps = (screens ?? []).filter((s) => s.kind === "component" && s.id !== current && (!query || s.name.toLowerCase().includes(query.toLowerCase())));
  if (!comps.length) return null;
  const add = (c: ScreenModel) => {
    const st = useEditor.getState();
    let added: string | null = null;
    st.mutate((_, s) => {
      const n: WidgetNode = { id: newId(), type: "component", name: tree.uniqueName(s, `${c.name}Instance`), props: { ref: c.id }, children: [] };
      added = tree.addSmart(s, st.selectedId, n);
    });
    if (added) st.select(added);
  };
  return (
    <div className="mb-4">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">
        <span className="text-accent">◆</span> {t("Components")}
      </div>
      <div className={`mt-2.5 grid gap-2 ${touch ? "grid-cols-3" : "grid-cols-2"}`}>
        {comps.map((c) => (
          <button
            key={c.id}
            onClick={() => add(c)}
            title={t("{name} — tap to add", { name: c.name })}
            className="flex w-full flex-col items-center gap-2 rounded-xl border border-accent/30 bg-accent-soft px-2 pb-3 pt-3.5 text-center text-[12px] font-medium text-accent-ink transition hover:brightness-95"
          >
            <span className="grid h-9 w-9 place-items-center rounded-md bg-panel text-[17px] text-accent shadow-card ring-1 ring-line">◆</span>
            <span className="w-full truncate">{c.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Properties of a component instance: which component and its parameter overrides. */
export function InstanceProps({ node }: { node: WidgetNode }) {
  const screens = useEditor((s) => s.project?.screens ?? []);
  const current = useEditor((s) => s.screenId);
  const mutate = useEditor((s) => s.mutate);
  const comp = screens.find((s) => s.id === node.props.ref && s.kind === "component");
  const set = (patch: Record<string, unknown>, key?: string) =>
    mutate((_, s) => {
      const n = findNode(s, node.id);
      if (!n) return;
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === "") delete n.props[k];
        else n.props[k] = v;
      }
    }, key);
  return (
    <div className="space-y-3 px-4 py-3">
      <label className="block">
        <span className="field-label">{t("Component")}</span>
        <select className="field" value={comp?.id ?? ""} onChange={(e) => set({ ref: e.target.value })}>
          <option value="">—</option>
          {screens
            .filter((s) => s.kind === "component" && s.id !== current)
            .map((s) => (
              <option key={s.id} value={s.id}>
                ◆ {s.name}
              </option>
            ))}
        </select>
      </label>
      {comp && (
        <>
          {comp.variables.filter(isParam).length === 0 && (
            <p className="text-[12px] leading-snug text-muted">{t("This component has no parameters. Add them on the component's frame (Screen properties → Parameters).")}</p>
          )}
          {comp.variables.filter(isParam).map((v) => {
            const val = node.props[`p_${v.name}`];
            return (
              <label key={v.name} className="block">
                <span className="field-label flex items-center gap-1.5">
                  {v.name} <span className="font-mono text-[10.5px] text-faint">{v.type}</span>
                </span>
                {v.type === "bool" ? (
                  <select className="field" value={val === undefined ? "" : String(val)} onChange={(e) => set({ [`p_${v.name}`]: e.target.value || null })}>
                    <option value="">{t("Default ({value})", { value: v.initial || "false" })}</option>
                    <option value="true">true</option>
                    <option value="false">false</option>
                  </select>
                ) : (
                  <input
                    className="field"
                    type={v.type === "number" ? "number" : "text"}
                    placeholder={v.initial}
                    value={val === undefined ? "" : String(val)}
                    onChange={(e) => set({ [`p_${v.name}`]: e.target.value }, `${node.id}.p_${v.name}`)}
                  />
                )}
              </label>
            );
          })}
          <button
            className="flex items-center gap-1.5 text-[12.5px] font-medium text-accent hover:underline"
            onClick={() => {
              useEditor.getState().openScreen(comp.id);
              setTimeout(() => boardCommand("focus", comp.id), 200);
            }}
          >
            <Icon name="open_in_new" size={15} /> {t("Edit the component")}
          </button>
        </>
      )}
    </div>
  );
}

/** Screen properties of a component: its parameters (text / number / bool variables). */
export function ComponentParams() {
  const screen = useScreen();
  const mutate = useEditor((s) => s.mutate);
  const [name, setName] = useState("");
  const [type, setType] = useState<"text" | "number" | "bool">("text");
  const [err, setErr] = useState<string | null>(null);
  const params = screen.variables.filter(isParam);
  const add = () => {
    const n = name.trim();
    const e = validateIdentifier(n) ?? (screen.variables.some((v) => v.name === n) ? t("This name is taken") : null);
    setErr(e);
    if (e) return;
    mutate((_, s) => void s.variables.push({ name: n, type, initial: type === "number" ? "0" : type === "bool" ? "false" : "" }));
    setName("");
  };
  return (
    <div className="space-y-2.5">
      <p className="text-[12px] leading-snug text-muted">
        {t("Use a parameter in any text as")} <code className="rounded bg-panel-3 px-1">{"{name}"}</code>
        {t(". Every instance can set its own value.")}
      </p>
      {params.map((v) => (
        <div key={v.name} className="flex items-center gap-2">
          <span className="w-24 truncate font-mono text-[12px]">{v.name}</span>
          <input
            className="field !h-8 flex-1"
            placeholder={t("Default")}
            value={v.initial}
            onChange={(e) =>
              mutate((_, s) => {
                const x = s.variables.find((y) => y.name === v.name);
                if (x) x.initial = e.target.value;
              }, `${screen.id}.param.${v.name}`)
            }
          />
          <IconButton
            icon="delete"
            title={t("Delete")}
            size={30}
            onClick={() => mutate((_, s) => void (s.variables = s.variables.filter((y) => y.name !== v.name)))}
          />
        </div>
      ))}
      <div className="flex items-center gap-2">
        <input className="field !h-8 flex-1" placeholder={t("e.g. title")} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
        <select className="field !h-8 !w-24" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
          <option value="text">{t("text")}</option>
          <option value="number">{t("number")}</option>
          <option value="bool">bool</option>
        </select>
        <IconButton icon="add" title={t("Add parameter")} size={30} onClick={add} />
      </div>
      {err && <p className="text-[12px] text-danger">{err}</p>}
    </div>
  );
}
