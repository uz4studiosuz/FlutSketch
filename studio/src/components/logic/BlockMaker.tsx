"use client";

// Block Maker: foydalanuvchi o'z blokini yaratadi (yozuv + parametrlar + Dart shabloni)
// va kod muharriri ("Dart code" bloklari uchun).
import * as Blockly from "blockly/core";
import { useEffect, useMemo, useRef, useState } from "react";

import { customSpec } from "@/lib/catalog";
import { isDark } from "@/lib/theme";

import { RENDERER, blockWithShadows, blocklyTheme, defineBlocks, defineCustomBlocks, registerRenderer } from "./blocks";
import { walk, walkBlocks, type CustomBlockDef } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";

import { Button, Icon, Modal } from "../ui";

import { t } from "@/lib/i18n";
const COLORS = ["#E0457B", "#4A6CD4", "#EE7D16", "#CC5B22", "#E1A92A", "#5CB712", "#8A55D7", "#0EA5A4", "#607D8B"];

const EMPTY: CustomBlockDef = {
  type: "",
  label: "toast %s",
  shape: "statement",
  output: "any",
  color: COLORS[0],
  code: "ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(%1)));",
  imports: "",
};

const KIND_LABEL: Record<string, string> = { text: t("text"), num: t("number"), bool: t("yes/no"), var: t("variable"), widget: t("widget") };

/** Ready-made custom blocks to start from. */
const TEMPLATES: (Omit<CustomBlockDef, "type"> & { title: string; icon: string })[] = [
  { title: "Toast message", icon: "chat", label: "toast %s", shape: "statement", output: "any", color: "#E0457B", imports: "", code: "ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(%1)));" },
  { title: "Repeat N times", icon: "repeat", label: "repeat %n times", shape: "cblock", output: "any", color: "#E1A92A", imports: "", code: "for (var i = 0; i < %1; i++) {\n  %do\n}" },
  { title: "If / else (C-block)", icon: "call_split", label: "when %b", shape: "cblock", output: "any", color: "#4A6CD4", imports: "", code: "if (%1) {\n  %do\n} else {\n  %else\n}" },
  { title: "Try / catch", icon: "shield", label: "try", shape: "cblock", output: "any", color: "#CC5B22", imports: "", code: "try {\n  %do\n} catch (e) {\n  debugPrint('$e');\n}" },
  { title: "Alert dialog", icon: "info", label: "alert %s", shape: "statement", output: "any", color: "#8A55D7", imports: "", code: "showDialog(context: context, builder: (_) => AlertDialog(content: Text(%1)));" },
  { title: "Random number", icon: "casino", label: "random from %n to %n", shape: "reporter", output: "num", color: "#5CB712", imports: "import 'dart:math' as math;", code: "%1 + math.Random().nextInt((%2 - %1 + 1).toInt())" },
  { title: "Format money", icon: "payments", label: "money %n", shape: "reporter", output: "text", color: "#0EA5A4", imports: "", code: "'\\$' + %1.toStringAsFixed(2)" },
  { title: "Is text an email", icon: "alternate_email", label: "%s is email", shape: "boolean", output: "bool", color: "#4A6CD4", imports: "", code: "RegExp(r'^[^@]+@[^@]+\\.[^@]+$').hasMatch(%1)" },
  { title: "Increase variable", icon: "add_circle", label: "add %n to %v", shape: "statement", output: "any", color: "#EE7D16", imports: "", code: "setState(() => %2 += %1);" },
];

