import "server-only";

import { PERMISSION_KEYS } from "../android";
import { FS_ANDROID_PY, ICON_DENSITIES } from "../androidPatch";

// Bulutli APK yig'ish: GitHub Actions builder reposi bilan ishlash.
// Sozlash: /builder/README.md

const API = "https://api.github.com";

export interface BuilderConfig {
  token: string;
  repo: string;
  branch: string;
  accessKey: string | null;
}

export function builderConfig(): BuilderConfig | null {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.BUILDER_REPO;
  if (!token || !repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return null;
  return {
    token,
    repo,
    branch: process.env.BUILDER_BRANCH || "main",
    accessKey: process.env.BUILD_ACCESS_KEY || null,
  };
}

export class BuildError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

async function gh<T>(cfg: BuilderConfig, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}/repos/${cfg.repo}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      ...init.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new BuildError(`GitHub API ${res.status}: ${text.slice(0, 200)}`, 502);
  }
  return (await res.json()) as T;
}

// ------------------------------------------------------------- tekshiruvlar

const PKG_RE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;
const NAME_RE = /^[a-z][a-z0-9_]*$/;
/** Faqat lib/ ichidagi .dart fayllar qabul qilinadi (workflow va boshqa fayllarni yozib bo'lmaydi). */
const PATH_RE = /^lib\/(?:[a-z0-9_]+\/)*[a-z0-9_]+\.dart$/;
const MAX_FILES = 200;
const MAX_BYTES = 2_000_000;
export const ID_RE = /^b[a-z0-9]{8,24}$/;

export interface AndroidOptions {
  version: string;
  buildNumber: number;
  permissions: string[];
  label: string;
  /** zichlik -> PNG (base64) */
  icons: Record<string, string>;
}

export interface BuildRequest {
  packageId: string;
  appName: string;
  files: { path: string; content: string }[];
  android: AndroidOptions;
  /** Local builds: APK or Play Store bundle, debug or upload-key signing. */
  /** Extra pub.dev packages (validated). */
  packages?: Record<string, string>;
  release?: {
    format: "apk" | "aab" | "web" | "windows" | "macos" | "linux";
    sign: "debug" | "upload" | "custom";
    /** APK only: one smaller APK per CPU architecture. */
    split?: boolean;
    keystore?: { data: string; storePassword: string; keyPassword: string; alias: string };
  };
}

const PNG_B64 = "iVBORw0KGgo"; // PNG imzosi base64 da
const MAX_ICON_B64 = 400_000;

/** Android sozlamalarini tekshiradi; noto'g'ri yoki yo'q bo'lsa — xavfsiz standart. */
function validateAndroid(v: unknown, appName: string): AndroidOptions {
  const a = (v && typeof v === "object" ? v : {}) as Partial<AndroidOptions>;
  const version = typeof a.version === "string" && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(a.version) ? a.version : "1.0.0";
  const n = Number(a.buildNumber);
  const buildNumber = Number.isInteger(n) && n >= 1 && n <= 2_100_000_000 ? n : 1;
  const permissions = Array.isArray(a.permissions)
    ? [...new Set(a.permissions.filter((p): p is string => typeof p === "string" && PERMISSION_KEYS.includes(p)))]
    : ["INTERNET"];
  const label = (typeof a.label === "string" ? a.label : appName).replace(/[\u0000-\u001f]/g, "").trim().slice(0, 50);
  const icons: Record<string, string> = {};
  if (a.icons && typeof a.icons === "object") {
    for (const d of ICON_DENSITIES) {
      const b = (a.icons as Record<string, unknown>)[d];
      if (typeof b !== "string" || b.length > MAX_ICON_B64 || !b.startsWith(PNG_B64) || !/^[A-Za-z0-9+/=]+$/.test(b)) {
        throw new BuildError("Invalid icon (must be a PNG)");
      }
      icons[d] = b;
    }
  }
  return { version, buildNumber, permissions, label, icons };
}

/** pub.dev packages the generated code may import (versions match the code generator). */
const KNOWN_DEPS: Record<string, string> = {
  qr_flutter: "^4.1.0",
  lottie: "^3.7.0",
  flutter_map: "^8.3.2",
  latlong2: "^0.10.1",
  video_player: "^2.14.1",
  webview_flutter: "^4.14.1",
  image_picker: "^1.1.2",
  mobile_scanner: "^7.5.0",
};

