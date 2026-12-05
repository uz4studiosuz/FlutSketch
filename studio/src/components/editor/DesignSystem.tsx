"use client";

// Design system page: color styles, theme basics and components in one place;
// export / import them as a JSON file to reuse in other projects.
import { useState } from "react";

import { t } from "@/lib/i18n";
import { DEFAULT_TEXT_STYLES, newId, walk, walkBlocks, type Project, type ScreenModel, type TextStyleDef } from "@/lib/model";
import { downloadBlob, pickFile } from "@/lib/storage";
import { useEditor } from "@/lib/store";

import { Button, Icon, IconButton, Modal } from "../ui";
import { boardCommand } from "./PreviewHost";
import ThemeManager from "./ThemeManager";
import { ColorVariables, NumberVariables } from "./Variables";


interface DesignSystemFile {
  format: "flutsketch-design-system";
  version: 1;
  name: string;
  primaryColor: string;
  fontFamily?: string;
  radius?: number;
  theme?: Project["theme"];
  colorTokens: Record<string, string>;
  colorTokensDark?: Record<string, string>;
  numberTokens?: Record<string, number>;
  textStyles?: Record<string, TextStyleDef>;
  components: ScreenModel[];
}

/** Gives a component (and its variants) fresh ids and unique names inside `p`. */
function importComponents(p: Project, list: ScreenModel[]) {
  const idMap = new Map<string, string>();
  for (const s of list) idMap.set(s.id, newId());
  const taken = new Set(p.screens.map((s) => s.name));
  for (const src of list) {
    const s: ScreenModel = structuredClone(src);
    s.id = idMap.get(src.id)!;
    let name = s.name;
    for (let i = 2; taken.has(name); i++) name = `${s.name}${i}`;
    taken.add(name);
    s.name = name;
    if (s.variantOf) s.variantOf = idMap.get(s.variantOf) ?? s.variantOf;
    const nodeIds = new Map<string, string>();
    for (const n of walk(s.root)) {
      const id = newId();
      nodeIds.set(n.id, id);
      n.id = id;
      // Nested instances point at the imported components.
      if (n.type === "component") {
        for (const k of ["ref", "variant"]) if (typeof n.props[k] === "string" && idMap.has(n.props[k] as string)) n.props[k] = idMap.get(n.props[k] as string);
      }
    }
    s.events = Object.fromEntries(
      Object.entries(s.events).map(([k, stack]) => {
        for (const b of stack) for (const x of walkBlocks(b)) if (typeof x.fields.widget === "string" && nodeIds.has(x.fields.widget)) x.fields.widget = nodeIds.get(x.fields.widget)!;
        const [nid, ev] = k.split(":");
        return [nodeIds.has(nid) ? `${nodeIds.get(nid)}:${ev}` : k, stack];
      }),
    );
    delete s.board;
    p.screens.push(s);
  }
}

const WEIGHTS = ["w300", "w400", "w500", "w600", "w700", "w900"];

