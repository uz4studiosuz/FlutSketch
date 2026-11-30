"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { callModel, loadConfig } from "@/lib/agent/providers";
import { t } from "@/lib/i18n";
import { walk, type Project } from "@/lib/model";
import { downloadBlob } from "@/lib/storage";
import { useEditor } from "@/lib/store";

import { Button, Icon, Modal } from "../ui";
import { LANGS } from "./Localization";

export type StoreInfo = NonNullable<Project["store"]>;
type Listing = { title: string; short: string; full: string };

const LIMITS = { title: 30, short: 80, full: 4000 };
/** Play Console / fastlane locale folders. */
const LOCALE: Record<string, string> = { en: "en-US", ru: "ru-RU", uz: "uz", tr: "tr-TR", kk: "kk", ky: "ky-KG", tg: "tg", ar: "ar", de: "de-DE", fr: "fr-FR", es: "es-ES", zh: "zh-CN" };
const langName = (c: string) => LANGS.find((l) => l[0] === c)?.[1] ?? c;

/** What the app does with data — read from the project (for the privacy policy). */
function features(p: Project) {
  const blocks = new Set<string>();
  for (const s of p.screens) for (const list of Object.values(s.events)) for (const b of list) (function v(x: typeof b) {
    blocks.add(x.type);
    Object.values(x.inputs).forEach((i) => i && typeof i === "object" && v(i as typeof b));
    Object.values(x.stacks).forEach((l) => l.forEach(v));
  })(b);
  const types = new Set(p.screens.flatMap((s) => [...walk(s.root)].map((n) => n.type)));
  const perms = p.permissions ?? [];
  return {
    network: [...blocks].some((b) => b.startsWith("http_")) || (p.dataSources?.length ?? 0) > 0,
    accounts: [...blocks].some((b) => b.startsWith("sb_sign")),
    cloud: [...blocks].some((b) => b.startsWith("sb_")),
    local: [...blocks].some((b) => ["save_data", "load_data"].includes(b)) || (p.l10n?.langs.length ?? 0) > 1 || (p.dataSources?.length ?? 0) > 0,
    camera: perms.includes("CAMERA"),
    location: perms.some((x) => x.includes("LOCATION")) || types.has("map"),
    forms: [...blocks].some((b) => b === "form_data"),
  };
}

