"use client";

import { catalog, specOf, symbolName, type PropSpec } from "@/lib/catalog";
import { findNode, validateIdentifier, type WidgetNode } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";
import * as tree from "@/lib/tree";
import { useState } from "react";

import { Icon, IconButton, PanelHeader, TextInput } from "../ui";
import ColorField from "./ColorField";

export default function PropsPanel() {
  const screen = useScreen();
  const selectedId = useEditor((s) => s.selectedId);
  const node = findNode(screen, selectedId);
  return (
    <div className="flex h-full flex-col">
      <PanelHeader icon="tune" title="Xususiyatlar" />
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {!node || node.id === screen.root.id ? <ScreenProps /> : <NodeProps key={node.id} node={node} />}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-5">
      <h3 className="mb-2.5 text-[10px] font-semibold uppercase tracking-widest text-muted">{title}</h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3">
      <span className="flex-1 text-[13px]">
        {label}
        {hint && <span className="block text-[11px] text-muted">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        onClick={() => onChange(!value)}
        className={`relative h-5 w-9 rounded-full transition ${value ? "bg-accent" : "bg-panel-3"}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${value ? "left-[18px]" : "left-0.5"}`} />
      </button>
    </label>
  );
}

function ScreenProps() {
  const screen = useScreen();
  const mutate = useEditor((s) => s.mutate);
  const openEvent = useEditor((s) => s.openEvent);
  const rootSpec = specOf("column");
  return (
    <>
      <Section title="Ekran">
        <label className="block">
          <span className="field-label">Sarlavha</span>
          <TextInput value={screen.title} onChange={(v) => mutate((_, s) => void (s.title = v), "screen.title")} />
        </label>
        <Toggle label="AppBar ko'rsatish" value={screen.showAppBar} onChange={(v) => mutate((_, s) => void (s.showAppBar = v))} />
        <Toggle
          label="Aylantiriladigan (scroll)"
          hint="O'chirilsa, ustunda Expanded ishlaydi"
          value={screen.scrollable}
          onChange={(v) => mutate((_, s) => void (s.scrollable = v))}
        />
        <ColorField label="Fon rangi" value={screen.bgColor} onChange={(v) => mutate((_, s) => void (s.bgColor = v))} />
      </Section>
      <Section title="Asosiy ustun (root)">
        {rootSpec.props
          .filter((p) => p.key !== "visible")
          .map((p) => (
            <PropEditor key={p.key} node={screen.root} spec={p} />
          ))}
      </Section>
      <Section title="Hodisalar">
        <button
          onClick={() => openEvent("screen:init")}
          className="flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-[13px] hover:border-accent/60"
        >
          <Icon name="bolt" size={18} className="text-amber-400" />
          Ekran ochilganda
          <Icon name="chevron_right" size={18} className="ml-auto text-muted" />
        </button>
      </Section>
    </>
  );
}

function NodeProps({ node }: { node: WidgetNode }) {
  const screen = useScreen();
  const { mutate, select, openEvent } = useEditor.getState();
  const spec = specOf(node.type);
  const [nameErr, setNameErr] = useState<string | null>(null);

  const act = (fn: (s: typeof screen) => string | null | boolean) => {
    let res: string | null | boolean = null;
    mutate((_, s) => {
      res = fn(s);
    });
    if (typeof res === "string") select(res);
  };

  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-accent/15 text-accent">
          <Icon name={symbolName(spec.icon)} />
        </div>
        <div className="flex-1">
          <div className="text-[13px] font-semibold">{spec.label}</div>
          <div className="text-[11px] text-muted">{node.name}</div>
        </div>
      </div>
      <div className="mb-5 flex flex-wrap gap-1 rounded-lg bg-panel-2 p-1">
        <IconButton icon="arrow_upward" title="Yuqoriga" onClick={() => act((s) => tree.moveNode(s, node.id, -1))} />
        <IconButton icon="arrow_downward" title="Pastga" onClick={() => act((s) => tree.moveNode(s, node.id, 1))} />
        <IconButton icon="content_copy" title="Nusxa (Ctrl+D)" onClick={() => act((s) => tree.duplicateNode(s, node.id))} />
        <WrapMenu onPick={(t) => act((s) => tree.wrapNode(s, node.id, t))} />
        <IconButton
          icon="delete"
          title="O'chirish (Delete)"
          className="ml-auto hover:!text-red-400"
          onClick={() => act((s) => tree.deleteNode(s, node.id))}
        />
      </div>

      <Section title="Identifikator">
        <label className="block">
          <span className="field-label">Nom (kodda)</span>
          <TextInput
            value={node.name}
            onCommit={(v) => {
              const err =
                v === node.name
                  ? null
                  : (validateIdentifier(v) ?? (tree.usedNames(screen).has(v) ? "Bu nom band" : null));
              setNameErr(err);
              if (!err && v !== node.name) mutate((_, s) => void (findNode(s, node.id)!.name = v));
            }}
          />
          {nameErr && <span className="mt-1 block text-[12px] text-red-400">{nameErr}</span>}
        </label>
      </Section>

      <Section title="Xususiyatlar">
        {spec.props.map((p) => (
          <PropEditor key={p.key} node={node} spec={p} />
        ))}
      </Section>

      {spec.events.length > 0 && (
        <Section title="Hodisalar">
          {spec.events.map((e) => {
            const key = `${node.id}:${e.key}`;
            const count = screen.events[key]?.length ?? 0;
            return (
              <button
                key={e.key}
                onClick={() => openEvent(key)}
                className="flex w-full items-center gap-2 rounded-lg border border-line px-3 py-2 text-[13px] hover:border-accent/60"
              >
                <Icon name="bolt" size={18} className={count ? "text-amber-400" : "text-muted"} />
                {e.label}
                {count > 0 && <span className="rounded-full bg-amber-400/15 px-1.5 text-[11px] text-amber-300">{count}</span>}
                <Icon name="chevron_right" size={18} className="ml-auto text-muted" />
              </button>
            );
          })}
        </Section>
      )}
    </>
  );
}

