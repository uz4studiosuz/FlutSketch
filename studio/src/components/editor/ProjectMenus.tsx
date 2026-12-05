"use client";

import { useEffect, useRef, useState } from "react";

import IconMaker from "./IconMaker";
import PackagesPanel from "./PackagesPanel";
import ThemeManager from "./ThemeManager";

import { PERMISSION_KEYS, PERMISSIONS, buildOf, iconFromFile, iconFromLetter, permissionsOf, versionOf } from "@/lib/android";
import { isValidPackageId, modeOf, validateIdentifier, walkBlocks, type ThemeOptions } from "@/lib/model";
import { SCREEN_TEMPLATES, buildScreenFromTemplate, screenSlug, type ScreenTemplateKey } from "@/lib/screenTemplates";
import { pickFile } from "@/lib/storage";
import { useEditor } from "@/lib/store";

import { Button, Icon, IconButton, Modal, Tabs } from "../ui";

import { LANGS, lang, setLang, t } from "@/lib/i18n";
/** `compact` — telefon sarlavhasi uchun ixchamroq tugma. */
export function ScreenMenu({ compact = false }: { compact?: boolean } = {}) {
  const project = useEditor((s) => s.project)!;
  const screenId = useEditor((s) => s.screenId);
  const { openScreen, mutate } = useEditor.getState();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const current = project.screens.find((s) => s.id === screenId) ?? project.screens[0];

  const remove = (id: string) => {
    if (!confirm(t("Delete the screen and its logic?"))) return;
    mutate((p) => {
      p.screens = p.screens.filter((s) => s.id !== id);
      for (const s of p.screens)
        for (const stack of Object.values(s.events))
          for (const b of stack.flatMap((x) => [...walkBlocks(x)]))
            if (b.type === "navigate" && b.fields.screen === id) delete b.fields.screen;
    });
    openScreen(useEditor.getState().project!.screens[0].id);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-text hover:bg-panel-3 active:bg-panel-3 ${compact ? "text-[12px]" : "text-[13px]"}`}
      >
        <Icon name="smartphone" size={16} className="text-muted" />
        {current.name}
        <Icon name="expand_more" size={18} className="text-muted" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-9 z-40 w-64 overflow-hidden rounded-xl border border-line bg-panel p-1 shadow-pop">
            {project.screens.map((s, i) => (
              <div key={s.id} className="group flex items-center rounded-lg hover:bg-panel-3">
                <button
                  className="flex flex-1 items-center gap-2 px-3 py-2 text-left text-[13px]"
                  onClick={() => {
                    openScreen(s.id);
                    setOpen(false);
                  }}
                >
                  <Icon name={s.id === screenId ? "radio_button_checked" : "radio_button_unchecked"} size={16} className="text-accent" />
                  <span className="flex-1 truncate">
                    {s.name} <span className="text-muted">· {s.title}</span>
                  </span>
                </button>
                {i > 0 && (
                  <button
                    title={t("Delete")}
                    className={`mr-2 text-muted hover:text-danger group-hover:block ${compact ? "block" : "hidden"}`}
                    onClick={() => remove(s.id)}
                  >
                    <Icon name="delete" size={16} />
                  </button>
                )}
              </div>
            ))}
            <button
              className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-line px-3 py-2 text-[13px] font-medium text-accent hover:bg-panel-3"
              onClick={() => {
                setOpen(false);
                setCreating(true);
              }}
            >
              <Icon name="add" size={16} /> {t("New screen")}
            </button>
          </div>
        </>
      )}
      {creating && <NewScreenModal onClose={() => setCreating(false)} />}
    </div>
  );
}

export function NewScreenModal({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project)!;
  const simple = modeOf(project) === "simple";
  const taken = new Set(project.screens.map((s) => s.name));
  const [tpl, setTpl] = useState<ScreenTemplateKey>("blank");
  const [name, setName] = useState(() => screenSlug("second", taken, "screen"));
  const [nameTouched, setNameTouched] = useState(false);
  const [title, setTitle] = useState(t("Second screen"));
  const [err, setErr] = useState<string | null>(null);

  const pickTemplate = (key: ScreenTemplateKey) => {
    setTpl(key);
    const meta = SCREEN_TEMPLATES.find((x) => x.key === key)!;
    const nextTitle = key === "blank" ? t("Second screen") : t(meta.defaultTitle);
    setTitle(nextTitle);
    if (!nameTouched) setName(screenSlug(meta.defaultName, taken, "screen"));
    setErr(null);
  };

  const submit = () => {
    const cleanTitle = title.trim() || t("New screen");
    const n = simple ? screenSlug(cleanTitle, taken, SCREEN_TEMPLATES.find((x) => x.key === tpl)?.defaultName ?? "screen") : name.trim();
    const e =
      validateIdentifier(n) ??
      (n !== n.toLowerCase() ? t("Use lowercase letters") : null) ??
      (project.screens.some((s) => s.name === n) ? t("This name is taken") : null);
    if (e) return setErr(e);
    const s = buildScreenFromTemplate(tpl, n, cleanTitle);
    useEditor.getState().mutate((p) => void p.screens.push(s));
    useEditor.getState().openScreen(s.id);
    onClose();
  };

  return (
    <Modal
      title={t("New screen")}
      width={540}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("Cancel")}</Button>
          <Button variant="primary" onClick={submit}>{t("Create")}</Button>
        </>
      }
    >
      <div>
        <span className="field-label">{t("Template")}</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {SCREEN_TEMPLATES.map((item) => {
            const active = tpl === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => pickTemplate(item.key)}
                className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition ${
                  active ? "border-accent bg-accent-soft" : "border-line bg-panel-2/40 hover:border-line-strong"
                }`}
              >
                <span className={`grid h-7 w-7 place-items-center rounded-lg ${active ? "bg-accent text-accent-fg" : "bg-panel-3 text-muted"}`}>
                  <Icon name={item.icon} size={16} />
                </span>
                <span className="text-[12.5px] font-semibold">{t(item.label)}</span>
                <span className="line-clamp-2 text-[11px] leading-snug text-muted">{t(item.desc)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <label className="block">
        <span className="field-label">{t("Title")}</span>
        <input
          className="field"
          value={title}
          autoFocus
          onChange={(e) => {
            setTitle(e.target.value);
            if (!nameTouched) setName(screenSlug(e.target.value, taken, "screen"));
          }}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />
      </label>

      {!simple && (
        <label className="block">
          <span className="field-label">{t("Code name (e.g. profile)")}</span>
          <input
            className="field font-mono"
            value={name}
            onChange={(e) => {
              setNameTouched(true);
              setName(e.target.value);
            }}
            onKeyDown={(e) => e.key === "Enter" && submit()}
          />
          {err && <span className="mt-1 block text-[12px] text-danger">{err}</span>}
        </label>
      )}
    </Modal>
  );
}

