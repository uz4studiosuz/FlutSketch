"use client";

import { useRef, useState } from "react";

import { t } from "@/lib/i18n";
import type { ComponentDef, CustomBlockDef, Project, ScreenModel, TextStyleDef } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Button, Icon, Modal } from "../ui";

/** A package: reusable parts of a project in one JSON file, to bring into another project. */
export interface FsPackage {
  format: "fspkg";
  version: 1;
  name: string;
  created: string;
  components?: ComponentDef[];
  componentScreens?: ScreenModel[];
  customBlocks?: CustomBlockDef[];
  blockCollection?: Project["blockCollection"];
  textStyles?: Record<string, TextStyleDef>;
  colorTokens?: Record<string, string>;
  colorTokensDark?: Record<string, string>;
  numberTokens?: Record<string, number>;
}

type Part = "widgets" | "blocks" | "tokens";

/** What a project (or package) has of each part. */
function counts(p: Partial<Project> | FsPackage): Record<Part, number> {
  const screens = "componentScreens" in p ? (p.componentScreens ?? []) : ((p as Project).screens ?? []).filter((s) => s.kind === "component");
  return {
    widgets: (p.components?.length ?? 0) + screens.length,
    blocks: (p.customBlocks?.length ?? 0) + (p.blockCollection?.length ?? 0),
    tokens: Object.keys(p.textStyles ?? {}).length + Object.keys(p.colorTokens ?? {}).length + Object.keys(p.numberTokens ?? {}).length,
  };
}

export function buildPackage(p: Project, parts: Set<Part>): FsPackage {
  const pkg: FsPackage = { format: "fspkg", version: 1, name: p.name, created: new Date().toISOString() };
  if (parts.has("widgets")) {
    pkg.components = p.components ?? [];
    pkg.componentScreens = p.screens.filter((s) => s.kind === "component");
  }
  if (parts.has("blocks")) {
    pkg.customBlocks = p.customBlocks ?? [];
    pkg.blockCollection = p.blockCollection ?? [];
  }
  if (parts.has("tokens")) {
    pkg.textStyles = p.textStyles ?? {};
    pkg.colorTokens = p.colorTokens ?? {};
    pkg.colorTokensDark = p.colorTokensDark ?? {};
    pkg.numberTokens = p.numberTokens ?? {};
  }
  return pkg;
}

/** Adds the package's parts; what the project already has under the same name stays as it is. Returns how many were added. */
export function applyPackage(p: Project, pkg: FsPackage, parts: Set<Part>): number {
  let added = 0;
  const addBy = <T,>(cur: T[] | undefined, more: T[] | undefined, key: (x: T) => string): T[] => {
    const out = [...(cur ?? [])];
    const have = new Set(out.map(key));
    for (const x of more ?? [])
      if (!have.has(key(x))) {
        out.push(x);
        have.add(key(x));
        added++;
      }
    return out;
  };
  const addMap = <V,>(cur: Record<string, V> | undefined, more: Record<string, V> | undefined) => {
    const out = { ...(cur ?? {}) };
    for (const [k, v] of Object.entries(more ?? {}))
      if (!(k in out)) {
        out[k] = v;
        added++;
      }
    return out;
  };
  if (parts.has("widgets")) {
    p.components = addBy(p.components, pkg.components, (c) => c.name);
    const names = new Set(p.screens.map((s) => s.name));
    const ids = new Set(p.screens.map((s) => s.id));
    for (const s of pkg.componentScreens ?? [])
      if (!names.has(s.name) && !ids.has(s.id)) {
        p.screens.push(s);
        added++;
      }
  }
  if (parts.has("blocks")) {
    p.customBlocks = addBy(p.customBlocks, pkg.customBlocks, (b) => b.type);
    p.blockCollection = addBy(p.blockCollection, pkg.blockCollection, (b) => b.id);
  }
  if (parts.has("tokens")) {
    p.textStyles = addMap(p.textStyles, pkg.textStyles);
    p.colorTokens = addMap(p.colorTokens, pkg.colorTokens);
    p.colorTokensDark = { ...(pkg.colorTokensDark ?? {}), ...(p.colorTokensDark ?? {}) };
    p.numberTokens = addMap(p.numberTokens, pkg.numberTokens);
  }
  return added;
}

