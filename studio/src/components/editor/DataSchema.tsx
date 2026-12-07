"use client";

import { useState } from "react";

import { t } from "@/lib/i18n";
import { validateIdentifier, type DataTypeDef, type DataTypeField, type EnumDef } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Button, Icon, IconButton, Modal } from "../ui";

const NO_TYPES: DataTypeDef[] = [];
const NO_ENUMS: EnumDef[] = [];
export const BASIC_TYPES = ["String", "int", "double", "bool", "DateTime", "Color", "ImagePath", "JSON"];

const pascal = (s: string) =>
  s
    .replace(/[^A-Za-z0-9]+(.)?/g, (_, c: string | undefined) => (c ? c.toUpperCase() : ""))
    .replace(/^[0-9]+/, "")
    .replace(/^./, (c) => c.toUpperCase()) || "Item";
const fieldName = (s: string) => {
  const n = s.replace(/[^A-Za-z0-9_]/g, "_");
  return /^[A-Za-z]/.test(n) ? n : `f${n}`;
};
const singular = (s: string) => s.replace(/ies$/, "y").replace(/([^s])s$/, "$1");

/** Data types (with fields) and enums from a JSON sample: nested objects become their own types. */
export function typesFromJson(rootName: string, json: unknown, taken: Set<string>): DataTypeDef[] {
  const out: DataTypeDef[] = [];
  const uniq = (name: string) => {
    let n = name;
    for (let i = 2; taken.has(n) || out.some((x) => x.name === n); i++) n = `${name}${i}`;
    return n;
  };
  const scalar = (v: unknown): string =>
    typeof v === "boolean" ? "bool" : typeof v === "number" ? (Number.isInteger(v) ? "int" : "double") : typeof v === "string" && /^\d{4}-\d\d-\d\d(T|$)/.test(v) ? "DateTime" : "String";
  const visit = (name: string, obj: Record<string, unknown>): string => {
    const typeName = uniq(name);
    const def: DataTypeDef = { name: typeName, fields: [] };
    out.push(def);
    for (const [k, v] of Object.entries(obj)) {
      const f: DataTypeField = { name: fieldName(k), type: "String" };
      if (v === null) f.nullable = true;
      else if (Array.isArray(v)) {
        f.list = true;
        const first = v.find((x) => x !== null);
        f.type = first && typeof first === "object" && !Array.isArray(first) ? visit(pascal(singular(k)), first as Record<string, unknown>) : first === undefined ? "String" : scalar(first);
      } else if (typeof v === "object") f.type = visit(pascal(k), v as Record<string, unknown>);
      else f.type = scalar(v);
      def.fields.push(f);
    }
    return typeName;
  };
  const obj = Array.isArray(json) ? json.find((x) => x && typeof x === "object") : json;
  if (!obj || typeof obj !== "object") throw new Error(t("Paste a JSON object or a list of objects"));
  visit(pascal(rootName), obj as Record<string, unknown>);
  return out;
}

