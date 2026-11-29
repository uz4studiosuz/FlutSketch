"use client";

// Multi-selection (Shift + click): align / distribute free-canvas children, wrap, duplicate, delete.
import { bridge } from "@/lib/bridge";
import { t } from "@/lib/i18n";
import { findNode, parentOf, type ScreenModel } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import * as tree from "@/lib/tree";

import { Icon } from "../ui";

const ALIGN: [string, string, string][] = [
  ["left", "align_horizontal_left", "Align left"],
  ["hcenter", "align_horizontal_center", "Align centers horizontally"],
  ["right", "align_horizontal_right", "Align right"],
  ["top", "align_vertical_top", "Align top"],
  ["vcenter", "align_vertical_center", "Align centers vertically"],
  ["bottom", "align_vertical_bottom", "Align bottom"],
  ["hdist", "horizontal_distribute", "Distribute horizontally"],
  ["vdist", "vertical_distribute", "Distribute vertically"],
];

/** Wraps several siblings (same parent) into one new Row / Column, in their order. */
export function wrapMany(s: ScreenModel, ids: string[], type: "row" | "column"): string | null {
  const parent = parentOf(s, ids[0]);
  if (!parent || ids.some((id) => parentOf(s, id)?.id !== parent.id)) return null;
  const nodes = parent.children.filter((c) => ids.includes(c.id));
  const at = parent.children.indexOf(nodes[0]);
  const w = tree.createNode(s, type);
  w.children = nodes;
  parent.children = parent.children.filter((c) => !ids.includes(c.id));
  parent.children.splice(at, 0, w);
  return w.id;
}

export default function MultiBar() {
  const selectedId = useEditor((s) => s.selectedId);
  const multi = useEditor((s) => s.multi);
  const screen = useScreen();
  if (!selectedId || multi.length === 0) return null;
  const ids = [selectedId, ...multi];
  const parents = new Set(ids.map((id) => parentOf(screen, id)?.id));
  const sameParent = parents.size === 1;
  const onCanvas = sameParent && parentOf(screen, ids[0])?.type === "canvas";
  const st = useEditor.getState;
  const btn = "grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-panel-3 hover:text-text disabled:opacity-30";
  const act = (fn: (s: ScreenModel) => string | null | void) => {
    let res: string | null | void = null;
    st().mutate((_, s) => {
      res = fn(s);
    });
    st().select(typeof res === "string" ? res : null);
  };
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center">
      <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-line bg-panel/95 p-1 shadow-pop backdrop-blur">
        <span className="px-2 text-[12px] font-medium text-accent">{t("{n} selected", { n: ids.length })}</span>
        {onCanvas && (
          <>
            <span className="mx-1 h-5 w-px bg-line" />
            {ALIGN.map(([how, icon, label]) => (
              <button
                key={how}
                className={btn}
                title={t(label)}
                disabled={(how === "hdist" || how === "vdist") && ids.length < 3}
                onClick={() => bridge.send({ type: "align", how, ids })}
              >
                <Icon name={icon} size={18} />
              </button>
            ))}
          </>
        )}
        <span className="mx-1 h-5 w-px bg-line" />
        <button className={btn} title={t("Wrap with Column")} disabled={!sameParent || onCanvas} onClick={() => act((s) => wrapMany(s, ids, "column"))}>
          <Icon name="view_agenda" size={18} />
        </button>
        <button className={btn} title={t("Wrap with Row")} disabled={!sameParent || onCanvas} onClick={() => act((s) => wrapMany(s, ids, "row"))}>
          <Icon name="view_column" size={18} />
        </button>
        <button className={btn} title={t("Copy")} onClick={() => act((s) => void ids.forEach((id) => findNode(s, id) && tree.duplicateNode(s, id)))}>
          <Icon name="content_copy" size={18} />
        </button>
        <button className={`${btn} hover:!text-danger`} title={t("Delete")} onClick={() => act((s) => void ids.forEach((id) => findNode(s, id) && tree.deleteNode(s, id)))}>
          <Icon name="delete" size={18} />
        </button>
        <button className={btn} title={t("Clear selection")} onClick={() => st().select(null)}>
          <Icon name="close" size={18} />
        </button>
      </div>
    </div>
  );
}
