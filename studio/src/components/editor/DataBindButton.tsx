"use client";

import { useState } from "react";

import { allVars, parentOf, type Project, type ScreenModel, type WidgetNode } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import { t } from "@/lib/i18n";

import { Icon } from "../ui";

/** Finds the enclosing (or self) data-bound list container for a widget node. */
export function findEnclosingList(screen: ScreenModel, node: WidgetNode | null, includeSelf = false): WidgetNode | null {
  if (!node) return null;
  let cur: WidgetNode | null = includeSelf ? node : parentOf(screen, node.id);
  while (cur) {
    if (cur.type === "listview" || ((cur.type === "grid" || cur.type === "hscroll" || cur.type === "carousel") && cur.props.source)) {
      return cur;
    }
    cur = parentOf(screen, cur.id);
  }
  return null;
}

/** Collects known field names & types from all CMS collections and API sources in the project. */
export function collectProjectFields(project: Project | null): { name: string; type: string; source: string }[] {
  if (!project) return [];
  const out: { name: string; type: string; source: string }[] = [];
  const seen = new Set<string>();
  for (const c of project.collections ?? []) {
    for (const f of c.fields) {
      if (seen.has(f.name)) continue;
      seen.add(f.name);
      out.push({ name: f.name, type: f.type, source: c.name });
    }
  }
  for (const d of project.dataSources ?? []) {
    for (const f of d.fields ?? []) {
      if (seen.has(f)) continue;
      seen.add(f);
      out.push({ name: f, type: /img|image|photo|avatar|thumb|icon|url/i.test(f) ? "image" : "text", source: d.name });
    }
  }
  return out;
}

