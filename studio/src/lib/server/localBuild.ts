import "server-only";

// Kompyuterdagi Flutter SDK bilan APK yig'ish. Faqat studiya lokal ishga
// tushirilganda (npm run dev yoki FS_LOCAL_BUILD=1) va localhost dan.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { patchManifest } from "../androidPatch";
import { BuildError, dartName, importedDeps, pubspec, usesFonts, usesHttp, usesLauncher, usesStore, type BuildRequest } from "./builder";

import { applySigning, ensureKeystore } from "./signing";
export const LOCAL_ID_RE = /^l[a-z0-9]{8,24}$/;

export function localBuildEnabled(req: Request): boolean {
  const allowed = process.env.NODE_ENV === "development" || process.env.FS_LOCAL_BUILD === "1";
  if (!allowed) return false;
  const host = new URL(req.url).hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
}

export function assertLocal(req: Request) {
  if (!localBuildEnabled(req)) throw new BuildError("Local builds are only available when the studio runs on your computer", 403);
}

interface Job {
  state: "running" | "success" | "failed";
  step: string;
  log: string[];
  dir: string;
  apk: string | null;
  /** "app" or ABI name -> file (split-per-abi gives several APKs). */
  outputs: Record<string, string>;
  startedAt: number;
}

// Dev server bitta jarayon — ishlar xotirada saqlanadi (HMR dan omon qolishi uchun globalThis).
const g = globalThis as unknown as { __fsLocalJobs?: Map<string, Job>; __fsFlutter?: Promise<string | null> };
const jobs = (g.__fsLocalJobs ??= new Map());

function run(cmd: string, args: string[], cwd: string, onLine: (l: string) => void): Promise<number> {
  return new Promise((resolve) => {
    // Windows da `flutter` — .bat fayl, shuning uchun shell kerak. Argumentlar
    // foydalanuvchi matnidan emas: org/nom qat'iy regex bilan tekshirilgan
    // (faqat [a-z0-9_.]), shu sabab bitta buyruq satriga xavfsiz qo'shiladi.
    if (!args.every((a) => /^[\w.\-/]+$/.test(a))) {
      onLine(`Ruxsat etilmagan argument: ${args.join(" ")}`);
      return resolve(-1);
    }
    const p = spawn([cmd, ...args].join(" "), { cwd, shell: true, env: process.env });
    const feed = (b: Buffer) => b.toString().split(/\r?\n/).filter(Boolean).forEach(onLine);
    p.stdout.on("data", feed);
    p.stderr.on("data", feed);
    p.on("error", (e) => {
      onLine(String(e));
      resolve(-1);
    });
    p.on("close", (code) => resolve(code ?? -1));
  });
}

/** Flutter o'rnatilganmi (versiya satri yoki null). Natija keshlanadi. */
export function flutterVersion(): Promise<string | null> {
  g.__fsFlutter ??= new Promise((resolve) => {
    let first: string | null = null;
    run("flutter", ["--version"], os.tmpdir(), (l) => {
      if (!first && l.startsWith("Flutter")) first = l.trim();
    }).then((code) => resolve(code === 0 ? first ?? "Flutter" : null));
  });
  return g.__fsFlutter;
}

export function getJob(id: string): Job | undefined {
  return jobs.get(id);
}

