"use client";

// Data: CMS collections (Framer-style tables) and the asset manager (uploaded files).
// A collection is a global list in the app (same name); images use "asset:<name>".
import { useState } from "react";

import { t } from "@/lib/i18n";
import { dataUrlBytes, optimizeImage, squareIcon } from "@/lib/image";
import { validateIdentifier, walk, type Collection, type DataSource, type FieldType, type Project } from "@/lib/model";
import { downloadBlob, pickFile, pickFiles } from "@/lib/storage";
import { useEditor } from "@/lib/store";

import { Button, Icon, IconButton, Modal } from "../ui";
import { jsonRows, SourceEditor } from "./DataSources";
import Localization from "./Localization";

const TYPES: { v: FieldType; label: string; icon: string }[] = [
  { v: "text", label: "Text", icon: "title" },
  { v: "longtext", label: "Long text", icon: "notes" },
  { v: "number", label: "Number", icon: "tag" },
  { v: "bool", label: "Yes / no", icon: "toggle_on" },
  { v: "image", label: "Image", icon: "image" },
  { v: "date", label: "Date", icon: "event" },
  { v: "color", label: "Color", icon: "palette" },
];
const NO_COLLECTIONS: Collection[] = [];
const NO_ASSETS: { name: string; data: string; size: number }[] = [];

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

const NO_SOURCES: DataSource[] = [];
const NO_FOLDERS: string[] = [];

export default function DataManager() {
  const collections = useEditor((s) => s.project?.collections) ?? NO_COLLECTIONS;
  const [sel, setSel] = useState<string>(collections[0]?.name ?? "__cms");
  const [newName, setNewName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const mutate = useEditor((s) => s.mutate);
  const current = collections.find((c) => c.name === sel);
  const sources = useEditor((s) => s.project?.dataSources) ?? NO_SOURCES;
  const source = sources.find((d) => `__src:${d.name}` === sel);

  const create = (presetName?: string, presetFields?: { name: string; type: FieldType }[]) => {
    const n = (presetName ?? newName).trim();
    const p = useEditor.getState().project!;
    const e =
      validateIdentifier(n) ??
      ((p.collections ?? []).some((c) => c.name === n) || (p.globals ?? []).some((g) => g.name === n) ? t("This name is taken") : null);
    setErr(e);
    if (e) return;
    mutate((pp) => void (pp.collections = [...(pp.collections ?? []), { name: n, fields: presetFields ?? [{ name: "title", type: "text" }], items: [] }]));
    setSel(n);
    setNewName("");
  };

  return (
    <div className="flex min-w-0 flex-1">
      <aside className="flex w-64 shrink-0 flex-col border-r border-line bg-panel max-md:w-48">
        <div className="flex items-center justify-between px-4 pb-2 pt-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Collections (CMS)")}</span>
          <span className="rounded bg-accent-soft px-1.5 py-px text-[10px] font-semibold text-accent">CMS</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2">
          {collections.map((c) => (
            <button
              key={c.name}
              onClick={() => setSel(c.name)}
              className={`flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] ${sel === c.name ? "bg-accent-soft text-accent-ink" : "hover:bg-panel-3"}`}
            >
              <Icon name="table_chart" size={16} />
              <span className="flex-1 truncate">{c.name}</span>
              <span className="text-[11px] text-faint">{c.items.length}</span>
            </button>
          ))}
          <form
            className="mt-2 rounded-xl border border-accent/25 bg-accent-soft/40 p-2"
            onSubmit={(e) => {
              e.preventDefault();
              create();
            }}
          >
            <div className="flex gap-1.5">
              <input className="field !h-8 min-w-0 flex-1 bg-panel" placeholder={t("e.g. products")} value={newName} onChange={(e) => setNewName(e.target.value)} />
              <button
                type="submit"
                title={t("New collection")}
                className="flex h-8 shrink-0 items-center gap-1 rounded-lg bg-accent px-2.5 text-[12px] font-semibold text-accent-fg transition hover:brightness-110"
              >
                <Icon name="add" size={16} />
                <span>{t("Add")}</span>
              </button>
            </div>
            {err && <p className="pt-1.5 text-[11.5px] text-danger">{err}</p>}
          </form>
          <div className="mt-5 px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">{t("API sources (live)")}</div>
          {sources.map((d) => (
            <button
              key={d.name}
              onClick={() => setSel(`__src:${d.name}`)}
              className={`flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] ${sel === `__src:${d.name}` ? "bg-accent-soft text-accent-ink" : "hover:bg-panel-3"}`}
            >
              <Icon name="cloud_sync" size={16} />
              <span className="flex-1 truncate">{d.name}</span>
            </button>
          ))}
          <button
            onClick={() => {
              const p = useEditor.getState().project!;
              let n = "apiData";
              for (let i = 2; [...(p.dataSources ?? []), ...(p.collections ?? []), ...(p.globals ?? [])].some((x) => x.name === n); i++) n = `apiData${i}`;
              mutate((pp) => void (pp.dataSources = [...(pp.dataSources ?? []), { name: n, url: "https://jsonplaceholder.typicode.com/users", path: "" }]));
              setSel(`__src:${n}`);
            }}
            className="flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[12.5px] text-accent hover:bg-panel-3"
          >
            <Icon name="add" size={16} /> {t("New API source")}
          </button>
          <div className="mt-5 px-2 pb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Files")}</div>
          <button
            onClick={() => setSel("__assets")}
            className={`flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] ${sel === "__assets" ? "bg-accent-soft text-accent-ink" : "hover:bg-panel-3"}`}
          >
            <Icon name="perm_media" size={16} /> {t("Assets")}
          </button>
          <button
            onClick={() => setSel("__l10n")}
            className={`flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] ${sel === "__l10n" ? "bg-accent-soft text-accent-ink" : "hover:bg-panel-3"}`}
          >
            <Icon name="translate" size={16} /> {t("Translations")}
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-auto bg-bg">{sel === "__assets" ? <Assets /> : sel === "__l10n" ? <Localization /> : source ? <SourceEditor src={source} onRenamed={(n) => setSel(`__src:${n}`)} /> : current ? <CollectionTable c={current} onRenamed={setSel} /> : <Empty onCreate={create} />}</main>
    </div>
  );
}

