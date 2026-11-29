"use client";

import { useState } from "react";

import { execTool } from "@/lib/agent/tools";
import { t } from "@/lib/i18n";
import { findNode, newId } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Button, Icon, Modal } from "../ui";

type FieldKind = "text" | "email" | "phone" | "number" | "password" | "multiline" | "dropdown" | "date" | "checkbox" | "switch";

interface FormField {
  id: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  options: string;
}

const KINDS: [FieldKind, string, string][] = [
  ["text", "Text", "short_text"],
  ["email", "Email", "alternate_email"],
  ["phone", "Phone", "call"],
  ["number", "Number", "pin"],
  ["password", "Password", "password"],
  ["multiline", "Long text", "notes"],
  ["dropdown", "Dropdown", "arrow_drop_down_circle"],
  ["date", "Date", "calendar_month"],
  ["checkbox", "Checkbox", "check_box"],
  ["switch", "Switch", "toggle_on"],
];

type Submit = "message" | "collection" | "api";

const field = (label: string, kind: FieldKind, required = true): FormField => ({ id: newId(), label, kind, required, options: "" });

/** "Name" → "nameField": a widget name from a label (latin letters, unique within the form). */
function nameOf(label: string, used: Set<string>, suffix: string): string {
  const latin = label
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9 ]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => (i === 0 ? w[0].toLowerCase() + w.slice(1) : w[0].toUpperCase() + w.slice(1)))
    .join("");
  let base = (/^[a-z]/.test(latin) ? latin : `field${latin}`) + suffix;
  if (base.length > 28) base = base.slice(0, 28);
  let name = base;
  for (let i = 2; used.has(name); i++) name = `${base}${i}`;
  used.add(name);
  return name;
}

const q = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

/** Builds the UI script and the submit logic (FlutScript) of a form. */
export function buildForm(o: { title: string; fields: FormField[]; button: string; submit: Submit; collection: string; url: string; done: string; form: string; taken: Set<string> }) {
  const used = new Set(o.taken);
  const form = nameOf(o.form || "form", used, "");
  const btn = nameOf(`${form} send`, used, "Btn");
  const lines = [`card ${form} round=20 elevation=0 padding=20`, `  column ${form}Col spacing=12 crossAxis=stretch`];
  if (o.title.trim()) lines.push(`    text ${nameOf(`${form} title`, used, "")} ${q(o.title.trim())} fontSize=20 weight=w700`);
  for (const f of o.fields) {
    const label = f.label.trim() || t("Field");
    switch (f.kind) {
      case "checkbox":
      case "switch":
        lines.push(`    ${f.kind} ${nameOf(label, used, "Check")} label=${q(label)}`);
        break;
      case "dropdown":
        lines.push(`    dropdown ${nameOf(label, used, "Pick")} ${q(f.options || "A, B, C")} hint=${q(label)}`);
        break;
      case "date":
        lines.push(`    datefield ${nameOf(label, used, "Date")} ${q(label)}`);
        break;
      default: {
        const rule = f.kind === "email" ? "email" : f.kind === "phone" ? "phone" : f.kind === "number" ? "number" : f.kind === "password" ? "minlen" : f.required ? "required" : "none";
        const extra = [
          f.kind === "email" ? "keyboard=email prefixIcon=email" : "",
          f.kind === "phone" ? "keyboard=phone prefixIcon=phone" : "",
          f.kind === "number" ? "keyboard=number" : "",
          f.kind === "password" ? "obscure=true prefixIcon=lock minLen=8" : "",
          f.kind === "multiline" ? "lines=4" : "",
          rule !== "none" ? `validate=${rule}` : "",
        ]
          .filter(Boolean)
          .join(" ");
        lines.push(`    textfield ${nameOf(label, used, "Field")} label=${q(label)}${extra ? ` ${extra}` : ""}`);
      }
    }
  }
  lines.push(`    button ${btn} ${q(o.button.trim() || t("Send"))} icon=send w=fill height=50`);

  const logic = [`if form_valid(${form}):`, `  data = form_data(${form})`];
  if (o.submit === "collection" && o.collection) logic.push(`  list_add(data, ${o.collection})`);
  if (o.submit === "api" && o.url.trim()) logic.push(`  resp = http_request(POST, ${q(o.url.trim())}, data)`);
  logic.push(`  snackbar(${q(o.done.trim() || t("Sent!"))})`, `  form_clear(${form})`, `else:`, `  snackbar(${q(t("Please fix the marked fields"))})`);
  return { ui: lines.join("\n"), logic: logic.join("\n"), button: btn, form };
}

