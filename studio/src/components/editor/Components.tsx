"use client";

// Components (Figma-style): a component is a screen with kind "component". Its text / number /
// bool variables are its parameters; instances ("component" widgets) can override them.
import { useState } from "react";

import { t } from "@/lib/i18n";
import { createScreen, findNode, newId, parentOf, walk, walkBlocks, validateIdentifier, type ScreenModel, type VariableDef, type WidgetNode } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import { specOf } from "@/lib/catalog";
import { execTool } from "@/lib/agent/tools";
import { SECTIONS, sectionDrag } from "@/lib/sections";
import * as tree from "@/lib/tree";

import { endAllDrags, setSmallDragImage } from "./DesignPanels";
import { FormBuilderModal } from "./FormBuilder";
import { Icon, IconButton } from "../ui";
import { boardCommand } from "./PreviewHost";

/** Opens a component frame on the temporary component board without switching project mode. */
function openComponentInDesigner(id: string) {
  useEditor.getState().editComponent(id);
  setTimeout(() => boardCommand("focus", id), 260);
}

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
    const extra = (s.board?.mirrors ?? []).reduce((a, m) => a + m.w + 60, 0);
    x = Math.max(x, (s.board?.x ?? x) + w + extra + 120);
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

/** Copies a component as a new variant (fresh ids), placed under the base and its other variants. */
export function addVariant(baseId: string, variantName: string): string | null {
  const st = useEditor.getState();
  const p = st.project!;
  const base = p.screens.find((s) => s.id === baseId);
  if (!base) return null;
  const label = variantName.trim() || "Variant";
  const pascal = label.replace(/[^A-Za-z0-9]/g, "").replace(/^./, (c) => c.toUpperCase()) || "Variant";
  const v: ScreenModel = structuredClone(base);
  const ids = new Map<string, string>();
  for (const n of walk(v.root)) {
    const id = newId();
    ids.set(n.id, id);
    n.id = id;
  }
  v.events = Object.fromEntries(
    Object.entries(v.events).map(([k, stack]) => {
      for (const b of stack) for (const x of walkBlocks(b)) if (typeof x.fields.widget === "string" && ids.has(x.fields.widget)) x.fields.widget = ids.get(x.fields.widget)!;
      const [nid, ev] = k.split(":");
      return [ids.has(nid) ? `${ids.get(nid)}:${ev}` : k, stack];
    }),
  );
  v.id = newId();
  v.name = uniqueComponentName(p.screens, `${base.name}${pascal}`);
  v.variantOf = base.id;
  v.variantName = label;
  const siblings = p.screens.filter((s) => s.variantOf === base.id);
  const h = (s: ScreenModel) => s.board?.h ?? 240;
  const y = (base.board?.y ?? 0) + h(base) + 80 + siblings.reduce((a, s) => a + h(s) + 80, 0);
  v.board = { ...base.board, x: base.board?.x ?? nextFrameX(p.screens), y };
  st.mutate((pp) => void pp.screens.push(v));
  st.openScreen(v.id);
  setTimeout(() => boardCommand("focus", v.id), 400);
  return v.id;
}

const EMPTY_SCREENS: ScreenModel[] = [];

/** Variants of the current base component (screen properties). */
export function ComponentVariants() {
  const screen = useScreen();
  const screens = useEditor((s) => s.project?.screens) ?? EMPTY_SCREENS;
  const [name, setName] = useState("");
  const base = screen.variantOf ? screens.find((s) => s.id === screen.variantOf) : screen;
  if (!base) return null;
  const variants = screens.filter((s) => s.variantOf === base.id);
  return (
    <div className="space-y-2">
      {screen.variantOf && (
        <p className="text-[12px] text-muted">
          {t("Variant “{name}” of", { name: screen.variantName ?? "" })} <b>◆ {base.name}</b>
        </p>
      )}
      <div className="flex flex-wrap gap-1.5">
        {[base, ...variants].map((s) => (
          <button
            key={s.id}
            onClick={() => {
              useEditor.getState().openScreen(s.id);
              setTimeout(() => boardCommand("focus", s.id), 200);
            }}
            className={`rounded-full border px-2.5 py-1 text-[12px] ${s.id === screen.id ? "border-accent bg-accent-soft text-accent-ink" : "border-line hover:border-line-strong"}`}
          >
            {s.variantName || t("Default")}
          </button>
        ))}
      </div>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (addVariant(base.id, name)) setName("");
        }}
      >
        <input className="field !h-8 flex-1" placeholder={t("e.g. Hover, Disabled, Dark")} value={name} onChange={(e) => setName(e.target.value)} />
        <IconButton icon="add" title={t("Add variant")} size={30} onClick={() => addVariant(base.id, name) && setName("")} />
      </form>
    </div>
  );
}