type SettingsTab = "general" | "theme" | "cloud" | "app" | "permissions" | "build" | "packages";

/** Loyiha sozlamalari: umumiy, ikonka va versiya, Android ruxsatlari. */
/** Last open tab of the settings page — kept when switching editor tabs. */
let lastPageTab: SettingsTab | null = null;

export function ProjectSettingsModal({
  onClose,
  initialTab = "general",
  page = false,
  onBuild,
}: {
  onClose: () => void;
  initialTab?: SettingsTab;
  /** Full page (App Settings in the activity bar) instead of a dialog. */
  page?: boolean;
  /** Opens the build dialog (Build tab). */
  onBuild?: () => void;
}) {
  const p = useEditor((s) => s.project)!;
  const [tab, setTab] = useState<SettingsTab>((page && lastPageTab) || initialTab);
  useEffect(() => {
    if (page) lastPageTab = tab;
  }, [page, tab]);
  const [name, setName] = useState(p.name);
  const [pkg, setPkg] = useState(p.packageId);
  const [color, setColor] = useState(p.primaryColor);
  const [dark, setDark] = useState(p.dark);
  const [font, setFont] = useState(p.fontFamily ?? "");
  const [radius, setRadius] = useState(p.radius ?? -1);
  const [transition, setTransition] = useState(p.transition ?? "material");
  const [themeOpts, setThemeOpts] = useState<ThemeOptions>(p.theme ?? {});
  const [sbUrl, setSbUrl] = useState(p.supabaseUrl ?? "");
  const [sbKey, setSbKey] = useState(p.supabaseKey ?? "");
  const [version, setVersion] = useState(versionOf(p));
  const [build, setBuild] = useState(buildOf(p));
  const [perms, setPerms] = useState<string[]>(permissionsOf(p));
  const [icon, setIcon] = useState(p.icon ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);
  const [makingIcon, setMakingIcon] = useState(false);

  const save = (auto = false) => {
    const fail = (where: SettingsTab, msg: string) => {
      if (!auto) setTab(where);
      setErr(msg);
    };
    if (!isValidPackageId(pkg.trim())) return fail("general", t("Package: e.g. com.example.myapp (lowercase)"));
    if (sbUrl.trim() && !/^https:\/\/[a-z0-9.-]+(:\d+)?\/?$/i.test(sbUrl.trim())) return fail("cloud", t("Supabase URL: https://xxxx.supabase.co"));
    if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(version.trim())) return fail("app", t("Version: e.g. 1.2.0"));
    useEditor.getState().mutate((x) => {
      x.name = name.trim() || x.name;
      x.packageId = pkg.trim();
      x.primaryColor = color || "#3F51B5";
      x.dark = dark;
      x.fontFamily = font;
      x.radius = radius;
      x.transition = transition;
      x.theme = Object.fromEntries(Object.entries(themeOpts).filter(([, v]) => v !== undefined && v !== "")) as ThemeOptions;
      x.supabaseUrl = sbUrl.trim();
      x.supabaseKey = sbKey.trim();
      x.version = version.trim();
      x.buildNumber = Math.max(1, Math.floor(build) || 1);
      x.permissions = PERMISSION_KEYS.filter((k) => perms.includes(k));
      x.icon = icon;
    });
    setErr(null);
    if (page) {
      setSavedMsg(true);
      setTimeout(() => setSavedMsg(false), 1800);
    } else onClose();
  };

  // Settings page: changes apply automatically (debounced) — no Save needed.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  const first = useRef(true);
  useEffect(() => {
    if (!page) return;
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => saveRef.current(true), 450);
    return () => clearTimeout(id);
  }, [page, name, pkg, color, dark, font, radius, transition, themeOpts, sbUrl, sbKey, version, build, perms, icon]);

  const pickIcon = async () => {
    const f = await pickFile("image/png,image/jpeg,image/webp");
    if (!f) return;
    try {
      setIcon(await iconFromFile(f));
      setErr(null);
    } catch (e) {
      setErr(String(e instanceof Error ? e.message : e));
    }
  };

  const tabs: { value: SettingsTab; label: string; icon: string }[] = [
    { value: "general", label: t("General"), icon: "tune" },
    { value: "theme", label: t("Theme Manager"), icon: "palette" },
    { value: "app", label: t("Icon & version"), icon: "apps" },
    { value: "permissions", label: t("Permissions ({n})", { n: perms.length }), icon: "verified_user" },
    { value: "cloud", label: "Supabase", icon: "cloud" },
    { value: "packages", label: t("Packages"), icon: "deployed_code" },
    ...(page ? [{ value: "build" as SettingsTab, label: t("Build & release"), icon: "rocket_launch" }] : []),
  ];

  const body = (
    <>
      {tab === "general" && (
        <>
          <label className="block">
            <span className="field-label">{t("App name (shown on the phone)")}</span>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="block">
            <span className="field-label">{t("Package (com.company.app)")}</span>
            <input className="field font-mono" value={pkg} onChange={(e) => setPkg(e.target.value)} />
            <span className="mt-1 block text-[12px] text-muted">{t("The app's unique ID on Google Play — don't change it after publishing.")}</span>
          </label>
          <div className="border-t border-line pt-4">
            <span className="field-label">{t("Studio language")}</span>
            <div className="grid grid-cols-2 gap-2">
              {LANGS.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => l.code !== lang && setLang(l.code)}
                  className={`flex h-10 items-center gap-2.5 rounded-xl border px-3 text-left text-[13px] font-medium transition ${
                    l.code === lang ? "border-accent bg-accent-soft text-accent-ink" : "border-line bg-panel hover:border-line-strong"
                  }`}
                >
                  <span className="grid h-5 w-7 place-items-center rounded bg-panel-3 text-[10px] font-semibold text-muted">
                    {l.code.toUpperCase()}
                  </span>
                  <span className="flex-1">{l.name}</span>
                  {l.code === lang && <Icon name="check" size={16} className="text-accent" />}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === "cloud" && (
        <>
          <p className="text-[12.5px] leading-relaxed text-muted">
            {t("For sign-in and cloud tables. Create a free project at supabase.com, then copy the")}{" "}
            <b>Project URL</b> {t("and")} <b>anon public</b> {t("key from Project Settings → API here. The \"Supabase\" logic blocks will then work.")}
          </p>
          <label className="block">
            <span className="field-label">Project URL</span>
            <input className="field font-mono" placeholder="https://xxxx.supabase.co" value={sbUrl} onChange={(e) => setSbUrl(e.target.value)} />
          </label>
          <label className="block">
            <span className="field-label">{t("anon public key")}</span>
            <textarea className="field min-h-[72px] font-mono text-[12px]" value={sbKey} onChange={(e) => setSbKey(e.target.value)} />
          </label>
          <p className="rounded-lg bg-amber-50 p-2.5 text-[12px] leading-relaxed text-amber-800">
            {t("Only add the")} <b>anon</b> {t("key — it is embedded in the app.")} <b>service_role</b> {t("key. Enable Row Level Security (RLS) on your tables and add the policies you need.")}
          </p>
        </>
      )}

      {tab === "theme" && (
        <ThemeManager
          s={{ color, dark, font, radius, transition, opts: themeOpts }}
          set={(x) => {
            if (x.color !== undefined) setColor(x.color);
            if (x.dark !== undefined) setDark(x.dark);
            if (x.font !== undefined) setFont(x.font);
            if (x.radius !== undefined) setRadius(x.radius);
            if (x.transition !== undefined) setTransition(x.transition);
            if (x.opts !== undefined) setThemeOpts(x.opts);
          }}
        />
      )}

      {tab === "packages" && <PackagesPanel />}

      {tab === "build" && (
        <div className="space-y-3">
          <p className="text-[13px] leading-relaxed text-muted">
            {t("Build an APK to install on a phone, or an AAB for Google Play — on your computer (with the local agent), in the cloud or with GitHub Actions.")}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              ["android", t("Build APK / AAB"), t("Signing, split per ABI, Play Store")],
              ["qr_code_2", t("Test on your phone (QR)"), t("Open the app in the phone browser")],
            ].map(([icon, title, desc], i) => (
              <button
                key={icon}
                onClick={() => (i === 0 ? onBuild?.() : window.dispatchEvent(new CustomEvent("fs:phoneTest")))}
                className="flex items-center gap-3 rounded-xl border border-line p-3.5 text-left transition hover:border-accent hover:bg-accent-soft"
              >
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-accent-fg">
                  <Icon name={icon} size={22} />
                </span>
                <span>
                  <span className="block text-[14px] font-semibold">{title}</span>
                  <span className="block text-[12px] text-muted">{desc}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === "app" && (
        <>
          <div className="flex items-center gap-4">
            <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-[22px] border border-line bg-panel-2 shadow-card">
              {icon ? (
                // eslint-disable-next-line @next/next/no-img-element -- data URL, optimizatsiya kerak emas
                <img src={icon} alt={t("App icon")} className="h-full w-full object-cover" />
              ) : (
                <Icon name="flutter_dash" size={40} className="text-muted" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-[13px] font-medium">{t("App icon")}</div>
              <div className="flex flex-wrap gap-1.5">
                <Button variant="primary" icon="auto_fix_high" onClick={() => setMakingIcon(true)}>{t("Icon maker")}</Button>
                <Button icon="upload" onClick={pickIcon}>{t("Upload image")}</Button>
                <Button variant="ghost" icon="text_fields" onClick={() => setIcon(iconFromLetter(name, color || "#3F51B5"))}>
                  {t("From letter")}
                </Button>
                {icon && <IconButton icon="delete" title={t("Remove")} onClick={() => setIcon("")} size={36} />}
              </div>
              <p className="text-[12px] text-muted">{t("Square PNG/JPG, 512×512 recommended. All sizes (mdpi…xxxhdpi) are generated automatically.")}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="field-label">{t("Version (versionName)")}</span>
              <input className="field font-mono" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.0.0" />
            </label>
            <label className="block">
              <span className="field-label">{t("Build number (versionCode)")}</span>
              <div className="flex gap-1.5">
                <input
                  className="field font-mono"
                  inputMode="numeric"
                  value={build}
                  onChange={(e) => setBuild(Number(e.target.value.replace(/\D/g, "")) || 1)}
                />
                <IconButton icon="add" title="+1" onClick={() => setBuild(build + 1)} size={36} className="border border-line-strong" />
              </div>
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["patch", "minor", "major"] as const).map((k) => (
              <button
                key={k}
                onClick={() => {
                  const [a, b, c] = (/^\d+\.\d+\.\d+$/.test(version) ? version : "1.0.0").split(".").map(Number);
                  setVersion(k === "major" ? `${a + 1}.0.0` : k === "minor" ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`);
                  setBuild(build + 1);
                }}
                className="rounded-full border border-line-strong px-2.5 py-1 text-[12px] font-medium text-muted hover:text-text"
              >
                {k === "patch" ? t("Patch") : k === "minor" ? t("Feature") : t("Major")} +1
              </button>
            ))}
          </div>
          <p className="text-[12px] text-muted">
            {t("Google Play requires every upload to have a higher build number than the previous one. pubspec:")} <code className="font-mono">{version}+{build}</code>
          </p>
        </>
      )}

      {tab === "permissions" && (
        <>
          <p className="text-[12px] text-muted">
            {t("Added to AndroidManifest.xml. \"Dangerous\" permissions such as camera or location must also be requested at runtime.")}
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {PERMISSIONS.map((x) => {
              const on = perms.includes(x.key);
              return (
                <button
                  key={x.key}
                  onClick={() => setPerms(on ? perms.filter((k) => k !== x.key) : [...perms, x.key])}
                  className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition ${
                    on ? "border-accent bg-accent-soft" : "border-line hover:border-line-strong"
                  }`}
                >
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${on ? "bg-accent text-accent-fg" : "bg-panel-3 text-muted"}`}>
                    <Icon name={x.icon} size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{x.label}</span>
                    <span className="block truncate text-[11px] text-muted">{x.hint}</span>
                  </span>
                  <Icon name={on ? "check_circle" : "radio_button_unchecked"} size={18} fill={on} className={on ? "text-accent" : "text-faint"} />
                </button>
              );
            })}
          </div>
        </>
      )}
      {err && <p className="text-[12px] text-danger">{err}</p>}
    </>
  );

  if (page) {
    return (
      <div className="flex h-full min-h-0 bg-bg">
        <nav className="hidden w-64 shrink-0 flex-col gap-0.5 border-r border-line bg-panel p-3 md:flex">
          <div className="px-2 pb-3 pt-1">
            <div className="text-[15px] font-semibold">{t("App Settings")}</div>
            <div className="truncate text-[12px] text-muted">{p.name}</div>
          </div>
          {tabs.map((x) => (
            <button
              key={x.value}
              onClick={() => setTab(x.value)}
              className={`flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-left text-[13.5px] transition ${
                tab === x.value ? "bg-panel-3 font-medium text-text" : "text-muted hover:bg-panel-3 hover:text-text"
              }`}
            >
              <Icon name={x.icon} size={18} fill={tab === x.value} />
              {x.label}
            </button>
          ))}
        </nav>
        <div className="relative min-w-0 flex-1 overflow-auto">
          <div className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-line bg-panel px-3 py-2 md:hidden">
            {tabs.map((x) => (
              <button
                key={x.value}
                onClick={() => setTab(x.value)}
                className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium ${tab === x.value ? "bg-text text-bg" : "border border-line text-muted"}`}
              >
                <Icon name={x.icon} size={15} />
                {x.label}
              </button>
            ))}
          </div>
          <div className={`mx-auto space-y-4 px-4 pb-28 pt-5 md:px-8 md:pt-8 ${tab === "theme" ? "max-w-5xl" : "max-w-2xl"}`}>
            <h1 className="text-[22px] font-semibold tracking-tight">{tabs.find((x) => x.value === tab)?.label}</h1>
            {body}
          </div>
          <div className="sticky bottom-0 flex h-10 items-center gap-2 border-t border-line bg-bg/80 px-4 text-[12px] backdrop-blur md:px-8">
            <span className={`h-1.5 w-1.5 rounded-full ${savedMsg ? "bg-ok" : "bg-faint"}`} />
            <span className={savedMsg ? "text-text" : "text-faint"}>{savedMsg ? t("Saved") : t("Changes are saved automatically")}</span>
          </div>
        </div>
        {makingIcon && <IconMaker initialName={name} color={color} onClose={() => setMakingIcon(false)} onDone={(url) => setIcon(url)} />}
      </div>
    );
  }

  return (
    <Modal
      title={t("Project settings")}
      onClose={onClose}
      width={520}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t("Cancel")}</Button>
          <Button variant="primary" onClick={() => save()}>{t("Save")}</Button>
        </>
      }
    >
      <div className="-mx-5 -mt-2">
        <Tabs value={tab} onChange={setTab} items={tabs.map(({ value, label }) => ({ value, label }))} />
      </div>
      {body}
      {makingIcon && <IconMaker initialName={name} color={color} onClose={() => setMakingIcon(false)} onDone={(url) => setIcon(url)} />}
    </Modal>
  );
}
