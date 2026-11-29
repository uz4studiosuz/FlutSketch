// Loyihalarni brauzerda (localStorage) saqlash.
import type { Project } from "./model";

const INDEX = "fs.index.v1";
const key = (id: string) => `fs.project.${id}`;

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export function listProjects(): Project[] {
  const ids: string[] = safe(() => JSON.parse(localStorage.getItem(INDEX) ?? "[]"), []);
  const out: Project[] = [];
  for (const id of ids) {
    const p = loadProject(id);
    if (p) out.push(p);
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function loadProject(id: string): Project | null {
  return safe(() => {
    const raw = localStorage.getItem(key(id));
    return raw ? (JSON.parse(raw) as Project) : null;
  }, null);
}

export function saveProject(p: Project): boolean {
  return safe(() => {
    p.updatedAt = Date.now();
    localStorage.setItem(key(p.id), JSON.stringify(p));
    const ids: string[] = JSON.parse(localStorage.getItem(INDEX) ?? "[]");
    if (!ids.includes(p.id)) localStorage.setItem(INDEX, JSON.stringify([...ids, p.id]));
    return true;
  }, false);
}

export function deleteProject(id: string) {
  safe(() => {
    localStorage.removeItem(key(id));
    const ids: string[] = JSON.parse(localStorage.getItem(INDEX) ?? "[]");
    localStorage.setItem(INDEX, JSON.stringify(ids.filter((x) => x !== id)));
  }, undefined);
}

/** Faylni yuklab olish. */
export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.click();
  });
}

/** Several files at once (asset upload). */
export function pickFiles(accept: string): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.multiple = true;
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.click();
  });
}