export async function startLocalBuild(req: BuildRequest): Promise<string> {
  if (!(await flutterVersion())) throw new BuildError("Flutter was not found on this computer (`flutter` is not on PATH)", 503);
  for (const j of jobs.values()) if (j.state === "running") throw new BuildError("Another build is still running", 409);

  const id = `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const name = dartName(req.packageId);
  const org = req.packageId.slice(0, req.packageId.lastIndexOf("."));
  const dir = path.join(os.tmpdir(), "flutsketch-builds", id);
  const job: Job = { state: "running", step: "Writing files", log: [], dir, apk: null, outputs: {}, startedAt: Date.now() };
  jobs.set(id, job);

  const log = (l: string) => {
    job.log.push(l);
    if (job.log.length > 400) job.log.splice(0, job.log.length - 400);
  };

  (async () => {
    try {
      for (const f of req.files) {
        const target = path.join(dir, ...f.path.split("/"));
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, f.content, "utf8");
      }
      const a = req.android;
      await writeFile(
        path.join(dir, "pubspec.yaml"),
        pubspec(name, req.appName, usesStore(req), usesLauncher(req), `${a.version}+${a.buildNumber}`, usesHttp(req), usesFonts(req), { ...importedDeps(req), ...(req.packages ?? {}) }),
        "utf8",
      );

      const fmt = req.release?.format ?? "apk";
      if (fmt === "web" || fmt === "windows" || fmt === "macos" || fmt === "linux") {
        const host = process.platform === "win32" ? "windows" : process.platform === "darwin" ? "macos" : "linux";
        if (fmt !== "web" && fmt !== host) throw new Error(`A ${fmt} app can only be built on ${fmt} (this computer is ${host}).`);
        job.step = `Creating the ${fmt} project`;
        if ((await run("flutter", ["create", "--org", org, "--project-name", name, "--platforms", fmt, "."], dir, log)) !== 0) throw new Error("flutter create failed");
        job.step = `Building for ${fmt}`;
        if ((await run("flutter", ["build", fmt, "--release"], dir, log)) !== 0) throw new Error(`flutter build ${fmt} failed`);
        const out = {
          web: path.join(dir, "build", "web"),
          windows: path.join(dir, "build", "windows", "x64", "runner", "Release"),
          macos: path.join(dir, "build", "macos", "Build", "Products", "Release"),
          linux: path.join(dir, "build", "linux", "x64", "release", "bundle"),
        }[fmt];
        job.step = "Packing ZIP";
        const zipPath = path.join(dir, `${name}-${fmt}.zip`);
        await zipFolder(out, zipPath);
        job.outputs.app = zipPath;
        job.apk = zipPath;
        job.step = "Done";
        job.state = "success";
        return;
      }

      job.step = "Creating the Android project";
      if ((await run("flutter", ["create", "--org", org, "--project-name", name, "--platforms", "android", "."], dir, log)) !== 0) {
        throw new Error("flutter create failed");
      }

      // Ruxsatlar, ilova nomi va ikonka.
      const manifest = path.join(dir, "android", "app", "src", "main", "AndroidManifest.xml");
      await writeFile(manifest, patchManifest(await readFile(manifest, "utf8"), a.permissions, a.label), "utf8");
      for (const [d, b64] of Object.entries(a.icons)) {
        await writeFile(path.join(dir, "android", "app", "src", "main", "res", `mipmap-${d}`, "ic_launcher.png"), Buffer.from(b64, "base64"));
      }
      log(`Android: v${a.version}+${a.buildNumber}, permissions: ${a.permissions.join(", ") || "none"}${Object.keys(a.icons).length ? ", icon" : ""}`);

      // Flutter shabloni Gradle ga 8 GB beradi — xotira kam kompyuterlarda daemon o'chib qoladi.
      const props = path.join(dir, "android", "gradle.properties");
      if (existsSync(props)) {
        const freeGb = os.freemem() / 1024 ** 3;
        const heap = freeGb >= 10 ? "6G" : freeGb >= 6 ? "4G" : "2G";
        const text = await readFile(props, "utf8");
        await writeFile(props, text.replace(/-Xmx\d+[gGmM]/, `-Xmx${heap}`).replace(/-XX:MaxMetaspaceSize=\d+[gGmM]/, "-XX:MaxMetaspaceSize=1G"));
        log(`Gradle memory: -Xmx${heap} (free memory ${freeGb.toFixed(1)} GB)`);
      }

      const rel = req.release ?? { format: "apk", sign: "debug" };
      if (rel.sign === "upload") {
        job.step = "Signing with your upload key";
        await applySigning(dir, await ensureKeystore(req.packageId, log));
      } else if (rel.sign === "custom" && rel.keystore) {
        job.step = "Signing with your keystore";
        const file = path.join(dir, "upload-keystore.jks");
        await writeFile(file, Buffer.from(rel.keystore.data, "base64"));
        await applySigning(dir, { file, password: rel.keystore.storePassword, keyPassword: rel.keystore.keyPassword, alias: rel.keystore.alias });
        log(`Using your keystore (alias ${rel.keystore.alias})`);
      }
      const aab = rel.format === "aab";
      const split = !aab && rel.split === true;
      job.step = aab ? "Building the Play Store bundle (AAB)" : "Building the APK (3–6 minutes the first time)";
      const args = ["build", aab ? "appbundle" : "apk", "--release", ...(split ? ["--split-per-abi"] : [])];
      if ((await run("flutter", args, dir, log)) !== 0) throw new Error(`flutter build ${aab ? "appbundle" : "apk"} failed`);

      const out = path.join(dir, "build", "app", "outputs");
      if (aab) job.outputs.app = path.join(out, "bundle", "release", "app-release.aab");
      else if (split) {
        for (const abi of ["arm64-v8a", "armeabi-v7a", "x86_64"]) {
          const f = path.join(out, "flutter-apk", `app-${abi}-release.apk`);
          if (existsSync(f)) job.outputs[abi] = f;
        }
      } else job.outputs.app = path.join(out, "flutter-apk", "app-release.apk");
      const apk = job.outputs["arm64-v8a"] ?? Object.values(job.outputs).find((f) => existsSync(/* turbopackIgnore: true */ f));
      if (!apk || !existsSync(/* turbopackIgnore: true */ apk)) throw new Error(`${aab ? "AAB" : "APK"} file not found`);
      job.apk = apk;
      job.step = "Done";
      job.state = "success";
    } catch (e) {
      log(String(e instanceof Error ? e.message : e));
      job.step = "Error";
      job.state = "failed";
    }
  })();

  return id;
}

/** Zips a build output folder (web / desktop builds). */
async function zipFolder(folder: string, zipPath: string) {
  const { default: JSZip } = await import("jszip");
  const { readdir, readFile: rf, stat } = await import("node:fs/promises");
  const zip = new JSZip();
  const walk = async (d: string, rel: string) => {
    for (const name of await readdir(/* turbopackIgnore: true */ d)) {
      const full = path.join(d, name);
      const r = rel ? `${rel}/${name}` : name;
      if ((await stat(/* turbopackIgnore: true */ full)).isDirectory()) await walk(full, r);
      else zip.file(r, await rf(/* turbopackIgnore: true */ full));
    }
  };
  await walk(folder, "");
  await writeFile(zipPath, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
}