/** Data Schema: the app's own data types and enums (FlutterFlow-style), exported as Dart classes. */
export default function DataSchema() {
  const types = useEditor((s) => s.project?.dataTypes) ?? NO_TYPES;
  const enums = useEditor((s) => s.project?.enums) ?? NO_ENUMS;
  const mutate = useEditor((s) => s.mutate);
  const [tab, setTab] = useState<"types" | "enums">("types");
  const [sel, setSel] = useState<string | null>(null);
  const [fromJson, setFromJson] = useState(false);
  const taken = new Set([...types.map((x) => x.name), ...enums.map((x) => x.name)]);
  const fresh = (base: string) => {
    let n = base;
    for (let i = 2; taken.has(n); i++) n = `${base}${i}`;
    return n;
  };

  const createType = () => {
    const name = fresh("NewType");
    mutate((p) => void (p.dataTypes = [...(p.dataTypes ?? []), { name, fields: [{ name: "id", type: "String" }] }]), "schema");
    setTab("types");
    setSel(name);
  };
  const createEnum = () => {
    const name = fresh("NewEnum");
    mutate((p) => void (p.enums = [...(p.enums ?? []), { name, values: ["first", "second"] }]), "schema");
    setTab("enums");
    setSel(name);
  };

  const list = tab === "types" ? types : enums;
  const current = tab === "types" ? types.find((x) => x.name === sel) : undefined;
  const currentEnum = tab === "enums" ? enums.find((x) => x.name === sel) : undefined;

  return (
    <div className="flex min-w-0 flex-1">
      <aside className="flex w-[280px] shrink-0 flex-col border-r border-line">
        <div className="flex h-12 items-center gap-2 px-4">
          <span className="flex-1 text-[14px] font-semibold">{t("Data Schema")}</span>
          <IconButton icon="add" title={tab === "types" ? t("New data type") : t("New enum")} onClick={tab === "types" ? createType : createEnum} />
        </div>
        <div className="mx-3 mb-2 flex rounded-lg bg-panel-3 p-0.5 text-[12.5px] font-medium">
          {(
            [
              ["types", t("Data Types")],
              ["enums", t("Enums")],
            ] as const
          ).map(([k, label]) => (
            <button key={k} onClick={() => (setTab(k), setSel(null))} className={`h-8 flex-1 rounded-md ${tab === k ? "bg-panel text-text shadow-[var(--sh-card)]" : "text-muted"}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 space-y-0.5 overflow-auto px-2 pb-3">
          {list.map((x) => (
            <button
              key={x.name}
              onClick={() => setSel(x.name)}
              className={`flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] ${sel === x.name ? "bg-accent-soft text-accent-ink" : "hover:bg-panel-3"}`}
            >
              <Icon name={tab === "types" ? "data_object" : "format_list_bulleted"} size={17} className="text-muted" />
              <span className="flex-1 truncate font-mono text-[12.5px]">{x.name}</span>
              <span className="text-[11px] text-faint">{"fields" in x ? x.fields.length : x.values.length}</span>
            </button>
          ))}
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-auto">
        {current ? (
          <TypeEditor key={current.name} def={current} types={types} enums={enums} onRenamed={setSel} onDeleted={() => setSel(null)} />
        ) : currentEnum ? (
          <EnumEditor key={currentEnum.name} def={currentEnum} taken={taken} onRenamed={setSel} onDeleted={() => setSel(null)} />
        ) : (
          <div className="grid h-full place-items-center p-8">
            <div className="flex max-w-[360px] flex-col items-center gap-3 text-center">
              <div className="grid h-20 w-20 place-items-center rounded-2xl bg-accent-soft">
                <Icon name={tab === "types" ? "schema" : "format_list_bulleted"} size={40} className="text-accent" />
              </div>
              <div className="text-[15px] font-semibold">{list.length ? t("Choose one on the left") : tab === "types" ? t("No data types yet") : t("No enums yet")}</div>
              <p className="text-[12.5px] leading-relaxed text-muted">
                {tab === "types"
                  ? t("A data type is the shape of your data (a Product has a title, a price, tags…). The exported app gets a Dart class with fromJson and toJson for each one.")
                  : t("An enum is a fixed set of choices, like an order status: pending, paid, shipped.")}
              </p>
              {tab === "types" ? (
                <>
                  <Button variant="primary" icon="add" onClick={createType}>
                    {t("Create new data type")}
                  </Button>
                  <Button icon="data_object" onClick={() => setFromJson(true)}>
                    {t("Create data type from JSON")}
                  </Button>
                </>
              ) : (
                <Button variant="primary" icon="add" onClick={createEnum}>
                  {t("Create new enum")}
                </Button>
              )}
            </div>
          </div>
        )}
      </main>
      {fromJson && (
        <FromJsonModal
          taken={taken}
          onClose={() => setFromJson(false)}
          onCreate={(defs) => {
            mutate((p) => void (p.dataTypes = [...(p.dataTypes ?? []), ...defs]), "schema");
            setFromJson(false);
            setTab("types");
            setSel(defs[0]?.name ?? null);
          }}
        />
      )}
    </div>
  );
}

function NameField({ value, taken, onRename }: { value: string; taken: Set<string>; onRename: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [err, setErr] = useState<string | null>(null);
  const commit = () => {
    const v = draft.trim();
    if (v === value) return setErr(null);
    const e = validateIdentifier(v) ?? (!/^[A-Z]/.test(v) ? t("Type names start with a capital letter") : taken.has(v) ? t("This name is taken") : null);
    setErr(e);
    if (!e) onRename(v);
  };
  return (
    <div>
      <input className="field !h-10 font-mono !text-[15px] font-semibold" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />
      {err && <p className="mt-1 text-[12px] text-danger">{err}</p>}
    </div>
  );
}

function TypeEditor({ def, types, enums, onRenamed, onDeleted }: { def: DataTypeDef; types: DataTypeDef[]; enums: EnumDef[]; onRenamed: (n: string) => void; onDeleted: () => void }) {
  const mutate = useEditor((s) => s.mutate);
  const taken = new Set([...types.map((x) => x.name), ...enums.map((x) => x.name)]);
  const edit = (fn: (d: DataTypeDef) => void) =>
    mutate((p) => {
      const d = (p.dataTypes ?? []).find((x) => x.name === def.name);
      if (d) fn(d);
    }, "schema");
  const usedBy = types.filter((x) => x.name !== def.name && x.fields.some((f) => f.type === def.name)).map((x) => x.name);

  const rename = (to: string) => {
    mutate((p) => {
      for (const d of p.dataTypes ?? []) {
        if (d.name === def.name) d.name = to;
        for (const f of d.fields) if (f.type === def.name) f.type = to;
      }
    }, "schema");
    onRenamed(to);
  };
  const addField = () =>
    edit((d) => {
      let n = "field";
      for (let i = 2; d.fields.some((f) => f.name === n); i++) n = `field${i}`;
      d.fields.push({ name: n, type: "String" });
    });

  return (
    <div className="mx-auto max-w-[760px] space-y-5 p-6">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <div className="field-label">{t("Data type name")}</div>
          <NameField value={def.name} taken={taken} onRename={rename} />
        </div>
        <Button
          icon="delete"
          className="mt-6"
          onClick={() => {
            if (usedBy.length && !confirm(t("{names} use this type. Delete it anyway? Their fields become text.", { names: usedBy.join(", ") }))) return;
            mutate((p) => {
              p.dataTypes = (p.dataTypes ?? []).filter((x) => x.name !== def.name);
              for (const d of p.dataTypes) for (const f of d.fields) if (f.type === def.name) f.type = "String";
            }, "schema");
            onDeleted();
          }}
        >
          {t("Delete")}
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-line">
        <div className="grid grid-cols-[1fr_1fr_64px_74px_36px] items-center gap-2 border-b border-line bg-panel-2 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
          <span>{t("Field name")}</span>
          <span>{t("Type")}</span>
          <span className="text-center">{t("List")}</span>
          <span className="text-center">{t("Nullable")}</span>
          <span />
        </div>
        {def.fields.map((f, i) => (
          <FieldRow
            key={i}
            f={f}
            types={types.filter((x) => x.name !== def.name)}
            enums={enums}
            clash={(n) => def.fields.some((x, j) => j !== i && x.name === n)}
            onChange={(fn) => edit((d) => fn(d.fields[i]))}
            onDelete={() => edit((d) => void d.fields.splice(i, 1))}
          />
        ))}
        {def.fields.length === 0 && <p className="px-3 py-4 text-[12.5px] text-muted">{t("No fields yet.")}</p>}
        <button onClick={addField} className="flex h-10 w-full items-center gap-1.5 border-t border-line px-3 text-[12.5px] font-medium text-accent hover:bg-panel-2">
          <Icon name="add" size={17} />
          {t("Add field")}
        </button>
      </div>
      <p className="text-[12px] leading-relaxed text-muted">
        {t("In the exported app: lib/data_types.dart → class {name} with {name}.fromJson(map), toJson() and copyWith().", { name: def.name })}
      </p>
    </div>
  );
}

function FieldRow({
  f,
  types,
  enums,
  clash,
  onChange,
  onDelete,
}: {
  f: DataTypeField;
  types: DataTypeDef[];
  enums: EnumDef[];
  clash: (name: string) => boolean;
  onChange: (fn: (f: DataTypeField) => void) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(f.name);
  const [err, setErr] = useState<string | null>(null);
  const commit = () => {
    const v = name.trim();
    if (v === f.name) return setErr(null);
    const e = validateIdentifier(v) ?? (clash(v) ? t("This name is taken") : null);
    setErr(e);
    if (!e) onChange((x) => void (x.name = v));
  };
  return (
    <div className="grid grid-cols-[1fr_1fr_64px_74px_36px] items-start gap-2 border-b border-line px-3 py-2 last:border-b-0">
      <div>
        <input className="field !h-8 font-mono !text-[12.5px]" value={name} onChange={(e) => setName(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />
        {err && <p className="mt-1 text-[11px] text-danger">{err}</p>}
      </div>
      <select className="field !h-8 !text-[12.5px]" value={f.type} onChange={(e) => onChange((x) => void (x.type = e.target.value))}>
        <optgroup label={t("Basic")}>
          {BASIC_TYPES.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </optgroup>
        {types.length > 0 && (
          <optgroup label={t("Data Types")}>
            {types.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name}
              </option>
            ))}
          </optgroup>
        )}
        {enums.length > 0 && (
          <optgroup label={t("Enums")}>
            {enums.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <label className="grid h-8 place-items-center">
        <input type="checkbox" aria-label={t("List")} checked={!!f.list} onChange={(e) => onChange((x) => void (x.list = e.target.checked || undefined))} />
      </label>
      <label className="grid h-8 place-items-center">
        <input type="checkbox" aria-label={t("Nullable")} checked={!!f.nullable} disabled={!!f.list} onChange={(e) => onChange((x) => void (x.nullable = e.target.checked || undefined))} />
      </label>
      <IconButton icon="delete" title={t("Delete field")} size={30} onClick={onDelete} />
    </div>
  );
}

function EnumEditor({ def, taken, onRenamed, onDeleted }: { def: EnumDef; taken: Set<string>; onRenamed: (n: string) => void; onDeleted: () => void }) {
  const mutate = useEditor((s) => s.mutate);
  const [value, setValue] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const edit = (fn: (d: EnumDef) => void) =>
    mutate((p) => {
      const d = (p.enums ?? []).find((x) => x.name === def.name);
      if (d) fn(d);
    }, "schema");
  const add = () => {
    const v = value.trim();
    const e = validateIdentifier(v) ?? (def.values.includes(v) ? t("This name is taken") : null);
    setErr(e);
    if (e) return;
    edit((d) => d.values.push(v));
    setValue("");
  };
  return (
    <div className="mx-auto max-w-[560px] space-y-5 p-6">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <div className="field-label">{t("Enum name")}</div>
          <NameField
            value={def.name}
            taken={taken}
            onRename={(to) => {
              mutate((p) => {
                for (const e of p.enums ?? []) if (e.name === def.name) e.name = to;
                for (const d of p.dataTypes ?? []) for (const f of d.fields) if (f.type === def.name) f.type = to;
              }, "schema");
              onRenamed(to);
            }}
          />
        </div>
        <Button
          icon="delete"
          className="mt-6"
          onClick={() => {
            mutate((p) => {
              p.enums = (p.enums ?? []).filter((x) => x.name !== def.name);
              for (const d of p.dataTypes ?? []) for (const f of d.fields) if (f.type === def.name) f.type = "String";
            }, "schema");
            onDeleted();
          }}
        >
          {t("Delete")}
        </Button>
      </div>
      <div className="overflow-hidden rounded-xl border border-line">
        {def.values.map((v, i) => (
          <div key={v} className="flex h-10 items-center gap-2 border-b border-line px-3">
            <span className="w-6 text-[11px] tabular-nums text-faint">{i + 1}</span>
            <span className="flex-1 font-mono text-[13px]">{v}</span>
            <IconButton icon="arrow_upward" title={t("Move up")} size={28} disabled={i === 0} onClick={() => edit((d) => void d.values.splice(i - 1, 0, ...d.values.splice(i, 1)))} />
            <IconButton icon="delete" title={t("Delete")} size={28} onClick={() => edit((d) => void d.values.splice(i, 1))} />
          </div>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
          className="flex items-center gap-2 p-2"
        >
          <input className="field !h-8 font-mono !text-[12.5px]" placeholder={t("new_value")} value={value} onChange={(e) => setValue(e.target.value)} />
          <Button type="submit" icon="add" disabled={!value.trim()}>
            {t("Add")}
          </Button>
        </form>
      </div>
      {err && <p className="text-[12px] text-danger">{err}</p>}
    </div>
  );
}

function FromJsonModal({ taken, onClose, onCreate }: { taken: Set<string>; onClose: () => void; onCreate: (defs: DataTypeDef[]) => void }) {
  const [name, setName] = useState("Product");
  const [text, setText] = useState('{\n  "title": "Olma",\n  "price": 12.5,\n  "tags": ["meva"],\n  "seller": { "name": "Ali", "phone": "+998..." }\n}');
  let preview: DataTypeDef[] = [];
  let error: string | null = null;
  try {
    preview = typesFromJson(name || "Item", JSON.parse(text), taken);
  } catch (e) {
    error = e instanceof SyntaxError ? t("This is not valid JSON") : (e as Error).message;
  }
  return (
    <Modal
      title={t("Create data type from JSON")}
      onClose={onClose}
      width={620}
      footer={
        <Button variant="primary" icon="add" disabled={!!error || !preview.length} onClick={() => onCreate(preview)}>
          {preview.length > 1 ? t("Create {n} data types", { n: preview.length }) : t("Create data type")}
        </Button>
      }
    >
      <label className="mb-3 block">
        <span className="field-label">{t("Data type name")}</span>
        <input className="field font-mono" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="block">
        <span className="field-label">{t("A JSON sample (an object or a list of objects — e.g. an API answer)")}</span>
        <textarea className="field min-h-[180px] font-mono text-[12px]" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      </label>
      {error ? (
        <p className="mt-2 text-[12px] text-danger">{error}</p>
      ) : (
        <div className="mt-3 space-y-2">
          {preview.map((d) => (
            <div key={d.name} className="rounded-lg bg-panel-2 px-3 py-2 font-mono text-[12px]">
              <div className="font-semibold">{d.name}</div>
              <div className="text-muted">{d.fields.map((f) => `${f.name}: ${f.list ? `List<${f.type}>` : f.type}${f.nullable ? "?" : ""}`).join(", ")}</div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
