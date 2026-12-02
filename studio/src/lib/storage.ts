// Loyihalarni brauzerda (IndexedDB + eski localStorage migratsiyasi va fallback) saqlash.
import type { Project } from "./model";

const DB_NAME = "flutsketch_db";
const DB_VERSION = 1;
const STORE = "projects";

const LEGACY_INDEX = "fs.index.v1";
const legacyKey = (id: string) => `fs.project.${id}`;

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

let dbPromise: Promise<IDBDatabase | null> | null = null;
let migrationPromise: Promise<void> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath: "id" });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            db.close();
            dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = () => {
          console.error("IndexedDB open error:", req.error);
          dbPromise = null;
          resolve(null);
        };
        req.onblocked = () => {
          console.warn("IndexedDB open blocked");
          resolve(null);
        };
      } catch (e) {
        console.error("IndexedDB unavailable:", e);
        dbPromise = null;
        resolve(null);
      }
    });
  }
  return dbPromise;
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

// --- Legacy localStorage fallback helpers ---

function legacyList(): Project[] {
  const ids: string[] = safe(() => JSON.parse(localStorage.getItem(LEGACY_INDEX) ?? "[]"), []);
  const out: Project[] = [];
  for (const id of ids) {
    const p = legacyLoad(id);
    if (p) out.push(p);
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

function legacyLoad(id: string): Project | null {
  return safe(() => {
    const raw = localStorage.getItem(legacyKey(id));
    return raw ? (JSON.parse(raw) as Project) : null;
  }, null);
}

function legacySave(p: Project): boolean {
  return safe(() => {
    p.updatedAt = Date.now();
    localStorage.setItem(legacyKey(p.id), JSON.stringify(p));
    const ids: string[] = JSON.parse(localStorage.getItem(LEGACY_INDEX) ?? "[]");
    if (!ids.includes(p.id)) localStorage.setItem(LEGACY_INDEX, JSON.stringify([...ids, p.id]));
    return true;
  }, false);
}

function legacyDelete(id: string) {
  safe(() => {
    localStorage.removeItem(legacyKey(id));
    const ids: string[] = JSON.parse(localStorage.getItem(LEGACY_INDEX) ?? "[]");
    localStorage.setItem(LEGACY_INDEX, JSON.stringify(ids.filter((x) => x !== id)));
  }, undefined);
}

/** Eski localStorage dagi loyihalarni bir marta IndexedDB ga ko'chiradi. */
async function ensureMigrated(db: IDBDatabase): Promise<void> {
  if (typeof localStorage === "undefined") return;
  if (!migrationPromise) {
    migrationPromise = (async () => {
      const legacy = legacyList();
      if (legacy.length === 0) return;
      try {
        const tx = db.transaction(STORE, "readwrite");
        const store = tx.objectStore(STORE);
        for (const p of legacy) {
          const existing = await idbReq(store.get(p.id));
          if (!existing) store.put(p);
        }
        await idbDone(tx);
        for (const p of legacy) {
          safe(() => localStorage.removeItem(legacyKey(p.id)), undefined);
        }
        safe(() => localStorage.removeItem(LEGACY_INDEX), undefined);
      } catch (e) {
        console.error("Failed to migrate legacy projects to IndexedDB:", e);
        migrationPromise = null;
      }
    })();
  }
  return migrationPromise;
}

async function getDb(): Promise<IDBDatabase | null> {
  const db = await openDb();
  if (db) await ensureMigrated(db);
  return db;
}

export async function listProjects(): Promise<Project[]> {
  const db = await getDb();
  if (!db) return legacyList();
  try {
    const tx = db.transaction(STORE, "readonly");
    const all = (await idbReq(tx.objectStore(STORE).getAll())) as Project[];
    return all.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  } catch (e) {
    console.error("IndexedDB listProjects error:", e);
    return legacyList();
  }
}

export async function loadProject(id: string): Promise<Project | null> {
  const db = await getDb();
  if (!db) return legacyLoad(id);
  try {
    const tx = db.transaction(STORE, "readonly");
    const p = (await idbReq(tx.objectStore(STORE).get(id))) as Project | undefined;
    return p ?? null;
  } catch (e) {
    console.error("IndexedDB loadProject error:", e);
    return legacyLoad(id);
  }
}

export async function saveProject(p: Project): Promise<boolean> {
  p.updatedAt = Date.now();
  const db = await getDb();
  if (!db) return legacySave(p);
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(p);
    await idbDone(tx);
    return true;
  } catch (e) {
    console.error("IndexedDB saveProject error:", e);
    return false;
  }
}

export async function deleteProject(id: string): Promise<void> {
  const db = await getDb();
  if (!db) {
    legacyDelete(id);
    return;
  }
  try {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    await idbDone(tx);
  } catch (e) {
    console.error("IndexedDB deleteProject error:", e);
  }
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
