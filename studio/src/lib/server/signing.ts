import "server-only";

import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/**
 * Google Play release signing for local builds: one upload key per package,
 * generated once with `keytool` and kept in ~/.fluttersketch/keys (back it up!).
 */
export interface Keystore {
  file: string;
  password: string;
  /** Defaults to `password` (generated keys use one password). */
  keyPassword?: string;
  alias: string;
}

const KEYS_DIR = path.join(os.homedir(), ".fluttersketch", "keys");

function sh(cmd: string, args: string[]): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout: 120_000 }, (err, stdout, stderr) =>
      resolve({ code: err ? ((err as { code?: number }).code ?? 1) : 0, out: `${stdout}${stderr}` }),
    );
  });
}

/** keytool from PATH, the JDK Flutter uses, or Android Studio's bundled JBR. */
export async function findKeytool(): Promise<string | null> {
  const exe = process.platform === "win32" ? "keytool.exe" : "keytool";
  if ((await sh(exe, ["-help"])).code === 0) return exe;
  const doctor = await sh(process.platform === "win32" ? "flutter.bat" : "flutter", ["doctor", "-v"]);
  const m = doctor.out.match(/Java binary at:\s*(.+?)java(?:\.exe)?\s*$/m);
  const candidates = [
    m ? path.join(m[1].trim(), exe) : "",
    "C:\\Program Files\\Android\\Android Studio\\jbr\\bin\\keytool.exe",
    "/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool",
    path.join(os.homedir(), "android-studio", "jbr", "bin", "keytool"),
    "/opt/android-studio/jbr/bin/keytool",
  ];
  return candidates.find((c) => c && existsSync(c)) ?? null;
}

export async function ensureKeystore(pkg: string, log: (l: string) => void): Promise<Keystore> {
  await mkdir(KEYS_DIR, { recursive: true });
  const file = path.join(KEYS_DIR, `${pkg}.jks`);
  const meta = path.join(KEYS_DIR, `${pkg}.json`);
  if (existsSync(file) && existsSync(meta)) {
    const k = JSON.parse(await readFile(meta, "utf8")) as Keystore;
    log(`Upload key: ${file}`);
    return { ...k, file };
  }
  const keytool = await findKeytool();
  if (!keytool) throw new Error("keytool not found — install Android Studio (it ships a JDK) or add a JDK to PATH");
  const password = randomBytes(18).toString("base64url");
  const r = await sh(keytool, [
    "-genkeypair", "-v", "-keystore", file, "-storetype", "JKS", "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000",
    "-alias", "upload", "-storepass", password, "-keypass", password, "-dname", `CN=${pkg}, O=FlutterSketch`,
  ]);
  if (r.code !== 0) throw new Error(`keytool failed: ${r.out.slice(-300)}`);
  const k: Keystore = { file, password, alias: "upload" };
  await writeFile(meta, JSON.stringify(k, null, 2), "utf8");
  log(`New upload key created: ${file} — BACK IT UP. Google Play needs the same key for every update.`);
  return k;
}

/** Points the release build type at the upload key (build.gradle.kts or build.gradle). */
export async function applySigning(projectDir: string, k: Keystore) {
  const kts = path.join(projectDir, "android", "app", "build.gradle.kts");
  const groovy = path.join(projectDir, "android", "app", "build.gradle");
  const file = k.file.replace(/\\/g, "/");
  if (existsSync(kts)) {
    let s = await readFile(kts, "utf8");
    const block = `    signingConfigs {\n        create("upload") {\n            storeFile = file("${file}")\n            storePassword = "${k.password}"\n            keyAlias = "${k.alias}"\n            keyPassword = "${k.keyPassword ?? k.password}"\n        }\n    }\n\n    buildTypes {`;
    s = s.replace(/\n    buildTypes \{/, `\n${block}`).replace(/signingConfigs\.getByName\("debug"\)/, 'signingConfigs.getByName("upload")');
    await writeFile(kts, s, "utf8");
  } else if (existsSync(groovy)) {
    let s = await readFile(groovy, "utf8");
    const block = `    signingConfigs {\n        upload {\n            storeFile file("${file}")\n            storePassword "${k.password}"\n            keyAlias "${k.alias}"\n            keyPassword "${k.keyPassword ?? k.password}"\n        }\n    }\n\n    buildTypes {`;
    s = s.replace(/\n    buildTypes \{/, `\n${block}`).replace(/signingConfig signingConfigs\.debug/, "signingConfig signingConfigs.upload");
    await writeFile(groovy, s, "utf8");
  } else throw new Error("android/app/build.gradle not found");
}
