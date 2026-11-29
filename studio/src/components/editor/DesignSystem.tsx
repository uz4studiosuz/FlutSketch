"use client";

// Design system page: color styles, theme basics and components in one place;
// export / import them as a JSON file to reuse in other projects.
import { useState } from "react";

import { t } from "@/lib/i18n";
import { newId, walk, walkBlocks, type Project, type ScreenModel } from "@/lib/model";
import { downloadBlob, pickFile } from "@/lib/storage";
import { useEditor } from "@/lib/store";

import { Button, Icon, IconButton, Modal } from "../ui";
import { boardCommand } from "./PreviewHost";

const css = (v: string) => (v.length === 9 ? `#${v.slice(3)}` : v);

interface DesignSystemFile {
  format: "flutsketch-design-system";
  version: 1;
  name: string;
  primaryColor: string;
  fontFamily?: string;
  radius?: number;
  theme?: Project["theme"];
  colorTokens: Record<string, string>;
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

export default function DesignSystemModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const mutate = useEditor((s) => s.mutate);
  const tokens = project.colorTokens ?? {};
  const comps = project.screens.filter((s) => s.kind === "component" && !s.variantOf);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#6366F1");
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

  return (
    <Modal
      title={t("Design system")}
      onClose={onClose}
      width={640}
      footer={
        <>
          <Button icon="upload_file" onClick={importFile}>
            {t("Import")}
          </Button>
          <Button variant="primary" icon="download" onClick={exportFile}>
            {t("Export (.json)")}
          </Button>
        </>
      }
    >
      <div className="max-h-[62vh] space-y-6 overflow-auto pr-1">
        <section>
          <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-faint">{t("Color styles")}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(tokens).map(([name, color]) => (
              <div key={name} className="flex items-center gap-2 rounded-xl border border-line p-2">
                <label className="relative h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-black/10" style={{ background: css(color) }}>
                  <input
                    type="color"
                    className="absolute inset-0 opacity-0"
                    value={css(color).slice(0, 7)}
                    onChange={(e) => mutate((p) => void ((p.colorTokens ??= {})[name] = e.target.value.toUpperCase()), `token.${name}`)}
                  />
                </label>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium">◆ {name}</div>
                  <div className="font-mono text-[11px] text-muted">{color}</div>
                </div>
                <IconButton
                  icon="delete"
                  title={t("Delete")}
                  size={30}
                  onClick={() =>
                    mutate((p) => {
                      const next = { ...(p.colorTokens ?? {}) };
                      delete next[name];
                      p.colorTokens = next;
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
              mutate((p) => void ((p.colorTokens ??= {})[n] = newColor.toUpperCase()));
              setNewName("");
            }}
          >
            <input type="color" value={newColor} onChange={(e) => setNewColor(e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-line bg-transparent" />
            <input className="field !h-8 flex-1" placeholder={t("e.g. brand")} value={newName} onChange={(e) => setNewName(e.target.value)} />
            <Button icon="add">{t("Add")}</Button>
          </form>
        </section>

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

        <section>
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
      </div>
    </Modal>
  );
}
