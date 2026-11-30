"use client";

import { useState } from "react";

import { t } from "@/lib/i18n";
import type { DataSource } from "@/lib/model";
import { useEditor } from "@/lib/store";

import { Button, Icon } from "../ui";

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

export function SourceEditor({ src, onRenamed }: { src: DataSource; onRenamed: (n: string) => void }) {
  const mutate = useEditor((s) => s.mutate);
  const [answer, setAnswer] = useState<unknown>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<DataSource>) =>
    mutate((p) => void (p.dataSources = (p.dataSources ?? []).map((d) => (d.name === src.name ? { ...d, ...patch } : d))), `source.${src.name}`);

  const test = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch(src.url, { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const json = (await r.json()) as unknown;
      setAnswer(json);
      const rows = jsonRows(json, src.path);
      set({ fields: [...new Set(rows.slice(0, 20).flatMap((x) => Object.keys(x)))].slice(0, 30) });
    } catch (e) {
      setErr(`${(e as Error).message} — ${t("check the URL; the API must allow requests from the browser (CORS)")}`);
    } finally {
      setBusy(false);
    }
  };

  const rows = answer === undefined ? [] : jsonRows(answer, src.path);
  const cols = [...new Set(rows.slice(0, 20).flatMap((x) => Object.keys(x)))].slice(0, 8);
  const paths = answer === undefined ? [] : listPaths(answer);
  const usedIn = useEditor.getState().project!.screens.filter((s) => JSON.stringify(s.root).includes(`"source":"${src.name}"`) || JSON.stringify(s.events).includes(`"${src.name}"`)).map((s) => s.name);

  return (
    <div className="space-y-4 p-5">
      <div className="flex items-center gap-2">
        <Icon name="cloud_sync" size={20} className="text-accent" />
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
      <div className="grid gap-3 rounded-xl border border-line bg-panel p-4 sm:grid-cols-[1fr_200px_auto]">
        <label className="text-[12px] text-muted">
          URL (GET)
          <input className="field mt-1 font-mono !text-[12.5px]" placeholder="https://api.example.com/products" value={src.url} onChange={(e) => set({ url: e.target.value })} />
        </label>
        <label className="text-[12px] text-muted">
          {t("List path in the answer")}
          <input className="field mt-1 font-mono !text-[12.5px]" placeholder={t("empty = the answer itself")} value={src.path} onChange={(e) => set({ path: e.target.value })} list={`paths-${src.name}`} />
          <datalist id={`paths-${src.name}`}>
            {paths.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
        </label>
        <div className="flex items-end">
          <Button variant="primary" icon={busy ? "hourglass_top" : "play_arrow"} disabled={!src.url || busy} onClick={() => void test()}>
            {t("Test")}
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-line bg-panel px-4 py-3 text-[13px]">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={src.cache !== false} onChange={(e) => set({ cache: e.target.checked })} />
          <Icon name="cloud_off" size={17} className="text-accent" />
          <span>
            {t("Offline cache")} <span className="text-[12px] text-muted">— {t("the last data is saved on the phone and shown at once, also without internet")}</span>
          </span>
        </label>
        <label className="flex items-center gap-2">
          <Icon name="autorenew" size={17} className="text-accent" />
          {t("Refresh every")}
          <input type="number" min={0} max={1440} className="field !h-8 !w-20" value={src.refresh ?? 0} onChange={(e) => set({ refresh: Math.max(0, Number(e.target.value) || 0) })} />
          {t("min (0 — off)")}
        </label>
      </div>
      <div className="rounded-xl border border-line bg-panel-2 p-3 text-[12.5px] leading-relaxed text-muted">
        <b className="text-text">{t("How it works")}:</b> {t("the app loads this URL when it opens and puts the rows into the list “{name}”. Bind a List view to it (Source = {name}) and show {item.field} in its template. The “refreshSource” block (Network) loads it again — e.g. on pull-to-refresh or a button.", { name: src.name })}
        {usedIn.length > 0 && (
          <div className="mt-1.5 text-accent">
            {t("Used on")}: {usedIn.join(", ")}
          </div>
        )}
      </div>
      {err && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-[12.5px] text-danger">{err}</p>}
      {(src.fields?.length ?? 0) > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
          <span className="text-muted">{t("Fields")}:</span>
          {src.fields!.map((f) => (
            <button key={f} className="rounded-md bg-accent/10 px-2 py-0.5 font-mono text-accent" title={t("Copy")} onClick={() => void navigator.clipboard.writeText(`{item.${f}}`)}>
              {`{item.${f}}`}
            </button>
          ))}
        </div>
      )}
      {answer !== undefined && (
        <div className="overflow-auto rounded-xl border border-line">
          <div className="border-b border-line bg-panel-2 px-3 py-1.5 text-[12px] text-muted">{t("{n} rows", { n: rows.length })}</div>
          <table className="w-full text-[12.5px]">
            <thead className="text-left text-[11px] uppercase text-faint">
              <tr>
                {cols.map((c) => (
                  <th key={c} className="px-3 py-1.5">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 8).map((r, i) => (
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
        </div>
      )}
    </div>
  );
}
