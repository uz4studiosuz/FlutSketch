"use client";

import JSZip from "jszip";

import type { GeneratedFile } from "./bridge";
import { dartPackage, type Project } from "./model";

export function orgOf(p: Project): string {
  const i = p.packageId.lastIndexOf(".");
  return i > 0 ? p.packageId.slice(0, i) : "com.example";
}

/** Eksport qilingan loyihaga qo'shiladi: GitHub ga push qilinsa APK avtomatik yig'iladi. */
export function apkWorkflow(p: Project): string {
  return `# FlutSketch: GitHub ga push qilinganda APK yig'adi.
# Natija: Actions -> oxirgi ishga tushirish -> Artifacts -> "apk".
name: Build APK

on:
  push:
    branches: [main, master]
  workflow_dispatch:

permissions:
  contents: read

jobs:
  apk:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"
      - uses: subosito/flutter-action@v2
        with:
          channel: stable
          cache: true
      - name: Platform papkalarini yaratish
        run: |
          if [ ! -d android ]; then
            flutter create --org ${orgOf(p)} --project-name ${dartPackage(p)} --platforms android .
          fi
      - run: flutter pub get
      - run: flutter build apk --release
      - uses: actions/upload-artifact@v4
        with:
          name: apk
          path: build/app/outputs/flutter-apk/app-release.apk
          retention-days: 14
`;
}

export async function buildProjectZip(p: Project, files: GeneratedFile[]): Promise<Blob> {
  const zip = new JSZip();
  const root = dartPackage(p);
  for (const f of files) zip.file(`${root}/${f.path}`, f.content);
  zip.file(`${root}/.github/workflows/build-apk.yml`, apkWorkflow(p));
  zip.file(`${root}/.gitignore`, ".dart_tool/\nbuild/\n.flutter-plugins*\n*.iml\n.idea/\n");
  const { blockly: _editorState, ...clean } = p;
  void _editorState;
  zip.file(`${root}/${root}.flutsketch.json`, JSON.stringify(clean, null, 2));
  return zip.generateAsync({ type: "blob" });
}
