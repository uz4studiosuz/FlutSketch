"use client";

import { useState } from "react";

import { t } from "@/lib/i18n";
import type { DataSource, FieldType } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Button, Icon, IconButton } from "../ui";

/** Same as fsJsonRows in the app: a list of objects, or column data ({a:[..], b:[..]}) → rows. */
export function jsonRows(json: unknown, path: string): Record<string, unknown>[] {
  let cur: unknown = json;
  for (const k of path.split(".").map((x) => x.trim()).filter(Boolean)) {
    if (Array.isArray(cur)) cur = cur[Number(k)];
    else if (cur && typeof cur === "object") cur = (cur as Record<string, unknown>)[k];
    else return [];
  }
  if (Array.isArray(cur)) return cur.map((e) => (e && typeof e === "object" && !Array.isArray(e) ? (e as Record<string, unknown>) : { value: e }));
  if (!cur || typeof cur !== "object") return [];
  const cols = Object.entries(cur as Record<string, unknown>).filter(([, v]) => Array.isArray(v)) as [string, unknown[]][];
  if (!cols.length) return [cur as Record<string, unknown>];
  const n = Math.min(...cols.map(([, v]) => v.length));
  return Array.from({ length: n }, (_, i) => Object.fromEntries(cols.map(([k, v]) => [k, v[i]])));
}

/** Lists inside an API answer (to suggest a path): "", "data", "hourly" … */
function listPaths(json: unknown, prefix = "", depth = 0): string[] {
  if (Array.isArray(json)) return [prefix];
  if (!json || typeof json !== "object" || depth > 3) return [];
  const out: string[] = [];
  const entries = Object.entries(json as Record<string, unknown>);
  if (entries.filter(([, v]) => Array.isArray(v)).length >= 2) out.push(prefix);
  for (const [k, v] of entries) if (v && typeof v === "object") out.push(...listPaths(v, prefix ? `${prefix}.${k}` : k, depth + 1).filter((x) => x !== prefix || Array.isArray(v)));
  return [...new Set(out)];
}

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

type Answer = { status: number; ok: boolean; ms: number; size: number; json: unknown; text: string; headers: [string, string][] };

