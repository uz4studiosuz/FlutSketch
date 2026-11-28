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

/** Ulashish uchun loyiha nusxasi (studiya holati olib tashlanadi). */
export function shareable(p: Project): Project {
  return { ...p, blockly: undefined };
}

export async function encodeProject(p: Project): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(shareable(p)));
  return toB64Url(await pipe(json, new CompressionStream("gzip")));
}

export async function decodeProject(code: string): Promise<Project> {
  const bytes = await pipe(fromB64Url(code.trim()), new DecompressionStream("gzip"));
  const p = JSON.parse(new TextDecoder().decode(bytes)) as Project;
  if (p?.format !== "flutsketch" || !Array.isArray(p.screens)) throw new Error(t("This is not a FlutterSketch project"));
  return p;
}

export async function shareUrl(p: Project): Promise<string> {
  return `${window.location.origin}/share#p=${await encodeProject(p)}`;
}