/** A plain privacy policy from the app's features (uz / ru / en). */
export function policyText(p: Project, email: string, lang: string): string {
  const f = features(p);
  const d = new Date().toISOString().slice(0, 10);
  const mail = email || "—";
  const none = !f.accounts && !f.forms && !f.local && !f.network && !f.camera && !f.location;
  if (lang === "uz") {
    return [
      `# ${p.name} — Maxfiylik siyosati`,
      `Kuchga kirgan sana: ${d}`,
      `Ushbu siyosat ${p.name} ilovasi qanday ma'lumot to'plashi va ishlatishini tushuntiradi.`,
      "## Qanday ma'lumotlar ishlatiladi",
      ...(f.accounts ? ["- Hisob: ro'yxatdan o'tishda email va parol (parol shifrlangan holda saqlanadi)."] : []),
      ...(f.forms ? ["- Formalarga o'zingiz kiritgan ma'lumotlar (ism, telefon, email va h.k.) — faqat so'ralgan xizmat uchun."] : []),
      ...(f.local ? ["- Qurilmada saqlanadigan sozlamalar va keshlangan ma'lumotlar (til, oxirgi yuklangan ro'yxatlar). Ular qurilmangizdan tashqariga chiqmaydi."] : []),
      ...(f.network ? ["- Internet orqali kontent yuklash uchun serverlarga so'rov yuboriladi (IP manzilingiz texnik jihatdan ko'rinadi)."] : []),
      ...(f.camera ? ["- Kamera: faqat siz ruxsat berganingizda va siz boshlagan amal uchun."] : []),
      ...(f.location ? ["- Joylashuv: faqat xarita yoki joylashuvga bog'liq funksiya uchun, ruxsatingiz bilan."] : []),
      ...(none ? ["- Ilova shaxsiy ma'lumot to'plamaydi va hech qayerga yubormaydi; hamma narsa qurilmangizda ishlaydi."] : []),
      "## Ma'lumotlarni ulashish",
      `Biz shaxsiy ma'lumotlaringizni sotmaymiz va reklama maqsadida uchinchi tomonlarga bermaymiz.${f.cloud ? " Hisob va bulutdagi ma'lumotlar Supabase (xizmat ko'rsatuvchi) serverlarida saqlanadi." : ""}`,
      "## Bolalar",
      "Ilova 13 yoshdan kichik bolalardan bila turib shaxsiy ma'lumot to'plamaydi.",
      "## Ma'lumotni o'chirish",
      `Ma'lumotlaringizni o'chirishni so'rash uchun bizga yozing: ${mail}. Qurilmadagi ma'lumotlar ilova o'chirilganda o'chadi.`,
      "## Aloqa",
      `Savollar bo'yicha: ${mail}`,
    ].join("\n");
  }
  if (lang === "ru") {
    return [
      `# ${p.name} — Политика конфиденциальности`,
      `Дата вступления в силу: ${d}`,
      `Эта политика объясняет, какие данные собирает и как использует приложение ${p.name}.`,
      "## Какие данные используются",
      ...(f.accounts ? ["- Аккаунт: email и пароль при регистрации (пароль хранится в зашифрованном виде)."] : []),
      ...(f.forms ? ["- Данные, которые вы вводите в формы (имя, телефон, email и т.д.) — только для запрошенной услуги."] : []),
      ...(f.local ? ["- Настройки и кэш на устройстве (язык, последние загруженные списки). Они не покидают устройство."] : []),
      ...(f.network ? ["- Для загрузки контента приложение обращается к серверам через интернет (технически виден ваш IP-адрес)."] : []),
      ...(f.camera ? ["- Камера: только с вашего разрешения и для начатого вами действия."] : []),
      ...(f.location ? ["- Местоположение: только для карты или функций, связанных с местоположением, с вашего разрешения."] : []),
      ...(none ? ["- Приложение не собирает персональные данные и никуда их не отправляет; всё работает на вашем устройстве."] : []),
      "## Передача данных",
      `Мы не продаём ваши персональные данные и не передаём их третьим лицам для рекламы.${f.cloud ? " Аккаунты и облачные данные хранятся на серверах Supabase (поставщик услуг)." : ""}`,
      "## Дети",
      "Приложение сознательно не собирает персональные данные детей младше 13 лет.",
      "## Удаление данных",
      `Чтобы запросить удаление данных, напишите нам: ${mail}. Данные на устройстве удаляются вместе с приложением.`,
      "## Контакты",
      `По вопросам: ${mail}`,
    ].join("\n");
  }
  return [
    `# ${p.name} — Privacy Policy`,
    `Effective date: ${d}`,
    `This policy explains what data the ${p.name} app collects and how it is used.`,
    "## Data the app uses",
    ...(f.accounts ? ["- Account: your email and password when you sign up (the password is stored encrypted)."] : []),
    ...(f.forms ? ["- Information you type into forms (name, phone, email, etc.) — only to provide the service you asked for."] : []),
    ...(f.local ? ["- Settings and cached data stored on your device (language, last loaded lists). They stay on your device."] : []),
    ...(f.network ? ["- The app contacts servers over the internet to load content (your IP address is technically visible to them)."] : []),
    ...(f.camera ? ["- Camera: only with your permission and for an action you start."] : []),
    ...(f.location ? ["- Location: only for maps or location features, with your permission."] : []),
    ...(none ? ["- The app does not collect personal data or send it anywhere; everything runs on your device."] : []),
    "## Sharing",
    `We do not sell your personal data or share it with third parties for advertising.${f.cloud ? " Accounts and cloud data are stored by Supabase (a service provider)." : ""}`,
    "## Children",
    "The app does not knowingly collect personal data from children under 13.",
    "## Deleting your data",
    `To ask us to delete your data, write to ${mail}. Data on your device is removed when you uninstall the app.`,
    "## Contact",
    `Questions: ${mail}`,
  ].join("\n");
}