/** Named text styles; text widgets linked to a style follow every change. */
function TextStylesSection() {
  const styles = useEditor((s) => s.project?.textStyles) ?? {};
  const font = useEditor((s) => s.project?.fontFamily ?? "");
  const colorVars = useEditor((s) => s.project?.colorTokens);
  const colorOf = (c?: string) => (c?.startsWith("@") ? colorVars?.[c.slice(1)] : c);
  const mutate = useEditor((s) => s.mutate);
  const [newName, setNewName] = useState("");
  const set = (name: string, patch: TextStyleDef) => mutate((p) => void ((p.textStyles ??= {})[name] = { ...(p.textStyles?.[name] ?? {}), ...patch }), `tstyle.${name}`);
  const used = (name: string) =>
    useEditor.getState().project!.screens.reduce((a, s) => a + [...walk(s.root)].filter((n) => n.type === "text" && n.props.textStyle === name).length, 0);
  const num = "field !h-8 !px-1.5 w-14 text-center";
  return (
    <section>
      <div className="mb-2 flex items-center gap-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-wider text-faint">{t("Text styles")}</h3>
        {!Object.keys(styles).length && (
          <button className="text-[12px] font-medium text-accent" onClick={() => mutate((p) => void (p.textStyles = { ...DEFAULT_TEXT_STYLES }))}>
            + {t("Add the standard set (h1, h2, title, body, caption)")}
          </button>
        )}
      </div>
      <div className="space-y-1.5">
        {Object.entries(styles).map(([name, st]) => (
          <div key={name} className="flex items-center gap-2 rounded-xl border border-line p-2">
            <div className="min-w-0 flex-1 truncate" style={{ fontSize: Math.min(st.fontSize ?? 15, 26), fontWeight: Number((st.weight ?? "w400").slice(1)), color: colorOf(st.color), fontStyle: st.italic ? "italic" : undefined, letterSpacing: st.letterSpacing, fontFamily: font && !font.startsWith("asset:") ? font : undefined }}>
              {name}
              <span className="ml-2 align-middle text-[11px] font-normal not-italic text-faint">
                {t("{n} uses", { n: used(name) })}
              </span>
            </div>
            <input type="number" className={num} title={t("Size")} value={st.fontSize ?? ""} onChange={(e) => set(name, { fontSize: e.target.value ? Number(e.target.value) : undefined })} />
            <select className="field !h-8 !w-[70px] !px-1" title={t("Weight")} value={st.weight ?? "w400"} onChange={(e) => set(name, { weight: e.target.value })}>
              {WEIGHTS.map((w) => (
                <option key={w}>{w}</option>
              ))}
            </select>
            <label className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-line" style={{ background: colorOf(st.color) || "transparent" }} title={t("Color")}>
              <input type="color" className="absolute inset-0 opacity-0" value={(colorOf(st.color) || "#111111").slice(0, 7)} onChange={(e) => set(name, { color: e.target.value.toUpperCase() })} />
              {!st.color && <span className="grid h-full place-items-center text-[10px] text-faint">auto</span>}
            </label>
            {colorVars && Object.keys(colorVars).length > 0 && (
              <select
                className="field !h-8 !w-[88px] !px-1 text-[12px]"
                title={t("Color variable")}
                value={st.color?.startsWith("@") ? st.color : ""}
                onChange={(e) => set(name, { color: e.target.value || undefined })}
              >
                <option value="">◇ —</option>
                {Object.keys(colorVars).map((v) => (
                  <option key={v} value={`@${v}`}>
                    ◆ {v}
                  </option>
                ))}
              </select>
            )}
            <input type="number" step={0.1} className={num} title={t("Letter spacing")} value={st.letterSpacing ?? ""} onChange={(e) => set(name, { letterSpacing: e.target.value ? Number(e.target.value) : undefined })} />
            <input type="number" step={0.05} min={0.8} max={3} className={num} title={t("Line height")} placeholder="1.0" value={st.lineHeight ?? ""} onChange={(e) => set(name, { lineHeight: e.target.value ? Number(e.target.value) : undefined })} />
            <button
              type="button"
              title={t("Italic")}
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-md border border-line font-serif text-[14px] italic ${st.italic ? "bg-accent-soft text-accent" : "text-muted hover:bg-panel-3"}`}
              onClick={() => set(name, { italic: !st.italic || undefined })}
            >
              I
            </button>
            <IconButton
              icon="delete"
              title={t("Delete")}
              size={30}
              onClick={() =>
                mutate((p) => {
                  const next = { ...(p.textStyles ?? {}) };
                  delete next[name];
                  p.textStyles = next;
                })
              }
            />
          </div>
        ))}
      </div>
      <form
        className="mt-2 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = newName.trim().replace(/[^A-Za-z0-9_-]/g, "");
          if (!n) return;
          mutate((p) => void ((p.textStyles ??= {})[n] = { fontSize: 16, weight: "w400" }));
          setNewName("");
        }}
      >
        <input className="field !h-8 flex-1" placeholder={t("e.g. price")} value={newName} onChange={(e) => setNewName(e.target.value)} />
        <Button icon="add">{t("Add")}</Button>
      </form>
    </section>
  );
}

/** The project theme (colors, font, shapes, UI kit), edited live. */
function ThemeSection() {
  const project = useEditor((s) => s.project)!;
  const mutate = useEditor((s) => s.mutate);
  return (
    <ThemeManager
      s={{ color: project.primaryColor, dark: project.dark, font: project.fontFamily ?? "", radius: project.radius ?? -1, transition: project.transition ?? "material", opts: project.theme ?? {} }}
      set={(x) =>
        mutate((p) => {
          if (x.color !== undefined) p.primaryColor = x.color;
          if (x.dark !== undefined) p.dark = x.dark;
          if (x.font !== undefined) p.fontFamily = x.font;
          if (x.radius !== undefined) p.radius = x.radius;
          if (x.transition !== undefined) p.transition = x.transition;
          if (x.opts !== undefined) p.theme = x.opts;
        }, "theme")
      }
    />
  );
}

const PAGE_SECTIONS: [string, string, string][] = [
  ["ds-theme", "palette", "Theme"],
  ["ds-colors", "format_color_fill", "Color variables"],
  ["ds-numbers", "straighten", "Number variables"],
  ["ds-text", "text_fields", "Text styles"],
  ["ds-components", "widgets", "Components"],
];

export default function DesignSystemModal({ onClose, page = false }: { onClose: () => void; page?: boolean }) {
  const project = useEditor((s) => s.project)!;
  const mutate = useEditor((s) => s.mutate);
  const tokens = project.colorTokens ?? {};
  const comps = project.screens.filter((s) => s.kind === "component" && !s.variantOf);
  const [msg, setMsg] = useState<string | null>(null);

  const instances = (id: string) =>
    project.screens.reduce((a, s) => a + [...walk(s.root)].filter((n) => n.type === "component" && n.props.ref === id).length, 0);

  const exportFile = () => {
    const file: DesignSystemFile = {
      format: "flutsketch-design-system",
      version: 1,
      name: project.name,
      primaryColor: project.primaryColor,
      fontFamily: project.fontFamily,
      radius: project.radius,
      theme: project.theme,
      colorTokens: tokens,
      colorTokensDark: project.colorTokensDark ?? {},
      numberTokens: project.numberTokens ?? {},
      textStyles: project.textStyles ?? {},
      components: project.screens.filter((s) => s.kind === "component"),
    };
    downloadBlob(`${project.name.replace(/\W+/g, "_")}.design-system.json`, new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
  };

  const importFile = async () => {
    const f = await pickFile(".json,application/json");
    if (!f) return;
    try {
      const d = JSON.parse(await f.text()) as DesignSystemFile;
      if (d.format !== "flutsketch-design-system") throw new Error("format");
      mutate((p) => {
        p.colorTokens = { ...(p.colorTokens ?? {}), ...d.colorTokens };
        if (d.colorTokensDark) p.colorTokensDark = { ...(p.colorTokensDark ?? {}), ...d.colorTokensDark };
        if (d.numberTokens) p.numberTokens = { ...(p.numberTokens ?? {}), ...d.numberTokens };
        if (d.textStyles) p.textStyles = { ...(p.textStyles ?? {}), ...d.textStyles };
        if (d.theme) p.theme = { ...(p.theme ?? {}), ...d.theme };
        if (d.primaryColor) p.primaryColor = d.primaryColor;
        if (d.fontFamily) p.fontFamily = d.fontFamily;
        if (typeof d.radius === "number") p.radius = d.radius;
        importComponents(p, d.components ?? []);
      });
      setMsg(t("Imported: {t} color styles, {c} components", { t: Object.keys(d.colorTokens ?? {}).length, c: (d.components ?? []).length }));
    } catch {
      setMsg(t("This is not a FlutterSketch design system file."));
    }
  };

  const actions = (
    <>
      <Button icon="upload_file" onClick={importFile}>
        {t("Import")}
      </Button>
      <Button variant="primary" icon="download" onClick={exportFile}>
        {t("Export (.json)")}
      </Button>
    </>
  );
  const sections = (
    <>
        <ColorVariables />

        <NumberVariables />

        <div id="ds-text">
          <TextStylesSection />
        </div>

        <section>
          <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-faint">{t("Theme")}</h3>
          <div className="flex flex-wrap gap-3 text-[13px]">
            <span className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
              <span className="h-5 w-5 rounded-full" style={{ background: project.primaryColor }} /> {t("Primary")} <span className="font-mono text-[11px] text-muted">{project.primaryColor}</span>
            </span>
            <span className="rounded-xl border border-line px-3 py-2">
              {t("Font")}: <b>{project.fontFamily || "Roboto"}</b>
            </span>
            <span className="rounded-xl border border-line px-3 py-2">
              {t("Corner radius")}: <b>{project.radius !== undefined && project.radius >= 0 ? project.radius : t("default")}</b>
            </span>
          </div>
        </section>

        <section id="ds-components">
          <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-faint">{t("Components")}</h3>
          {comps.length === 0 && <p className="text-[13px] text-muted">{t("No components yet. Board → Frame → ◆ New component.")}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {comps.map((c) => {
              const variants = project.screens.filter((s) => s.variantOf === c.id);
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    useEditor.getState().openScreen(c.id);
                    onClose();
                    setTimeout(() => boardCommand("focus", c.id), 300);
                  }}
                  className="flex items-center gap-3 rounded-xl border border-line p-3 text-left hover:border-line-strong"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-accent-soft text-accent">◆</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{c.name}</span>
                    <span className="block text-[11.5px] text-muted">
                      {t("{v} variants · {p} parameters · {i} instances", {
                        v: variants.length,
                        p: c.variables.filter((v) => v.type !== "list").length,
                        i: instances(c.id),
                      })}
                    </span>
                  </span>
                  <Icon name="chevron_right" size={18} className="text-faint" />
                </button>
              );
            })}
          </div>
        </section>
      {msg && <p className="text-[13px] text-accent">{msg}</p>}
    </>
  );

  if (page) {
    return (
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-bg">
        <header className="flex items-center gap-3 border-b border-line bg-panel px-6 py-3">
          <Icon name="palette" size={22} className="text-accent" />
          <div className="min-w-0 flex-1">
            <h1 className="text-[16px] font-semibold">{t("Design system")}</h1>
            <p className="text-[12px] text-muted">{t("Colors, type, shapes and components of {name} — one place, used by every screen and the AI agent.", { name: project.name })}</p>
          </div>
          {actions}
        </header>
        <div className="flex min-h-0 flex-1">
          <nav className="w-52 shrink-0 space-y-0.5 border-r border-line bg-panel p-3 max-md:hidden">
            {PAGE_SECTIONS.map(([id, icon, label]) => (
              <button
                key={id}
                onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] text-muted hover:bg-panel-3 hover:text-text"
              >
                <Icon name={icon} size={18} /> {t(label)}
              </button>
            ))}
          </nav>
          <main className="min-w-0 flex-1 overflow-y-auto">
            <div className="mx-auto max-w-[1100px] space-y-10 p-6">
              <section id="ds-theme">
                <h3 className="mb-3 text-[12px] font-semibold uppercase tracking-wider text-faint">{t("Theme")}</h3>
                <ThemeSection />
              </section>
              {sections}
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <Modal title={t("Design system")} onClose={onClose} width={640} footer={actions}>
      <div className="max-h-[62vh] space-y-6 overflow-auto pr-1">{sections}</div>
    </Modal>
  );
}