/** Live preview: the block is rendered by Blockly exactly as it will look in the palette. */
function BlockPreview({ def }: { def: CustomBlockDef }) {
  const host = useRef<HTMLDivElement>(null);
  const key = JSON.stringify([def.label, def.shape, def.output, def.color, def.code.includes("%else")]);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const d: CustomBlockDef = { ...def, type: "cb__preview", label: def.label.trim() || "block" };
    let w: Blockly.WorkspaceSvg;
    try {
      // The Logic editor may not be mounted (e.g. "My blocks" page) — register everything here too.
      registerRenderer();
      defineBlocks();
      defineCustomBlocks([d]);
      w = Blockly.inject(el, {
      readOnly: true,
      renderer: RENDERER,
      theme: blocklyTheme(isDark()),
      media: "/blockly-media/",
      move: { scrollbars: false, drag: false, wheel: false },
      zoom: { controls: false, wheel: false, startScale: 1 },
    });
    } catch {
      el.replaceChildren();
      return;
    }
    try {
      const b = Blockly.serialization.blocks.append(blockWithShadows(customSpec(d)) as unknown as Blockly.serialization.blocks.State, w) as Blockly.BlockSvg;
      const { width, height } = b.getHeightWidth();
      const r = el.getBoundingClientRect();
      b.moveTo(new Blockly.utils.Coordinate(Math.max(8, (r.width - width) / 2), Math.max(8, (r.height - height) / 2)));
    } catch {
      // invalid label while typing
    }
    return () => w.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <div ref={host} className="h-32 overflow-hidden rounded-xl border border-line" />;
}

