"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { specOf, symbolName } from "@/lib/catalog";
import { findNode, newId, parentOf } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import { openWidgetCode } from "@/lib/widgetCode";
import * as tree from "@/lib/tree";

import { Icon } from "../ui";

import { t } from "@/lib/i18n";
type Item =
  | { kind: "item"; icon: string; label: string; hint?: string; danger?: boolean; disabled?: boolean; run: () => void }
  | { kind: "sep" };

/** Widget ustida o'ng tugma: kanvasda ham, daraxtda ham bir xil menyu. */
export default function ContextMenu() {
  const menu = useEditor((s) => s.menu);
  const screen = useScreen();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);

  // Ekran chetidan chiqib ketmasligi uchun joylashuvni moslash
  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setPos({
      x: Math.min(menu.x, window.innerWidth - r.width - 8),
      y: Math.min(menu.y, window.innerHeight - r.height - 8),
    });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const close = () => useEditor.getState().closeMenu();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);

  if (!menu) return null;
  const node = findNode(screen, menu.nodeId);
  if (!node) return null;
  const st = useEditor.getState();
  const spec = specOf(node.type);
  const isRoot = node.id === screen.root.id;
  const parent = parentOf(screen, node.id);
  const horizontal = parent?.type === "row";
  const index = parent ? parent.children.findIndex((c) => c.id === node.id) : -1;

  const act = (fn: (s: typeof screen) => string | null | boolean) => () => {
    let res: string | null | boolean = null;
    st.mutate((_, s) => {
      res = fn(s);
    });
    if (typeof res === "string") st.select(res);
  };

  const items: Item[] = isRoot
    ? [{ kind: "item", icon: "bolt", label: t("On screen open (logic)"), run: () => st.openEvent("screen:init") }]
    : [
        ...spec.events.map(
          (e): Item => ({ kind: "item", icon: "bolt", label: t("{name} (logic)", { name: e.label }), run: () => st.openEvent(`${node.id}:${e.key}`) }),
        ),
        ...(spec.events.length ? [{ kind: "sep" } as Item] : []),
        { kind: "item", icon: "code", label: t("Edit code"), run: () => openWidgetCode(node.id) },
        { kind: "sep" } as Item,
        {
          kind: "item",
          icon: horizontal ? "arrow_back" : "arrow_upward",
          label: horizontal ? t("Move left") : t("Move up"),
          disabled: index <= 0,
          run: act((s) => tree.moveNode(s, node.id, -1)),
        },
        {
          kind: "item",
          icon: horizontal ? "arrow_forward" : "arrow_downward",
          label: horizontal ? t("Move right") : t("Move down"),
          disabled: !parent || index >= parent.children.length - 1,
          run: act((s) => tree.moveNode(s, node.id, 1)),
        },
        { kind: "item", icon: "content_copy", label: t("Copy"), hint: "Ctrl+D", run: act((s) => tree.duplicateNode(s, node.id)) },
        ...(isRoot
          ? []
          : [
              {
                kind: "item",
                icon: "widgets",
                label: t("Save as component"),
                run: () => {
                  st.mutate((p) => {
                    (p.components ??= []).push({ id: newId(), name: node.name, node: structuredClone(node) });
                  });
                  st.closeMenu();
                  st.log(t("\"{name}\" saved to components — add it to any screen from \"My components\" in the palette", { name: node.name }));
                },
              } as Item,
            ]),
        { kind: "sep" },
        { kind: "item", icon: "crop_square", label: t("Wrap with Container"), run: act((s) => tree.wrapNode(s, node.id, "container")) },
        ...(node.type === "gesture" || parent?.type === "gesture"
          ? []
          : [{ kind: "item", icon: "touch_app", label: t("Wrap with GestureDetector"), run: act((s) => tree.wrapNode(s, node.id, "gesture")) } as Item]),
        { kind: "item", icon: "view_column", label: t("Wrap with Row"), run: act((s) => tree.wrapNode(s, node.id, "row")) },
        { kind: "item", icon: "view_agenda", label: t("Wrap with Column"), run: act((s) => tree.wrapNode(s, node.id, "column")) },
        { kind: "sep" },
        ...(spec.props.some((p) => p.key === "visible")
          ? [
              {
                kind: "item",
                icon: node.props.visible === false ? "visibility" : "visibility_off",
                label: node.props.visible === false ? t("Show") : t("Hide"),
                run: () =>
                  st.mutate((_, s) => {
                    const n = findNode(s, node.id)!;
                    if (n.props.visible === false) delete n.props.visible;
                    else n.props.visible = false;
                  }),
              } as Item,
            ]
          : []),
        { kind: "item", icon: "north_west", label: t("Select parent"), disabled: !parent, run: () => st.select(parent?.id ?? null) },
        { kind: "sep" },
        { kind: "item", icon: "delete", label: t("Delete"), hint: "Del", danger: true, run: act((s) => tree.deleteNode(s, node.id)) },
      ];

  return (
    <div className="fixed inset-0 z-40" onMouseDown={() => st.closeMenu()} onContextMenu={(e) => e.preventDefault()}>
      <div
        ref={ref}
        onMouseDown={(e) => e.stopPropagation()}
        className="absolute w-60 overflow-hidden rounded-xl border border-line bg-panel p-1 shadow-pop"
        style={{ left: pos?.x ?? menu.x, top: pos?.y ?? menu.y, visibility: pos ? "visible" : "hidden" }}
      >
        <div className="flex items-center gap-2 px-2.5 pb-1.5 pt-1">
          <Icon name={symbolName(spec.icon)} size={16} className="text-accent" />
          <span className="truncate text-[12px] font-semibold">{isRoot ? t("Screen") : node.name}</span>
          <span className="ml-auto truncate text-[11px] text-faint">{spec.label.replace(/\s*\(.*\)$/, "")}</span>
        </div>
        <div className="mb-1 h-px bg-line" />
        {items.map((it, i) =>
          it.kind === "sep" ? (
            <div key={i} className="my-1 h-px bg-line" />
          ) : (
            <button
              key={i}
              disabled={it.disabled}
              onClick={() => {
                st.closeMenu();
                it.run();
              }}
              className={`flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] transition-colors disabled:pointer-events-none disabled:opacity-35 ${
                it.danger ? "text-danger hover:bg-red-50" : "text-text hover:bg-panel-3"
              }`}
            >
              <Icon name={it.icon} size={17} className={it.danger ? "" : "text-muted"} />
              <span className="flex-1">{it.label}</span>
              {it.hint && <span className="text-[11px] text-faint">{it.hint}</span>}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