function WrapMenu({ onPick }: { onPick: (type: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <IconButton icon="select_all" title="O'rab olish" onClick={() => setOpen(!open)} active={open} />
      {open && (
        <div className="absolute left-0 top-9 z-20 w-48 overflow-hidden rounded-lg border border-line bg-panel-2 shadow-xl">
          {(
            [
              ["container", "Konteyner bilan"],
              ["card", "Karta bilan"],
              ["row", "Qator bilan"],
              ["column", "Ustun bilan"],
              ["expanded", "Expanded bilan"],
            ] as const
          ).map(([t, l]) => (
            <button
              key={t}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-panel-3"
              onClick={() => {
                setOpen(false);
                onPick(t);
              }}
            >
              <Icon name={symbolName(specOf(t).icon)} size={16} className="text-muted" />
              {l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function PropEditor({ node, spec }: { node: WidgetNode; spec: PropSpec }) {
  const mutate = useEditor((s) => s.mutate);
  const value = node.props[spec.key];
  const set = (v: unknown) =>
    mutate((_, s) => {
      const n = findNode(s, node.id)!;
      if (v === null || v === undefined || (v === "" && spec.key !== "text")) delete n.props[spec.key];
      else n.props[spec.key] = v;
    }, `${node.id}.${spec.key}`);

  switch (spec.type) {
    case "text":
    case "multiline":
      return (
        <label className="block">
          <span className="field-label">{spec.label}</span>
          <TextInput value={String(value ?? "")} multiline={spec.type === "multiline"} onChange={set} />
        </label>
      );
    case "number":
      return (
        <label className="block">
          <span className="field-label">{spec.label}</span>
          <TextInput
            value={value === undefined || value === null ? "" : String(value)}
            placeholder="avto"
            onChange={(v) => {
              if (v.trim() === "") return set(null);
              const n = Number(v);
              if (!Number.isNaN(n)) set(n);
            }}
          />
        </label>
      );
    case "boolean":
      return <Toggle label={spec.label} value={value === true} onChange={set} />;
    case "choice":
      return (
        <label className="block">
          <span className="field-label">{spec.label}</span>
          <select className="field" value={String(value ?? spec.choices[0])} onChange={(e) => set(e.target.value)}>
            {spec.choices.map((c, i) => (
              <option key={c} value={c}>
                {spec.choiceLabels[i] ?? c}
              </option>
            ))}
          </select>
        </label>
      );
    case "color":
      return <ColorField label={spec.label} value={String(value ?? "")} onChange={set} />;
    case "icon":
      return (
        <div>
          <span className="field-label">{spec.label}</span>
          <div className="grid grid-cols-8 gap-1 rounded-lg border border-line bg-panel-2 p-1.5">
            {catalog.icons.map((ic) => (
              <button
                key={ic}
                title={ic}
                onClick={() => set(ic)}
                className={`grid aspect-square place-items-center rounded-md ${
                  value === ic ? "bg-accent text-white" : "text-muted hover:bg-panel-3 hover:text-text"
                }`}
              >
                <Icon name={ic === "camera_alt" ? "photo_camera" : ic === "flutter_dash" ? "flutter" : ic} size={18} />
              </button>
            ))}
          </div>
        </div>
      );
  }
}