export function BlockMakerModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const mutate = useEditor((s) => s.mutate);
  const defs = project.customBlocks ?? [];
  const [draft, setDraft] = useState<CustomBlockDef>(() => (defs[0] ? { ...defs[0] } : { ...EMPTY }));
  const [err, setErr] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const labelRef = useRef<HTMLInputElement>(null);

  const params = useMemo(() => customSpec(draft).parts.filter((p) => p.kind === "input" || p.kind === "field"), [draft]);
  const usage = useMemo(() => {
    if (!draft.type) return 0;
    let n = 0;
    for (const s of project.screens) for (const st of Object.values(s.events)) for (const b of st) for (const x of walkBlocks(b)) if (x.type === draft.type) n++;
    return n;
  }, [draft.type, project.screens]);

  const set = (patch: Partial<CustomBlockDef>) => {
    setErr(null);
    setDraft((d) => ({ ...d, ...patch }));
  };

  const insertParam = (k: string) => {
    const el = labelRef.current;
    const pos = el?.selectionStart ?? draft.label.length;
    const token = `${pos > 0 && draft.label[pos - 1] !== " " ? " " : ""}%${k}`;
    set({ label: draft.label.slice(0, pos) + token + draft.label.slice(pos) });
  };

  const save = () => {
    if (!draft.label.trim()) return setErr(t("Enter the block label"));
    if (!draft.code.trim()) return setErr(t("Enter the Dart code"));
    const max = params.length;
    const used = [...draft.code.matchAll(/%(\d+)/g)].map((m) => Number(m[1]));
    if (used.some((i) => i < 1 || i > max)) return setErr(t("The code may only use %1 … %{n}", { n: max || 1 }));
    const def = { ...draft, label: draft.label.trim(), type: draft.type || `cb_${Date.now().toString(36)}` };
    mutate((p) => {
      const list = (p.customBlocks ??= []);
      const i = list.findIndex((x) => x.type === def.type);
      if (i >= 0) list[i] = def;
      else list.push(def);
    });
    setDraft(def);
  };

  const remove = () => {
    mutate((p) => void (p.customBlocks = (p.customBlocks ?? []).filter((x) => x.type !== draft.type)));
    setConfirmDel(false);
    setDraft({ ...EMPTY });
  };

  return (
    <Modal
      title="Block Maker"
      onClose={onClose}
      width={620}
      footer={
        <>
          {draft.type && (
            <Button variant="ghost" icon="delete" className="mr-auto !text-danger" onClick={() => setConfirmDel(true)}>
              {t("Delete")}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {t("Close")}
          </Button>
          <Button variant="primary" icon="check" onClick={save}>
            {draft.type ? t("Save") : t("Create")}
          </Button>
        </>
      }
    >
      {/* Mavjud bloklar */}
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        <button
          onClick={() => setDraft({ ...EMPTY })}
          className={`flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-[12px] font-medium ${!draft.type ? "border-accent bg-accent-soft text-accent" : "border-line-strong text-muted"}`}
        >
          <Icon name="add" size={16} /> {t("New")}
        </button>
        {defs.map((d) => (
          <button
            key={d.type}
            onClick={() => {
              setErr(null);
              setDraft({ ...d });
            }}
            className={`flex h-8 max-w-48 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium ${draft.type === d.type ? "border-accent bg-accent-soft text-text" : "border-line-strong text-muted"}`}
          >
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
            <span className="truncate">{d.label}</span>
          </button>
        ))}
      </div>

      {!draft.type && (
        <div>
          <span className="field-label">{t("Start from a template")}</span>
          <div className="grid grid-cols-3 gap-1.5">
            {TEMPLATES.map((tp) => (
              <button
                key={tp.title}
                onClick={() => {
                  const { title: _title, icon: _icon, ...def } = tp;
                  void _title;
                  void _icon;
                  setErr(null);
                  setDraft({ ...def, type: "" });
                }}
                className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-left text-[12px] hover:border-accent hover:bg-accent-soft"
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-white" style={{ background: tp.color }}>
                  <Icon name={tp.icon} size={14} />
                </span>
                <span className="truncate">{t(tp.title)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <BlockPreview def={draft} />

      <label className="block">
        <span className="field-label">{t("Block label")}</span>
        <input ref={labelRef} className="field" value={draft.label} onChange={(e) => set({ label: e.target.value })} placeholder="masalan: toast %s marta %n" />
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
          {t("Add parameter:")}
          {(
            [
              ["s", t("%s text")],
              ["n", t("%n number")],
              ["b", t("%b yes/no")],
              ["c", t("%c colour")],
              ["v", t("%v variable")],
              ["w", t("%w widget")],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" onClick={() => insertParam(k)} className="rounded-md border border-line-strong px-1.5 py-0.5 font-mono text-[11px] text-text hover:bg-panel-3">
              {l}
            </button>
          ))}
        </span>
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <span className="field-label">{t("Shape")}</span>
          <div className="flex rounded-md bg-panel-3 p-[3px]">
            {(
              [
                ["statement", t("Statement")],
                ["cblock", t("C-block")],
                ["reporter", t("Value")],
                ["boolean", t("Condition")],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                onClick={() => set({ shape: v })}
                className={`flex-1 rounded-md py-1.5 text-[12px] font-medium ${draft.shape === v ? "bg-panel text-text shadow-card" : "text-muted"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        {draft.shape === "reporter" ? (
          <label className="block">
            <span className="field-label">{t("Result type")}</span>
            <select className="field" value={draft.output} onChange={(e) => set({ output: e.target.value })}>
              <option value="any">{t("Any")}</option>
              <option value="text">{t("Text (String)")}</option>
              <option value="num">{t("Number (num)")}</option>
            </select>
          </label>
        ) : (
          <div>
            <span className="field-label">{t("Color")}</span>
            <ColorRow value={draft.color} onChange={(c) => set({ color: c })} />
          </div>
        )}
      </div>
      {draft.shape === "reporter" && (
        <div>
          <span className="field-label">{t("Color")}</span>
          <ColorRow value={draft.color} onChange={(c) => set({ color: c })} />
        </div>
      )}

      <label className="block">
        <span className="field-label">
          {t("Dart code")} {params.length > 0 && <span className="font-normal text-muted">— {params.map((p, i) => `%${i + 1} = ${KIND_LABEL[p.kind === "field" ? p.fieldKind : p.valueKind] ?? p.valueKind}`).join(", ")}</span>}
        </span>
        <CodeArea value={draft.code} onChange={(code) => set({ code })} rows={5} />
        <span className="mt-1 block text-[12px] text-muted">
          {draft.shape === "cblock"
            ? t("Dart statements; write %do where the inner blocks go (and %else for a second slot).")
            : draft.shape === "statement"
              ? t("One or more Dart statements.")
              : t("A single Dart expression (returns a value).")}{" "}
          {t("Screen variables, widget names, `context` and `setState` can be used.")}
        </span>
      </label>

      <label className="block">
        <span className="field-label">{t("Imports (optional)")}</span>
        <CodeArea value={draft.imports} onChange={(imports) => set({ imports })} rows={2} placeholder="import 'dart:math' as math;" />
        <span className="mt-1 block text-[12px] text-muted">{t("Only `dart:` and `package:flutter/` libraries. pub.dev packages are coming later.")}</span>
      </label>

      {err && <p className="text-[13px] text-danger">{err}</p>}
      {confirmDel && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px]">
          <span className="flex-1">
            {t("Delete this block?")}{usage > 0 && " " + t("It is used in {n} places — those blocks will stop working.", { n: usage })}
          </span>
          <Button variant="ghost" onClick={() => setConfirmDel(false)}>
            {t("None")}
          </Button>
          <Button variant="danger" onClick={remove}>
            {t("Yes")}
          </Button>
        </div>
      )}
    </Modal>
  );
}

function ColorRow({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5 py-1">
      {COLORS.map((c) => (
        <button
          key={c}
          aria-label={c}
          onClick={() => onChange(c)}
          className={`h-7 w-7 rounded-full ${value === c ? "ring-2 ring-accent ring-offset-2" : ""}`}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

/** Monospace matn maydoni: Tab — 2 bo'sh joy. */
function CodeArea({
  value,
  onChange,
  rows,
  placeholder,
  autoFocus,
  areaRef,
}: {
  value: string;
  onChange: (v: string) => void;
  rows: number;
  placeholder?: string;
  autoFocus?: boolean;
  areaRef?: React.Ref<HTMLTextAreaElement>;
}) {
  return (
    <textarea
      ref={areaRef}
      rows={rows}
      autoFocus={autoFocus}
      spellCheck={false}
      autoCapitalize="off"
      autoCorrect="off"
      placeholder={placeholder}
      className="field !h-auto resize-y py-2 font-mono text-[12.5px] leading-relaxed"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        e.preventDefault();
        const t = e.currentTarget;
        const { selectionStart: a, selectionEnd: b } = t;
        onChange(value.slice(0, a) + "  " + value.slice(b));
        requestAnimationFrame(() => t.setSelectionRange(a + 2, a + 2));
      }}
    />
  );
}

/** "Dart code" bloki uchun muharrir: ekrandagi nomlarni bosib qo'shish mumkin. */
export function CodeEditModal({ value, onSave, onClose }: { value: string; onSave: (v: string) => void; onClose: () => void }) {
  const screen = useScreen();
  const [code, setCode] = useState(value);
  const ref = useRef<HTMLTextAreaElement>(null);
  const names = [
    ...screen.variables.map((v) => v.name),
    ...[...walk(screen.root)].filter((n) => n.id !== screen.root.id).map((n) => n.name),
    "context",
    "setState(() {});",
  ];
  const insert = (t: string) => {
    const el = ref.current;
    const a = el?.selectionStart ?? code.length;
    const b = el?.selectionEnd ?? a;
    setCode(code.slice(0, a) + t + code.slice(b));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(a + t.length, a + t.length);
    });
  };
  return (
    <Modal
      title={t("Dart code")}
      onClose={onClose}
      width={600}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button
            variant="primary"
            icon="check"
            onClick={() => {
              onSave(code);
              onClose();
            }}
          >
            {t("Save")}
          </Button>
        </>
      }
    >
      <CodeArea areaRef={ref} value={code} onChange={setCode} rows={9} autoFocus placeholder={"debugPrint('Salom');"} />
      <div>
        <span className="field-label">{t("Names (tap to insert)")}</span>
        <div className="flex flex-wrap gap-1.5">
          {names.map((n) => (
            <button key={n} onClick={() => insert(n)} className="rounded-md border border-line-strong px-1.5 py-0.5 font-mono text-[11.5px] hover:bg-panel-3">
              {n}
            </button>
          ))}
        </div>
      </div>
      <p className="flex items-start gap-1.5 text-[12px] text-muted">
        <Icon name="info" size={16} className="shrink-0" />
        {t("This code doesn't run in the live preview — it runs in the APK and the exported project. Invalid code makes the APK build fail.")}
      </p>
    </Modal>
  );
}

