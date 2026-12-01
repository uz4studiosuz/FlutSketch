"use client";

import { useState } from "react";

import { specOf, symbolName, type PropSpec } from "@/lib/catalog";
import { allVars, findNode, modeOf, parentOf, validateIdentifier, type WidgetNode, isOverridden, overrideCount, propsAt, setPropAt, type Breakpoint } from "@/lib/model";
import { imageToDataUrl } from "@/lib/image";
import { useEditor, useScreen } from "@/lib/store";
import * as tree from "@/lib/tree";
import { openWidgetCode } from "@/lib/widgetCode";

import { IconField } from "../IconPicker";
import { Icon, IconButton, SectionTitle, Tabs, TextInput, Toggle } from "../ui";
import ColorField from "./ColorField";
import WidgetStudio from "./WidgetStudio";
import { FrameSizeFields } from "./Board";
import ImageLibrary from "./ImageLibrary";
import { ComponentParams, ComponentVariants, InstanceProps, convertToComponent } from "./Components";
import StyleEditor, { ALIGNMENTS, AlignGrid, NumField } from "./StyleEditor";

import { t } from "@/lib/i18n";
export default function PropsPanel() {
  const screen = useScreen();
  const selectedId = useEditor((s) => s.selectedId);
  const node = findNode(screen, selectedId);
  return node && node.id !== screen.root.id ? <NodeProps key={node.id} node={node} /> : <ScreenProps />;
}