const partMeta = (): [Part, string, string, string][] => [
  ["widgets", "widgets", t("Custom widgets"), t("Components and their variants")],
  ["blocks", "extension", t("Blocks"), t("Custom blocks and saved block stacks")],
  ["tokens", "palette", t("Design tokens"), t("Text styles, colour and number variables")],
];

/** Export this project's reusable parts as a .fspkg.json file, or import one. */
export default function PackageModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const [mode, setMode] = useState<"export" | "import">("export");
  const [parts, setParts] = useState<Set<Part>>(new Set(["widgets", "blocks", "tokens"]));
  const [pkg, setPkg] = useState<FsPackage | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const have = counts(mode === "export" ? project : (pkg ?? { format: "fspkg", version: 1, name: "", created: "" }));
  const toggle = (k: Part) => setParts((s) => (s.has(k) ? new Set([...s].filter((x) => x !== k)) : new Set([...s, k])));

  const download = () => {
    const blob = new Blob([JSON.stringify(buildPackage(project, parts), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${project.name.replace(/[^\w-]+/g, "_") || "package"}.fspkg.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMsg(t("Package saved."));
  };

  const read = async (f: File) => {
    setMsg(null);
    try {
      const j = JSON.parse(await f.text()) as FsPackage;
      if (j?.format !== "fspkg") throw new Error(t("This is not a FlutterSketch package"));
      setPkg(j);
    } catch (e) {
      setPkg(null);
      setMsg((e as Error).message);
    }
  };

  const doImport = () => {
    if (!pkg) return;
    let added = 0;
    useEditor.getState().mutate((p) => void (added = applyPackage(p, pkg, parts)), "package-import");
    setMsg(added ? t("Added {n} items. Items with names you already have were kept as they were.", { n: added }) : t("Nothing new — this project already has everything in the package."));
  };

  return (
    <Modal
      title={t("Packages")}
      onClose={onClose}
      width={500}
      footer={
        mode === "export" ? (
          <Button variant="primary" icon="download" disabled={!parts.size} onClick={download}>
            {t("Export package")}
          </Button>
        ) : (
          <Button variant="primary" icon="upload" disabled={!pkg || !parts.size} onClick={doImport}>
            {t("Import into this project")}
          </Button>
        )
      }
    >
      <div className="mb-4 flex rounded-lg bg-panel-3 p-0.5 text-[12.5px] font-medium">
        {(["export", "import"] as const).map((m) => (
          <button key={m} onClick={() => (setMode(m), setMsg(null))} className={`h-8 flex-1 rounded-md ${mode === m ? "bg-panel text-text shadow-[var(--sh-card)]" : "text-muted"}`}>
            {m === "export" ? t("Export") : t("Import")}
          </button>
        ))}
      </div>
      {mode === "import" && (
        <button
          onClick={() => file.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f) void read(f);
          }}
          className="mb-4 flex w-full flex-col items-center gap-1 rounded-lg border border-dashed border-line-strong px-4 py-5 text-[13px] text-muted hover:border-accent hover:text-text"
        >
          <Icon name="upload_file" size={22} />
          {pkg ? (
            <span>
              <b className="text-text">{pkg.name}</b> · {new Date(pkg.created).toLocaleDateString()}
            </span>
          ) : (
            t("Drop a .fspkg.json file here or click to choose")
          )}
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => e.target.files?.[0] && void read(e.target.files[0])} />
        </button>
      )}
      <div className="space-y-1.5">
        {partMeta().map(([k, icon, label, hint]) => (
          <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 ${parts.has(k) ? "border-line-strong" : "border-line opacity-60"}`}>
            <input type="checkbox" checked={parts.has(k)} onChange={() => toggle(k)} />
            <Icon name={icon} size={18} className="text-muted" />
            <span className="flex-1">
              <span className="block text-[13px] font-medium">{label}</span>
              <span className="block text-[12px] text-muted">{hint}</span>
            </span>
            <span className="font-mono text-[12px] tabular-nums text-faint">{have[k]}</span>
          </label>
        ))}
      </div>
      {msg && <p className="mt-3 rounded-md bg-panel-3 px-3 py-2 text-[12.5px] text-muted">{msg}</p>}
    </Modal>
  );
}