/** A new, empty component frame on the board with custom name and size. */
export function addComponentFrame(name = "card", w = 360, h = 240) {
  const st = useEditor.getState();
  const s = newComponentScreen(st.project!.screens, name.trim() || "card", Math.max(40, Math.min(4000, Math.round(w) || 360)), Math.max(40, Math.min(4000, Math.round(h) || 240)));
  st.mutate((p) => void p.screens.push(s));
  st.openScreen(s.id);
  setTimeout(() => boardCommand("focus", s.id), 400);
}

/** Currently dragged custom widget from the palette (consumed on drop). */
export const componentDrag: { id: string | null; name: string | null } = { id: null, name: null };

/** Creates a component instance node for a given component screen id. */
export function makeComponentInstance(s: ScreenModel, compId: string, compName: string): WidgetNode {
  return {
    id: newId(),
    type: "component",
    name: tree.uniqueName(s, `${compName}Instance`),
    props: { ref: compId },
    children: [],
  };
}

/** Turns the selected widget into a component; the widget is replaced by an instance of it. */
export function convertToComponent(nodeId: string) {
  const st = useEditor.getState();
  const p = st.project!;
  const screen = p.screens.find((s) => s.id === st.screenId)!;
  const node = findNode(screen, nodeId);
  if (!node || node.type === "component" || screen.kind === "component") return;
  const comp = newComponentScreen(p.screens, node.name);
  comp.root.props = { padding: 0, spacing: 0, crossAxis: "stretch" };
  // Auto-height by default so the frame hugs the converted widget without empty vertical space.
  comp.board = { w: 360, x: nextFrameX(p.screens), y: 0 };
  let instanceId: string | null = null;
  st.mutate((pp, s) => {
    const n = findNode(s, nodeId);
    const parent = parentOf(s, nodeId);
    if (!n || !parent || n.type === "component" || s.kind === "component") return;
    comp.root.children = [structuredClone(n)];
    pp.screens.push(comp);
    const inst = makeComponentInstance(s, comp.id, n.name);
    parent.children[parent.children.indexOf(n)] = inst;
    instanceId = inst.id;
  });
  if (instanceId) st.select(instanceId);
  st.log(t("\"{name}\" is now a component — edit it on its own frame; every instance updates.", { name: comp.name }));
}

/** Replaces one component instance in-place with regular editable widgets. */
function detachInstanceInPlace(screens: ScreenModel[], s: ScreenModel, inst: WidgetNode): WidgetNode | null {
  const parent = parentOf(s, inst.id);
  if (!parent || inst.type !== "component") return null;
  const targetId = String(inst.props.variant || inst.props.ref || "");
  const comp = screens.find((sc) => sc.id === targetId && sc.kind === "component");
  if (!comp || comp.root.children.length === 0) return null;

  const params = new Map<string, string>();
  for (const v of comp.variables.filter(isParam)) {
    const ov = inst.props[`p_${v.name}`];
    params.set(v.name, ov !== undefined && ov !== "" ? String(ov) : v.initial);
  }
  const sub = (str: string) =>
    str.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g, (m, k) => (params.has(k) ? params.get(k)! : m));

  const tpl: WidgetNode =
    comp.root.children.length === 1
      ? structuredClone(comp.root.children[0])
      : {
          id: newId(),
          type: "column",
          name: comp.name,
          props: structuredClone(comp.root.props),
          children: structuredClone(comp.root.children),
        };
  if (params.size > 0) {
    for (const n of walk(tpl)) {
      for (const [k, v] of Object.entries(n.props)) {
        if (typeof v === "string" && v.includes("{")) n.props[k] = sub(v);
      }
    }
  }
  for (const [k, v] of Object.entries(inst.props)) {
    if (k.startsWith("st") && tpl.props[k] === undefined) tpl.props[k] = v;
  }
  const fresh = tree.instantiate(s, tpl);
  const idx = parent.children.indexOf(inst);
  if (idx < 0) return null;
  parent.children[idx] = fresh;
  return fresh;
}

