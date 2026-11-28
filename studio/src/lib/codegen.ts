"use client";

import { bridge, type GeneratedFile } from "./bridge";
import type { Project } from "./model";

export const PKG_NAME = /^[a-z][a-z0-9_]{0,63}$/;
export const PKG_VERSION = /^(any|[\^~]?\d+\.\d+\.\d+([+-][\w.]+)?|[<>=]{1,2}\s*\d+\.\d+\.\d+(\s+[<>=]{1,2}\s*\d+\.\d+\.\d+)?)$/;

/** Valid extra pub.dev packages of the project. */
export function packagesOf(p: Project): Record<string, string> {
  return Object.fromEntries(Object.entries(p.packages ?? {}).filter(([n, v]) => PKG_NAME.test(n) && PKG_VERSION.test(v.trim())));
}

/** Adds the project's pub.dev packages to a pubspec.yaml text. */
export function withPackages(pubspec: string, pkgs: Record<string, string>): string {
  const add = Object.entries(pkgs).filter(([n]) => !new RegExp(`^\\s+${n}:`, "m").test(pubspec));
  if (!add.length) return pubspec;
  const lines = add.map(([n, v]) => `  ${n}: ${v.trim()}`).join("\n");
  return pubspec.replace(/^dependencies:\s*\n/m, (m) => `${m}${lines}\n`);
}

/**
 * Generates the Flutter project, then applies hand-edited files ("code overrides")
 * and extra pub.dev packages. Every export / build path uses this.
 */
export async function generateProject(p: Project): Promise<{ files: GeneratedFile[]; warnings: string[]; overridden: string[] }> {
  const r = await bridge.generate();
  const overrides = p.codeOverrides ?? {};
  const pkgs = packagesOf(p);
  const overridden: string[] = [];
  const files = r.files.map((f) => {
    let content = overrides[f.path] ?? f.content;
    if (f.path in overrides) overridden.push(f.path);
    if (f.path === "pubspec.yaml") content = withPackages(content, pkgs);
    return { ...f, content };
  });
  return { files, warnings: r.warnings, overridden };
}