export function FormBuilderModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const [title, setTitle] = useState(t("Sign up"));
  const [fields, setFields] = useState<FormField[]>([field(t("Full name"), "text"), field("Email", "email"), field(t("Phone"), "phone"), field(t("I agree to the terms"), "checkbox", false)]);
  const [button, setButton] = useState(t("Send"));
  const [submit, setSubmit] = useState<Submit>("message");
  const [collection, setCollection] = useState(project.collections?.[0]?.name ?? "");
  const [url, setUrl] = useState("");
  const [done, setDone] = useState(t("Sent!"));
  const [err, setErr] = useState<string | null>(null);

  const set = (id: string, patch: Partial<FormField>) => setFields((l) => l.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const move = (i: number, d: number) =>
    setFields((l) => {
      const n = [...l];
      const j = i + d;
      if (j < 0 || j >= n.length) return l;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });

  const create = () => {
    const st = useEditor.getState();
    const s = st.project!.screens.find((x) => x.id === st.screenId)!;
    const taken = new Set<string>();
    for (const sc of st.project!.screens) (function walk(n: { name: string; children: { name: string; children: unknown[] }[] }) {
      taken.add(n.name);
      n.children.forEach((c) => walk(c as never));
    })(sc.root as never);
    const f = buildForm({ title, fields, button, submit, collection, url, done, form: "signupForm", taken });
    const sel = st.selectedId ? findNode(s, st.selectedId) : null;
    const parent = sel && ["column", "container", "card", "stack", "listview"].includes(sel.type) ? sel.name : undefined;
    const tag = `form:${newId()}`;
    const a = execTool("add_ui_script", { script: f.ui, ...(parent ? { parent } : {}) }, tag);
    if (!a.ok) return setErr(String(a.result));
    const b = execTool("set_event_script", { widget: f.button, event: "pressed", script: f.logic }, tag);
    if (!b.ok) return setErr(String(b.result));
    st.log(`✓ ${t("Form created: {name}", { name: f.form })}`);
    onClose();
  };

  return (
    <Modal title={t("Form builder")} onClose={onClose} width={620}>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-[12px] text-muted">
          {t("Title")}
          <input className="mt-1 h-9 w-full rounded-md border border-line bg-panel px-2.5 text-[13px] text-text" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="text-[12px] text-muted">
          {t("Button")}
          <input className="mt-1 h-9 w-full rounded-md border border-line bg-panel px-2.5 text-[13px] text-text" value={button} onChange={(e) => setButton(e.target.value)} />
        </label>
      </div>
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Fields")}</div>
        {fields.map((f, i) => (
          <div key={f.id} className="flex items-center gap-1.5 rounded-lg border border-line bg-panel-2 p-1.5">
            <div className="flex flex-col">
              <button className="text-faint hover:text-text" onClick={() => move(i, -1)} title={t("Up")}>
                <Icon name="keyboard_arrow_up" size={16} />
              </button>
              <button className="text-faint hover:text-text" onClick={() => move(i, 1)} title={t("Down")}>
                <Icon name="keyboard_arrow_down" size={16} />
              </button>
            </div>
            <input className="h-8 min-w-0 flex-1 rounded-md border border-line bg-panel px-2 text-[13px]" value={f.label} onChange={(e) => set(f.id, { label: e.target.value })} />
            <select className="h-8 rounded-md border border-line bg-panel px-1.5 text-[12.5px]" value={f.kind} onChange={(e) => set(f.id, { kind: e.target.value as FieldKind })}>
              {KINDS.map(([k, label]) => (
                <option key={k} value={k}>
                  {t(label)}
                </option>
              ))}
            </select>
            {f.kind === "dropdown" ? (
              <input className="h-8 w-36 rounded-md border border-line bg-panel px-2 text-[12.5px]" placeholder={t("Options: A, B, C")} value={f.options} onChange={(e) => set(f.id, { options: e.target.value })} />
            ) : (
              ["text", "multiline"].includes(f.kind) && (
                <label className="flex items-center gap-1 text-[12px] text-muted">
                  <input type="checkbox" checked={f.required} onChange={(e) => set(f.id, { required: e.target.checked })} /> {t("Required")}
                </label>
              )
            )}
            <button className="grid h-8 w-8 place-items-center rounded-md text-faint hover:bg-panel hover:text-danger" onClick={() => setFields((l) => l.filter((x) => x.id !== f.id))} title={t("Delete")}>
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
        <Button icon="add" onClick={() => setFields((l) => [...l, field(t("New field"), "text")])}>
          {t("Add field")}
        </Button>
      </div>
      <div className="space-y-2 rounded-xl border border-line p-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-faint">{t("On submit (after the check passes)")}</div>
        <div className="flex flex-wrap gap-3 text-[13px]">
          {(
            [
              ["message", t("Show a message")],
              ["collection", t("Save to a CMS collection")],
              ["api", t("Send to an API (POST JSON)")],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-1.5">
              <input type="radio" checked={submit === k} onChange={() => setSubmit(k)} /> {label}
            </label>
          ))}
        </div>
        {submit === "collection" &&
          ((project.collections ?? []).length ? (
            <select className="h-9 w-full rounded-md border border-line bg-panel px-2 text-[13px]" value={collection} onChange={(e) => setCollection(e.target.value)}>
              {(project.collections ?? []).map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          ) : (
            <p className="text-[12px] text-amber-700">{t("No collections yet — create one in Data & assets.")}</p>
          ))}
        {submit === "api" && (
          <input className="h-9 w-full rounded-md border border-line bg-panel px-2.5 text-[13px]" placeholder="https://api.example.com/leads" value={url} onChange={(e) => setUrl(e.target.value)} />
        )}
        <label className="block text-[12px] text-muted">
          {t("Success message")}
          <input className="mt-1 h-9 w-full rounded-md border border-line bg-panel px-2.5 text-[13px] text-text" value={done} onChange={(e) => setDone(e.target.value)} />
        </label>
      </div>
      {err && <p className="rounded-md bg-red-50 p-2 text-[12px] text-red-700">{err}</p>}
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>{t("Cancel")}</Button>
        <Button icon="dynamic_form" variant="primary" disabled={!fields.length} onClick={create}>
          {t("Create form")}
        </Button>
      </div>
    </Modal>
  );
}