/** Feature graphic for Google Play: 1024×500, app colors, icon, name and the short description. */
async function featureGraphic(p: Project, title: string, short: string): Promise<string> {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 500;
  const ctx = c.getContext("2d")!;
  const base = p.primaryColor || "#4F46E5";
  const g = ctx.createLinearGradient(0, 0, 1024, 500);
  g.addColorStop(0, base);
  g.addColorStop(1, "#111827");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 500);
  // Soft circles for depth.
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  for (const [x, y, r] of [[900, 80, 180], [760, 470, 140], [80, 520, 160]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  let left = 80;
  if (p.icon) {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = p.icon!;
    }).catch(() => null);
    if (img) {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 30;
      ctx.beginPath();
      ctx.roundRect(80, 150, 200, 200, 44);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(80, 150, 200, 200, 44);
      ctx.clip();
      ctx.drawImage(img, 80, 150, 200, 200);
      ctx.restore();
      left = 330;
    }
  }
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "top";
  ctx.font = `800 64px Inter, "Segoe UI", sans-serif`;
  ctx.fillText(title.slice(0, 30), left, 160, 1024 - left - 60);
  ctx.font = `500 30px Inter, "Segoe UI", sans-serif`;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  const words = short.split(/\s+/);
  let line = "";
  let y = 250;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 1024 - left - 70 && line) {
      ctx.fillText(line, left, y);
      line = w;
      y += 40;
      if (y > 330) break;
    } else line = test;
  }
  if (line && y <= 330) ctx.fillText(line, left, y);
  return c.toDataURL("image/png");
}

/** Texts the AI reads to write the listing: screen titles and visible texts. */
function projectSummary(p: Project): string {
  const lines = [`App name: ${p.name}`];
  for (const s of p.screens.filter((x) => x.kind !== "component").slice(0, 12)) {
    const texts = [...walk(s.root)]
      .flatMap((n) => [n.props.text, n.props.label, n.props.hint, n.props.title].filter((x): x is string => typeof x === "string" && /\p{L}/u.test(x) && !/^\{[^}]+\}$/.test(x)))
      .slice(0, 14);
    lines.push(`Screen "${s.title || s.name}": ${texts.join(" | ")}`);
  }
  if (p.collections?.length) lines.push(`Data: ${p.collections.map((c) => `${c.name} (${c.items.length} items)`).join(", ")}`);
  return lines.join("\n");
}

const jsonOf = (text: string) => {
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) throw new Error(t("The model did not return JSON"));
  return JSON.parse(m[0]) as Record<string, unknown>;
};

