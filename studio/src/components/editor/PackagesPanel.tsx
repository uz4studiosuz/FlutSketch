"use client";

import { useState } from "react";

import { PKG_NAME, PKG_VERSION } from "@/lib/codegen";
import { t } from "@/lib/i18n";
import { useEditor } from "@/lib/store";

import { Button, Icon, IconButton } from "../ui";

const NO_PACKAGES: Record<string, string> = {};

const POPULAR: [string, string, string][] = [
  ["intl", "^0.20.2", "Dates, numbers, translations"],
  ["shared_preferences", "^2.5.0", "Key-value storage"],
  ["url_launcher", "^6.3.0", "Open links, phone, email"],
  ["image_picker", "^1.1.2", "Camera and gallery"],
  ["geolocator", "^13.0.2", "GPS location"],
  ["share_plus", "^10.1.4", "Share sheet"],
  ["flutter_animate", "^4.5.2", "Easy animations"],
  ["lottie", "^3.3.1", "Lottie animations"],
];

/** Extra pub.dev packages — added to pubspec.yaml; use them from Block Maker or edited code. */
export default function PackagesPanel() {
  const pkgs = useEditor((s) => s.project?.packages) ?? NO_PACKAGES;
  const mutate = useEditor((s) => s.mutate);
  const [name, setName] = useState("");
  const [ver, setVer] = useState("any");
  const [err, setErr] = useState<string | null>(null);

  const add = (n: string, v: string) => {
    if (!PKG_NAME.test(n)) return setErr(t("Package names use lowercase letters, digits and _"));
    if (!PKG_VERSION.test(v.trim())) return setErr(t("Version like ^1.2.0, 1.2.0 or any"));
    setErr(null);
    mutate((p) => void ((p.packages ??= {})[n] = v.trim()));
    setName("");
    setVer("any");
  };

  return (
    <div className="space-y-4">
      <p className="text-[12.5px] leading-relaxed text-muted">
        {t("Packages are added to pubspec.yaml of the exported project, the APK and the AAB. Use them in Block Maker blocks (import 'package:…') or in edited code. They don't run in the live preview.")}
      </p>
      <div className="flex gap-2">
        <input className="field font-mono" placeholder="package_name" value={name} onChange={(e) => setName(e.target.value.trim())} />
        <input className="field !w-32 font-mono" placeholder="^1.0.0" value={ver} onChange={(e) => setVer(e.target.value)} />
        <Button variant="primary" icon="add" onClick={() => add(name, ver)} disabled={!name}>
          {t("Add")}
        </Button>
      </div>
      {err && <p className="text-[12px] text-danger">{err}</p>}
      <div className="divide-y divide-line rounded-xl border border-line">
        {Object.entries(pkgs).length === 0 && <p className="p-4 text-center text-[13px] text-muted">{t("No extra packages yet")}</p>}
        {Object.entries(pkgs).map(([n, v]) => (
          <div key={n} className="flex items-center gap-3 px-3 py-2">
            <Icon name="deployed_code" size={18} className="text-accent" />
            <a href={`https://pub.dev/packages/${n}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-mono text-[13px] hover:underline">
              {n}
            </a>
            <span className="font-mono text-[12px] text-muted">{v}</span>
            <IconButton icon="delete" title={t("Remove")} onClick={() => mutate((p) => void delete p.packages?.[n])} size={30} />
          </div>
        ))}
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">{t("Popular")}</span>
          <a href="https://pub.dev" target="_blank" rel="noreferrer" className="text-[12px] text-accent hover:underline">
            pub.dev →
          </a>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {POPULAR.filter(([n]) => !(n in pkgs)).map(([n, v, d]) => (
            <button key={n} onClick={() => add(n, v)} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-left hover:border-accent hover:bg-accent-soft">
              <Icon name="add" size={16} className="text-muted" />
              <span className="min-w-0">
                <span className="block truncate font-mono text-[12.5px]">{n}</span>
                <span className="block truncate text-[11px] text-muted">{t(d)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
