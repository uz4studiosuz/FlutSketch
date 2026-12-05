"use client";

import { useState } from "react";

import { specOf, symbolName, type PropSpec } from "@/lib/catalog";
import { CANVAS_COLORS, setCanvasPref, useCanvasPref } from "@/lib/canvasBg";
import { allVars, findNode, modeOf, parentOf, validateIdentifier, walk, type WidgetNode, isOverridden, overrideCount, propsAt, setPropAt, type Breakpoint } from "@/lib/model";
import { imageToDataUrl } from "@/lib/image";
import { useEditor, useScreen } from "@/lib/store";
import * as tree from "@/lib/tree";
import { openWidgetCode } from "@/lib/widgetCode";

import { IconField } from "../IconPicker";
import { Icon, IconButton, SectionTitle, Tabs, TextInput, Toggle } from "../ui";
import ColorField from "./ColorField";
import { DataBindButton } from "./DataBindButton";
import QuickActionEditor, { autoOpenQuickPicker } from "./QuickActionEditor";
import { SimpleProps, SimpleScreenProps } from "./SimpleMode";
import WidgetStudio from "./WidgetStudio";
import { FrameSizeFields } from "./Board";
import ImageLibrary from "./ImageLibrary";
import { ComponentParams, ComponentVariants, InstanceProps, convertToComponent, detachComponent } from "./Components";
import StyleEditor, { ALIGNMENTS, AlignGrid, NumField } from "./StyleEditor";

import { t } from "@/lib/i18n";

const shortLabel = (label: string) => label.replace(/\s*\(.*\)$/, "");
/** Widgets where wrapping in GestureDetector for tap/double-tap/long-press makes logical sense. */
const GESTURE_WRAP_TYPES = new Set([
  "container",
  "column",
  "row",
  "stack",
  "wrap",
  "center",
  "align",
  "icon",
  "image",
  "avatar",
  "badge",
  "ring",
  "qr",
  "lottie",
]);
export default function PropsPanel() {
  const screen = useScreen();
  const selectedId = useEditor((s) => s.selectedId);
  const simple = useEditor((s) => modeOf(s.project) === "simple");
  const [full, setFull] = useState(false);
  const node = findNode(screen, selectedId);
  if (selectedId?.startsWith("__")) return <ScreenPartProps part={selectedId} />;
  const isNode = node && node.id !== screen.root.id;
  if (simple && !full) {
    return isNode ? <SimpleProps key={node.id} node={node} onFull={() => setFull(true)} /> : <SimpleScreenProps onFull={() => setFull(true)} />;
  }
  const panel = isNode ? <NodeProps key={node.id} node={node} /> : <ScreenProps />;
  if (!simple) return panel;
  return (
    <div className="flex h-full flex-col">
      <button
        onClick={() => setFull(false)}
        className="flex shrink-0 items-center gap-1.5 border-b border-line bg-accent-soft px-4 py-2 text-[12.5px] font-medium text-accent-ink hover:brightness-95"
      >
        <Icon name="arrow_back" size={16} /> {t("Back to simple settings")}
      </button>
      <div className="min-h-0 flex-1">{panel}</div>
    </div>
  );
}

