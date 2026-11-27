"use client";

// Block Maker: foydalanuvchi o'z blokini yaratadi (yozuv + parametrlar + Dart shabloni)
// va kod muharriri ("Dart code" bloklari uchun).
import { useMemo, useRef, useState } from "react";

import { customSpec } from "@/lib/catalog";
import { walk, walkBlocks, type CustomBlockDef } from "@/lib/model";
import { useEditor, useScreen } from "@/lib/store";

import { Button, Icon, Modal } from "../ui";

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

const KIND_LABEL: Record<string, string> = { text: "matn", num: "son", bool: "ha/yo'q" };

/** Blokning HTML ko'rinishi (Block Maker oldindan ko'rish). */
function BlockPreview({ def }: { def: CustomBlockDef }) {
  const spec = customSpec(def);
  const shapeCls =
    def.shape === "statement" ? "rounded-[3px]" : def.shape === "boolean" ? "rounded-[3px] [clip-path:polygon(10px_0,calc(100%-10px)_0,100%_50%,calc(100%-10px)_100%,10px_100%,0_50%)] px-4" : "rounded-full px-3";
  return (
    <div className="dots grid min-h-20 place-items-center rounded-xl border border-line p-4">
      <div className={`flex min-h-8 flex-wrap items-center gap-1.5 px-2 py-1 text-[12px] font-semibold text-white shadow-card ${shapeCls}`} style={{ background: def.color }}>
        {spec.parts.length === 0 && <span className="opacity-70">blok yozuvi</span>}
        {spec.parts.map((p, i) =>
          p.kind === "label" ? (
            <span key={i}>{p.text}</span>
          ) : (
            <span
              key={i}
              className={`min-w-7 bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#555] ${p.valueKind === "num" ? "rounded-full" : p.valueKind === "bool" ? "rounded-sm" : "rounded-[3px]"}`}
            >
              {KIND_LABEL[p.valueKind]}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

export function BlockMakerModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const mutate = useEditor((s) => s.mutate);
  const defs = project.customBlocks ?? [];
  const [draft, setDraft] = useState<CustomBlockDef>(() => (defs[0] ? { ...defs[0] } : { ...EMPTY }));
  const [err, setErr] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const labelRef = useRef<HTMLInputElement>(null);

  const params = useMemo(() => customSpec(draft).parts.filter((p) => p.kind === "input"), [draft]);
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

  const insertParam = (k: "s" | "n" | "b") => {
    const el = labelRef.current;
    const pos = el?.selectionStart ?? draft.label.length;
    const token = `${pos > 0 && draft.label[pos - 1] !== " " ? " " : ""}%${k}`;
    set({ label: draft.label.slice(0, pos) + token + draft.label.slice(pos) });
  };

  const save = () => {
    if (!draft.label.trim()) return setErr("Blok yozuvini kiriting");
    if (!draft.code.trim()) return setErr("Dart kodini kiriting");
    const max = params.length;
    const used = [...draft.code.matchAll(/%(\d+)/g)].map((m) => Number(m[1]));
    if (used.some((i) => i < 1 || i > max)) return setErr(`Kodda faqat %1 … %${max || 1} ishlatilishi mumkin`);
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
              O&apos;chirish
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Yopish
          </Button>
          <Button variant="primary" icon="check" onClick={save}>
            {draft.type ? "Saqlash" : "Yaratish"}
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
          <Icon name="add" size={16} /> Yangi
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

      <BlockPreview def={draft} />

      <label className="block">
        <span className="field-label">Blok yozuvi</span>
        <input ref={labelRef} className="field" value={draft.label} onChange={(e) => set({ label: e.target.value })} placeholder="masalan: toast %s marta %n" />
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
          Parametr qo&apos;shish:
          {(
            [
              ["s", "%s matn"],
              ["n", "%n son"],
              ["b", "%b ha/yo'q"],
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
          <span className="field-label">Shakl</span>
          <div className="flex rounded-[10px] bg-panel-3 p-[3px]">
            {(
              [
                ["statement", "Buyruq"],
                ["reporter", "Qiymat"],
                ["boolean", "Shart"],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                onClick={() => set({ shape: v })}
                className={`flex-1 rounded-[8px] py-1.5 text-[12px] font-medium ${draft.shape === v ? "bg-panel text-text shadow-card" : "text-muted"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        {draft.shape === "reporter" ? (
          <label className="block">
            <span className="field-label">Natija turi</span>
            <select className="field" value={draft.output} onChange={(e) => set({ output: e.target.value })}>
              <option value="any">Istalgan</option>
              <option value="text">Matn (String)</option>
              <option value="num">Son (num)</option>
            </select>
          </label>
        ) : (
          <div>
            <span className="field-label">Rang</span>
            <ColorRow value={draft.color} onChange={(c) => set({ color: c })} />
          </div>
        )}
      </div>
      {draft.shape === "reporter" && (
        <div>
          <span className="field-label">Rang</span>
          <ColorRow value={draft.color} onChange={(c) => set({ color: c })} />
        </div>
      )}

      <label className="block">
        <span className="field-label">
          Dart kodi {params.length > 0 && <span className="font-normal text-muted">— {params.map((p, i) => `%${i + 1} = ${KIND_LABEL[p.valueKind]}`).join(", ")}</span>}
        </span>
        <CodeArea value={draft.code} onChange={(code) => set({ code })} rows={5} />
        <span className="mt-1 block text-[12px] text-muted">
          {draft.shape === "statement" ? "Bir yoki bir necha Dart buyrug'i." : "Bitta Dart ifodasi (qiymat qaytaradi)."} Ekran o&apos;zgaruvchilari va widget nomlari, `context` va `setState` ishlatilishi mumkin.
        </span>
      </label>

      <label className="block">
        <span className="field-label">Importlar (ixtiyoriy)</span>
        <CodeArea value={draft.imports} onChange={(imports) => set({ imports })} rows={2} placeholder="import 'dart:math' as math;" />
        <span className="mt-1 block text-[12px] text-muted">Faqat `dart:` va `package:flutter/` kutubxonalari. pub.dev paketlari keyingi bosqichda.</span>
      </label>

      {err && <p className="text-[13px] text-danger">{err}</p>}
      {confirmDel && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px]">
          <span className="flex-1">
            Blok o&apos;chirilsinmi?{usage > 0 && ` U ${usage} joyda ishlatilgan — o'sha bloklar ishlamay qoladi.`}
          </span>
          <Button variant="ghost" onClick={() => setConfirmDel(false)}>
            Yo&apos;q
          </Button>
          <Button variant="danger" onClick={remove}>
            Ha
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
      title="Dart kod"
      onClose={onClose}
      width={600}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor
          </Button>
          <Button
            variant="primary"
            icon="check"
            onClick={() => {
              onSave(code);
              onClose();
            }}
          >
            Saqlash
          </Button>
        </>
      }
    >
      <CodeArea areaRef={ref} value={code} onChange={setCode} rows={9} autoFocus placeholder={"debugPrint('Salom');"} />
      <div>
        <span className="field-label">Nomlar (bosib qo&apos;shing)</span>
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
        Bu kod jonli preview&apos;da bajarilmaydi — APK va eksport qilingan loyihada ishlaydi. Xato kod APK yig&apos;ishda xato beradi.
      </p>
    </Modal>
  );
}