function Header({ icon, title, subtitle }: { icon: string; title: string; subtitle: string }) {
  return (
    <div className="flex items-center gap-3 px-4 pb-3 pt-4">
      <span className="grid h-10 w-10 place-items-center rounded-lg bg-accent-soft text-accent">
        <Icon name={icon} size={22} />
      </span>
      <div className="min-w-0">
        <div className="truncate text-[14px] font-semibold tracking-tight">{title}</div>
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

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-4 last:border-0">
      <SectionTitle>{title}</SectionTitle>
      <div className="mt-3 space-y-3.5">{children}</div>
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
  const designer = useEditor((s) => modeOf(s.project) === "designer");
  const rootSpec = specOf("column");
  return (
    <div className="flex h-full flex-col">
      <Header icon="smartphone" title={screen.title || screen.name} subtitle={t("Screen · {name}", { name: screen.name })} />
      {screen.kind === "component" && (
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
      {designer && (
        <div className="border-b border-line px-4 pb-4">
          <SectionTitle>{t("Frame size")}</SectionTitle>
          <FrameSizeFields />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto border-t border-line">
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
        <BackgroundEditor />
        <Group title={t("Layout")}>
          {rootSpec.props
            .filter((p) => p.key !== "visible")
            .map((p) => (
              <PropEditor key={p.key} node={screen.root} spec={p} />
            ))}
        </Group>
        <Group title={t("Floating action button (FAB)")}>
          <Field label={t("Icon")}>
            <IconField allowNone value={screen.fabIcon ?? ""} onChange={(v) => mutate((_, s) => void (s.fabIcon = v))} />
          </Field>
          {screen.fabIcon && (
            <Field label={t("Label (optional)")}>
              <TextInput value={screen.fabLabel ?? ""} onChange={(v) => mutate((_, s) => void (s.fabLabel = v), "screen.fabLabel")} />
            </Field>
          )}
        </Group>
        <NavListEditor kind="nav" />
        <NavListEditor kind="drawer" />
        {!designer && <Group title={t("Events")}>
          <EventButton label={t("On screen open")} count={screen.events["screen:init"]?.length ?? 0} onClick={() => openEvent("screen:init")} />
          {screen.fabIcon && (
            <EventButton label={t("On FAB tap")} count={screen.events["screen:fab"]?.length ?? 0} onClick={() => openEvent("screen:fab")} />
          )}
        </Group>}
      </div>
    </div>
  );
}

/** Ekran foni (rasm) va status bar ko'rinishi. */
function BackgroundEditor() {
  const screen = useScreen();
  const mutate = useEditor((s) => s.mutate);
  const img = screen.bgImage ?? "";
  const isData = img.startsWith("data:");
  return (
    <Group title={t("Background image & status bar")}>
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
  const designer = useEditor((s) => modeOf(s.project) === "designer");
  const [nameErr, setNameErr] = useState<string | null>(null);
  const [studio, setStudio] = useState(false);
  const horizontal = parentOf(screen, node.id)?.type === "row";

  const act = (fn: (s: typeof screen) => string | null | boolean) => {
    let res: string | null | boolean = null;
    mutate((_, s) => {
      res = fn(s);
    });
    if (typeof res === "string") select(res);
  };

  const eventsCount = spec.events.reduce((a, e) => a + (screen.events[`${node.id}:${e.key}`]?.length ?? 0), 0);

  return (
    <div className="flex h-full flex-col">
      <Header icon={symbolName(spec.icon)} title={node.name} subtitle={spec.label} />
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
        <IconButton icon="code" title={t("Edit code")} onClick={() => openWidgetCode(node.id)} />
        <IconButton icon="content_copy" title={t("Duplicate (Ctrl+D)")} onClick={() => act((s) => tree.duplicateNode(s, node.id))} />
        <IconButton
          icon="widgets"
          title={t("Make a custom widget: reuse it anywhere (lists too), edit once — every copy updates")}
          onClick={() => {
            convertToComponent(node.id);
            useEditor.getState().log(t("◆ Custom widget created — find it in the palette (Custom widgets); add parameters to fill it per use"));
          }}
        />
        <WrapMenu onPick={(t) => act((s) => tree.wrapNode(s, node.id, t))} />
        <IconButton icon="arrow_upward_alt" title={t("Select parent")} onClick={() => select(parentOf(screen, node.id)?.id ?? null)} />
        <div className="flex-1" />
        <IconButton icon="delete" title={t("Delete (Delete)")} className="hover:!bg-red-50 hover:!text-danger" onClick={() => act((s) => tree.deleteNode(s, node.id))} />
      </div>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: "props", label: t("Properties") },
          ...(spec.type === "expanded" || spec.type === "spacer" ? [] : [{ value: "style" as const, label: t("Style") }]),
          ...(designer ? [] : [{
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

      {tab !== "events" && <BreakpointBar node={node} />}

      <div className="min-h-0 flex-1 overflow-auto">
        {tab === "style" ? (
          <StyleEditor key={node.id} node={node} />
        ) : tab === "props" ? (
          <>
            {node.type === "listview" && (
              <div className="mx-4 mt-3 rounded-xl bg-accent-soft p-3 text-[12px] leading-relaxed text-accent-ink">
                <b>{t("Template:")}</b> {t("drop a Card or Column inside — it repeats for every item. In text use")}{" "}
                <code>{"{item}"}</code>{t(", a JSON field")} <code>{"{item.name}"}</code>{t(", the position")} <code>{"{index}"}</code>.
              </div>
            )}
            <Group title={t("Identifier")}>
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
            {node.type === "component" ? (
              <InstanceProps node={node} />
            ) : (
              <Group title={t("Properties")}>
                {spec.props
                  .filter((p) => p.group !== "text")
                  .map((p) => (
                    <PropEditor key={p.key} node={node} spec={p} />
                  ))}
              </Group>
            )}
            <PrototypeLink node={node} />
            {spec.props.some((p) => p.group === "text") && (
              <Group title={t("Text style")}>
                {spec.props
                  .filter((p) => p.group === "text")
                  .map((p) => (
                    <PropEditor key={p.key} node={node} spec={p} />
                  ))}
              </Group>
            )}
          </>
        ) : (
          <Group title={t("Events")}>
            {spec.events.length === 0 && <p className="text-[13px] text-muted">{t("This widget has no events.")}</p>}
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

function WrapMenu({ onPick }: { onPick: (type: string) => void }) {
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

/** ListView manbasi: ekrandagi "ro'yxat" turidagi o'zgaruvchilar; kerak bo'lsa shu yerda yaratiladi. */
function ListVariableField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const screen = useScreen();
  const project = useEditor((s) => s.project);
  const lists = allVars(project, screen).filter((v) => v.type === "list");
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
              {v.name}
            </option>
          ))}
        </select>
        <IconButton icon="add" title={t("New list variable")} onClick={create} size={34} className="border border-line-strong" />
      </div>
      {lists.length === 0 && (
        <span className="mt-1.5 block text-[12px] text-muted">{t("This screen has no list variable — create one with +.")}</span>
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
              {n > 0 && <span className="rounded-full bg-accent px-1.5 text-[10px] text-white">{n}</span>}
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
        className="absolute -top-1 right-0 flex items-center gap-0.5 rounded bg-accent px-1.5 text-[10px] font-medium text-white"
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
  const value = propsAt(node, bp)[spec.key];
  const set = (v: unknown) =>
    mutate((_, s) => {
      const n = findNode(s, node.id)!;
      const empty = v === null || v === undefined || (v === "" && spec.key !== "text" && spec.def !== "");
      setPropAt(n, spec.key, empty ? undefined : v, bp);
      // Eski "bold" xususiyati yangi "weight" bilan almashadi.
      if (spec.key === "weight" && bp === "phone") delete n.props.bold;
    }, `${node.id}.${bp}.${spec.key}`);

  switch (spec.type) {
    case "text":
    case "multiline":
      if (spec.key === "url" && (node.type === "image" || node.type === "avatar")) return <ImageUrlField label={spec.label} value={String(value ?? "")} onChange={set} />;
      if (spec.key === "textStyle") return <TextStyleField value={String(value ?? "")} onChange={set} />;
      return (
        <Field label={spec.label} hint={spec.hint}>
          <TextInput value={String(value ?? "")} multiline={spec.type === "multiline"} onChange={set} />
        </Field>
      );
    case "number":
      return (
        <div>
          <span className="field-label" title={spec.hint}>
            {spec.label}
            {spec.hint && spec.hint !== spec.label && <span className="ml-1 font-normal normal-case tracking-normal text-faint">· {spec.hint}</span>}
          </span>
          <NumField
            icon="swap_horiz"
            title={t("Drag to change")}
            min={-10000}
            step={spec.key === "lineHeight" || spec.key === "aspect" ? 0.1 : 1}
            value={typeof value === "number" ? value : value === undefined || value === null || value === "" ? null : Number(value)}
            placeholder="avto"
            onChange={set}
          />
        </div>
      );
    case "boolean":
      return <ToggleRow label={spec.label} hint={spec.hint !== spec.label ? spec.hint : undefined} value={(value ?? spec.def) === true} onChange={set} />;
    case "choice":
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
              <span className="block font-medium">{spec.label}</span>
              <span className="text-muted">{spec.choiceLabels[spec.choices.indexOf(cur)] ?? cur}</span>
            </span>
          </div>
        );
      }
      return spec.choices.length <= 4 ? (
        <div>
          <span className="field-label" title={spec.hint}>
            {spec.label}
            {spec.hint && spec.hint !== spec.label && <span className="ml-1 font-normal normal-case tracking-normal text-faint">· {spec.hint}</span>}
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
        <Field label={spec.label} hint={spec.hint}>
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
      return <ColorField label={spec.label} value={String(value ?? "")} onChange={set} />;
    case "variable":
      return <ListVariableField label={spec.label} value={String(value ?? "")} onChange={set} />;
    case "icon":
      return (
        <div>
          <span className="field-label" title={spec.hint}>
            {spec.label}
            {spec.hint && spec.hint !== spec.label && <span className="ml-1 font-normal normal-case tracking-normal text-faint">· {spec.hint}</span>}
          </span>
          <IconField allowNone={spec.def === ""} value={String(value ?? "")} onChange={set} />
        </div>
      );
  }
}

/** Prototype: tapping the widget opens a screen (no blocks needed). */
function PrototypeLink({ node }: { node: WidgetNode }) {
  const screens = useEditor((s) => s.project?.screens ?? []);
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

/** Image URL with a free image library picker. */
function ImageUrlField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [lib, setLib] = useState(false);
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <TextInput value={value} onChange={onChange} />
        </div>
        <IconButton icon="photo_library" title={t("Image library")} onClick={() => setLib(true)} />
      </div>
      {lib && <ImageLibrary onPick={onChange} onClose={() => setLib(false)} />}
    </Field>
  );
}
