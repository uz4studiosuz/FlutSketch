"use client";

import JSZip from "jszip";
import { useEffect, useMemo, useState } from "react";
import type { HighlighterGeneric } from "shiki";

import { bridge, type GeneratedFile } from "@/lib/bridge";
import { dartPackage } from "@/lib/model";
import { downloadBlob } from "@/lib/storage";
import { useEditor } from "@/lib/store";

import { Button, Icon } from "../ui";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let highlighter: Promise<HighlighterGeneric<any, any>> | null = null;
function getHighlighter() {
  highlighter ??= import("shiki").then((m) =>
    m.createHighlighter({ themes: ["github-dark-default"], langs: ["dart", "yaml", "markdown"] }),
  );
  return highlighter;
}

const langOf = (path: string) => (path.endsWith(".dart") ? "dart" : path.endsWith(".md") ? "markdown" : "yaml");
const iconOf = (path: string) => (path.endsWith(".dart") ? "code" : path.endsWith(".md") ? "description" : "settings");

export default function CodeView() {
  const project = useEditor((s) => s.project)!;
  const [result, setResult] = useState<{ files: GeneratedFile[]; warnings: string[] } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [html, setHtml] = useState<string>("");
  const [copied, setCopied] = useState(false);

  // Dart generatori (preview iframe ichida) orqali kod olish
  useEffect(() => {
    let alive = true;
    bridge.generate().then((r) => alive && setResult(r));
    return () => {
      alive = false;
    };
  }, [project]);

  const file = useMemo(() => {
    if (!result) return null;
    return (
      result.files.find((f) => f.path === selected) ??
      result.files.find((f) => f.path.startsWith("lib/screens/")) ??
      result.files[0]
    );
  }, [result, selected]);

  useEffect(() => {
    if (!file) return;
    let alive = true;
    getHighlighter().then((h) => {
      if (alive) setHtml(h.codeToHtml(file.content, { lang: langOf(file.path), theme: "github-dark-default" }));
    });
    return () => {
      alive = false;
    };
  }, [file]);

  const downloadZip = async () => {
    if (!result) return;
    const zip = new JSZip();
    const root = dartPackage(project);
    for (const f of result.files) zip.file(`${root}/${f.path}`, f.content);
    zip.file(`${root}/${root}.flutsketch.json`, JSON.stringify({ ...project, blockly: undefined }, null, 2));
    downloadBlob(`${root}.zip`, await zip.generateAsync({ type: "blob" }));
  };

  const groups = useMemo(() => {
    const g = new Map<string, GeneratedFile[]>();
    for (const f of result?.files ?? []) {
      const dir = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "";
      g.set(dir, [...(g.get(dir) ?? []), f]);
    }
    return [...g.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [result]);

  return (
    <div className="flex min-w-0 flex-1">
      <aside className="flex w-72 shrink-0 flex-col border-r border-line bg-panel">
        <div className="flex h-9 items-center gap-2 border-b border-line px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
          <Icon name="folder_open" size={16} /> {dartPackage(project)}
        </div>
        <div className="min-h-0 flex-1 overflow-auto py-2">
          {!result && <p className="px-3 text-[13px] text-muted">Kod generatsiya qilinmoqda…</p>}
          {groups.map(([dir, files]) => (
            <div key={dir} className="mb-1">
              {dir && (
                <div className="flex items-center gap-1.5 px-3 py-1 text-[12px] text-muted">
                  <Icon name="folder" size={16} /> {dir}
                </div>
              )}
              {files.map((f) => (
                <button
                  key={f.path}
                  onClick={() => setSelected(f.path)}
                  className={`flex w-full items-center gap-2 py-1 pr-3 text-left text-[13px] ${
                    file?.path === f.path ? "bg-accent/20 text-text" : "text-text/85 hover:bg-panel-3"
                  }`}
                  style={{ paddingLeft: dir ? 30 : 12 }}
                >
                  <Icon name={iconOf(f.path)} size={16} className="text-muted" />
                  {f.path.split("/").pop()}
                </button>
              ))}
            </div>
          ))}
        </div>
        {result && result.warnings.length > 0 && (
          <div className="m-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[12px] text-amber-200">
            <div className="mb-1 font-semibold">Ogohlantirishlar ({result.warnings.length})</div>
            {result.warnings.slice(0, 6).map((w) => (
              <div key={w}>• {w}</div>
            ))}
          </div>
        )}
        <div className="border-t border-line p-3">
          <Button variant="primary" icon="folder_zip" className="w-full justify-center" onClick={downloadZip} disabled={!result}>
            Flutter loyiha (ZIP)
          </Button>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Ochgach: <code className="text-text/80">flutter create .</code> → <code className="text-text/80">flutter run</code>
          </p>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col bg-[#0d1117]">
        <div className="flex h-9 shrink-0 items-center gap-3 border-b border-line px-4 text-[12px] text-muted">
          <span className="font-mono text-text/80">{file?.path}</span>
          <span>{file ? file.content.split("\n").length : 0} qator</span>
          <button
            className="ml-auto flex items-center gap-1 hover:text-text"
            onClick={() => {
              if (!file) return;
              navigator.clipboard.writeText(file.content);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            <Icon name={copied ? "check" : "content_copy"} size={16} />
            {copied ? "Nusxalandi" : "Nusxa olish"}
          </button>
        </div>
        <div className="code-view min-h-0 flex-1 overflow-auto p-4" dangerouslySetInnerHTML={{ __html: html }} />
      </main>
    </div>
  );
}
