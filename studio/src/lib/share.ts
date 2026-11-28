// Loyihani havola orqali ulashish: JSON gzip bilan siqiladi va URL # qismiga yoziladi
// (server ga hech narsa yuborilmaydi — havolani olgan odam o'zi ochadi).
import type { Project } from "./model";

import { t } from "@/lib/i18n";
function toB64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64Url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const res = new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

/** Copy for sharing (studio-only state removed). */
export function shareable(p: Project): Project {
  return { ...p, blockly: undefined };
}

/**
 * Shorter links (v2): random ids become short codes and the JSON is deflated
 * (no gzip header). Old gzip links still open.
 */
function minify(p: Project): string {
  let json = JSON.stringify(shareable(p));
  const ids = new Set<string>();
  for (const m of json.matchAll(/"id":"([a-z0-9]{10,})"/g)) ids.add(m[1]);
  let n = 0;
  for (const id of ids) {
    const short = `~${(n++).toString(36)}`;
    json = json.split(id).join(short);
  }
  return json;
}

export async function encodeProject(p: Project): Promise<string> {
  const json = new TextEncoder().encode(minify(p));
  return `2.${toB64Url(await pipe(json, new CompressionStream("deflate-raw")))}`;
}

export async function decodeProject(code: string): Promise<Project> {
  const c = code.trim();
  const v2 = c.startsWith("2.");
  const bytes = await pipe(fromB64Url(v2 ? c.slice(2) : c), new DecompressionStream(v2 ? "deflate-raw" : "gzip"));
  const p = JSON.parse(new TextDecoder().decode(bytes)) as Project;
  if (p?.format !== "flutsketch" || !Array.isArray(p.screens)) throw new Error(t("This is not a FlutterSketch project"));
  return p;
}

export async function shareUrl(p: Project): Promise<string> {
  return `${window.location.origin}/share#p=${await encodeProject(p)}`;
}

/** Stores the project in the site's link store; returns a short id (null if unavailable). */
export async function shortId(p: Project): Promise<string | null> {
  try {
    const r = await fetch("/api/share", { method: "POST", headers: { "content-type": "text/plain" }, body: await encodeProject(p) });
    if (!r.ok) return null;
    const j = (await r.json()) as { id?: string };
    return j.id ?? null;
  } catch {
    return null;
  }
}

/** Short "open a copy" link: /s/<id>. */
export async function shortShareUrl(p: Project): Promise<string | null> {
  const id = await shortId(p);
  return id ? `${window.location.origin}/s/${id}` : null;
}

/** Loads an encoded project by short id. */
export async function loadShort(id: string): Promise<Project> {
  const r = await fetch(`/api/share/${encodeURIComponent(id)}`);
  if (!r.ok) throw new Error("not found");
  return decodeProject(((await r.json()) as { code: string }).code);
}
