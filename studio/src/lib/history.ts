// Versiyalar tarixi: loyiha holatining nusxalari (brauzerda, localStorage).
import type { Project } from "./model";

export interface Snapshot {
  at: number;
  label: string;
  /** Loyiha JSON matni */
  data: string;
}

const key = (id: string) => `fs.history.${id}`;
const MAX = 25;
/** Avtomatik nusxalar orasidagi eng kam vaqt. */
const AUTO_GAP = 10 * 60 * 1000;

export function listSnapshots(id: string): Snapshot[] {
  try {
    const v = JSON.parse(localStorage.getItem(key(id)) ?? "[]");
    return Array.isArray(v) ? (v as Snapshot[]) : [];
  } catch {
    return [];
  }
}

function write(id: string, list: Snapshot[]): boolean {
  // Joy tugasa eng eskilarini tashlab qayta urinamiz.
  for (let l = list; l.length > 0; l = l.slice(1)) {
    try {
      localStorage.setItem(key(id), JSON.stringify(l));
      return true;
    } catch {
      // QuotaExceededError
    }
  }
  return false;
}

/** Nusxa saqlash. `auto` bo'lsa — oxirgi nusxadan 10 daqiqa o'tgan va o'zgarish bo'lsagina. */
export function saveSnapshot(p: Project, label: string, auto = false): boolean {
  const list = listSnapshots(p.id);
  const data = JSON.stringify({ ...p, blockly: undefined });
  const last = list[list.length - 1];
  if (auto && last && (Date.now() - last.at < AUTO_GAP || last.data === data)) return false;
  if (last && last.data === data && !auto) {
    last.label = label;
    return write(p.id, list);
  }
  return write(p.id, [...list, { at: Date.now(), label, data }].slice(-MAX));
}

export function deleteSnapshot(id: string, at: number) {
  write(id, listSnapshots(id).filter((s) => s.at !== at));
  if (listSnapshots(id).length === 0) localStorage.removeItem(key(id));
}

export function clearHistory(id: string) {
  localStorage.removeItem(key(id));
}