/** Guesses a collection field type from sample values. */
function fieldType(vals: unknown[]): FieldType {
  const v = vals.find((x) => x !== null && x !== undefined && x !== "");
  if (typeof v === "number") return "number";
  if (typeof v === "boolean") return "bool";
  if (typeof v === "string") {
    if (/^https?:\/\/\S+\.(png|jpe?g|webp|gif|svg)(\?\S*)?$/i.test(v) || /\/(images?|thumbnails?|photos?)\//i.test(v)) return "image";
    if (/^\d{4}-\d{2}-\d{2}/.test(v)) return "date";
    if (/^#[0-9a-f]{6}$/i.test(v)) return "color";
    if (v.length > 120) return "longtext";
  }
  return "text";
}

/** One line of pretty JSON with colours (keys, strings, numbers, literals). */
function JsonView({ value }: { value: unknown }) {
  const text = JSON.stringify(value, null, 2) ?? "";
  const lines = text.split("\n").slice(0, 400);
  return (
    <pre className="overflow-auto p-3 font-mono text-[12px] leading-[1.6]">
      {lines.map((l, i) => {
        const m = /^(\s*)("(?:[^"\\]|\\.)*")(\s*:\s*)?(.*)$/.exec(l);
        const val = (v: string) => {
          const vv = v.replace(/,$/, "");
          const comma = v.endsWith(",") ? "," : "";
          const cls = /^"/.test(vv) ? "text-[#16a05a]" : /^-?\d/.test(vv) ? "text-[#c2410c]" : /^(true|false|null)$/.test(vv) ? "text-accent" : "text-muted";
          return (
            <>
              <span className={cls}>{vv}</span>
              {comma}
            </>
          );
        };
        return (
          <div key={i}>
            {m ? (
              m[3] ? (
                <>
                  {m[1]}
                  <span className="text-[#7c3aed]">{m[2]}</span>
                  {m[3]}
                  {val(m[4])}
                </>
              ) : (
                <>
                  {m[1]}
                  {val(m[2] + m[4])}
                </>
              )
            ) : (
              <span className="text-muted">{l}</span>
            )}
          </div>
        );
      })}
      {text.split("\n").length > 400 && <div className="text-faint">…</div>}
    </pre>
  );
}

const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/**
 * API source as a small HTTP client: method, URL, headers and body; the answer with status, time,
 * size, a table of the rows at the list path, the raw JSON and the response headers.
 */
export function SourceEditor({ src, onRenamed }: { src: DataSource; onRenamed: (n: string) => void }) {
  const mutate = useEditor((s) => s.mutate);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reqTab, setReqTab] = useState<"headers" | "body" | "settings">("headers");
  const [resTab, setResTab] = useState<"table" | "json" | "headers">("table");
  const [made, setMade] = useState<string | null>(null);
  const method = src.method ?? "GET";
  const headers = src.headers ?? [];
  const set = (patch: Partial<DataSource>) =>
    mutate((p) => void (p.dataSources = (p.dataSources ?? []).map((d) => (d.name === src.name ? { ...d, ...patch } : d))), `source.${src.name}`);

  const send = async () => {
    setBusy(true);
    setErr(null);
    setMade(null);
    const t0 = performance.now();
    try {
      const h = Object.fromEntries(headers.filter((x) => x.k.trim()).map((x) => [x.k.trim(), x.v]));
      const hasBody = method !== "GET" && method !== "DELETE" && !!src.body?.trim();
      if (hasBody && !Object.keys(h).some((k) => k.toLowerCase() === "content-type")) h["Content-Type"] = /^\s*[[{]/.test(src.body!) ? "application/json" : "text/plain";
      const r = await fetch(src.url, { method, headers: h, body: hasBody ? src.body : undefined, cache: "no-store" });
      const text = await r.text();
      const ms = Math.round(performance.now() - t0);
      let json: unknown = undefined;
      try {
        json = JSON.parse(text);
      } catch {}
      setAnswer({ status: r.status, ok: r.ok, ms, size: new Blob([text]).size, json, text, headers: [...r.headers.entries()] });
      if (json !== undefined) {
        const rows = jsonRows(json, src.path);
        set({ fields: [...new Set(rows.slice(0, 20).flatMap((x) => Object.keys(x)))].slice(0, 30) });
      }
      setResTab(json === undefined ? "json" : "table");
    } catch (e) {
      setAnswer(null);
      setErr(`${(e as Error).message} — ${t("check the URL; the API must allow requests from the browser (CORS)")}`);
    } finally {
      setBusy(false);
    }
  };

  const json = answer?.json;
  const rows = json === undefined ? [] : jsonRows(json, src.path);
  /** A new list path: the {item.field} hints follow the rows found there. */
  const setPath = (path: string) => {
    const r = json === undefined ? [] : jsonRows(json, path);
    set(json === undefined ? { path } : { path, fields: [...new Set(r.slice(0, 20).flatMap((x) => Object.keys(x)))].slice(0, 30) });
  };
  const cols = [...new Set(rows.slice(0, 20).flatMap((x) => Object.keys(x)))].slice(0, 8);
  const paths = json === undefined ? [] : listPaths(json);
  const usedIn = useEditor.getState().project!.screens.filter((s) => JSON.stringify(s.root).includes(`"source":"${src.name}"`) || JSON.stringify(s.events).includes(`"${src.name}"`)).map((s) => s.name);

  /** The rows as a CMS collection (a copy you can edit; the source keeps loading live). */
  const makeCollection = () => {
    const p = useEditor.getState().project!;
    const taken = new Set([...(p.collections ?? []).map((c) => c.name), ...(p.globals ?? []).map((g) => g.name), ...(p.dataSources ?? []).map((d) => d.name)]);
    let name = `${src.name}Items`;
    for (let i = 2; taken.has(name); i++) name = `${src.name}Items${i}`;
    const keys = [...new Set(rows.slice(0, 50).flatMap((x) => Object.keys(x)))].filter((k) => /^[A-Za-z_]\w*$/.test(k)).slice(0, 30);
    const fields = keys.map((k) => ({ name: k, type: fieldType(rows.map((r) => r[k])) }));
    const items = rows.slice(0, 500).map((r) => Object.fromEntries(keys.map((k) => [k, typeof r[k] === "object" && r[k] !== null ? JSON.stringify(r[k]) : r[k]])));
    mutate((pp) => void (pp.collections = [...(pp.collections ?? []), { name, fields, items }]), "source-collection");
    setMade(name);
  };

  const tabBtn = (on: boolean) => `h-8 border-b-2 px-1 text-[12.5px] font-medium ${on ? "border-accent text-text" : "border-transparent text-muted hover:text-text"}`;

  return (
    <div className="space-y-4 p-5">
      <div className="flex items-center gap-2">
        <Icon name="cloud_sync" size={20} className="text-muted" />
        <input
          className="field !h-9 !w-56 font-mono font-semibold"
          defaultValue={src.name}
          onBlur={(e) => {
            const n = e.target.value.trim().replace(/[^A-Za-z0-9_]/g, "");
            if (!n || n === src.name || useEditor.getState().project!.dataSources?.some((d) => d.name === n)) return;
            set({ name: n });
            onRenamed(n);
          }}
        />
        <span className="text-[12px] text-muted">{t("a global list in the app with this name")}</span>
        <div className="flex-1" />
        <Button icon="delete" onClick={() => mutate((p) => void (p.dataSources = (p.dataSources ?? []).filter((d) => d.name !== src.name)))}>
          {t("Delete")}
        </Button>
      </div>

      {/* Request */}
      <div className="rounded-xl border border-line bg-panel">
        <div className="flex items-center gap-2 p-3">
          <div className="flex h-9 min-w-0 flex-1 items-center overflow-hidden rounded-lg border border-line bg-panel-2 focus-within:border-accent">
            <select
              aria-label={t("Method")}
              value={method}
              onChange={(e) => set({ method: e.target.value as DataSource["method"] })}
              style={{ color: method === "GET" ? "var(--ok)" : method === "DELETE" ? "var(--danger)" : "var(--accent)" }}
              className="h-full shrink-0 border-r border-line bg-transparent px-2.5 font-mono text-[12.5px] font-semibold outline-none"
            >
              {METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <input
              className="h-full min-w-0 flex-1 bg-transparent px-3 font-mono text-[12.5px] outline-none"
              placeholder="https://api.example.com/products"
              value={src.url}
              onChange={(e) => set({ url: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && src.url && void send()}
            />
          </div>
          <Button variant="primary" icon={busy ? "hourglass_top" : "send"} disabled={!src.url || busy} onClick={() => void send()}>
            {t("Send")}
          </Button>
        </div>
        <div className="flex gap-4 border-t border-line px-4">
          <button className={tabBtn(reqTab === "headers")} onClick={() => setReqTab("headers")}>
            {t("Headers")} {headers.filter((h) => h.k).length > 0 && <span className="text-faint">{headers.filter((h) => h.k).length}</span>}
          </button>
          <button className={tabBtn(reqTab === "body")} onClick={() => setReqTab("body")}>
            {t("Body")}
          </button>
          <button className={tabBtn(reqTab === "settings")} onClick={() => setReqTab("settings")}>
            {t("List & refresh")}
          </button>
        </div>
        <div className="border-t border-line p-3">
          {reqTab === "headers" && (
            <div className="space-y-1.5">
              {[...headers, { k: "", v: "" }].map((h, i) => (
                <div key={i} className="flex gap-1.5">
                  <input
                    className="field !h-8 !w-56 font-mono !text-[12px]"
                    placeholder={i === headers.length ? "Authorization" : ""}
                    value={h.k}
                    onChange={(e) => set({ headers: Object.assign([...headers], { [i]: { ...h, k: e.target.value } }).filter((x, j) => x.k || x.v || j < headers.length) })}
                  />
                  <input
                    className="field !h-8 flex-1 font-mono !text-[12px]"
                    placeholder={i === headers.length ? "Bearer …" : ""}
                    value={h.v}
                    onChange={(e) => set({ headers: Object.assign([...headers], { [i]: { ...h, v: e.target.value } }) })}
                  />
                  {i < headers.length && <IconButton icon="close" title={t("Remove")} size={32} onClick={() => set({ headers: headers.filter((_, j) => j !== i) })} />}
                </div>
              ))}
              <p className="pt-1 text-[11.5px] text-faint">{t("Keys in headers end up inside the app — use only public keys.")}</p>
            </div>
          )}
          {reqTab === "body" &&
            (method === "GET" || method === "DELETE" ? (
              <p className="text-[12.5px] text-muted">{t("{m} requests have no body. Choose POST, PUT or PATCH to send one.", { m: method })}</p>
            ) : (
              <textarea
                className="field min-h-[110px] w-full resize-y py-2 font-mono !text-[12px] leading-relaxed"
                placeholder={'{\n  "query": "phones"\n}'}
                value={src.body ?? ""}
                onChange={(e) => set({ body: e.target.value })}
                spellCheck={false}
              />
            ))}
          {reqTab === "settings" && (
            <div className="space-y-3 text-[13px]">
              <label className="block text-[12px] text-muted">
                {t("List path in the answer")}
                <input className="field mt-1 font-mono !text-[12.5px]" placeholder={t("empty = the answer itself")} value={src.path} onChange={(e) => setPath(e.target.value)} />
              </label>
              {paths.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                  <span className="text-muted">{t("Lists found")}:</span>
                  {paths.map((x) => (
                    <button key={x || "(root)"} onClick={() => setPath(x)} className={`rounded-md px-2 py-0.5 font-mono ${src.path === x ? "bg-accent text-accent-fg" : "bg-panel-3 text-text hover:bg-line"}`}>
                      {x || t("(the answer)")}
                    </button>
                  ))}
                </div>
              )}
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={src.cache !== false} onChange={(e) => set({ cache: e.target.checked })} />
                {t("Offline cache")} <span className="text-[12px] text-muted">— {t("the last data is saved on the phone and shown at once, also without internet")}</span>
              </label>
              <label className="flex items-center gap-2">
                {t("Refresh every")}
                <input type="number" min={0} max={1440} className="field !h-8 !w-20" value={src.refresh ?? 0} onChange={(e) => set({ refresh: Math.max(0, Number(e.target.value) || 0) })} />
                {t("min (0 — off)")}
              </label>
            </div>
          )}
        </div>
      </div>

      {err && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-[12.5px] text-danger">{err}</p>}

      {/* Response */}
      {answer && (
        <div className="overflow-hidden rounded-xl border border-line bg-panel">
          <div className="flex items-center gap-4 border-b border-line px-4">
            <button className={tabBtn(resTab === "table")} onClick={() => setResTab("table")} disabled={json === undefined}>
              {t("Rows")} <span className="text-faint">{rows.length}</span>
            </button>
            <button className={tabBtn(resTab === "json")} onClick={() => setResTab("json")}>
              {json === undefined ? t("Text") : "JSON"}
            </button>
            <button className={tabBtn(resTab === "headers")} onClick={() => setResTab("headers")}>
              {t("Headers")} <span className="text-faint">{answer.headers.length}</span>
            </button>
            <div className="flex-1" />
            <span className={`rounded px-1.5 py-0.5 font-mono text-[11.5px] font-semibold ${answer.ok ? "bg-ok/10 text-ok" : "bg-danger/10 text-danger"}`}>{answer.status}</span>
            <span className="font-mono text-[11.5px] text-muted">{answer.ms} ms</span>
            <span className="font-mono text-[11.5px] text-muted">{fmtSize(answer.size)}</span>
          </div>
          <div className="max-h-[420px] overflow-auto">
            {resTab === "table" &&
              (rows.length ? (
                <table className="w-full text-[12.5px]">
                  <thead className="sticky top-0 bg-panel-2 text-left text-[11px] uppercase text-faint">
                    <tr>
                      {cols.map((c) => (
                        <th key={c} className="px-3 py-1.5 font-medium">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 50).map((r, i) => (
                      <tr key={i} className="border-t border-line">
                        {cols.map((c) => (
                          <td key={c} className="max-w-[220px] truncate px-3 py-1.5">
                            {typeof r[c] === "object" ? JSON.stringify(r[c]) : String(r[c] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="p-4 text-[12.5px] text-muted">{t("No rows at this path")}</p>
              ))}
            {resTab === "json" && (json === undefined ? <pre className="whitespace-pre-wrap p-3 font-mono text-[12px]">{answer.text.slice(0, 20000)}</pre> : <JsonView value={json} />)}
            {resTab === "headers" && (
              <table className="w-full font-mono text-[12px]">
                <tbody>
                  {answer.headers.map(([k, v]) => (
                    <tr key={k} className="border-t border-line first:border-0">
                      <td className="w-56 px-3 py-1.5 text-muted">{k}</td>
                      <td className="break-all px-3 py-1.5">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-line px-4 py-2.5 text-[12px]">
              <span className="text-muted">{t("Fields")}:</span>
              {(src.fields ?? []).slice(0, 12).map((f) => (
                <button key={f} className="rounded-md bg-panel-3 px-2 py-0.5 font-mono text-text hover:bg-line" title={t("Copy")} onClick={() => void navigator.clipboard.writeText(`{item.${f}}`)}>
                  {`{item.${f}}`}
                </button>
              ))}
              <div className="flex-1" />
              {made ? (
                <span className="text-ok">{t("Collection “{name}” created", { name: made })}</span>
              ) : (
                <Button icon="table" onClick={makeCollection}>
                  {t("Make a collection")}
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="rounded-xl border border-line bg-panel-2 p-3 text-[12.5px] leading-relaxed text-muted">
        <b className="text-text">{t("How it works")}:</b> {t("the app loads this URL when it opens and puts the rows into the list “{name}”. Bind a List view to it (Source = {name}) and show {item.field} in its template. The “refreshSource” block (Network) loads it again — e.g. on pull-to-refresh or a button.", { name: src.name })}
        {usedIn.length > 0 && (
          <div className="mt-1.5 text-text">
            {t("Used on")}: {usedIn.join(", ")}
          </div>
        )}
      </div>
    </div>
  );
}
