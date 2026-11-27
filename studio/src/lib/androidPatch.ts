// `flutter create` dan keyin Android loyihasiga sozlamalarni qo'llash:
// ruxsatlar, ilova nomi (label) va ikonkalar. Bir xil mantiq uch joyda:
// Python (GitHub Actions / eksport qilingan workflow), TS (lokal yig'ish),
// Dart (kompyuterdagi agent).

export const ICON_DENSITIES = ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"] as const;

function xmlEscape(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** AndroidManifest.xml ga ruxsatlar va ilova nomini qo'shadi. */
export function patchManifest(xml: string, permissions: string[], label?: string): string {
  const add = permissions
    .filter((p) => /^[A-Z_]+$/.test(p) && !xml.includes(`android.permission.${p}"`))
    .map((p) => `    <uses-permission android:name="android.permission.${p}"/>\n`)
    .join("");
  let out = xml.includes("    <application") ? xml.replace("    <application", `${add}    <application`) : xml.replace("<application", `${add}<application`);
  if (label) out = out.replace(/android:label="[^"]*"/, `android:label="${xmlEscape(label)}"`);
  return out;
}

/** Ishchi papkada (`fsbuild.json`, `fsicon/`, `android/`) bajariladigan skript. */
export const FS_ANDROID_PY = String.raw`# FlutSketch: flutter create dan keyin Android sozlamalarini qo'llaydi.
import json, os, re, shutil

cfg = json.load(open("fsbuild.json", encoding="utf-8"))
m = "android/app/src/main/AndroidManifest.xml"
x = open(m, encoding="utf-8").read()
perms = [p for p in cfg.get("permissions", []) if re.fullmatch(r"[A-Z_]+", str(p))]
add = "".join('    <uses-permission android:name="android.permission.%s"/>\n' % p
              for p in perms if ('android.permission.%s"' % p) not in x)
x = x.replace("    <application", add + "    <application", 1) if "    <application" in x else x.replace("<application", add + "<application", 1)
label = str(cfg.get("label", "")).strip()
if label:
    esc = label.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
    x = re.sub(r'android:label="[^"]*"', lambda _: 'android:label="%s"' % esc, x, count=1)
open(m, "w", encoding="utf-8").write(x)
for d in ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]:
    src = "fsicon/%s.png" % d
    if os.path.exists(src):
        shutil.copyfile(src, "android/app/src/main/res/mipmap-%s/ic_launcher.png" % d)
print("Android sozlamalari:", ", ".join(perms) or "ruxsat yo'q", "| ikonka:", os.path.isdir("fsicon"))
`;