/** Detaches a component instance back into regular editable widgets; removes the custom widget if no instances remain. */
export function detachComponent(nodeId: string) {
  const st = useEditor.getState();
  let detachedId: string | null = null;
  st.mutate((pp, s) => {
    const inst = findNode(s, nodeId);
    if (!inst || inst.type !== "component") return;
    const baseRef = String(inst.props.ref || "");
    const fresh = detachInstanceInPlace(pp.screens, s, inst);
    if (!fresh) return;
    detachedId = fresh.id;
    // Remove the component from Custom widgets if no other instance references it.
    if (baseRef) {
      const stillUsed = pp.screens.some((sc) =>
        [...walk(sc.root)].some((n) => n.type === "component" && (n.props.ref === baseRef || n.props.variant === baseRef)),
      );
      if (!stillUsed) {
        pp.screens = pp.screens.filter((sc) => sc.id !== baseRef && sc.variantOf !== baseRef);
      }
    }
  });
  if (detachedId) {
    st.select(detachedId);
    st.log(t("Component detached — widgets can now be edited independently."));
  }
}

/** Deletes a custom widget definition (detaches any remaining instances so screens stay intact). */
export function deleteComponent(compId: string) {
  const st = useEditor.getState();
  const editingIt = st.screenId === compId || st.project?.screens.find((s) => s.id === st.screenId)?.variantOf === compId;
  st.mutate((pp) => {
    const ids = new Set(pp.screens.filter((sc) => sc.id === compId || sc.variantOf === compId).map((sc) => sc.id));
    for (const sc of pp.screens) {
      if (ids.has(sc.id)) continue;
      const instances = [...walk(sc.root)].filter(
        (n) => n.type === "component" && (ids.has(String(n.props.ref ?? "")) || ids.has(String(n.props.variant ?? ""))),
      );
      for (const inst of instances) {
        if (!detachInstanceInPlace(pp.screens, sc, inst)) {
          tree.deleteNode(sc, inst.id);
        }
      }
    }
    pp.screens = pp.screens.filter((sc) => !ids.has(sc.id));
  });
  if (editingIt) st.closeComponent();
  st.log(t("Custom widget deleted."));
}

/** Palette section: the project's components (tap to add an instance). */
export function ComponentPalette({ query, touch }: { query: string; touch: boolean }) {
  const screens = useEditor((s) => s.project?.screens);
  const current = useEditor((s) => s.screenId);
  const comps = (screens ?? []).filter((s) => s.kind === "component" && !s.variantOf && s.id !== current && (!query || s.name.toLowerCase().includes(query.toLowerCase())));
  if (!comps.length && query) return null;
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
        <span className="text-accent">◆</span> {t("Custom widgets")}
      </div>
      {!comps.length && (
        <p className="mt-2 rounded-xl border border-dashed border-line-strong p-3 text-[12px] leading-relaxed text-muted">
          {t("Build a widget once (e.g. a product card), select it and press ◆ in its properties. Then drop it anywhere — also inside a List view as the item template — and fill its parameters like {item.name}.")}
        </p>
      )}
      <div className={`mt-2.5 grid gap-2 ${touch ? "grid-cols-3" : "grid-cols-2"}`}>
        {comps.map((c) => (
          <div key={c.id} className="group relative">
          <button
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("text/plain", `component:${c.id}`);
              e.dataTransfer.effectAllowed = "copy";
              setSmallDragImage(e, "diamond", c.name);
              componentDrag.id = c.id;
              componentDrag.name = c.name;
              setTimeout(() => useEditor.getState().setDragType("component"), 0);
            }}
            onDragEnd={() => {
              endAllDrags();
              setTimeout(() => {
                componentDrag.id = null;
                componentDrag.name = null;
              }, 1500);
            }}
            onClick={() => add(c)}
            title={t("{name} — drag or tap", { name: c.name })}
            className="flex w-full cursor-grab flex-col items-center gap-2 rounded-xl border border-purple-500/35 bg-purple-500/10 px-2 pb-3 pt-3.5 text-center text-[12px] font-medium text-purple-600 transition hover:brightness-95 active:cursor-grabbing dark:text-purple-300"
          >
            <span className="grid h-9 w-9 place-items-center rounded-md bg-panel text-[17px] text-purple-500 shadow-card ring-1 ring-purple-500/30">◆</span>
            <span className="w-full truncate">{c.name}</span>
          </button>
          <div className="absolute right-1 top-1 flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
            <button
              type="button"
              onClick={() => openComponentInDesigner(c.id)}
              title={t("Edit {name}", { name: c.name })}
              className="grid h-6 w-6 place-items-center rounded-md bg-panel text-muted shadow-card hover:text-text"
            >
              <Icon name="edit" size={14} />
            </button>
            <button
              type="button"
              onClick={() => deleteComponent(c.id)}
              title={t("Delete custom widget")}
              className="grid h-6 w-6 place-items-center rounded-md bg-panel text-muted shadow-card hover:text-danger"
            >
              <Icon name="close" size={14} />
            </button>
          </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Properties of a component instance: which component and its parameter overrides. */
export function InstanceProps({ node }: { node: WidgetNode }) {
  const screens = useEditor((s) => s.project?.screens) ?? EMPTY_SCREENS;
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
            .filter((s) => s.kind === "component" && !s.variantOf && s.id !== current)
            .map((s) => (
              <option key={s.id} value={s.id}>
                ◆ {s.name}
              </option>
            ))}
        </select>
      </label>
      {comp && screens.some((s) => s.variantOf === comp.id) && (
        <label className="block">
          <span className="field-label">{t("Variant")}</span>
          <select className="field" value={String(node.props.variant ?? "")} onChange={(e) => set({ variant: e.target.value || null })}>
            <option value="">{t("Default")}</option>
            {screens
              .filter((s) => s.variantOf === comp.id)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.variantName}
                </option>
              ))}
          </select>
        </label>
      )}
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
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-purple-500/35 bg-purple-500/10 px-2.5 text-[12px] font-medium text-purple-600 transition hover:bg-purple-500/20 dark:text-purple-300"
              onClick={() => openComponentInDesigner(comp.id)}
            >
              <Icon name="open_in_new" size={14} /> {t("Edit the component")}
            </button>
            <button
              type="button"
              title={t("Detach into regular widgets")}
              className="flex h-8 items-center justify-center gap-1 rounded-lg border border-line bg-panel px-2.5 text-[12px] font-medium text-muted transition hover:border-line-strong hover:text-text"
              onClick={() => detachComponent(node.id)}
            >
              <Icon name="link_off" size={14} /> {t("Detach")}
            </button>
          </div>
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

