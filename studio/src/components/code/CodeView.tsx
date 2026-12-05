"use client";

import { useEffect, useMemo, useState } from "react";

import type { GeneratedFile } from "@/lib/bridge";
import { generateProject } from "@/lib/codegen";
import { dartPackage } from "@/lib/model";
import { downloadBlob } from "@/lib/storage";
import { getHighlighter } from "@/lib/highlight";
import { useEditor } from "@/lib/store";
import { buildProjectZip } from "@/lib/zip";

import { Button, Icon, IconButton } from "../ui";

import { t } from "@/lib/i18n";
const langOf = (path: string) => (path.endsWith(".dart") ? "dart" : path.endsWith(".md") ? "markdown" : "yaml");
const iconOf = (path: string) => (path.endsWith(".dart") ? "code" : path.endsWith(".md") ? "description" : "settings");

/** `compact` — telefon: fayl tanlovi tepada, kod to'liq kenglikda. */
export default function CodeView({ compact = false }: { compact?: boolean } = {}) {
  const project = useEditor((s) => s.project)!;
  const [result, setResult] = useState<{ files: GeneratedFile[]; warnings: string[]; overridden: string[] } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [editPath, setEditPath] = useState<string | null>(null);
  const mutate = useEditor((s) => s.mutate);
  const [selected, setSelected] = useState<string | null>(null);
  const [html, setHtml] = useState<string>("");
  const [copied, setCopied] = useState(false);

  // Dart generatori (preview iframe ichida) orqali kod olish
  useEffect(() => {
    let alive = true;
    generateProject(project).then((r) => alive && setResult(r));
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
      if (alive) setHtml(h.codeToHtml(file.content, { lang: langOf(file.path), themes: { light: "github-light-default", dark: "github-dark-default" }, defaultColor: "light" }));
    });
    return () => {
      alive = false;
    };
  }, [file]);

  const downloadZip = async () => {
    if (!result) return;
    downloadBlob(`${dartPackage(project)}.zip`, await buildProjectZip(project, result.files));
  };

  const groups = useMemo(() => {
    const g = new Map<string, GeneratedFile[]>();
    for (const f of result?.files ?? []) {
      const dir = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "";
      g.set(dir, [...(g.get(dir) ?? []), f]);
    }
    return [...g.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [result]);

  if (compact) {
    return (
      <div className="flex h-full min-w-0 flex-col bg-panel">
        <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2">
          <select
            className="field !h-10 min-w-0 flex-1 font-mono"
            value={file?.path ?? ""}
            onChange={(e) => setSelected(e.target.value)}
          >
            {result?.files.map((f) => (
              <option key={f.path} value={f.path}>
                {f.path}
              </option>
            ))}
          </select>
          <IconButton
            icon={copied ? "check" : "content_copy"}
            title={t("Copy")}
            size={40}
            className="border border-line-strong"
            onClick={() => {
              if (!file) return;
              navigator.clipboard.writeText(file.content);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          />
          <IconButton icon="folder_zip" title={t("Download ZIP")} size={40} className="border border-line-strong" onClick={downloadZip} />
        </div>
        {!result && <p className="p-4 text-[13px] text-muted">{t("Generating code…")}</p>}
        <div className="code-view min-h-0 flex-1 overflow-auto px-1 py-3 text-[12px]" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1">
      <aside className="flex w-72 shrink-0 flex-col border-r border-line bg-panel">
        <div className="flex h-11 items-center gap-2 border-b border-line px-4 text-[13px] font-semibold">
          <Icon name="folder_open" size={18} className="text-muted" /> {dartPackage(project)}
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 py-2">
          {!result && <p className="px-3 text-[13px] text-muted">{t("Generating code…")}</p>}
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
                  className={`flex h-8 w-full items-center gap-2 rounded-lg pr-3 text-left text-[13px] ${
                    file?.path === f.path ? "bg-accent-soft font-medium text-accent-ink" : "text-text hover:bg-panel-3"
                  }`}
                  style={{ paddingLeft: dir ? 30 : 10 }}
                >
                  <Icon name={iconOf(f.path)} size={16} className="text-muted" />
                  {f.path.split("/").pop()}
                  {result?.overridden.includes(f.path) && <span className="ml-auto h-2 w-2 rounded-full bg-amber-500" title={t("Edited by hand")} />}
                </button>
              ))}
            </div>
          ))}
        </div>
        {result && result.warnings.length > 0 && (
          <div className="m-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[12px] text-amber-800">
            <div className="mb-1 font-semibold">{t("Warnings (")}{result.warnings.length})</div>
            {result.warnings.slice(0, 6).map((w) => (
              <div key={w}>• {w}</div>
            ))}
          </div>
        )}
        <div className="border-t border-line p-3">
          <Button variant="primary" icon="folder_zip" className="w-full justify-center" onClick={downloadZip} disabled={!result}>
            {t("Flutter project (ZIP)")}
          </Button>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            {t("After unzipping:")} <code className="rounded bg-panel-3 px-1 text-text">flutter create .</code> → <code className="rounded bg-panel-3 px-1 text-text">flutter run</code>
          </p>
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col bg-panel">
        <div className="flex h-11 shrink-0 items-center gap-3 border-b border-line px-5 text-[12px] text-muted">
          <span className="font-mono text-[13px] text-text">{file?.path}</span>
          <span>{t("{n} lines", { n: file ? file.content.split("\n").length : 0 })}</span>
          {file && result?.overridden.includes(file.path) && (
            <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-600 dark:text-amber-300">
              <Icon name="edit" size={13} /> {t("Edited by hand")}
            </span>
          )}
          {file && (editing === null || editPath !== file.path) && (
            <button
              className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 font-medium hover:bg-panel-3 hover:text-text"
              onClick={() => {
                setEditing(file.content);
                setEditPath(file.path);
              }}
              title={t("Edit this file by hand (it will no longer follow the visual editor)")}
            >
              <Icon name="edit" size={16} /> {t("Edit")}
            </button>
          )}
          {file && editing === null && result?.overridden.includes(file.path) && (
            <button
              className="flex items-center gap-1 rounded-lg px-2 py-1 font-medium hover:bg-panel-3 hover:text-danger"
              onClick={() => mutate((p) => void delete p.codeOverrides?.[file.path])}
            >
              <Icon name="restart_alt" size={16} /> {t("Back to generated")}
            </button>
          )}
          {file && editing !== null && editPath === file.path && (
            <>
              <button className="ml-auto rounded-lg px-2 py-1 font-medium hover:bg-panel-3" onClick={() => setEditing(null)}>
                {t("Cancel")}
              </button>
              <button
                className="flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 font-medium text-accent-fg"
                onClick={() => {
                  const path = file.path;
                  const text = editing;
                  mutate((p) => void ((p.codeOverrides ??= {})[path] = text));
                  setEditing(null);
                }}
              >
                <Icon name="save" size={16} /> {t("Save")}
              </button>
            </>
          )}
          <button
            className="flex items-center gap-1 rounded-lg px-2 py-1 font-medium hover:bg-panel-3 hover:text-text"
            onClick={() => {
              if (!file) return;
              navigator.clipboard.writeText(file.content);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            <Icon name={copied ? "check" : "content_copy"} size={16} />
            {copied ? t("Copied") : t("Copy")}
          </button>
        </div>
        {editing !== null && editPath === file?.path ? (
          <>
            <p className="border-b border-line bg-amber-500/10 px-5 py-2 text-[12px] text-amber-700 dark:text-amber-300">
              {t("Hand-edited files are used in the ZIP, APK and AAB instead of the generated code. Visual changes to this screen won't reach this file until you go back to generated.")}
            </p>
            <textarea
              className="min-h-0 flex-1 resize-none bg-panel p-5 font-mono text-[12.5px] leading-relaxed text-text outline-none"
              spellCheck={false}
              value={editing}
              onChange={(e) => setEditing(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Tab") {
                  e.preventDefault();
                  const el = e.currentTarget;
                  const a = el.selectionStart;
                  setEditing(editing.slice(0, a) + "  " + editing.slice(el.selectionEnd));
                  requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2));
                }
              }}
            />
          </>
        ) : (
          <div className="code-view min-h-0 flex-1 overflow-auto px-2 py-4" dangerouslySetInnerHTML={{ __html: html }} />
        )}
      </main>
    </div>
  );
}