/** 1-click `{ }` dynamic data binding picker (CMS fields, API fields, ListView item/index, selectedItem.field, variables). */
export function DataBindButton({
  node,
  listNodeOverride,
  value,
  onPick,
  replace = false,
  preferImage = false,
  compact = false,
}: {
  node: WidgetNode | null;
  listNodeOverride?: WidgetNode | null;
  value: string;
  onPick: (expr: string) => void;
  replace?: boolean;
  preferImage?: boolean;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const screen = useScreen();
  const project = useEditor((s) => s.project);

  const listNode = listNodeOverride !== undefined ? listNodeOverride : findEnclosingList(screen, node, false);
  const listSource = String(listNode?.props.source ?? "");
  const cms = (project?.collections ?? []).find((c) => c.name === listSource);
  const api = (project?.dataSources ?? []).find((d) => d.name === listSource);
  const vars = allVars(project, screen).filter((v) => v.type !== "list");
  const hasSelectedItem = (project?.globals ?? []).some((g) => g.name === "selectedItem");
  const isBound = /\{[^}]+\}/.test(value);

  const itemFields: { expr: string; label: string; icon: string }[] = [];
  if (listNode) {
    if (cms) {
      const sorted = [...cms.fields].sort((a, b) => (preferImage ? Number(b.type === "image") - Number(a.type === "image") : 0));
      for (const f of sorted) {
        itemFields.push({
          expr: `{item.${f.name}}`,
          label: `${f.name} (${f.type})`,
          icon: f.type === "image" ? "image" : f.type === "number" ? "tag" : f.type === "date" ? "event" : "title",
        });
      }
    } else if (api?.fields?.length) {
      for (const f of api.fields) {
        itemFields.push({ expr: `{item.${f}}`, label: f, icon: /img|image|photo|avatar|thumb|icon|url/i.test(f) ? "image" : "cloud_sync" });
      }
    }
    itemFields.push({ expr: "{item}", label: t("Current item"), icon: "list" });
    itemFields.push({ expr: "{index}", label: t("Row number"), icon: "format_list_numbered" });
  }

  // On detail screens (not inside a list), expose {selectedItem.<field>} whenever global `selectedItem` exists.
  const selectedItemFields: { expr: string; label: string; icon: string }[] = [];
  if (!listNode && hasSelectedItem) {
    const known = collectProjectFields(project);
    const sorted = [...known].sort((a, b) => (preferImage ? Number(b.type === "image") - Number(a.type === "image") : 0));
    for (const f of sorted) {
      selectedItemFields.push({
        expr: `{selectedItem.${f.name}}`,
        label: f.name,
        icon: f.type === "image" ? "image" : f.type === "number" ? "tag" : f.type === "date" ? "event" : "title",
      });
    }
    if (selectedItemFields.length === 0) {
      selectedItemFields.push({ expr: "{selectedItem}", label: t("Selected item"), icon: "article" });
    }
  }

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={t("Bind from CMS, API or variable ({ })")}
        className={`grid place-items-center rounded-lg border transition ${compact ? "h-8 w-8" : "h-9 w-9"} ${
          isBound || open
            ? "border-accent bg-accent-soft text-accent"
            : "border-line-strong bg-panel text-muted hover:border-accent hover:text-accent"
        }`}
      >
        <Icon name="data_object" size={compact ? 16 : 18} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 z-40 max-h-[340px] w-64 overflow-auto rounded-xl border border-line bg-panel p-2 shadow-pop">
            {itemFields.length > 0 && (
              <div className="mb-2">
                <div className="px-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-accent">
                  {cms ? `CMS · ${cms.name}` : api ? `API · ${api.name}` : t("List item")}
                </div>
                <div className="space-y-0.5">
                  {itemFields.map((it) => (
                    <button
                      key={it.expr}
                      type="button"
                      onClick={() => {
                        onPick(it.expr);
                        setOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] transition hover:bg-panel-3"
                    >
                      <Icon name={it.icon} size={15} className="shrink-0 text-accent" />
                      <span className="min-w-0 flex-1 truncate font-medium">{it.label}</span>
                      <code className="shrink-0 text-[10.5px] text-faint">{it.expr}</code>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedItemFields.length > 0 && (
              <div className="mb-2">
                <div className="px-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-accent">
                  {t("Selected item")}
                </div>
                <div className="space-y-0.5">
                  {selectedItemFields.map((it) => (
                    <button
                      key={it.expr}
                      type="button"
                      onClick={() => {
                        onPick(it.expr);
                        setOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] transition hover:bg-panel-3"
                    >
                      <Icon name={it.icon} size={15} className="shrink-0 text-accent" />
                      <span className="min-w-0 flex-1 truncate font-medium">{it.label}</span>
                      <code className="shrink-0 text-[10.5px] text-faint">{it.expr}</code>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {vars.length > 0 && (
              <div className="mb-2">
                <div className="px-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-faint">{t("Variables")}</div>
                <div className="space-y-0.5">
                  {vars.map((v) => (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => {
                        onPick(`{${v.name}}`);
                        setOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] transition hover:bg-panel-3"
                    >
                      <Icon name="data_object" size={15} className="shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate font-medium">{v.name}</span>
                      <code className="shrink-0 text-[10.5px] text-faint">{`{${v.name}}`}</code>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!listNode && selectedItemFields.length === 0 && (project?.collections?.length || project?.dataSources?.length) ? (
              <div className="rounded-lg bg-panel-2 p-2 text-[11.5px] leading-snug text-muted">
                {t("Tip: drop this widget inside a ListView connected to your CMS or API to pick {item.field} here.")}
              </div>
            ) : null}

            {itemFields.length === 0 && selectedItemFields.length === 0 && vars.length === 0 && (
              <p className="px-2 py-2 text-[12px] leading-snug text-muted">
                {t("No CMS fields or variables yet. Create a CMS table or connect a ListView first.")}
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                useEditor.getState().setTab("data");
              }}
              className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-panel-2 py-1.5 text-[12px] font-medium text-accent transition hover:bg-panel-3"
            >
              <Icon name="table_chart" size={15} /> {t("Open CMS & API data")}
            </button>
            {!replace && isBound && (
              <button
                type="button"
                onClick={() => {
                  onPick("");
                  setOpen(false);
                }}
                className="mt-1 flex w-full items-center justify-center gap-1 rounded-lg py-1 text-[11.5px] text-muted hover:text-danger"
              >
                {t("Clear binding")}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