/** Tabs / PageView / Stepper: pick active page/step on canvas, add, rename, or remove items right here. */
function PagesEditor({ node }: { node: WidgetNode }) {
  const mutate = useEditor((s) => s.mutate);
  const tabs = node.type === "tabs";
  const stepper = node.type === "stepper";
  const hasLabels = tabs || stepper;
  const key = tabs ? "designTab" : stepper ? "designStep" : "designPage";
  const childSuffix = stepper ? "Step" : "Page";
  const labels = hasLabels
    ? String(node.props.options ?? "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
    : Array.from({ length: Math.max(1, node.children.length) }, (_, i) => `${t("Page")} ${i + 1}`);
  const shown = Math.min(Math.max(0, Number(node.props[key] ?? 0)), Math.max(0, labels.length - 1));

  /** Every tab/page/step gets its own Column, so each one can be filled on the canvas. */
  const show = (i: number) =>
    mutate((_, s) => {
      const n = findNode(s, node.id);
      if (!n) return;
      while (n.children.length <= i) {
        const page = tree.createNode(s, "column");
        page.name = tree.uniqueName(s, `${n.name}${childSuffix}`);
        n.children.push(page);
      }
      n.props[key] = i;
    }, `${node.id}.${key}`);

  const rename = (i: number, value: string) =>
    mutate((_, s) => {
      const n = findNode(s, node.id);
      if (!n || !hasLabels) return;
      const next = [...labels];
      next[i] = value.replace(/,/g, "");
      n.props.options = next.filter(Boolean).join(", ");
    }, `${node.id}.rename.${i}`);

  const addPage = () =>
    mutate((_, s) => {
      const n = findNode(s, node.id);
      if (!n) return;
      while (n.children.length < labels.length) {
        const filler = tree.createNode(s, "column");
        filler.name = tree.uniqueName(s, `${n.name}${childSuffix}`);
        n.children.push(filler);
      }
      const page = tree.createNode(s, "column");
      page.name = tree.uniqueName(s, `${n.name}${childSuffix}`);
      n.children.push(page);
      if (hasLabels) n.props.options = [...labels, `${stepper ? t("Step") : "Tab"} ${labels.length + 1}`].join(", ");
      n.props[key] = n.children.length - 1;
    });

  const removePage = (i: number) => {
    if (labels.length <= 1) return;
    mutate((_, s) => {
      const n = findNode(s, node.id);
      if (!n) return;
      if (i < n.children.length) n.children.splice(i, 1);
      if (hasLabels) {
        const next = labels.filter((_, idx) => idx !== i);
        n.props.options = next.join(", ");
      }
      n.props[key] = Math.max(0, Math.min(shown, labels.length - 2));
    });
  };

  return (
    <div className="mx-4 mt-3 rounded-xl border border-line bg-panel-2/60 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12px] font-semibold">{tabs ? t("Tabs") : stepper ? t("Steps") : t("Pages")}</span>
        <button type="button" className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-medium text-accent hover:bg-accent-soft" onClick={addPage}>
          <Icon name="add" size={15} /> {tabs ? t("Add tab") : stepper ? t("Add step") : t("Add page")}
        </button>
      </div>
      <div className="space-y-1.5">
        {labels.map((l, i) => (
          <div
            key={i}
            className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 transition ${
              shown === i ? "border-accent/50 bg-accent-soft/70" : "border-line bg-panel hover:border-line-strong"
            }`}
          >
            <button
              type="button"
              onClick={() => show(i)}
              title={t("Pick a tab to show and fill it on the canvas. Tapping the tab bar there selects it — it does not switch.")}
              className={`grid h-6 w-6 shrink-0 place-items-center rounded ${shown === i ? "bg-accent text-accent-fg" : "text-muted hover:text-text"}`}
            >
              {stepper ? (
                <span className="text-[11px] font-bold">{i + 1}</span>
              ) : (
                <Icon name={shown === i ? "visibility" : "tab"} size={14} />
              )}
            </button>
            {hasLabels ? (
              <input
                className="min-w-0 flex-1 bg-transparent text-[12.5px] font-medium outline-none"
                value={l}
                onFocus={() => show(i)}
                onChange={(e) => rename(i, e.target.value)}
              />
            ) : (
              <button type="button" onClick={() => show(i)} className="min-w-0 flex-1 truncate text-left text-[12.5px] font-medium">
                {l}
              </button>
            )}
            <span className="shrink-0 font-mono text-[10.5px] text-faint">
              {node.children[i]?.children.length ?? 0}
            </span>
            {labels.length > 1 && (
              <button
                type="button"
                onClick={() => removePage(i)}
                title={t("Delete")}
                className="grid h-6 w-6 shrink-0 place-items-center rounded text-faint hover:text-danger"
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-muted">
        {stepper
          ? t("Pick a step to show and drop widgets inside it on the canvas.")
          : t("Pick a tab to show and fill it on the canvas. Tapping the tab bar there selects it — it does not switch.")}
      </p>
    </div>
  );
}

/** Right-panel option manager for Dropdown, Radio, ChoiceChips, Segmented (no canvas dropdown clicking needed). */
function OptionsEditor({ node }: { node: WidgetNode }) {
  const mutate = useEditor((s) => s.mutate);
  const options = String(node.props.options ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const selected = String(node.props.value ?? "");

  const setList = (next: string[], nextVal?: string) =>
    mutate((_, s) => {
      const n = findNode(s, node.id);
      if (!n) return;
      n.props.options = next.map((x) => x.replace(/,/g, "").trim()).filter(Boolean).join(", ");
      if (nextVal !== undefined) n.props.value = nextVal;
    }, `${node.id}.options`);

  return (
    <div className="mx-4 mt-3 rounded-xl border border-line bg-panel-2/60 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12px] font-semibold">{t("Options")}</span>
        <button
          type="button"
          className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-medium text-accent hover:bg-accent-soft"
          onClick={() => setList([...options, `Option ${options.length + 1}`])}
        >
          <Icon name="add" size={15} /> {t("Add")}
        </button>
      </div>
      <div className="space-y-1.5">
        {options.map((opt, i) => {
          const isDef = selected === opt;
          return (
            <div key={i} className="flex items-center gap-1.5 rounded-lg border border-line bg-panel px-2 py-1">
              <button
                type="button"
                onClick={() => setList(options, isDef ? "" : opt)}
                title={isDef ? t("Default") : t("Set as default")}
                className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border transition ${
                  isDef ? "border-accent bg-accent text-accent-fg" : "border-line-strong text-transparent hover:border-accent"
                }`}
              >
                <Icon name="check" size={12} />
              </button>
              <input
                className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none"
                value={opt}
                onChange={(e) => {
                  const v = e.target.value;
                  const next = [...options];
                  next[i] = v;
                  setList(next, isDef ? v.replace(/,/g, "").trim() : undefined);
                }}
              />
              {options.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = options.filter((_, idx) => idx !== i);
                    setList(next, isDef ? "" : undefined);
                  }}
                  title={t("Delete")}
                  className="grid h-6 w-6 shrink-0 place-items-center rounded text-faint hover:text-danger"
                >
                  <Icon name="close" size={14} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** AppBar, FAB, bottom navigation and drawer: picked on the canvas, set here (not by tapping them). */
function ScreenPartProps({ part }: { part: string }) {
  const screen = useScreen();
  const mutate = useEditor((s) => s.mutate);
  const openEvent = useEditor((s) => s.openEvent);
  const mode = useEditor((s) => modeOf(s.project));
  const designer = mode === "designer";
  const simple = mode === "simple";
  const [icon, title] =
    part === "__appbar" ? ["web_asset", "AppBar"] : part === "__fab" ? ["add_circle", "FloatingActionButton"] : part === "__nav" ? ["call_to_action", "BottomNavigationBar"] : ["menu", "Drawer"];
  const removePart = () => {
    mutate((p, s) => {
      if (part === "__appbar") s.showAppBar = false;
      else if (part === "__fab") {
        s.fabIcon = "";
        s.fabLabel = "";
      } else if (part === "__nav") p.navItems = [];
      else if (part === "__drawer") p.drawerItems = [];
    });
    useEditor.getState().select(null);
  };
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center pr-3">
        <div className="min-w-0 flex-1">
          <Header icon={icon} title={title} subtitle={t("Screen · {name}", { name: simple ? screen.title || screen.name : screen.name })} />
        </div>
        <button
          type="button"
          onClick={removePart}
          title={t("Remove")}
          className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-line px-2.5 text-[12px] font-medium text-danger transition hover:border-danger/40 hover:bg-red-500/10"
        >
          <Icon name="delete" size={15} />
          <span>{t("Remove")}</span>
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto border-t border-line">
        {part === "__appbar" && (
          <Group title="AppBar">
            <ToggleRow label={t("Show")} value={screen.showAppBar} onChange={(v) => mutate((_, s) => void (s.showAppBar = v))} />
            <Field label={simple ? t("Title") : "title"}>
              <TextInput value={screen.title} onChange={(v) => mutate((_, s) => void (s.title = v), "screen.title")} />
            </Field>
            <ToggleRow
              label={t("Over the content (transparent)")}
              value={!!screen.edgeToEdge}
              onChange={(v) => mutate((_, s) => void (s.edgeToEdge = v))}
            />
          </Group>
        )}
        {part === "__fab" && (
          <>
            {!designer && <QuickActionEditor eventKey="screen:fab" />}
            <Group title="FloatingActionButton">
              <Field label={simple ? t("Icon") : "icon"}>
                <IconField allowNone value={screen.fabIcon ?? ""} onChange={(v) => mutate((_, s) => void (s.fabIcon = v))} />
              </Field>
              <Field label={t("Label (optional)")}>
                <TextInput value={screen.fabLabel ?? ""} onChange={(v) => mutate((_, s) => void (s.fabLabel = v), "screen.fabLabel")} />
              </Field>
              {!designer && !simple && (
                <EventButton label={t("On FAB tap")} count={screen.events["screen:fab"]?.length ?? 0} onClick={() => openEvent("screen:fab")} />
              )}
            </Group>
          </>
        )}
        {part === "__nav" && <NavListEditor kind="nav" />}
        {part === "__drawer" && <NavListEditor kind="drawer" />}
      </div>
    </div>
  );
}

function Header({ icon, title, subtitle, isComponent = false }: { icon: string; title: string; subtitle: string; isComponent?: boolean }) {
  return (
    <div className="flex items-center gap-3 px-4 pb-3 pt-4">
      <span
        className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${
          isComponent ? "bg-purple-500/15 text-purple-500" : "bg-accent-soft text-accent"
        }`}
      >
        {isComponent ? <span className="text-[18px] font-bold">◆</span> : <Icon name={icon} size={22} />}
      </span>
      <div className="min-w-0">
        <div className={`truncate text-[14px] font-semibold tracking-tight ${isComponent ? "text-purple-600 dark:text-purple-300" : ""}`}>
          {title}
        </div>
        <div className="truncate text-[12px] text-muted">{subtitle}</div>
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block" title={hint && hint !== label ? hint : undefined}>
      <span className="field-label">
        {label}
        {hint && hint !== label && <span className="ml-1 font-normal normal-case tracking-normal text-faint">· {hint}</span>}
      </span>
      {children}
    </label>
  );
}

function ToggleRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex-1 text-[13px] font-medium">
        {label}
        {hint && <span className="block text-[12px] font-normal text-muted">{hint}</span>}
      </span>
      <Toggle value={value} onChange={onChange} />
    </div>
  );
}

function Group({ title, defaultOpen = true, children }: { title: string; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-b border-line px-4 py-3.5 last:border-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between text-left"
      >
        <SectionTitle>{title}</SectionTitle>
        <Icon name={open ? "expand_less" : "expand_more"} size={16} className="text-faint" />
      </button>
      {open && <div className="mt-3 space-y-3.5">{children}</div>}
    </section>
  );
}

function EventButton({ label, count, onClick }: { label: string; count: number; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-xl border border-line bg-panel px-3 py-2.5 text-left text-[13px] font-medium shadow-card transition hover:border-accent/40 hover:bg-panel-2"
    >
      <span className={`grid h-7 w-7 place-items-center rounded-lg ${count ? "bg-amber-50 text-amber-500" : "bg-panel-3 text-muted"}`}>
        <Icon name="bolt" size={17} fill={count > 0} />
      </span>
      <span className="flex-1">{label}</span>
      {count > 0 && <span className="rounded-md bg-panel-3 px-1.5 text-[11px] text-muted">{count} blok</span>}
      <Icon name="chevron_right" size={18} className="text-faint" />
    </button>
  );
}

function ScreenProps() {
  const screen = useScreen();
  const mutate = useEditor((s) => s.mutate);
  const openEvent = useEditor((s) => s.openEvent);
  const mode = useEditor((s) => modeOf(s.project));
  const designer = mode === "designer";
  const simple = mode === "simple";
  const rootSpec = specOf("column");
  const isCompScreen = screen.kind === "component";
  return (
    <div className="flex h-full flex-col">
      <Header
        icon="smartphone"
        isComponent={isCompScreen}
        title={isCompScreen ? `◆ ${screen.name}` : screen.title || screen.name}
        subtitle={isCompScreen ? t("Custom widget") : t("Screen · {name}", { name: simple ? t("Page") : screen.name })}
      />
      {isCompScreen && (
        <div className="border-b border-line px-4 pb-4">
          <SectionTitle>◆ {t("Parameters")}</SectionTitle>
          <div className="mt-2.5">
            <ComponentParams />
          </div>
          <div className="mt-4">
            <SectionTitle>{t("Variants")}</SectionTitle>
            <div className="mt-2.5">
              <ComponentVariants />
            </div>
          </div>
        </div>
      )}
      {(designer || isCompScreen) && (
        <div className="border-b border-line px-4 pb-4 pt-3">
          <SectionTitle>{t("Frame size")}</SectionTitle>
          <div className="mt-2">
            <FrameSizeFields />
          </div>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto border-t border-line">
        {!isCompScreen && (
          <Group title={t("Screen")}>
            <Field label={t("Title")}>
              <TextInput value={screen.title} onChange={(v) => mutate((_, s) => void (s.title = v), "screen.title")} />
            </Field>
            <ToggleRow label="AppBar" value={screen.showAppBar} onChange={(v) => mutate((_, s) => void (s.showAppBar = v))} />
            <ToggleRow
              label={t("Scrollable")}
              hint={t("When off, Expanded works inside the column")}
              value={screen.scrollable}
              onChange={(v) => mutate((_, s) => void (s.scrollable = v))}
            />
            <ColorField label={t("Background color")} value={screen.bgColor} onChange={(v) => mutate((_, s) => void (s.bgColor = v))} />
          </Group>
        )}
        <Group title={t("Layout")}>
          {rootSpec.props
            .filter((p) => p.key !== "visible")
            .map((p) => (
              <PropEditor key={p.key} node={screen.root} spec={p} />
            ))}
        </Group>
        {!isCompScreen && <BackgroundEditor />}
        <CanvasBgGroup />
        {!designer && !simple && !isCompScreen && (
          <Group title={t("Events")} defaultOpen={false}>
            <EventButton label={t("On screen open")} count={screen.events["screen:init"]?.length ?? 0} onClick={() => openEvent("screen:init")} />
            {screen.fabIcon && (
              <EventButton label={t("On FAB tap")} count={screen.events["screen:fab"]?.length ?? 0} onClick={() => openEvent("screen:fab")} />
            )}
          </Group>
        )}
      </div>
    </div>
  );
}

/** Studio workspace canvas background color & dot grid (moved from left sidebar). */
function CanvasBgGroup() {
  const cv = useCanvasPref();
  return (
    <Group title={t("Canvas")} defaultOpen={false}>
      <div className="flex flex-wrap items-center gap-1.5">
        {CANVAS_COLORS.map((c) => (
          <button
            key={c || "default"}
            type="button"
            title={c || t("Theme default")}
            onClick={() => setCanvasPref({ color: c })}
            className={`grid h-7 w-7 place-items-center rounded-full border border-line-strong ${cv.color === c ? "ring-2 ring-accent ring-offset-1 ring-offset-panel" : ""}`}
            style={{ background: c || "linear-gradient(135deg, var(--bg) 50%, var(--panel-3) 50%)" }}
          >
            {!c && <Icon name="auto_awesome" size={13} className="text-muted" />}
          </button>
        ))}
        <label className="relative grid h-7 w-7 cursor-pointer place-items-center overflow-hidden rounded-full border border-line-strong" title={t("Custom color")}>
          <Icon name="colorize" size={14} className="text-muted" />
          <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={cv.color || "#ffffff"} onChange={(e) => setCanvasPref({ color: e.target.value })} />
        </label>
      </div>
      <ToggleRow label={t("Dot grid")} value={cv.dots} onChange={(v) => setCanvasPref({ dots: v })} />
    </Group>
  );
}

/** Ekran foni (rasm) va status bar ko'rinishi. */
function BackgroundEditor() {
  const screen = useScreen();
  const mutate = useEditor((s) => s.mutate);
  const img = screen.bgImage ?? "";
  const isData = img.startsWith("data:");
  return (
    <Group title={t("Background image & status bar")} defaultOpen={false}>
      <Field label={t("Background image (URL)")}>
        <div className="flex gap-1.5">
          <TextInput
            value={isData ? t("(uploaded image)") : img}
            onChange={(v) => mutate((_, s) => void (s.bgImage = v.trim()), "screen.bgImage")}
          />
          <label className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-line text-muted hover:text-text" title={t("Upload image")}>
            <Icon name="upload" size={18} />
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                const url = await imageToDataUrl(f);
                mutate((_, s) => void (s.bgImage = url));
              }}
            />
          </label>
          {img && <IconButton icon="close" title={t("Remove")} onClick={() => mutate((_, s) => void (s.bgImage = ""))} size={36} />}
        </div>
      </Field>
      {img && (
        <Field label={t("Dim: {n}%", { n: screen.bgDim ?? 0 })}>
          <input
            type="range"
            min={0}
            max={90}
            step={5}
            value={screen.bgDim ?? 0}
            className="w-full accent-[var(--accent)]"
            onChange={(e) => mutate((_, s) => void (s.bgDim = Number(e.target.value)), "screen.bgDim")}
          />
        </Field>
      )}
      {screen.showAppBar && (
        <ToggleRow
          label={t("Transparent AppBar")}
          hint={t("The background starts under the status bar and AppBar")}
          value={screen.edgeToEdge ?? false}
          onChange={(v) => mutate((_, s) => void (s.edgeToEdge = v))}
        />
      )}
      <Field label={t("Status bar icons")}>
        <select
          className="field"
          value={screen.statusBar ?? "auto"}
          onChange={(e) => mutate((_, s) => void (s.statusBar = e.target.value as "auto" | "light" | "dark"))}
        >
          <option value="auto">{t("Auto (based on background)")}</option>
          <option value="light">{t("Light (for dark backgrounds)")}</option>
          <option value="dark">{t("Dark (for light backgrounds)")}</option>
        </select>
      </Field>
    </Group>
  );
}

/** Pastki navigatsiya yoki yon menyu (loyiha darajasida): element nomi, ikonka va ekran. */
function NavListEditor({ kind }: { kind: "nav" | "drawer" }) {
  const project = useEditor((s) => s.project)!;
  const mutate = useEditor((s) => s.mutate);
  const key = kind === "nav" ? "navItems" : "drawerItems";
  const items = project[key] ?? [];
  const update = (fn: (list: NonNullable<typeof project.navItems>) => void) =>
    mutate((p) => {
      p[key] ??= [];
      fn(p[key]!);
    }, `project.${kind}`);
  return (
    <Group title={kind === "nav" ? t("Bottom navigation") : t("Side menu (Drawer)")}>
      <p className="text-[12px] leading-relaxed text-muted">
        {kind === "nav"
          ? t("With at least 2 items it appears at the bottom of the listed screens. Tapping an item opens its screen.")
          : t("Listed screens get a ☰ button on the left of the AppBar that opens the side menu.")}
      </p>
      {kind === "drawer" && items.length > 0 && (
        <Field label={t("Menu title")}>
          <TextInput
            value={project.drawerTitle ?? ""}
            onChange={(v) => mutate((p) => void (p.drawerTitle = v), "project.drawerTitle")}
          />
        </Field>
      )}
      {items.map((it, i) => (
        <div key={i} className="space-y-2 rounded-xl border border-line p-2.5">
          <div className="flex gap-1.5">
            <input
              className="field"
              value={it.label}
              placeholder={t("Name")}
              onChange={(e) => update((l) => void (l[i].label = e.target.value))}
            />
            <IconButton icon="delete" title={t("Delete")} onClick={() => update((l) => void l.splice(i, 1))} size={36} />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <IconField value={it.icon} onChange={(v) => update((l) => void (l[i].icon = v))} />
            <select className="field" value={it.screen} onChange={(e) => update((l) => void (l[i].screen = e.target.value))}>
              {project.screens.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      ))}
      <button
        onClick={() => {
          const used = new Set(items.map((x) => x.screen));
          const s = project.screens.find((x) => !used.has(x.id)) ?? project.screens[0];
          update((l) => void l.push({ label: s.title || s.name, icon: l.length ? "person" : "home", screen: s.id }));
        }}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong py-2 text-[13px] font-medium text-muted hover:text-text"
      >
        <Icon name="add" size={17} /> {t("Add item")}
      </button>
    </Group>
  );
}

function NodeProps({ node }: { node: WidgetNode }) {
  const screen = useScreen();
  const { mutate, select, openEvent } = useEditor.getState();
  const spec = specOf(node.type);
  const [tab, setTab] = useState<"props" | "style" | "events">("props");
  const [propQuery, setPropQuery] = useState("");
  const mode = useEditor((s) => modeOf(s.project));
  const designer = mode === "designer";
  const simple = mode === "simple";
  const [nameErr, setNameErr] = useState<string | null>(null);
  const [studio, setStudio] = useState(false);
  const parent = parentOf(screen, node.id);
  const horizontal = parent?.type === "row";

  const act = (fn: (s: typeof screen) => string | null | boolean) => {
    let res: string | null | boolean = null;
    mutate((_, s) => {
      res = fn(s);
    });
    if (typeof res === "string") select(res);
  };

  const tapEvent = spec.events.find((e) => e.key === "pressed" || e.key === "tap" || e.key === "itemTap");
  const gestureParent = !tapEvent && parent?.type === "gesture" ? parent : null;
  const gestureSpec = gestureParent ? specOf("gesture") : null;
  const eventsCount =
    spec.events.reduce((a, e) => a + (screen.events[`${node.id}:${e.key}`]?.length ?? 0), 0) +
    (gestureParent && gestureSpec
      ? gestureSpec.events.reduce((a, e) => a + (screen.events[`${gestureParent.id}:${e.key}`]?.length ?? 0), 0)
      : 0);
  const activeTab = (designer || simple) && tab === "events" ? "props" : tab;
  const isComp = node.type === "component";
  const compDef = useEditor((s) => (isComp ? s.project?.screens.find((x) => x.id === node.props.ref) : null));
  const canMakeComponent = !simple && !isComp && screen.kind !== "component";

  return (
    <div className="flex h-full flex-col">
      <Header
        icon={symbolName(spec.icon)}
        isComponent={isComp}
        title={isComp ? `◆ ${node.name}` : simple ? shortLabel(spec.hint || spec.label) : node.name}
        subtitle={isComp ? `${t("Component")} · ${compDef?.name ?? node.id}` : simple ? spec.category : spec.label}
      />
      {node.type === "canvas" && (
        <button
          onClick={() => setStudio(true)}
          className="mx-4 mb-3 flex items-center gap-3 rounded-xl bg-gradient-to-br from-accent to-cyan-400 p-3 text-left text-white shadow-card transition hover:brightness-110"
        >
          <Icon name="draw" size={22} />
          <span className="min-w-0 flex-1">
            <span className="block text-[13.5px] font-semibold">{t("Open Widget Studio")}</span>
            <span className="block text-[11.5px] opacity-85">{t("Draw your own widget like in Figma")}</span>
          </span>
          <Icon name="arrow_forward" size={18} />
        </button>
      )}
      {studio && <WidgetStudio nodeId={node.id} onClose={() => setStudio(false)} />}

      {/* Amallar: Row ichida chap/o'ng, boshqa joyda tepa/past */}
      <div className="mx-4 mb-3 flex items-center gap-0.5 rounded-xl border border-line bg-panel-2 p-1">
        <IconButton
          icon={horizontal ? "arrow_back" : "arrow_upward"}
          title={horizontal ? t("Left") : t("Up")}
          onClick={() => act((s) => tree.moveNode(s, node.id, -1))}
        />
        <IconButton
          icon={horizontal ? "arrow_forward" : "arrow_downward"}
          title={horizontal ? t("Right") : t("Down")}
          onClick={() => act((s) => tree.moveNode(s, node.id, 1))}
        />
        <span className="mx-1 h-5 w-px bg-line" />
        {!simple && <IconButton icon="code" title={t("Edit code")} onClick={() => openWidgetCode(node.id)} />}
        <IconButton icon="content_copy" title={t("Duplicate (Ctrl+D)")} onClick={() => act((s) => tree.duplicateNode(s, node.id))} />
        {canMakeComponent && (
          <IconButton
            icon="diamond"
            title={t("Make a custom widget (◆): reuse it anywhere (lists too), edit once — every copy updates")}
            onClick={() => {
              convertToComponent(node.id);
              useEditor.getState().log(t("◆ Custom widget created — find it in the palette (Custom widgets); add parameters to fill it per use"));
            }}
          />
        )}
        {isComp && (
          <IconButton
            icon="link_off"
            title={t("Detach into regular widgets")}
            onClick={() => detachComponent(node.id)}
          />
        )}
        {!simple && <WrapMenu hideGesture={node.type === "gesture" || parent?.type === "gesture"} onPick={(t) => act((s) => tree.wrapNode(s, node.id, t))} />}
        <IconButton icon="arrow_upward_alt" title={t("Select parent")} onClick={() => select(parentOf(screen, node.id)?.id ?? null)} />
        <div className="flex-1" />
        <IconButton icon="delete" title={t("Delete (Delete)")} className="hover:!bg-red-50 hover:!text-danger" onClick={() => act((s) => tree.deleteNode(s, node.id))} />
      </div>

      <Tabs
        value={activeTab}
        onChange={setTab}
        items={[
          { value: "props", label: t("Properties") },
          ...(spec.type === "expanded" || spec.type === "spacer" ? [] : [{ value: "style" as const, label: t("Style") }]),
          ...(designer || simple ? [] : [{
            value: "events" as const,
            label: (
              <span className="flex items-center gap-1.5">
                {t("Events")}
                {eventsCount > 0 && <span className="rounded-full bg-accent-soft px-1.5 text-[11px] text-accent">{eventsCount}</span>}
              </span>
            ),
          }]),
        ]}
      />

      {activeTab !== "events" && !simple && <BreakpointBar node={node} />}

      {activeTab === "props" && !simple && (
        <div className="border-b border-line px-4 py-2.5">
          <div className="relative">
            <Icon name="search" size={16} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
            <input
              className="field !h-8 !pl-8 !text-[12.5px]"
              placeholder={t("Search properties…")}
              value={propQuery}
              onChange={(e) => setPropQuery(e.target.value)}
            />
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        {activeTab === "style" ? (
          <StyleEditor key={node.id} node={node} />
        ) : activeTab === "props" ? (
          <>
            {(node.type === "tabs" || node.type === "pageview" || node.type === "stepper") && !propQuery && <PagesEditor node={node} />}
            {(node.type === "dropdown" || node.type === "radio" || node.type === "choicechips" || node.type === "segmented") && !propQuery && (
              <OptionsEditor node={node} />
            )}
            {!propQuery && !designer && node.type === "stepper" && (
              <QuickActionEditor eventKey={`${node.id}:finished`} node={node} title={t("On finish")} />
            )}
            {!propQuery && !designer && tapEvent && (
              <QuickActionEditor
                eventKey={`${node.id}:${tapEvent.key}`}
                node={node}
                title={tapEvent.key === "itemTap" ? t("On item tap") : undefined}
              />
            )}
            {!propQuery && !designer && gestureParent && (
              <QuickActionEditor
                eventKey={`${gestureParent.id}:tap`}
                node={gestureParent}
                title={`${t("On tap action")} · GestureDetector`}
              />
            )}
            {!propQuery && !designer && !tapEvent && !gestureParent && !isComp && screen.kind !== "component" && GESTURE_WRAP_TYPES.has(node.type) && (
              <Group title={t("On tap action")}>
                <div className="space-y-2.5 rounded-xl border border-line bg-panel-2/60 p-3">
                  <p className="text-[12px] leading-snug text-muted">
                    {t("To add tap, double-tap or long-press actions, wrap this widget in a GestureDetector.")}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      let wrappedId: string | null = null;
                      mutate((_, s) => {
                        wrappedId = tree.wrapNode(s, node.id, "gesture");
                      });
                      if (wrappedId) {
                        autoOpenQuickPicker.nodeId = wrappedId;
                        select(wrappedId);
                      }
                    }}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-[12.5px] font-semibold text-accent-fg transition hover:brightness-110"
                  >
                    <Icon name="touch_app" size={16} />
                    {t("Wrap with GestureDetector")}
                  </button>
                </div>
              </Group>
            )}
            {!propQuery && designer && <PrototypeLink node={node} />}
            {(node.type === "listview" || ((node.type === "grid" || node.type === "hscroll" || node.type === "carousel") && Boolean(node.props.source))) && !propQuery && (
              <div className="mx-4 mt-3 rounded-xl bg-accent-soft p-3 text-[12px] leading-relaxed text-accent-ink">
                <b>{t("Template:")}</b> {t("drop a Card or Column inside — it repeats for every item. In text use")}{" "}
                <code>{"{item}"}</code>{t(", a JSON field")} <code>{"{item.name}"}</code>{t(", the position")} <code>{"{index}"}</code>.
              </div>
            )}
            {!propQuery && !simple && (
              <Group title={t("Identifier")} defaultOpen={false}>
                <Field label={t("Name (in code)")}>
                  <TextInput
                    value={node.name}
                    onCommit={(v) => {
                      const err =
                        v === node.name ? null : (validateIdentifier(v) ?? (tree.usedNames(screen).has(v) ? t("This name is taken") : null));
                      setNameErr(err);
                      if (!err && v !== node.name) mutate((_, s) => void (findNode(s, node.id)!.name = v));
                    }}
                  />
                  {nameErr && <span className="mt-1.5 block text-[12px] text-danger">{nameErr}</span>}
                </Field>
              </Group>
            )}
            {node.type === "component" ? (
              <InstanceProps node={node} />
            ) : (
              <Group title={t("Properties")}>
                {spec.props
                  .filter((p) => p.group !== "text")
                  .filter((p) => !simple || p.key !== "visible")
                  .filter((p) => !propQuery || `${p.key} ${p.label} ${p.hint ?? ""}`.toLowerCase().includes(propQuery.toLowerCase()))
                  .map((p) => (
                    <PropEditor key={p.key} node={node} spec={p} />
                  ))}
              </Group>
            )}
            {spec.props.some((p) => p.group === "text") && (
              <Group title={t("Text style")}>
                {spec.props
                  .filter((p) => p.group === "text")
                  .filter((p) => !simple || p.key !== "textStyle")
                  .filter((p) => !propQuery || `${p.key} ${p.label} ${p.hint ?? ""}`.toLowerCase().includes(propQuery.toLowerCase()))
                  .map((p) => (
                    <PropEditor key={p.key} node={node} spec={p} />
                  ))}
              </Group>
            )}
          </>
        ) : (
          <Group title={t("Events")}>
            {spec.events.length === 0 && gestureParent && gestureSpec ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between rounded-lg bg-panel-2 px-2.5 py-1.5 text-[11.5px] text-muted">
                  <span>{t("Wrapped in GestureDetector")}</span>
                  <button type="button" onClick={() => select(gestureParent.id)} className="font-medium text-accent hover:underline">
                    {gestureParent.name}
                  </button>
                </div>
                {gestureSpec.events.map((e) => {
                  const key = `${gestureParent.id}:${e.key}`;
                  return <EventButton key={e.key} label={e.label} count={screen.events[key]?.length ?? 0} onClick={() => openEvent(key)} />;
                })}
              </div>
            ) : spec.events.length === 0 ? (
              <div className="space-y-2.5">
                <p className="text-[13px] text-muted">{t("This widget has no events.")}</p>
                {!isComp && GESTURE_WRAP_TYPES.has(node.type) && (
                  <button
                    type="button"
                    onClick={() => act((s) => tree.wrapNode(s, node.id, "gesture"))}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-accent/40 bg-accent-soft px-3 text-[12.5px] font-semibold text-accent-ink transition hover:brightness-95"
                  >
                    <Icon name="touch_app" size={16} />
                    {t("Wrap with GestureDetector")}
                  </button>
                )}
              </div>
            ) : null}
            {spec.events.map((e) => {
              const key = `${node.id}:${e.key}`;
              return <EventButton key={e.key} label={e.label} count={screen.events[key]?.length ?? 0} onClick={() => openEvent(key)} />;
            })}
          </Group>
        )}
      </div>
    </div>
  );
}

function WrapMenu({ onPick, hideGesture = false }: { onPick: (type: string) => void; hideGesture?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <IconButton icon="select_all" title={t("Wrap")} onClick={() => setOpen(!open)} active={open} />
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-10 z-30 w-52 overflow-hidden rounded-xl border border-line bg-panel p-1 shadow-pop">
            {(
              [
                ["container", t("Wrap with Container")],
                ...(hideGesture ? [] : ([["gesture", t("Wrap with GestureDetector")]] as const)),
                ["card", t("Wrap with Card")],
                ["row", t("Wrap with Row")],
                ["column", t("Wrap with Column")],
                ["stack", t("Wrap with Stack")],
                ["align", t("Wrap with Align")],
                ["expanded", t("Wrap with Expanded")],
              ] as const
            ).map(([t, l]) => (
              <button
                key={t}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] hover:bg-panel-3"
                onClick={() => {
                  setOpen(false);
                  onPick(t);
                }}
              >
                <Icon name={symbolName(specOf(t).icon)} size={17} className="text-muted" />
                {l}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** ListView manbasi: CMS kolleksiyalar, API manbalar va ro'yxat o'zgaruvchilari. */
function ListVariableField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const screen = useScreen();
  const project = useEditor((s) => s.project);
  const lists = allVars(project, screen).filter((v) => v.type === "list");
  const cmsNames = new Set((project?.collections ?? []).map((c) => c.name));
  const apiNames = new Set((project?.dataSources ?? []).map((d) => d.name));
  const create = () => {
    const used = tree.usedNames(screen);
    let i = 1;
    while (used.has(`items${i}`)) i++;
    const name = `items${i}`;
    useEditor.getState().mutate((_, s) => {
      s.variables.push({ name, type: "list", initial: t("First, Second, Third") });
    });
    onChange(name);
  };
  return (
    <div>
      <span className="field-label">{label}</span>
      <div className="flex gap-1.5">
        <select className="field" value={lists.some((v) => v.name === value) ? value : ""} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t("— choose —")}</option>
          {lists.map((v) => (
            <option key={v.name} value={v.name}>
              {cmsNames.has(v.name) ? `CMS · ${v.name}` : apiNames.has(v.name) ? `API · ${v.name}` : v.name}
            </option>
          ))}
        </select>
        <IconButton icon="add" title={t("New list variable")} onClick={create} size={34} className="border border-line-strong" />
        <IconButton
          icon="table_chart"
          title={t("Open CMS & API data")}
          onClick={() => useEditor.getState().setTab("data")}
          size={34}
          className="border border-line-strong text-accent"
        />
      </div>
      {lists.length === 0 && (
        <span className="mt-1.5 block text-[12px] text-muted">{t("Create a CMS table, API source, or list variable (+).")}</span>
      )}
    </div>
  );
}


/** Linked text style (Design system → Text styles): its size, weight and color win over the widget's own. */
function TextStyleField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const styles = useEditor((s) => s.project?.textStyles) ?? {};
  const names = Object.keys(styles);
  return (
    <Field label={t("Text style")}>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{names.length ? t("— none (own size and weight) —") : t("No text styles yet — Design system → Text styles")}</option>
        {names.map((n) => (
          <option key={n} value={n}>
            {n} · {styles[n].fontSize ?? 16}px {styles[n].weight ?? "w400"}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Responsive editing: pick the size you edit. Phone is the base; tablet / desktop only override. */
function BreakpointBar({ node }: { node: WidgetNode }) {
  const bp = useEditor((s) => s.bp);
  const setBp = useEditor((s) => s.setBp);
  const mutate = useEditor((s) => s.mutate);
  const items: [Breakpoint, string, string, string][] = [
    ["phone", "smartphone", t("Phone"), t("base")],
    ["tablet", "tablet_mac", t("Tablet"), "≥600"],
    ["desktop", "desktop_windows", t("Desktop"), "≥1024"],
  ];
  const changed = overrideCount(node, bp);
  return (
    <div className="border-b border-line px-3 py-2">
      <div className="flex gap-1 rounded-lg bg-panel-2 p-0.5">
        {items.map(([k, icon, label, hint]) => {
          const n = overrideCount(node, k);
          return (
            <button
              key={k}
              onClick={() => setBp(k)}
              title={k === "phone" ? t("Edit the base design (all sizes)") : t("Edit for {size} px and wider only", { size: hint })}
              className={`flex h-8 flex-1 items-center justify-center gap-1 rounded-md text-[12px] font-medium ${bp === k ? "bg-panel text-text shadow-card" : "text-muted hover:text-text"}`}
            >
              <Icon name={icon} size={15} />
              <span className="max-[1400px]:hidden">{label}</span>
              {n > 0 && <span className="rounded-full bg-accent px-1.5 text-[10px] text-accent-fg">{n}</span>}
            </button>
          );
        })}
      </div>
      {bp !== "phone" && (
        <div className="mt-2 flex items-center gap-2 rounded-lg bg-accent-soft px-2.5 py-1.5 text-[11.5px] text-accent-ink">
          <Icon name="info" size={14} />
          <span className="flex-1">{t("Changes apply on {size} px and wider; smaller screens keep the phone design.", { size: bp === "tablet" ? "600" : "1024" })}</span>
          {changed > 0 && (
            <button
              className="font-semibold underline"
              onClick={() =>
                mutate((_, s) => {
                  const n = findNode(s, node.id);
                  if (n) delete n.props[bp === "tablet" ? "@tablet" : "@desktop"];
                }, `${node.id}.${bp}.clear`)
              }
            >
              {t("Reset all")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** A property editor; at tablet / desktop it edits that size only (dot + reset when changed there). */
function PropEditor({ node, spec }: { node: WidgetNode; spec: PropSpec }) {
  const bp = useEditor((s) => s.bp);
  const mutate = useEditor((s) => s.mutate);
  const el = <PropEditorBody node={node} spec={spec} bp={bp} />;
  if (!isOverridden(node, spec.key, bp)) return el;
  return (
    <div className="relative rounded-md ring-1 ring-accent/40 ring-offset-2 ring-offset-panel">
      {el}
      <button
        className="absolute -top-1 right-0 flex items-center gap-0.5 rounded bg-accent px-1.5 text-[10px] font-medium text-accent-fg"
        title={t("Use the phone value here")}
        onClick={() => mutate((_, s) => setPropAt(findNode(s, node.id)!, spec.key, undefined, bp), `${node.id}.${bp}.reset`)}
      >
        {bp === "tablet" ? t("Tablet") : t("Desktop")} ↺
      </button>
    </div>
  );
}

function PropEditorBody({ node, spec, bp }: { node: WidgetNode; spec: PropSpec; bp: Breakpoint }) {
  const mutate = useEditor((s) => s.mutate);
  const simple = useEditor((s) => modeOf(s.project) === "simple");
  const label = simple && spec.hint ? spec.hint : spec.label;
  const hint = simple ? undefined : spec.hint;
  const value = propsAt(node, bp)[spec.key];
  const set = (v: unknown) =>
    mutate((_, s) => {
      const n = findNode(s, node.id)!;
      const empty = v === null || v === undefined || (v === "" && spec.key !== "text" && spec.def !== "");
      setPropAt(n, spec.key, empty ? undefined : v, bp);
      // Keep native width/height in sync with Style -> Size & Layout (stW/stH).
      if (spec.key === "height") {
        setPropAt(n, "stHMode", empty ? undefined : "fixed", bp);
        setPropAt(n, "stH", empty ? undefined : v, bp);
      } else if (spec.key === "width") {
        setPropAt(n, "stWMode", empty ? undefined : "fixed", bp);
        setPropAt(n, "stW", empty ? undefined : v, bp);
      }
      // Eski "bold" xususiyati yangi "weight" bilan almashadi.
      if (spec.key === "weight" && bp === "phone") delete n.props.bold;
    }, `${node.id}.${bp}.${spec.key}`);

  switch (spec.type) {
    case "text":
    case "multiline":
      if (spec.key === "filterBy") {
        return <FilterWidgetField kind="search" label={label} value={String(value ?? "")} onChange={set} />;
      }
      if (spec.key === "categoryBy") {
        return <FilterWidgetField kind="category" label={label} value={String(value ?? "")} onChange={set} />;
      }
      if (spec.key === "url" && (node.type === "image" || node.type === "avatar")) {
        return <ImageUrlField node={node} label={label} value={String(value ?? "")} onChange={set} />;
      }
      if (spec.key === "textStyle") return <TextStyleField value={String(value ?? "")} onChange={set} />;
      return (
        <Field label={label} hint={hint}>
          <div className="flex items-start gap-1.5">
            <div className="min-w-0 flex-1">
              <TextInput value={String(value ?? "")} multiline={spec.type === "multiline"} onChange={set} />
            </div>
            <DataBindButton
              node={node}
              value={String(value ?? "")}
              replace={spec.key === "url"}
              onPick={(expr) => {
                const cur = String(value ?? "");
                set(spec.key === "url" || !cur || cur === String(spec.def ?? "") ? expr : `${cur}${cur.endsWith(" ") ? "" : " "}${expr}`);
              }}
            />
          </div>
        </Field>
      );
    case "number":
      return (
        <div>
          <span className="field-label" title={hint}>
            {label}
            {hint && hint !== label && <span className="ml-1 font-normal normal-case tracking-normal text-faint">· {hint}</span>}
          </span>
          <NumField
            icon="swap_horiz"
            title={t("Drag to change")}
            min={-10000}
            step={spec.key === "lineHeight" || spec.key === "aspect" ? 0.1 : 1}
            value={typeof value === "number" ? value : value === undefined || value === null || value === "" ? null : Number(value)}
            placeholder="avto"
            onChange={set}
            raw={value}
            onBind={set}
          />
        </div>
      );
    case "boolean":
      return <ToggleRow label={label} hint={hint && hint !== label ? hint : undefined} value={(value ?? spec.def) === true} onChange={set} />;
    case "choice":
      if (spec.key === "mainAxis" || spec.key === "crossAxis") {
        const cur = String(value ?? spec.def ?? spec.choices[0]);
        return (
          <AxisAlignBar
            kind={spec.key}
            horizontal={node.type === "row"}
            label={label}
            hint={hint}
            choices={spec.choices}
            choiceLabels={spec.choiceLabels}
            value={cur}
            onChange={set}
          />
        );
      }
      if (ALIGNMENTS.every((a) => spec.choices.includes(a))) {
        const none = spec.choices.includes("none");
        const cur = String(value ?? spec.def ?? "");
        return (
          <div className="flex items-center gap-3">
            <AlignGrid
              value={cur === "none" || cur === "" ? null : cur}
              allowNone={none}
              onChange={(v) => set(v ?? (none ? "none" : spec.def))}
            />
            <span className="text-[13px]">
              <span className="block font-medium">{label}</span>
              <span className="text-muted">{spec.choiceLabels[spec.choices.indexOf(cur)] ?? cur}</span>
            </span>
          </div>
        );
      }
      return spec.choices.length <= 4 ? (
        <div>
          <span className="field-label" title={hint}>
            {label}
            {hint && hint !== label && <span className="ml-1 font-normal normal-case tracking-normal text-faint">· {hint}</span>}
          </span>
          <div className="flex rounded-md bg-panel-3 p-[3px]">
            {spec.choices.map((c, i) => (
              <button
                key={c}
                onClick={() => set(c)}
                className={`flex-1 rounded-md px-1 py-1.5 text-[12px] font-medium transition ${
                  (value ?? spec.choices[0]) === c ? "bg-panel text-text shadow-card" : "text-muted hover:text-text"
                }`}
              >
                {spec.choiceLabels[i] ?? c}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <Field label={label} hint={hint}>
          <select className="field" value={String(value ?? spec.choices[0])} onChange={(e) => set(e.target.value)}>
            {spec.choices.map((c, i) => (
              <option key={c} value={c}>
                {spec.choiceLabels[i] ?? c}
              </option>
            ))}
          </select>
        </Field>
      );
    case "color":
      return <ColorField label={label} value={String(value ?? "")} onChange={set} />;
    case "variable":
      return <ListVariableField label={label} value={String(value ?? "")} onChange={set} />;
    case "icon":
      return (
        <div>
          <span className="field-label" title={hint}>
            {label}
            {hint && hint !== label && <span className="ml-1 font-normal normal-case tracking-normal text-faint">· {hint}</span>}
          </span>
          <IconField allowNone={spec.def === ""} value={String(value ?? "")} onChange={set} />
        </div>
      );
  }
}

/** Visual alignment selector (Figma / FlutterFlow style) for mainAxis and crossAxis. */
function AxisAlignBar({
  kind,
  horizontal,
  label,
  hint,
  choices,
  choiceLabels,
  value,
  onChange,
}: {
  kind: "mainAxis" | "crossAxis";
  horizontal: boolean;
  label: string;
  hint?: string;
  choices: string[];
  choiceLabels: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  const curIdx = choices.indexOf(value);
  const curLabel = curIdx >= 0 ? (choiceLabels[curIdx] ?? value) : value;
  // Base SVGs: mainAxis is drawn horizontally (rotate 90° for Column); crossAxis is drawn horizontally for Column (rotate 90° for Row).
  const rotate = kind === "mainAxis" ? !horizontal : horizontal;

  const glyph = (c: string) => {
    if (kind === "mainAxis") {
      switch (c) {
        case "start":
          return (
            <>
              <rect x="1.5" y="2" width="1" height="12" rx="0.5" opacity="0.45" />
              <rect x="4" y="3.5" width="3" height="9" rx="1" />
              <rect x="8.5" y="5" width="3" height="6" rx="1" />
            </>
          );
        case "center":
          return (
            <>
              <rect x="7.5" y="1.5" width="1" height="13" rx="0.5" opacity="0.35" />
              <rect x="3.5" y="3.5" width="3" height="9" rx="1" />
              <rect x="9.5" y="5" width="3" height="6" rx="1" />
            </>
          );
        case "end":
          return (
            <>
              <rect x="13.5" y="2" width="1" height="12" rx="0.5" opacity="0.45" />
              <rect x="4.5" y="5" width="3" height="6" rx="1" />
              <rect x="9" y="3.5" width="3" height="9" rx="1" />
            </>
          );
        case "spaceBetween":
          return (
            <>
              <rect x="1.5" y="3.5" width="3" height="9" rx="1" />
              <rect x="11.5" y="3.5" width="3" height="9" rx="1" />
            </>
          );
        case "spaceAround":
          return (
            <>
              <rect x="3" y="4" width="3" height="8" rx="1" />
              <rect x="10" y="4" width="3" height="8" rx="1" />
              <rect x="1" y="2" width="0.8" height="12" opacity="0.35" />
              <rect x="14.2" y="2" width="0.8" height="12" opacity="0.35" />
            </>
          );
        default: // spaceEvenly
          return (
            <>
              <rect x="2.2" y="4" width="2.6" height="8" rx="0.9" />
              <rect x="6.7" y="4" width="2.6" height="8" rx="0.9" />
              <rect x="11.2" y="4" width="2.6" height="8" rx="0.9" />
            </>
          );
      }
    }
    switch (c) {
      case "start":
        return (
          <>
            <rect x="1.5" y="2" width="1" height="12" rx="0.5" opacity="0.45" />
            <rect x="4" y="3.5" width="9" height="3" rx="1" />
            <rect x="4" y="8.5" width="5.5" height="3" rx="1" />
          </>
        );
      case "center":
        return (
          <>
            <rect x="7.5" y="1.5" width="1" height="13" rx="0.5" opacity="0.35" />
            <rect x="3" y="3.5" width="10" height="3" rx="1" />
            <rect x="5" y="8.5" width="6" height="3" rx="1" />
          </>
        );
      case "end":
        return (
          <>
            <rect x="13.5" y="2" width="1" height="12" rx="0.5" opacity="0.45" />
            <rect x="3" y="3.5" width="9" height="3" rx="1" />
            <rect x="6.5" y="8.5" width="5.5" height="3" rx="1" />
          </>
        );
      default: // stretch
        return (
          <>
            <rect x="1.5" y="2" width="1" height="12" rx="0.5" opacity="0.45" />
            <rect x="13.5" y="2" width="1" height="12" rx="0.5" opacity="0.45" />
            <rect x="3.5" y="3.5" width="9" height="3" rx="1" />
            <rect x="3.5" y="8.5" width="9" height="3" rx="1" />
          </>
        );
    }
  };

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="field-label !mb-0" title={hint}>
          {label}
          {hint && hint !== label && <span className="ml-1 font-normal normal-case tracking-normal text-faint">· {hint}</span>}
        </span>
        <span className="text-[11px] font-medium text-muted">{curLabel}</span>
      </div>
      <div className="flex rounded-lg bg-panel-3 p-[3px]">
        {choices.map((c, i) => {
          const active = value === c;
          const title = choiceLabels[i] ?? c;
          return (
            <button
              key={c}
              type="button"
              onClick={() => onChange(c)}
              title={title}
              aria-label={title}
              className={`grid h-8 flex-1 place-items-center rounded-md transition ${
                active ? "bg-panel text-accent shadow-card" : "text-muted hover:text-text"
              }`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="currentColor"
                style={rotate ? { transform: "rotate(90deg)" } : undefined}
                aria-hidden
              >
                {glyph(c)}
              </svg>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const EMPTY_SCREENS: never[] = [];

/** Zero-block search/category filter picker for ListView & GridView. */
function FilterWidgetField({
  kind,
  label,
  value,
  onChange,
}: {
  kind: "search" | "category";
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const screen = useScreen();
  const allowed = kind === "search" ? new Set(["textfield"]) : new Set(["choicechips", "dropdown", "segmented", "radio"]);
  const candidates = [...walk(screen.root)].filter((n) => allowed.has(n.type));
  return (
    <Field label={label}>
      <select className="field" value={candidates.some((c) => c.id === value) ? value : ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t("— none —")}</option>
        {candidates.map((c) => (
          <option key={c.id} value={c.id}>
            {String(c.props.label || c.props.hint || shortLabel(specOf(c.type).hint || specOf(c.type).label))} ({c.name})
          </option>
        ))}
      </select>
      {candidates.length === 0 && (
        <span className="mt-1 block text-[11px] text-muted">
          {kind === "search"
            ? t("Add a TextField to this screen to filter the list as you type.")
            : t("Add ChoiceChips, Dropdown or Segmented to filter by category.")}
        </span>
      )}
    </Field>
  );
}

/** Prototype: tapping the widget opens a screen (no blocks needed). */
function PrototypeLink({ node }: { node: WidgetNode }) {
  const screens = useEditor((s) => s.project?.screens) ?? EMPTY_SCREENS;
  const current = useEditor((s) => s.screenId);
  const mutate = useEditor((s) => s.mutate);
  const value = String(node.props.stLink ?? "");
  return (
    <Group title={t("Prototype")}>
      <Field label={t("On tap, open screen")}>
        <select
          className="field"
          value={value}
          onChange={(e) =>
            mutate((_, s) => {
              const n = findNode(s, node.id);
              if (!n) return;
              if (e.target.value) n.props.stLink = e.target.value;
              else delete n.props.stLink;
            })
          }
        >
          <option value="">—</option>
          {screens
            .filter((s) => s.kind !== "component" && s.id !== current)
            .map((s) => (
              <option key={s.id} value={s.id}>
                → {s.title || s.name} ({s.name})
              </option>
            ))}
        </select>
      </Field>
    </Group>
  );
}

/** Image URL with a free image library picker and 1-click CMS/API/variable binding. */
function ImageUrlField({ node, label, value, onChange }: { node: WidgetNode; label: string; value: string; onChange: (v: string) => void }) {
  const [lib, setLib] = useState(false);
  return (
    <Field label={label}>
      <div className="flex gap-1.5">
        <div className="min-w-0 flex-1">
          <TextInput value={value} onChange={onChange} />
        </div>
        <DataBindButton node={node} value={value} replace preferImage onPick={onChange} />
        <IconButton icon="photo_library" title={t("Image library")} onClick={() => setLib(true)} />
      </div>
      {lib && <ImageLibrary onPick={onChange} onClose={() => setLib(false)} />}
    </Field>
  );
}