function Empty({ onCreate }: { onCreate: (name?: string, fields?: { name: string; type: FieldType }[]) => void }) {
  return (
    <div className="grid h-full place-items-center p-8 text-center">
      <div className="max-w-md rounded-2xl border border-line bg-panel p-7 shadow-card">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-accent-soft text-accent">
          <Icon name="table_chart" size={26} />
        </span>
        <p className="mt-4 text-[16px] font-semibold">{t("Create a CMS collection")}</p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
          {t("Store products, posts, menus or any data like a spreadsheet — then connect it to a ListView with {item.field}.")}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button
            variant="primary"
            icon="add"
            onClick={() =>
              onCreate("products", [
                { name: "title", type: "text" },
                { name: "price", type: "number" },
                { name: "image", type: "image" },
              ])
            }
          >
            {t("Products")}
          </Button>
          <Button
            icon="article"
            onClick={() =>
              onCreate("posts", [
                { name: "title", type: "text" },
                { name: "body", type: "longtext" },
                { name: "date", type: "date" },
              ])
            }
          >
            {t("Posts")}
          </Button>
          <Button
            icon="people"
            onClick={() =>
              onCreate("contacts", [
                { name: "name", type: "text" },
                { name: "phone", type: "text" },
              ])
            }
          >
            {t("Contacts")}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Rows added / removed / changed between two versions (compared by content). */
function diff(a: Record<string, unknown>[], b: Record<string, unknown>[]) {
  const key = (r: Record<string, unknown>) => JSON.stringify(r);
  const sa = new Set(a.map(key));
  const sb = new Set(b.map(key));
  const added = b.filter((r) => !sa.has(key(r))).length;
  const removed = a.filter((r) => !sb.has(key(r))).length;
  const changed = Math.min(added, removed);
  return { added: added - changed, removed: removed - changed, changed };
}

const when = (at: number) => new Date(at).toLocaleString([], { dateStyle: "short", timeStyle: "short" });

/** Draft / published state of a collection, Publish, history with restore. */
function VersionBar({ c }: { c: Collection }) {
  const mutate = useEditor((s) => s.mutate);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const pub = c.published;
  const d = pub ? diff(pub.items, c.items) : null;
  const dirty = !pub || d!.added + d!.removed + d!.changed > 0;
  const edit = (fn: (x: Collection) => void) =>
    mutate((p) => {
      const x = (p.collections ?? []).find((y) => y.name === c.name);
      if (x) fn(x);
    });
  const publish = () => {
    edit((x) => {
      if (x.published) x.history = [x.published, ...(x.history ?? [])].slice(0, 15);
      x.published = { at: Date.now(), items: JSON.parse(JSON.stringify(x.items)) as Record<string, unknown>[], ...(note.trim() ? { note: note.trim() } : {}) };
    });
    setNote("");
  };
  const versions = [...(pub ? [{ ...pub, current: true }] : []), ...(c.history ?? []).map((h) => ({ ...h, current: false }))];
  return (
    <div className="mb-4 rounded-xl border border-line bg-panel">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-[12.5px]">
        <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium ${dirty ? "bg-amber-500/15 text-amber-700" : "bg-emerald-500/15 text-emerald-700"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${dirty ? "bg-amber-500" : "bg-emerald-500"}`} />
          {!pub ? t("Draft — not published yet") : dirty ? t("Draft has changes") : t("Published")}
        </span>
        {pub && dirty && d && (
          <span className="text-muted">
            {t("+{a} new · −{r} removed · ~{c} changed", { a: d.added, r: d.removed, c: d.changed })}
          </span>
        )}
        {pub && <span className="text-faint">{t("published {when}", { when: when(pub.at) })}</span>}
        <div className="flex-1" />
        <input className="field !h-8 !w-48 !text-[12px]" placeholder={t("Note (optional)")} value={note} onChange={(e) => setNote(e.target.value)} />
        <Button variant="primary" icon="publish" disabled={!dirty} onClick={publish}>
          {t("Publish")}
        </Button>
        <Button icon="history" disabled={!versions.length} onClick={() => setOpen(!open)}>
          {t("History")} {versions.length ? `(${versions.length})` : ""}
        </Button>
      </div>
      <p className="border-t border-line px-3 py-1.5 text-[11.5px] text-muted">
        {t("The studio preview and the Player show the draft. APK builds, exported code and web export use the published version.")}
      </p>
      {open && versions.length > 0 && (
        <div className="max-h-64 overflow-auto border-t border-line">
          {versions.map((v, i) => {
            const vd = diff(v.items, c.items);
            return (
              <div key={`${v.at}-${i}`} className="flex items-center gap-2 border-b border-line px-3 py-2 text-[12.5px] last:border-b-0">
                <Icon name={v.current ? "verified" : "schedule"} size={16} className={v.current ? "text-emerald-600" : "text-faint"} />
                <span className="font-medium">{when(v.at)}</span>
                {v.current && <span className="rounded bg-emerald-500/15 px-1.5 text-[11px] text-emerald-700">{t("live")}</span>}
                <span className="text-muted">{t("{n} rows", { n: v.items.length })}</span>
                {v.note && <span className="truncate italic text-muted">“{v.note}”</span>}
                <div className="flex-1" />
                <span className="text-[11.5px] text-faint">{t("vs draft: +{a} −{r} ~{c}", { a: vd.added, r: vd.removed, c: vd.changed })}</span>
                <Button
                  icon="restore"
                  onClick={() => {
                    if (!confirm(t("Replace the draft with this version? (The current draft is lost unless it was published.)"))) return;
                    edit((x) => void (x.items = JSON.parse(JSON.stringify(v.items)) as Record<string, unknown>[]));
                  }}
                >
                  {t("Restore to draft")}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CollectionTable({ c, onRenamed }: { c: Collection; onRenamed: (n: string) => void }) {
  const mutate = useEditor((s) => s.mutate);
  const assets = useEditor((s) => s.project?.assets) ?? NO_ASSETS;
  const [field, setField] = useState("");
  const [ftype, setFtype] = useState<FieldType>("text");
  const [editingRow, setEditingRow] = useState<number | null>(null);
  const [api, setApi] = useState(false);
  const [url, setUrl] = useState("https://dummyjson.com/products?limit=12");
  const [path, setPath] = useState("products");
  const [apiMsg, setApiMsg] = useState<string | null>(null);
  const loadApi = async () => {
    setApiMsg(t("Loading…"));
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = jsonRows(await res.json(), path);
      if (!rows.length) throw new Error(t("No rows at this path"));
      edit((x) => {
        const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => !validateIdentifier(k)).slice(0, 20);
        for (const k of keys) {
          if (x.fields.some((f) => f.name === k)) continue;
          const sample = rows.find((r) => r[k] !== undefined && r[k] !== null)?.[k];
          const type: FieldType = typeof sample === "number" ? "number" : typeof sample === "boolean" ? "bool" : typeof sample === "string" && /^https?:.*\.(png|jpe?g|webp|gif)|images|thumbnail/i.test(`${k} ${sample}`) ? "image" : "text";
          x.fields.push({ name: k, type });
        }
        // Nested values are kept as JSON text so {item.x} still shows something readable.
        x.items = rows.map((r) => Object.fromEntries(keys.map((k) => [k, r[k] !== null && typeof r[k] === "object" ? JSON.stringify(r[k]) : r[k]])));
      });
      setApiMsg(t("Loaded {n} rows", { n: rows.length }));
    } catch (e) {
      setApiMsg(`${t("Could not load")}: ${e instanceof Error ? e.message : String(e)} — ${t("the API must allow browser requests (CORS)")}`);
    }
  };
  const edit = (fn: (x: Collection) => void, key?: string) =>
    mutate((p) => {
      const x = (p.collections ?? []).find((y) => y.name === c.name);
      if (x) fn(x);
    }, key);

  const addField = () => {
    const n = field.trim();
    if (validateIdentifier(n) || c.fields.some((f) => f.name === n)) return;
    edit((x) => void x.fields.push({ name: n, type: ftype }));
    setField("");
  };
  const blank = (type: FieldType) => (type === "number" ? 0 : type === "bool" ? false : "");

  const exportJson = () => downloadBlob(`${c.name}.json`, new Blob([JSON.stringify(c.items, null, 2)], { type: "application/json" }));
  const importJson = async () => {
    const f = await pickFile(".json,.csv,application/json,text/csv");
    if (!f) return;
    const text = await f.text();
    let rows: Record<string, unknown>[] = [];
    if (f.name.endsWith(".csv")) {
      const [head, ...lines] = text.split(/\r?\n/).filter(Boolean);
      const cols = head.split(",").map((x) => x.trim());
      rows = lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v.trim()])));
    } else {
      const j = JSON.parse(text);
      rows = Array.isArray(j) ? j : [];
    }
    edit((x) => {
      for (const r of rows) for (const k of Object.keys(r)) if (!x.fields.some((f) => f.name === k) && !validateIdentifier(k)) x.fields.push({ name: k, type: typeof r[k] === "number" ? "number" : "text" });
      x.items.push(...rows);
    });
  };

  return (
    <div className="p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Icon name="table_chart" size={20} className="text-accent" />
        <input
          className="field !h-9 !w-48 font-semibold"
          defaultValue={c.name}
          onBlur={(e) => {
            const n = e.target.value.trim();
            if (!n || n === c.name || validateIdentifier(n)) return;
            edit((x) => void (x.name = n));
            onRenamed(n);
          }}
        />
        <span className="text-[12px] text-muted">{t("{n} rows · use as list \"{name}\"", { n: c.items.length, name: c.name })}</span>
        <div className="flex-1" />
        <Button icon="cloud_download" onClick={() => setApi(!api)}>
          {t("From API")}
        </Button>
        <Button icon="upload_file" onClick={importJson}>
          {t("Import JSON / CSV")}
        </Button>
        <Button icon="download" onClick={exportJson}>
          JSON
        </Button>
        <IconButton
          icon="delete"
          title={t("Delete collection")}
          onClick={() => {
            if (!confirm(t("Delete the collection \"{name}\" and all its rows?", { name: c.name }))) return;
            mutate((p) => void (p.collections = (p.collections ?? []).filter((x) => x.name !== c.name)));
          }}
        />
      </div>
      <VersionBar c={c} />
      {api && (
        <div className="mb-4 space-y-2 rounded-xl border border-line bg-panel p-3">
          <div className="flex flex-wrap gap-2">
            <input className="field !h-9 min-w-[240px] flex-1 font-mono text-[12px]" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
            <input className="field !h-9 !w-44 font-mono text-[12px]" value={path} onChange={(e) => setPath(e.target.value)} placeholder={t("path, e.g. data.items")} />
            <Button variant="primary" icon="download" onClick={loadApi}>
              {t("Load")}
            </Button>
          </div>
          <p className="text-[11.5px] text-muted">
            {apiMsg ?? t("JSON list (or column data like open-meteo \"hourly\") becomes rows; fields are created automatically.")}
          </p>
        </div>
      )}
      <div className="overflow-auto rounded-xl border border-line bg-panel">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="bg-panel-2 text-left">
              <th className="w-10 border-b border-line px-2 py-2 text-[11px] text-faint">#</th>
              {c.fields.map((f) => (
                <th key={f.name} className="min-w-[140px] border-b border-l border-line px-2 py-1.5">
                  <div className="flex items-center gap-1.5">
                    <Icon name={TYPES.find((x) => x.v === f.type)?.icon ?? "title"} size={14} className="text-faint" />
                    <span className="flex-1 font-mono text-[12px]">{f.name}</span>
                    <button
                      title={t("Delete field")}
                      className="text-faint hover:text-danger"
                      onClick={() =>
                        edit((x) => {
                          x.fields = x.fields.filter((y) => y.name !== f.name);
                          for (const it of x.items) delete it[f.name];
                        })
                      }
                    >
                      <Icon name="close" size={13} />
                    </button>
                  </div>
                </th>
              ))}
              <th className="w-16 border-b border-l border-line" />
            </tr>
          </thead>
          <tbody>
            {c.items.map((it, r) => (
              <tr key={r} className="group">
                <td className="border-b border-line px-2 text-[11px] text-faint">{r + 1}</td>
                {c.fields.map((f) => (
                  <td key={f.name} className="border-b border-l border-line p-0">
                    <Cell
                      type={f.type}
                      value={it[f.name]}
                      assets={assets.map((a) => a.name)}
                      onExpand={() => setEditingRow(r)}
                      onChange={(v) => edit((x) => void (x.items[r][f.name] = v), `${c.name}.${r}.${f.name}`)}
                    />
                  </td>
                ))}
                <td className="border-b border-l border-line px-1 text-center">
                  <div className="flex items-center justify-center gap-0.5">
                    <button
                      type="button"
                      title={t("Edit row")}
                      className="grid h-7 w-7 place-items-center rounded-md text-faint transition hover:bg-panel-3 hover:text-text"
                      onClick={() => setEditingRow(r)}
                    >
                      <Icon name="open_in_full" size={14} />
                    </button>
                    <button
                      type="button"
                      title={t("Delete")}
                      className="grid h-7 w-7 place-items-center rounded-md text-faint opacity-0 transition hover:bg-panel-3 hover:text-danger group-hover:opacity-100"
                      onClick={() => {
                        if (editingRow === r) setEditingRow(null);
                        edit((x) => void x.items.splice(r, 1));
                      }}
                    >
                      <Icon name="delete" size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button
          className="flex h-9 w-full items-center gap-1.5 px-3 text-[13px] text-accent hover:bg-panel-2"
          onClick={() => {
            const idx = c.items.length;
            edit((x) => void x.items.push(Object.fromEntries(x.fields.map((f) => [f.name, blank(f.type)]))));
            setEditingRow(idx);
          }}
        >
          <Icon name="add" size={16} /> {t("Add row")}
        </button>
      </div>
      {editingRow !== null && c.items[editingRow] && (
        <RowEditorModal
          collection={c}
          rowIndex={editingRow}
          assets={assets.map((a) => a.name)}
          onChange={(fieldName, v) => edit((x) => void (x.items[editingRow][fieldName] = v), `${c.name}.${editingRow}.${fieldName}`)}
          onNav={(next) => setEditingRow(next)}
          onClose={() => setEditingRow(null)}
        />
      )}
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          addField();
        }}
      >
        <input className="field !h-8 !w-44 font-mono" placeholder={t("new field, e.g. price")} value={field} onChange={(e) => setField(e.target.value)} />
        <select className="field !h-8 !w-36" value={ftype} onChange={(e) => setFtype(e.target.value as FieldType)}>
          {TYPES.map((x) => (
            <option key={x.v} value={x.v}>
              {t(x.label)}
            </option>
          ))}
        </select>
        <Button icon="add">{t("Add field")}</Button>
      </form>
      <p className="mt-4 rounded-lg bg-accent-soft px-3 py-2 text-[12px] leading-relaxed text-accent-ink">
        {t("In the app: list view → source")} <b>{c.name}</b>, {t("template text")} <code>{`{item.${c.fields[0]?.name ?? "title"}}`}</code>.{" "}
        {t("Blocks see it as a global list too (filter, add, count).")}
      </p>
    </div>
  );
}

function Cell({
  type,
  value,
  onChange,
  assets,
  onExpand,
}: {
  type: FieldType;
  value: unknown;
  onChange: (v: unknown) => void;
  assets: string[];
  onExpand: () => void;
}) {
  const base = "h-9 w-full bg-transparent px-2 outline-none focus:bg-accent-soft/40";
  if (type === "bool")
    return (
      <label className="flex h-9 items-center px-2">
        <input type="checkbox" checked={value === true || value === "true"} onChange={(e) => onChange(e.target.checked)} />
      </label>
    );
  if (type === "number") return <input type="number" className={base} value={String(value ?? "")} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} />;
  if (type === "date") return <input type="date" className={base} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
  if (type === "color")
    return (
      <div className="flex items-center gap-1.5 px-2">
        <input type="color" value={String(value || "#6366F1").slice(0, 7)} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-6 w-8" />
        <span className="font-mono text-[11px] text-muted">{String(value ?? "")}</span>
      </div>
    );
  if (type === "image") return <ImageCell value={String(value ?? "")} onChange={onChange} assets={assets} base={base} />;
  return (
    <div className="group/cell relative flex items-center">
      <input className={`${base} pr-7`} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />
      <button
        type="button"
        title={t("Expand editor")}
        onClick={onExpand}
        className="absolute right-1 grid h-6 w-6 place-items-center rounded text-faint opacity-0 transition hover:bg-panel-3 hover:text-text group-hover/cell:opacity-100"
      >
        <Icon name="open_in_full" size={13} />
      </button>
    </div>
  );
}

/** Spacious vertical editor for a single CMS row (comfortable multiline editing for long text & images). */
function RowEditorModal({
  collection,
  rowIndex,
  assets,
  onChange,
  onNav,
  onClose,
}: {
  collection: Collection;
  rowIndex: number;
  assets: string[];
  onChange: (field: string, value: unknown) => void;
  onNav: (next: number) => void;
  onClose: () => void;
}) {
  const row = collection.items[rowIndex] ?? {};
  const total = collection.items.length;
  return (
    <Modal
      title={`${collection.name} · #${rowIndex + 1} / ${total}`}
      width={580}
      onClose={onClose}
      footer={
        <>
          <div className="flex items-center gap-1">
            <IconButton icon="chevron_left" title={t("Previous row")} disabled={rowIndex <= 0} onClick={() => onNav(rowIndex - 1)} size={32} />
            <IconButton icon="chevron_right" title={t("Next row")} disabled={rowIndex >= total - 1} onClick={() => onNav(rowIndex + 1)} size={32} />
          </div>
          <div className="flex-1" />
          <Button variant="primary" onClick={onClose}>
            {t("Done")}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {collection.fields.map((f) => {
          const val = row[f.name];
          return (
            <div key={f.name}>
              <span className="field-label flex items-center gap-1.5">
                <Icon name={TYPES.find((x) => x.v === f.type)?.icon ?? "title"} size={14} className="text-faint" />
                <span className="font-mono normal-case tracking-normal text-text">{f.name}</span>
                <span className="ml-auto font-mono text-[10.5px] font-normal normal-case tracking-normal text-faint">{`{item.${f.name}}`}</span>
              </span>
              {f.type === "bool" ? (
                <label className="flex h-9 items-center gap-2 text-[13px]">
                  <input type="checkbox" checked={val === true || val === "true"} onChange={(e) => onChange(f.name, e.target.checked)} />
                  <span>{val === true || val === "true" ? t("Yes") : t("No")}</span>
                </label>
              ) : f.type === "number" ? (
                <input
                  type="number"
                  className="field"
                  value={String(val ?? "")}
                  onChange={(e) => onChange(f.name, e.target.value === "" ? "" : Number(e.target.value))}
                />
              ) : f.type === "date" ? (
                <input type="date" className="field" value={String(val ?? "")} onChange={(e) => onChange(f.name, e.target.value)} />
              ) : f.type === "color" ? (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={String(val || "#6366F1").slice(0, 7)}
                    onChange={(e) => onChange(f.name, e.target.value.toUpperCase())}
                    className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-panel p-0.5"
                  />
                  <input
                    className="field font-mono"
                    value={String(val ?? "")}
                    placeholder="#6366F1"
                    onChange={(e) => onChange(f.name, e.target.value)}
                  />
                </div>
              ) : f.type === "image" ? (
                <div className="space-y-2">
                  <input
                    className="field"
                    placeholder="https://… / asset:…"
                    value={String(val ?? "")}
                    onChange={(e) => onChange(f.name, e.target.value)}
                    list="fs-row-assets"
                  />
                  <datalist id="fs-row-assets">
                    {assets.map((a) => (
                      <option key={a} value={`asset:${a}`} />
                    ))}
                  </datalist>
                  {typeof val === "string" && /^https?:\/\//i.test(val) && (
                    // eslint-disable-next-line @next/next/no-img-element -- live user image URL preview
                    <img src={val} alt="" className="h-32 w-full rounded-xl border border-line object-cover" />
                  )}
                </div>
              ) : (
                <textarea
                  rows={f.type === "longtext" || String(val ?? "").length > 60 ? 5 : 2}
                  className="field !h-auto py-2 leading-relaxed"
                  value={String(val ?? "")}
                  onChange={(e) => onChange(f.name, e.target.value)}
                />
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

type AssetFile = { name: string; data: string; size: number };

const extOf = (name: string) => (/\.([A-Za-z0-9]+)$/.exec(name)?.[1] ?? "").toLowerCase();
const baseOf = (name: string) => name.slice(name.lastIndexOf("/") + 1);
const dirOf = (name: string) => (name.includes("/") ? name.slice(0, name.lastIndexOf("/")) : "");
const isImage = (a: AssetFile) => a.data.startsWith("data:image");
const FILE_ICON: Record<string, string> = {
  json: "data_object",
  pdf: "picture_as_pdf",
  txt: "description",
  md: "description",
  csv: "table_view",
  mp3: "audio_file",
  wav: "audio_file",
  ogg: "audio_file",
  m4a: "audio_file",
  mp4: "video_file",
  webm: "video_file",
  mov: "video_file",
  ttf: "font_download",
  otf: "font_download",
  zip: "folder_zip",
  riv: "animation",
  lottie: "animation",
};
/** A file name that is safe in Flutter's assets/ folder. */
const cleanName = (name: string) => {
  const ext = extOf(name);
  const base = name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]/g, "_").toLowerCase() || "file";
  return ext ? `${base}.${ext}` : base;
};

/**
 * Asset manager: any file (images, fonts, JSON, audio, PDF…) in folders, like a Flutter
 * project's assets/ directory. Images are optimized; other files are kept as they are.
 */
function Assets() {
  const assets = useEditor((s) => s.project?.assets) ?? NO_ASSETS;
  const folders = useEditor((s) => s.project?.assetFolders) ?? NO_FOLDERS;
  const mutate = useEditor((s) => s.mutate);
  const [dir, setDir] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const total = assets.reduce((a, x) => a + x.size, 0);

  // Every folder: the made ones and the ones files live in (with their parents).
  const allDirs = new Set<string>();
  for (const d of [...folders, ...assets.map((a) => dirOf(a.name))]) {
    const parts = d.split("/").filter(Boolean);
    for (let i = 1; i <= parts.length; i++) allDirs.add(parts.slice(0, i).join("/"));
  }
  const subDirs = [...allDirs].filter((d) => dirOf(d) === dir).sort();
  const files = assets.filter((a) => dirOf(a.name) === dir);
  const inDir = (d: string, name: string) => (d ? `${d}/${name}` : name);
  const unique = (name: string, taken: AssetFile[]) => {
    let n = name;
    for (let i = 2; taken.some((a) => a.name === n); i++) n = name.replace(/(\.\w+)?$/, `_${i}$1`);
    return n;
  };

  const upload = async (images: boolean) => {
    const picked = await pickFiles(images ? "image/*" : "*/*");
    if (!picked.length) return;
    setBusy(images ? t("Optimizing…") : t("Uploading…"));
    const added: AssetFile[] = [];
    let before = 0;
    let big = 0;
    for (const f of picked) {
      if (f.size > 8 * 1024 * 1024) {
        big++;
        continue;
      }
      const raster = f.type.startsWith("image/") && f.type !== "image/svg+xml" && f.type !== "image/gif";
      const data = raster ? await optimizeImage(f, 1600) : await readAsDataUrl(f);
      before += f.size;
      let name = cleanName(f.name);
      if (raster) {
        const ext = (/^data:image\/(\w+)/.exec(data)?.[1] ?? "png").replace("jpeg", "jpg");
        name = name.replace(/\.[^.]+$/, "") + "." + ext;
      }
      added.push({ name: unique(inDir(dir, name), [...assets, ...added]), data, size: dataUrlBytes(data) });
    }
    if (added.length) mutate((p) => void (p.assets = [...(p.assets ?? []), ...added]));
    const after = added.reduce((a, x) => a + x.size, 0);
    setBusy(null);
    setNote(
      [added.length ? t("{n} file(s) added · {before} → {after}", { n: added.length, before: kb(before), after: kb(after) }) : "", big ? t("{n} file(s) over 8 MB were skipped", { n: big }) : ""]
        .filter(Boolean)
        .join(" · "),
    );
  };

  /** Re-compresses every raster image (keeps the names, so asset: links still work). */
  const optimizeAll = async () => {
    setBusy(t("Optimizing…"));
    let saved = 0;
    let count = 0;
    const next = new Map<string, string>();
    for (const a of assets.filter((x) => isImage(x) && !x.data.startsWith("data:image/svg") && !x.data.startsWith("data:image/gif"))) {
      try {
        const data = await optimizeImage(a.data, 1600);
        const size = dataUrlBytes(data);
        if (size < a.size) {
          next.set(a.name, data);
          saved += a.size - size;
          count++;
        }
      } catch {}
    }
    if (next.size) mutate((p) => void (p.assets = (p.assets ?? []).map((a) => (next.has(a.name) ? { ...a, data: next.get(a.name)!, size: dataUrlBytes(next.get(a.name)!) } : a))));
    setBusy(null);
    setNote(count ? t("{n} image(s) optimized · {kb} saved", { n: count, kb: kb(saved) }) : t("All images are already optimal"));
  };

  const makeIcon = async (data: string) => {
    const icon = await squareIcon(data);
    mutate((p) => void (p.icon = icon));
    setNote(t("App icon updated"));
  };

  const makeFolder = (raw: string) => {
    setNaming(null);
    const name = raw.trim().replace(/[^A-Za-z0-9_-]/g, "_").toLowerCase();
    if (!name) return;
    const path = inDir(dir, name);
    if (allDirs.has(path)) return setDir(path);
    mutate((p) => void (p.assetFolders = [...(p.assetFolders ?? []), path]));
  };

  /** Moves a file into a folder ("" — the top level). */
  const moveTo = (fileName: string, target: string) => {
    if (dirOf(fileName) === target) return;
    const to = unique(inDir(target, baseOf(fileName)), assets);
    mutate((p) => {
      p.assets = (p.assets ?? []).map((a) => (a.name === fileName ? { ...a, name: to } : a));
      relink(p, fileName, to);
    });
    setNote(t("Moved to {dir}", { dir: target || "assets" }));
  };

  const deleteFolder = (d: string) => {
    const inside = assets.filter((a) => a.name.startsWith(d + "/"));
    if (inside.length && !confirm(t("Delete the folder “{name}” and the {n} file(s) in it?", { name: d, n: inside.length }))) return;
    mutate((p) => {
      p.assets = (p.assets ?? []).filter((a) => !a.name.startsWith(d + "/"));
      p.assetFolders = (p.assetFolders ?? []).filter((x) => x !== d && !x.startsWith(d + "/"));
    });
  };

  const crumbs = dir ? dir.split("/") : [];
  const dropProps = (target: string) => ({
    onDragOver: (e: React.DragEvent) => dragging && (e.preventDefault(), (e.dataTransfer.dropEffect = "move")),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (dragging) moveTo(dragging, target);
      setDragging(null);
    },
  });

  return (
    <div className="p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Icon name="perm_media" size={20} className="text-accent" />
        <span className="text-[15px] font-semibold">{t("Assets")}</span>
        <span className="text-[12px] text-muted">
          {assets.length} · {kb(total)}
        </span>
        <div className="flex-1" />
        <Button icon="create_new_folder" onClick={() => setNaming("")}>
          {t("New folder")}
        </Button>
        <Button icon="compress" disabled={!assets.some(isImage) || !!busy} onClick={optimizeAll}>
          {t("Optimize all")}
        </Button>
        <Button icon="upload_file" disabled={!!busy} onClick={() => void upload(false)}>
          {t("Upload files")}
        </Button>
        <Button variant="primary" icon="add_photo_alternate" disabled={!!busy} onClick={() => void upload(true)}>
          {t("Upload images")}
        </Button>
      </div>
      {(busy || note) && (
        <p className="mb-3 flex items-center gap-2 rounded-lg bg-accent/10 px-3 py-2 text-[12.5px] text-accent">
          {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent" /> : <Icon name="check_circle" size={16} />}
          {busy ?? note}
        </p>
      )}
      {!dir && <SplashCard assets={assets.filter(isImage).map((a) => a.name)} />}
      {total > 3 * 1024 * 1024 && <p className="mb-3 rounded-lg bg-amber-500/10 px-3 py-2 text-[12px] text-amber-600">{t("Large files make the project slow to save — keep assets small.")}</p>}

      <div className="mb-3 flex flex-wrap items-center gap-1 text-[13px]">
        <button {...dropProps("")} onClick={() => setDir("")} className={`flex h-7 items-center gap-1 rounded-md px-2 font-mono ${dir ? "text-muted hover:bg-panel-3 hover:text-text" : "font-semibold"}`}>
          <Icon name="folder_open" size={16} />
          assets
        </button>
        {crumbs.map((c, i) => {
          const path = crumbs.slice(0, i + 1).join("/");
          return (
            <span key={path} className="flex items-center gap-1">
              <Icon name="chevron_right" size={16} className="text-faint" />
              <button {...dropProps(path)} onClick={() => setDir(path)} className={`h-7 rounded-md px-2 font-mono ${path === dir ? "font-semibold" : "text-muted hover:bg-panel-3 hover:text-text"}`}>
                {c}
              </button>
            </span>
          );
        })}
      </div>

      {assets.length === 0 && folders.length === 0 && (
        <p className="mb-3 text-[13px] text-muted">
          {t("Upload images, fonts, JSON, audio or any other file. Images are used as asset:<name>; in Dart code every file is at assets/<name>.")}
        </p>
      )}

      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
        {naming !== null && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              makeFolder(naming);
            }}
            className="flex flex-col justify-center gap-2 rounded-xl border border-accent bg-panel p-3"
          >
            <Icon name="create_new_folder" size={28} className="text-accent" />
            <input autoFocus className="field !h-8 font-mono !text-[12px]" placeholder={t("folder_name")} value={naming} onChange={(e) => setNaming(e.target.value)} onBlur={() => makeFolder(naming)} />
          </form>
        )}
        {subDirs.map((d) => {
          const count = assets.filter((a) => a.name.startsWith(d + "/")).length;
          return (
            <div
              key={d}
              {...dropProps(d)}
              onDoubleClick={() => setDir(d)}
              className="group flex cursor-pointer flex-col rounded-xl border border-line bg-panel transition hover:border-line-strong"
              onClick={() => setDir(d)}
            >
              <div className="grid aspect-[4/3] place-items-center bg-panel-2">
                <Icon name="folder" size={52} fill className="text-amber-400" />
              </div>
              <div className="flex items-center gap-1 px-2 py-1.5">
                <span className="min-w-0 flex-1 truncate font-mono text-[11.5px]">{baseOf(d)}</span>
                <span className="text-[10.5px] text-faint">{count}</span>
                <span onClick={(e) => e.stopPropagation()}>
                  <IconButton icon="delete" title={t("Delete folder")} size={26} onClick={() => deleteFolder(d)} />
                </span>
              </div>
            </div>
          );
        })}
        {files.map((a) => {
          const ext = extOf(a.name);
          const ref = isImage(a) ? `asset:${a.name}` : `assets/${a.name}`;
          return (
            <div
              key={a.name}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                setDragging(a.name);
              }}
              onDragEnd={() => setDragging(null)}
              className="group overflow-hidden rounded-xl border border-line bg-panel"
            >
              {isImage(a) ? (
                // eslint-disable-next-line @next/next/no-img-element -- data URL preview
                <img src={a.data} alt="" className="aspect-[4/3] w-full bg-panel-2 object-contain" />
              ) : a.data.startsWith("data:font") || ext === "ttf" || ext === "otf" ? (
                <div className="grid aspect-[4/3] w-full place-items-center bg-panel-2 text-[40px] font-semibold text-muted">Aa</div>
              ) : (
                <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 bg-panel-2 text-muted">
                  <Icon name={FILE_ICON[ext] ?? "draft"} size={40} />
                  <span className="rounded bg-panel-3 px-1.5 font-mono text-[10.5px] uppercase">{ext || "file"}</span>
                </div>
              )}
              <div className="flex items-center gap-0.5 px-2 py-1.5">
                <span className="min-w-0 flex-1 truncate font-mono text-[11.5px]" title={a.name}>
                  {baseOf(a.name)}
                </span>
                <IconButton
                  icon={copied === a.name ? "check" : "content_copy"}
                  title={t("Copy reference") + ` (${ref})`}
                  size={26}
                  onClick={() => {
                    void navigator.clipboard.writeText(ref);
                    setCopied(a.name);
                    setTimeout(() => setCopied(null), 1200);
                  }}
                />
                {isImage(a) && <IconButton icon="apps" title={t("Use as the app icon")} size={26} onClick={() => void makeIcon(a.data)} />}
                <IconButton icon="delete" title={t("Delete")} size={26} onClick={() => mutate((p) => void (p.assets = (p.assets ?? []).filter((x) => x.name !== a.name)))} />
              </div>
              <div className="flex items-center gap-1 px-2 pb-1.5 text-[10.5px] text-faint">
                <span className="flex-1">{kb(a.size)}</span>
                {allDirs.size > 0 && (
                  <select
                    aria-label={t("Move to folder")}
                    className="max-w-[90px] truncate rounded bg-transparent text-[10.5px] text-faint hover:text-text"
                    value=""
                    onChange={(e) => e.target.value && moveTo(a.name, e.target.value === "/" ? "" : e.target.value)}
                  >
                    <option value="">{t("Move to…")}</option>
                    {dir && <option value="/">assets</option>}
                    {[...allDirs].filter((d) => d !== dir).sort().map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {dir && files.length === 0 && subDirs.length === 0 && naming === null && (
        <p className="mt-2 text-[12.5px] text-muted">{t("This folder is empty — upload files here or drag files onto it.")}</p>
      )}
    </div>
  );
}

/** Updates asset:<old> references (images, splash, icon font) after a file moved. */
function relink(p: Project, from: string, to: string) {
  const a = `asset:${from}`;
  const b = `asset:${to}`;
  const fix = (v: unknown): unknown => (typeof v === "string" && v.includes(a) ? v.split(a).join(b) : v);
  for (const s of p.screens) for (const n of walk(s.root)) for (const k of Object.keys(n.props)) n.props[k] = fix(n.props[k]);
  if (p.splash) for (const k of Object.keys(p.splash)) (p.splash as Record<string, unknown>)[k] = fix((p.splash as Record<string, unknown>)[k]);
  if (p.fontFamily === a) p.fontFamily = b;
}

function SplashCard({ assets }: { assets: string[] }) {
  const splash = useEditor((s) => s.project?.splash);
  const name = useEditor((s) => s.project?.name ?? "");
  const mutate = useEditor((s) => s.mutate);
  const sp = splash ?? {};
  const set = (patch: NonNullable<typeof splash>) => mutate((p) => void (p.splash = { ...(p.splash ?? {}), ...patch }));
  const input = "h-8 w-full rounded-md border border-line bg-panel px-2 text-[12.5px]";
  return (
    <div className="mb-5 rounded-xl border border-line bg-panel-2 p-3">
      <label className="flex items-center gap-2 text-[13px] font-semibold">
        <input type="checkbox" checked={!!sp.enabled} onChange={(e) => set({ enabled: e.target.checked, text: sp.text ?? name, bg: sp.bg ?? "#4F46E5", ms: sp.ms ?? 1500 })} />
        <Icon name="wallpaper" size={17} className="text-accent" /> {t("Splash screen")}
        <span className="text-[11.5px] font-normal text-muted">{t("shown before the first screen (also in Run and in the APK)")}</span>
      </label>
      {sp.enabled && (
        <div className="mt-3 grid grid-cols-[1fr_1fr_1fr_90px] items-end gap-2">
          <label className="text-[11.5px] text-muted">
            {t("Background")}
            <div className="mt-1 flex items-center gap-1">
              <input type="color" className="h-8 w-9 rounded border border-line" value={sp.bg ?? "#4F46E5"} onChange={(e) => set({ bg: e.target.value })} />
              <input className={input} value={sp.bg ?? ""} onChange={(e) => set({ bg: e.target.value })} />
            </div>
          </label>
          <label className="text-[11.5px] text-muted">
            {t("Logo (asset or icon)")}
            <input className={`${input} mt-1`} list="fs-splash-logo" placeholder="asset:logo.png / rocket_launch" value={sp.logo ?? ""} onChange={(e) => set({ logo: e.target.value })} />
            <datalist id="fs-splash-logo">
              {assets.map((a) => (
                <option key={a} value={`asset:${a}`} />
              ))}
            </datalist>
          </label>
          <label className="text-[11.5px] text-muted">
            {t("Title")}
            <div className="mt-1 flex items-center gap-1">
              <input className={input} value={sp.text ?? ""} onChange={(e) => set({ text: e.target.value })} />
              <input type="color" className="h-8 w-9 shrink-0 rounded border border-line" title={t("Text color")} value={sp.textColor || "#ffffff"} onChange={(e) => set({ textColor: e.target.value })} />
            </div>
          </label>
          <label className="text-[11.5px] text-muted">
            {t("Duration (ms)")}
            <input type="number" min={300} max={10000} step={100} className={`${input} mt-1`} value={sp.ms ?? 1500} onChange={(e) => set({ ms: Number(e.target.value) || 1500 })} />
          </label>
        </div>
      )}
    </div>
  );
}

function readAsDataUrl(f: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });
}

/** Adds an image file to the project assets (optimized) and returns its "asset:name" reference. */
async function addImageAsset(f: File): Promise<string> {
  const data = f.type === "image/svg+xml" || f.type === "image/gif" ? await readAsDataUrl(f) : await optimizeImage(f, 1200);
  const ext = (/^data:image\/(\w+)/.exec(data)?.[1] ?? "png").replace("jpeg", "jpg").replace("svg+xml", "svg");
  const taken = new Set((useEditor.getState().project?.assets ?? []).map((a) => a.name));
  let name = f.name.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_-]/g, "_").toLowerCase() + "." + ext;
  for (let i = 2; taken.has(name); i++) name = name.replace(/(_\d+)?\.(\w+)$/, `_${i}.$2`);
  useEditor.getState().mutate((p) => void (p.assets = [...(p.assets ?? []), { name, data, size: dataUrlBytes(data) }]));
  return `asset:${name}`;
}

/** Image field cell: thumbnail, URL / asset input; drop a file (or click the thumbnail) to upload. */
function ImageCell({ value, onChange, assets, base }: { value: string; onChange: (v: unknown) => void; assets: string[]; base: string }) {
  const projectAssets = useEditor((s) => s.project?.assets);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const src = value.startsWith("asset:") ? projectAssets?.find((a) => a.name === value.slice(6))?.data : /^(https?:|data:image)/.test(value) ? value : undefined;
  const upload = async (f?: File | null) => {
    if (!f || !f.type.startsWith("image/")) return;
    setBusy(true);
    try {
      onChange(await addImageAsset(f));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      className={`flex items-center gap-1.5 pl-1.5 pr-1 ${over ? "bg-accent-soft ring-1 ring-inset ring-accent" : ""}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void upload(e.dataTransfer.files[0]);
      }}
    >
      <button
        type="button"
        title={t("Upload an image (or drop a file here)")}
        onClick={async () => void upload((await pickFiles("image/*"))[0])}
        className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded border border-line bg-panel-2 text-faint hover:border-accent"
      >
        {busy ? (
          <Icon name="progress_activity" size={14} className="animate-spin" />
        ) : src ? (
          // eslint-disable-next-line @next/next/no-img-element -- user image preview
          <img src={src} alt="" className="h-full w-full object-cover" />
        ) : (
          <Icon name="add_photo_alternate" size={15} />
        )}
      </button>
      <input className={base} placeholder="https://… / asset:…" value={value} onChange={(e) => onChange(e.target.value)} list="fs-assets" />
      <datalist id="fs-assets">
        {assets.map((a) => (
          <option key={a} value={`asset:${a}`} />
        ))}
      </datalist>
    </div>
  );
}