/** Palette: ready-made UI sections (inserted into the selected container or the screen). */
export function SectionPalette({ query, touch }: { query: string; touch: boolean }) {
  const [open, setOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const list = SECTIONS.filter((x) => !query || x.title.toLowerCase().includes(query.toLowerCase()));
  if (!list.length) return null;
  const insert = (script: string) => {
    const st = useEditor.getState();
    const s = st.project!.screens.find((x) => x.id === st.screenId)!;
    const sel = st.selectedId ? findNode(s, st.selectedId) : null;
    const parent = sel && specOf(sel.type).maxChildren !== 0 && tree.hasRoom(sel) ? sel.name : undefined;
    const r = execTool("add_ui_script", { script, ...(parent ? { parent } : {}) }, `section:${newId()}`);
    if (!r.ok) st.log(r.result, true);
  };
  return (
    <div className="mb-4">
      <button className="flex w-full items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint" onClick={() => setOpen(!open)}>
        <Icon name="dashboard_customize" size={14} className="text-accent" /> {t("Ready sections")}
        <Icon name={open || query ? "expand_less" : "expand_more"} size={16} className="ml-auto" />
      </button>
      {(open || !!query) && (
        <div className={`mt-2.5 grid gap-2 ${touch ? "grid-cols-3" : "grid-cols-2"}`}>
          {!query && (
            <button
              onClick={() => setFormOpen(true)}
              title={t("Form builder")}
              className="flex w-full flex-col items-center gap-2 rounded-xl bg-accent/10 px-2 pb-3 pt-3.5 text-center text-[12px] font-semibold text-accent transition hover:bg-accent/15"
            >
              <span className="grid h-9 w-9 place-items-center rounded-md bg-panel text-accent shadow-card ring-1 ring-line">
                <Icon name="dynamic_form" size={20} />
              </span>
              <span className="w-full truncate">{t("Form builder")}</span>
            </button>
          )}
          {list.map((x) => (
            <button
              key={x.key}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", `section:${x.key}`);
                e.dataTransfer.effectAllowed = "copy";
                sectionDrag.key = x.key;
                // Placed like a column; the section is inserted when the drop lands (PreviewHost).
                setTimeout(() => useEditor.getState().setDragType("column"), 0);
              }}
              onDragEnd={() => {
                endAllDrags();
                setTimeout(() => (sectionDrag.key = null), 1500);
              }}
              onClick={() => insert(x.script)}
              title={t("{name} — drag or tap", { name: x.title })}
              className="flex w-full flex-col items-center gap-2 rounded-xl bg-panel-2 px-2 pb-3 pt-3.5 text-center text-[12px] font-medium transition hover:bg-panel-3"
            >
              <span className="grid h-9 w-9 place-items-center rounded-md bg-panel text-accent shadow-card ring-1 ring-line">
                <Icon name={x.icon} size={20} />
              </span>
              <span className="w-full truncate">{x.title}</span>
            </button>
          ))}
        </div>
      )}
      {formOpen && <FormBuilderModal onClose={() => setFormOpen(false)} />}
    </div>
  );
}