export default function StoreRelease({ onClose, onBuild, onShots }: { onClose: () => void; onBuild: () => void; onShots: () => void }) {
  const project = useEditor((s) => s.project)!;
  const mutate = useEditor((s) => s.mutate);
  const store: StoreInfo = project.store ?? {};
  const main = project.l10n?.default ?? "uz";
  const langs = [...new Set([main, ...(project.l10n?.langs ?? []), ...Object.keys(store.listing ?? {})])];
  const [lang, setLang] = useState(main);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [graphic, setGraphic] = useState("");
  const [addLang, setAddLang] = useState(LANGS.find(([c]) => !langs.includes(c))?.[0] ?? "en");
  const listing = (l: string): Listing => ({ title: project.name.slice(0, 30), short: "", full: "", ...(store.listing?.[l] ?? {}) });
  const cur = listing(lang);

  const setStore = (patch: Partial<StoreInfo>, key?: string) => mutate((p) => void (p.store = { ...(p.store ?? {}), ...patch }), key);
  const setListing = (l: string, patch: Partial<Listing>) =>
    mutate((p) => {
      const s = (p.store ??= {});
      s.listing = { ...(s.listing ?? {}), [l]: { ...listing(l), ...(s.listing?.[l] ?? {}), ...patch } };
    }, `store.${l}.${Object.keys(patch)[0]}`);

  const main0 = listing(main);
  const graphicKey = `${project.icon?.length ?? 0}|${project.primaryColor}|${main0.title}|${main0.short}`;
  const lastKey = useRef("");
  useEffect(() => {
    if (lastKey.current === graphicKey) return;
    lastKey.current = graphicKey;
    void featureGraphic(project, main0.title || project.name, main0.short).then(setGraphic);
  }, [graphicKey, project, main0.title, main0.short]);

  const pkgOk = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(project.packageId) && !project.packageId.startsWith("com.example");
  const checks = useMemo(
    () => [
      { ok: !!project.name.trim() && project.name.length <= 30, label: t("App name (up to 30 characters)"), hint: project.name },
      { ok: pkgOk, label: t("Package ID — your own, it can never change after the first upload"), hint: project.packageId, warn: project.packageId.startsWith("uz.flutsketch") },
      { ok: !!project.icon, label: t("App icon 512×512"), hint: project.icon ? "✓" : t("Settings → App icon, or Assets → Use as the app icon") },
      { ok: true, label: t("Version"), hint: `${project.version ?? "1.0.0"} (${project.buildNumber ?? 1})` },
      { ok: !!(main0.title && main0.short && main0.full.length >= 80), label: t("Store listing ({lang})", { lang: langName(main) }), hint: "" },
      { ok: !!store.policyUrl, label: t("Privacy policy link (Google requires it)"), hint: store.policyUrl ?? "" },
      { ok: !!store.shots, label: t("At least 2 phone screenshots"), hint: "" },
      { ok: !!store.email, label: t("Contact email"), hint: store.email ?? "" },
    ],
    [project, pkgOk, main0, main, store],
  );
  const done = checks.filter((c) => c.ok).length;

  const ai = async (task: "write" | "translate") => {
    const cfg = loadConfig();
    if (!cfg.key && cfg.provider !== "custom") return setErr(t("Set up the AI agent first (provider and key) — the same model translates."));
    setErr(null);
    try {
      if (task === "write") {
        setBusy(t("Writing the store listing…"));
        const sys =
          `You write Google Play store listings. Language: ${langName(main)} (${main}). Title ≤30 chars, short description ≤80 chars, ` +
          "full description 600–1500 chars: a hook sentence, 4–6 feature bullets starting with •, a closing line. No emoji spam, no claims you cannot see in the app. " +
          'Answer ONLY JSON: {"title": "...", "short": "...", "full": "..."}';
        const r = await callModel(cfg, sys, [{ role: "user", text: projectSummary(project) }], []);
        const j = jsonOf(r.text ?? "");
        setListing(main, { title: String(j.title ?? "").slice(0, 30), short: String(j.short ?? "").slice(0, 80), full: String(j.full ?? "").slice(0, 4000) });
      } else {
        for (const l of langs.filter((x) => x !== main)) {
          setBusy(t("Translating to {lang}… {n}/{total}", { lang: langName(l), n: langs.indexOf(l), total: langs.length - 1 }));
          const sys = `Translate a Google Play listing from ${langName(main)} to ${langName(l)} (${l}). Keep limits: title ≤30, short ≤80. Natural store wording. Answer ONLY JSON {"title","short","full"}.`;
          const r = await callModel(cfg, sys, [{ role: "user", text: JSON.stringify(main0) }], []);
          const j = jsonOf(r.text ?? "");
          setListing(l, { title: String(j.title ?? "").slice(0, 30), short: String(j.short ?? "").slice(0, 80), full: String(j.full ?? "").slice(0, 4000) });
        }
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const publishPolicy = async () => {
    const text = store.policy || policyText(project, store.email ?? "", main);
    setBusy(t("Publishing…"));
    setErr(null);
    try {
      const r = await fetch("/api/policy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ app: project.name, text }) });
      const j = (await r.json()) as { id?: string; error?: string };
      if (!r.ok || !j.id) throw new Error(j.error ?? `HTTP ${r.status}`);
      setStore({ policy: text, policyUrl: `${window.location.origin}/policy/${j.id}` });
    } catch (e) {
      setErr(`${(e as Error).message} — ${t("download the policy as HTML and host it yourself (e.g. GitHub Pages)")}`);
    } finally {
      setBusy(null);
    }
  };

  /** fastlane/metadata/android layout — Play Console upload by hand or with `fastlane supply`. */
  const exportKit = async () => {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    const root = zip.folder("fastlane/metadata/android")!;
    const b64 = (u: string) => u.split(",")[1] ?? "";
    for (const l of langs) {
      const x = listing(l);
      if (!x.title && !x.short && !x.full) continue;
      const f = root.folder(LOCALE[l] ?? l)!;
      f.file("title.txt", x.title);
      f.file("short_description.txt", x.short);
      f.file("full_description.txt", x.full);
      if (store.changelog?.trim()) f.file(`changelogs/${project.buildNumber ?? 1}.txt`, store.changelog.trim());
      if (l === main) {
        if (project.icon) f.file("images/icon.png", b64(project.icon), { base64: true });
        if (graphic) f.file("images/featureGraphic.png", b64(graphic), { base64: true });
      }
    }
    const policy = store.policy || policyText(project, store.email ?? "", main);
    zip.file("privacy-policy.md", policy);
    zip.file(
      "privacy-policy.html",
      `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${project.name}</title><body style="font:16px/1.6 system-ui;max-width:720px;margin:40px auto;padding:0 20px">${policy
        .split("\n")
        .map((l) => (l.startsWith("# ") ? `<h1>${l.slice(2)}</h1>` : l.startsWith("## ") ? `<h2>${l.slice(3)}</h2>` : l.startsWith("- ") ? `<li>${l.slice(2)}</li>` : l ? `<p>${l}</p>` : ""))
        .join("\n")}</body>`,
    );
    zip.file(
      "PLAY_CONSOLE.md",
      [
        `# ${project.name} — Google Play`,
        "",
        "1. play.google.com/console → Create app (name, default language, App / Free).",
        "2. Main store listing: copy title / short / full description from fastlane/metadata/android/<language>/, upload images/icon.png (512×512), images/featureGraphic.png (1024×500) and 2–8 phone screenshots.",
        `3. App content: Privacy policy → ${store.policyUrl ?? "(privacy-policy.html — host it and paste the link)"}; Data safety; Ads; Target audience; Content rating questionnaire.`,
        "4. Release → Testing → Internal testing → Create release → upload the .aab (FlutterSketch: Build → Local → AAB, upload key). Keep the upload key file safe!",
        "5. Add testers by email, then promote to Production when ready.",
        "",
        `Package: ${project.packageId} · Version ${project.version ?? "1.0.0"} (${project.buildNumber ?? 1})`,
      ].join("\n"),
    );
    downloadBlob(`${project.name.replace(/\W+/g, "_")}-google-play.zip`, await zip.generateAsync({ type: "blob" }));
  };

  const counter = (n: number, max: number) => <span className={`text-[11px] ${n > max ? "text-danger" : "text-faint"}`}>{n}/{max}</span>;
  return (
    <Modal title={t("Publish to Google Play")} onClose={onClose} width={900}>
      <div className="grid max-h-[72vh] gap-5 overflow-auto pr-1 lg:grid-cols-[300px_1fr]">
        {/* Checklist */}
        <aside className="space-y-3">
          <div className="rounded-xl border border-line bg-panel-2 p-3">
            <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold">
              <Icon name="checklist" size={18} className="text-accent" /> {t("Ready: {n}/{total}", { n: done, total: checks.length })}
            </div>
            <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-panel-3">
              <div className="h-full bg-accent transition-all" style={{ width: `${(done / checks.length) * 100}%` }} />
            </div>
            <ul className="space-y-2">
              {checks.map((c) => (
                <li key={c.label} className="flex gap-2 text-[12.5px]">
                  <Icon name={c.ok ? (c.warn ? "error" : "check_circle") : "radio_button_unchecked"} size={17} className={c.ok ? (c.warn ? "text-amber-500" : "text-emerald-600") : "text-faint"} />
                  <span className="min-w-0">
                    {c.label}
                    {c.hint && <span className="block truncate text-[11px] text-muted">{c.hint}</span>}
                    {c.warn && <span className="block text-[11px] text-amber-600">{t("Use your own domain, e.g. uz.yourname.app")}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-line p-3 text-[12.5px]">
            <span className="text-muted">{t("Version")}</span>
            <input className="field !h-8 !w-20" value={project.version ?? "1.0.0"} onChange={(e) => mutate((p) => void (p.version = e.target.value), "version")} />
            <span className="text-muted">#</span>
            <input type="number" className="field !h-8 !w-16" value={project.buildNumber ?? 1} onChange={(e) => mutate((p) => void (p.buildNumber = Math.max(1, Number(e.target.value) || 1)), "build")} />
            <Button
              icon="exposure_plus_1"
              title={t("Next release: build number +1, version x.y.z+1")}
              onClick={() =>
                mutate((p) => {
                  p.buildNumber = (p.buildNumber ?? 1) + 1;
                  const v = (p.version ?? "1.0.0").split(".").map((x) => Number(x) || 0);
                  while (v.length < 3) v.push(0);
                  v[2]++;
                  p.version = v.join(".");
                })
              }
            />
          </div>
          <label className="block text-[12px] text-muted">
            {t("Contact email (shown on Google Play)")}
            <input className="field mt-1" type="email" value={store.email ?? ""} onChange={(e) => setStore({ email: e.target.value }, "store.email")} placeholder="you@example.com" />
          </label>
          <div className="space-y-2 rounded-xl border border-line p-3">
            <Button icon="photo_library" onClick={onShots} className="w-full justify-center">
              {t("Make screenshots")}
            </Button>
            <label className="flex items-center gap-2 text-[12px] text-muted">
              <input type="checkbox" checked={!!store.shots} onChange={(e) => setStore({ shots: e.target.checked })} /> {t("Screenshots are ready")}
            </label>
            <Button variant="primary" icon="android" onClick={onBuild} className="w-full justify-center">
              {t("Build the AAB")}
            </Button>
            <p className="text-[11px] leading-snug text-muted">{t("Build → Local → “AAB — Google Play” with the upload key (Play needs a signed bundle; keep the key file — updates need the same key).")}</p>
            <Button icon="folder_zip" onClick={() => void exportKit()} className="w-full justify-center">
              {t("Download the store kit (ZIP)")}
            </Button>
          </div>
        </aside>

        {/* Listing, graphic, policy */}
        <div className="min-w-0 space-y-5">
          <section className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[12px] font-semibold uppercase tracking-wider text-faint">{t("Store listing")}</h3>
              <div className="flex rounded-lg bg-panel-2 p-0.5">
                {langs.map((l) => (
                  <button key={l} onClick={() => setLang(l)} className={`h-7 rounded-md px-2.5 font-mono text-[12px] uppercase ${lang === l ? "bg-panel font-semibold shadow-card" : "text-muted"}`}>
                    {l}
                  </button>
                ))}
              </div>
              <select className="field !h-8 !w-32 !text-[12px]" value={addLang} onChange={(e) => setAddLang(e.target.value)}>
                {LANGS.filter(([c]) => !langs.includes(c)).map(([c, n]) => (
                  <option key={c} value={c}>
                    {n}
                  </option>
                ))}
              </select>
              <Button icon="add" onClick={() => !langs.includes(addLang) && (setListing(addLang, {}), setLang(addLang))}>
                {t("Language")}
              </Button>
              <div className="flex-1" />
              <Button icon="auto_awesome" disabled={!!busy} onClick={() => void ai("write")}>
                {t("Write with AI")}
              </Button>
              {langs.length > 1 && (
                <Button icon="translate" disabled={!!busy || !main0.full} onClick={() => void ai("translate")}>
                  {t("Translate")}
                </Button>
              )}
            </div>
            {busy && (
              <p className="flex items-center gap-2 rounded-lg bg-accent/10 px-3 py-2 text-[12.5px] text-accent">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-accent border-t-transparent" /> {busy}
              </p>
            )}
            {err && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-[12.5px] text-danger">{err}</p>}
            <label className="block text-[12px] text-muted">
              <span className="flex justify-between">
                {t("Title")} {counter(cur.title.length, LIMITS.title)}
              </span>
              <input className="field mt-1" value={cur.title} onChange={(e) => setListing(lang, { title: e.target.value })} />
            </label>
            <label className="block text-[12px] text-muted">
              <span className="flex justify-between">
                {t("Short description")} {counter(cur.short.length, LIMITS.short)}
              </span>
              <input className="field mt-1" value={cur.short} onChange={(e) => setListing(lang, { short: e.target.value })} />
            </label>
            <label className="block text-[12px] text-muted">
              <span className="flex justify-between">
                {t("Full description")} {counter(cur.full.length, LIMITS.full)}
              </span>
              <textarea className="field mt-1 !h-40 resize-y !py-2 leading-relaxed" value={cur.full} onChange={(e) => setListing(lang, { full: e.target.value })} />
            </label>
            <label className="block text-[12px] text-muted">
              {t("What's new in this version")}
              <input className="field mt-1" value={store.changelog ?? ""} onChange={(e) => setStore({ changelog: e.target.value }, "store.changelog")} placeholder={t("e.g. First release")} />
            </label>
          </section>

          <section className="space-y-2">
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-faint">{t("Feature graphic (1024×500)")}</h3>
            {graphic && (
              // eslint-disable-next-line @next/next/no-img-element -- generated data URL
              <img src={graphic} alt="" className="w-full max-w-[560px] rounded-xl border border-line" />
            )}
            <div className="flex gap-2">
              <Button icon="download" disabled={!graphic} onClick={() => void fetch(graphic).then((r) => r.blob()).then((b) => downloadBlob("feature-graphic.png", b))}>
                PNG
              </Button>
              <span className="self-center text-[11.5px] text-muted">{t("Made from the app icon, the primary color, the title and the short description.")}</span>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-faint">{t("Privacy policy")}</h3>
            <p className="text-[12px] text-muted">{t("Written from what the app really uses (internet, accounts, forms, camera, location, data on the device). Check and edit it.")}</p>
            <textarea
              className="field !h-44 resize-y !py-2 font-mono !text-[12px] leading-relaxed"
              value={store.policy ?? policyText(project, store.email ?? "", main)}
              onChange={(e) => setStore({ policy: e.target.value }, "store.policy")}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button icon="refresh" onClick={() => setStore({ policy: policyText(project, store.email ?? "", main) })}>
                {t("Regenerate")}
              </Button>
              <Button variant="primary" icon="public" disabled={!!busy} onClick={() => void publishPolicy()}>
                {store.policyUrl ? t("Update the page") : t("Publish as a page")}
              </Button>
              {store.policyUrl && (
                <a href={store.policyUrl} target="_blank" rel="noreferrer" className="truncate text-[12.5px] font-medium text-accent">
                  {store.policyUrl}
                </a>
              )}
            </div>
          </section>
        </div>
      </div>
    </Modal>
  );
}