/** Known packages imported by the generated files (camera, media, maps …). */
export function importedDeps(req: BuildRequest): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of req.files) for (const m of f.content.matchAll(/package:([a-z0-9_]+)\//g)) if (KNOWN_DEPS[m[1]]) out[m[1]] = KNOWN_DEPS[m[1]];
  return out;
}

/** SharedPreferences: the store blocks, translations (saved language) and offline data sources. */
export const usesStore = (req: BuildRequest) => req.files.some((f) => f.path === "lib/fs_store.dart" || f.content.includes("package:shared_preferences/"));
export const usesLauncher = (req: BuildRequest) => req.files.some((f) => f.content.includes("package:url_launcher/"));
export const usesHttp = (req: BuildRequest) => req.files.some((f) => f.content.includes("package:http/"));
export const usesFonts = (req: BuildRequest) => req.files.some((f) => f.content.includes("package:google_fonts/"));

export function validateRequest(body: unknown): BuildRequest {
  const b = body as Partial<BuildRequest> | null;
  if (!b || typeof b !== "object") throw new BuildError("Invalid request");
  if (typeof b.packageId !== "string" || !PKG_RE.test(b.packageId)) throw new BuildError("Invalid package name");
  if (typeof b.appName !== "string" || b.appName.length > 60) throw new BuildError("Invalid app name");
  if (!Array.isArray(b.files) || b.files.length === 0 || b.files.length > MAX_FILES) throw new BuildError("Invalid file list");
  let total = 0;
  for (const f of b.files) {
    if (!f || typeof f.path !== "string" || typeof f.content !== "string") throw new BuildError("Invalid file");
    if (!PATH_RE.test(f.path)) throw new BuildError(`Ruxsat etilmagan fayl: ${f.path.slice(0, 80)}`);
    total += f.content.length;
  }
  if (total > MAX_BYTES) throw new BuildError("Project is too large");
  if (!b.files.some((f) => f.path === "lib/main.dart")) throw new BuildError("lib/main.dart topilmadi");
  const r = (b as { release?: { format?: unknown; sign?: unknown; split?: unknown; keystore?: Record<string, unknown> } }).release;
  const safe = (v: unknown, re = /^[^"\\$\n]{1,128}$/) => typeof v === "string" && re.test(v);
  const ks = r?.keystore;
  const keystore =
    r?.sign === "custom" && ks && typeof ks.data === "string" && ks.data.length < 300_000 && safe(ks.storePassword) && safe(ks.keyPassword) && safe(ks.alias)
      ? { data: ks.data, storePassword: String(ks.storePassword), keyPassword: String(ks.keyPassword), alias: String(ks.alias) }
      : undefined;
  if (r?.sign === "custom" && !keystore) throw new BuildError("Keystore file or passwords are invalid", 400);
  const rawPkgs = (b as { packages?: unknown }).packages;
  const packages: Record<string, string> = {};
  if (rawPkgs && typeof rawPkgs === "object")
    for (const [n, v] of Object.entries(rawPkgs as Record<string, unknown>).slice(0, 30))
      if (/^[a-z][a-z0-9_]{0,63}$/.test(n) && typeof v === "string" && /^(any|[\^~]?\d+\.\d+\.\d+([+-][\w.]+)?|[<>=]{1,2}\s*\d+\.\d+\.\d+(\s+[<>=]{1,2}\s*\d+\.\d+\.\d+)?)$/.test(v.trim())) packages[n] = v.trim();
  const release = {
    format: (["aab", "web", "windows", "macos", "linux"].includes(String(r?.format)) ? r?.format : "apk") as "apk" | "aab" | "web" | "windows" | "macos" | "linux",
    sign: r?.sign === "upload" ? ("upload" as const) : keystore ? ("custom" as const) : ("debug" as const),
    split: r?.split === true && r?.format !== "aab",
    keystore,
  };
  return { packageId: b.packageId, appName: b.appName, files: b.files, android: validateAndroid(b.android, b.appName), release, packages };
}

export function dartName(packageId: string): string {
  const last = packageId.split(".").pop()!.replace(/[^a-z0-9_]/g, "_");
  return NAME_RE.test(last) ? last : `app_${last}`;
}

/** pubspec server tomonida yoziladi — foydalanuvchi qo'shimcha paket qo'sha olmaydi. */
/** `withStore` — loyihada SharedPreferences bloklari bor (lib/fs_store.dart). Boshqa paket qo'shib bo'lmaydi. */
export function pubspec(name: string, appName: string, withStore = false, withLauncher = false, version = "1.0.0+1", withHttp = false, withFonts = false, packages: Record<string, string> = {}): string {
  const extra = Object.entries(packages)
    .map(([n, v]) => `  ${n}: ${v}\n`)
    .join("");
  const desc = appName.replace(/[^\p{L}\p{N} .,!?-]/gu, "").slice(0, 60) || "FlutterSketch app";
  const ver = /^\d+\.\d+\.\d+\+\d+$/.test(version) ? version : "1.0.0+1";
  return `name: ${name}
description: "${desc}"
publish_to: 'none'
version: ${ver}

environment:
  sdk: ^3.6.0

dependencies:
  flutter:
    sdk: flutter
${withStore ? "  shared_preferences: ^2.5.0\n" : ""}${withLauncher ? "  url_launcher: ^6.3.0\n" : ""}${withHttp ? "  http: ^1.2.0\n" : ""}${withFonts ? "  google_fonts: ^6.2.1\n" : ""}${extra}
flutter:
  uses-material-design: true
`;
}

// ------------------------------------------------------------- amallar

export async function startBuild(cfg: BuilderConfig, req: BuildRequest): Promise<string> {
  const id = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const org = req.packageId.slice(0, req.packageId.lastIndexOf("."));
  const name = dartName(req.packageId);

  const ref = await gh<{ object: { sha: string } }>(cfg, `/git/ref/heads/${encodeURIComponent(cfg.branch)}`);
  const base = await gh<{ tree: { sha: string } }>(cfg, `/git/commits/${ref.object.sha}`);
  const a = req.android;
  const entries = [
    ...req.files.map((f) => ({ path: `app/${f.path}`, content: f.content })),
    { path: "app/pubspec.yaml", content: pubspec(name, req.appName, usesStore(req), usesLauncher(req), `${a.version}+${a.buildNumber}`, usesHttp(req), usesFonts(req), { ...importedDeps(req), ...(req.packages ?? {}) }) },
    { path: "app/fsbuild.json", content: JSON.stringify({ org, name, label: a.label, permissions: a.permissions }) },
    { path: "app/fs_android.py", content: FS_ANDROID_PY },
  ];
  // Ikonkalar — ikkilik fayl: avval base64 blob yaratiladi.
  const icons = await Promise.all(
    Object.entries(a.icons).map(async ([d, b64]) => {
      const blob = await gh<{ sha: string }>(cfg, "/git/blobs", { method: "POST", body: JSON.stringify({ content: b64, encoding: "base64" }) });
      return { path: `app/fsicon/${d}.png`, mode: "100644", type: "blob", sha: blob.sha };
    }),
  );
  const tree = await gh<{ sha: string }>(cfg, "/git/trees", {
    method: "POST",
    body: JSON.stringify({
      base_tree: base.tree.sha,
      tree: [...entries.map((e) => ({ path: e.path, mode: "100644", type: "blob", content: e.content })), ...icons],
    }),
  });
  const commit = await gh<{ sha: string }>(cfg, "/git/commits", {
    method: "POST",
    body: JSON.stringify({ message: `FlutterSketch build ${id}`, tree: tree.sha, parents: [ref.object.sha] }),
  });
  await gh(cfg, "/git/refs", {
    method: "POST",
    body: JSON.stringify({ ref: `refs/heads/build/${id}`, sha: commit.sha }),
  });
  return id;
}

interface Run {
  id: number;
  status: string;
  conclusion: string | null;
  html_url: string;
  created_at: string;
}

async function findRun(cfg: BuilderConfig, id: string): Promise<Run | null> {
  const r = await gh<{ workflow_runs: Run[] }>(
    cfg,
    `/actions/runs?branch=${encodeURIComponent(`build/${id}`)}&event=push&per_page=1`,
  );
  return r.workflow_runs[0] ?? null;
}

export interface BuildStatus {
  state: "queued" | "running" | "success" | "failed";
  url: string | null;
  /** Yuklab olish uchun tayyor .apk bor. */
  artifact: boolean;
}

interface Release {
  assets: { id: number; name: string; size: number }[];
}

/** `build-<id>` release (workflow APK ni shu yerga yuklaydi). */
async function findRelease(cfg: BuilderConfig, id: string): Promise<Release | null> {
  const res = await fetch(`${API}/repos/${cfg.repo}/releases/tags/build-${id}`, {
    headers: { Authorization: `Bearer ${cfg.token}`, Accept: "application/vnd.github+json" },
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new BuildError(`GitHub API ${res.status}`, 502);
  return (await res.json()) as Release;
}

export async function buildStatus(cfg: BuilderConfig, id: string): Promise<BuildStatus> {
  const run = await findRun(cfg, id);
  if (!run) return { state: "queued", url: null, artifact: false };
  if (run.status !== "completed") {
    return { state: run.status === "in_progress" ? "running" : "queued", url: run.html_url, artifact: false };
  }
  if (run.conclusion !== "success") return { state: "failed", url: run.html_url, artifact: false };
  const rel = await findRelease(cfg, id);
  return { state: "success", url: run.html_url, artifact: !!rel?.assets.some((a) => a.name.endsWith(".apk")) };
}

/**
 * .apk uchun qisqa muddatli imzolangan havola. GitHub 302 qaytaradi; fayl
 * Vercel orqali o'tmaydi (hajm limiti yo'q). Private repo uchun ham ishlaydi.
 */
export async function artifactUrl(cfg: BuilderConfig, id: string): Promise<string> {
  const rel = await findRelease(cfg, id);
  const asset = rel?.assets.find((a) => a.name.endsWith(".apk"));
  if (!asset) throw new BuildError("APK not found or expired", 404);
  const res = await fetch(`${API}/repos/${cfg.repo}/releases/assets/${asset.id}`, {
    headers: { Authorization: `Bearer ${cfg.token}`, Accept: "application/octet-stream" },
    redirect: "manual",
    cache: "no-store",
  });
  const loc = res.headers.get("location");
  if (!loc) throw new BuildError("Could not get a download link", 502);
  return loc;
}
export function checkAccess(cfg: BuilderConfig, req: Request) {
  if (cfg.accessKey && req.headers.get("x-build-key") !== cfg.accessKey) {
    throw new BuildError("Invalid access key", 401);
  }
}

export function errorResponse(e: unknown): Response {
  if (e instanceof BuildError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Server error" }, { status: 500 });
}
