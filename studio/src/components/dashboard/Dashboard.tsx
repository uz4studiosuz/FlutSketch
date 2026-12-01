"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { catalog } from "@/lib/catalog";
import { TEMPLATES } from "@/lib/templates";
import { clone, createProject, modeOf, isValidPackageId, newId, walk, walkBlocks, type Project, type ProjectMode } from "@/lib/model";
import { deleteProject, downloadBlob, listProjects, pickFile, saveProject } from "@/lib/storage";

import PrefsMenu from "../PrefsMenu";
import { Button, Icon, IconButton, Logo, Modal } from "../ui";

import { MODES, ModeBadge } from "../editor/Modes";
import { lang, locale, t } from "@/lib/i18n";
export default function Dashboard() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[] | null>(null);
  /** The mode of the project being created (null — the dialog is closed). */
  const [creating, setCreating] = useState<ProjectMode | null>(null);
  const [toDelete, setToDelete] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const refresh = () => setProjects(listProjects());
  // localStorage faqat klientda mavjud — birinchi renderdan keyin o'qiymiz.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setProjects(listProjects()), []);

  const open = (p: Project) => {
    saveProject(p);
    router.push(`/editor/${p.id}`);
  };

  const samples = [...TEMPLATES, ...catalog.samples];
  const openSample = (key = "counter") => {
    const sample = samples.find((x) => x.key === key) ?? catalog.samples[0];
    const p = clone(sample.project);
    p.id = newId();
    open(p);
  };

  const importJson = async () => {
    const f = await pickFile(".json,application/json");
    if (!f) return;
    try {
      const p = JSON.parse(await f.text()) as Project;
      if (p.format !== "flutsketch" || !Array.isArray(p.screens)) throw new Error(t("This is not a FlutterSketch project file"));
      p.id = newId();
      open(p);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    }
  };

  const has = !!projects && projects.length > 0;
  const shown = (projects ?? []).filter(
    (p) => !query.trim() || `${p.name} ${p.packageId}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="min-h-full bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-panel/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-2.5 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo size={32} />
            <span className="text-[15px] font-semibold tracking-tight">FlutterSketch</span>
          </Link>
          <div className="flex-1" />
          <PrefsMenu />
          <IconButton icon="upload_file" title={t("Import (.json)")} onClick={importJson} size={36} />
          {/* One button per mode: the new project opens straight in Pro, Designer or Agent. */}
          <div className="flex items-center gap-1 rounded-xl bg-panel-2 p-1">
            {MODES.map((m) => (
              <button
                key={m.key}
                onClick={() => setCreating(m.key)}
                title={t(m.desc)}
                className={`flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-semibold transition max-sm:px-2 ${
                  m.key === "pro" ? "bg-text text-bg hover:opacity-85" : "text-text hover:bg-panel"
                }`}
              >
                <Icon name="add" size={16} />
                <Icon name={m.icon} size={16} className="max-sm:hidden" />
                <span>{t(m.title)}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        {/* Hero */}
        <section className={`grid items-center gap-10 ${has ? "py-8 sm:py-10" : "py-10 sm:py-16"} md:grid-cols-[1.2fr_1fr]`}>
          <div>
            <h1
              className={`font-semibold leading-[1.05] tracking-[-0.035em] ${
                has ? "text-[28px] sm:text-[34px]" : "text-[34px] sm:text-[48px]"
              }`}
            >
              {t("Build Flutter apps")}
              <br />
              <span className="text-muted">{t("with blocks")}</span>
              {/* Uzbek puts the verb last: "Flutter ilovalarni / bloklar bilan yarating." */}
              {lang === "uz" && " yarating."}
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted">
              {t("Design by drag & drop, write logic with blocks, test instantly in real Flutter — then get clean Dart code or an APK.")}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Button variant="primary" icon="add" onClick={() => setCreating("pro")} className="!h-11 !rounded-xl !px-5">
                {t("New project")}
              </Button>
              <Button icon="auto_awesome" onClick={() => openSample("design")} className="!h-11 !rounded-xl !px-5">
                {t("Open a sample")}
              </Button>
            </div>
            {error && <p className="mt-3 text-[13px] text-danger">{error}</p>}
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-muted">
              {[
                ["design_services", t("Visual design")],
                ["extension", t("Blocks")],
                ["bolt", t("Live preview")],
                ["android", "APK"],
              ].map(([i, t]) => (
                <span key={t} className="flex items-center gap-1.5">
                  <Icon name={i} size={17} className="text-text" /> {t}
                </span>
              ))}
            </div>
          </div>
          {!has && <HeroArt />}
        </section>

        {/* Loyihalar */}
        {has && (
          <section className="mb-12">
            <div className="mb-4 flex items-center gap-3">
              <h2 className="text-[17px] font-semibold tracking-tight">{t("My projects")}</h2>
              <span className="rounded-full bg-panel-3 px-2 py-0.5 text-[12px] font-medium text-muted">{projects!.length}</span>
              <div className="flex-1" />
              {projects!.length > 3 && (
                <label className="relative w-full max-w-[220px]">
                  <Icon name="search" size={17} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
                  <input className="field !h-9 !pl-8" placeholder={t("Search")} value={query} onChange={(e) => setQuery(e.target.value)} />
                </label>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <button
                onClick={() => setCreating("pro")}
                className="hidden min-h-[112px] flex-col items-center sm:flex justify-center gap-2 rounded-2xl border border-dashed border-line-strong text-[13px] font-medium text-muted transition hover:border-text hover:text-text"
              >
                <span className="grid h-10 w-10 place-items-center rounded-full bg-panel-3">
                  <Icon name="add" size={22} />
                </span>
                {t("New project")}
              </button>
              {shown.map((p) => (
                <ProjectCard
                  key={p.id}
                  p={p}
                  onDuplicate={() => {
                    const c = clone(p);
                    c.id = newId();
                    c.name = t("{name} (copy)", { name: p.name });
                    saveProject(c);
                    refresh();
                  }}
                  onExport={() =>
                    downloadBlob(`${p.name}.flutsketch.json`, new Blob([JSON.stringify(p, null, 2)], { type: "application/json" }))
                  }
                  onDelete={() => setToDelete(p)}
                />
              ))}
            </div>
            {shown.length === 0 && <p className="mt-6 text-center text-[13px] text-muted">{t("Nothing found.")}</p>}
          </section>
        )}

        {/* Namunalar */}
        <section>
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-[17px] font-semibold tracking-tight">{t("Samples")}</h2>
            <span className="text-[12px] text-muted">{t("Open in one click and make it yours")}</span>
          </div>
          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
            {samples.map((x, i) => (
              <button
                key={x.key}
                onClick={() => openSample(x.key)}
                className="group w-[70%] shrink-0 snap-start overflow-hidden rounded-2xl border border-line bg-panel text-left transition hover:-translate-y-0.5 hover:border-line-strong hover:shadow-pop sm:w-auto"
              >
                <div className="grid h-24 place-items-center" style={{ background: SAMPLE_TINTS[i % SAMPLE_TINTS.length] }}>
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-panel/90 text-text shadow-card">
                    <Icon name={x.icon} size={23} />
                  </span>
                </div>
                <div className="p-3.5">
                  <div className="flex items-center gap-1 text-[14px] font-semibold">
                    {x.title}
                    {"isNew" in x && x.isNew === true && <span className="rounded-full bg-accent-soft px-1.5 text-[10px] font-semibold uppercase text-accent">{t("New")}</span>}
                    <Icon name="arrow_forward" size={15} className="text-faint transition group-hover:translate-x-0.5 group-hover:text-text" />
                  </div>
                  <div className="mt-1 line-clamp-2 text-[12px] leading-snug text-muted">{x.description}</div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {projects !== null && !has && (
          <p className="mt-10 text-center text-[13px] text-muted">
            {t("Your projects are stored in this browser.")}{" "}
            <button onClick={importJson} className="font-medium text-text underline-offset-2 hover:underline">
              {t("Import from file")}
            </button>
          </p>
        )}
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-5 text-[12px] text-muted sm:px-6">
          <span>{t("FlutterSketch — open-source visual Flutter builder")}</span>
          <a href="https://github.com/uz4studiosuz/FlutSketch" target="_blank" rel="noreferrer" className="hover:text-text">
            GitHub
          </a>
        </div>
      </footer>

      {creating && <NewProjectModal mode={creating} onClose={() => setCreating(null)} onCreate={open} />}
      {toDelete && (
        <Modal
          title={t("Delete project?")}
          onClose={() => setToDelete(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setToDelete(null)}>
                {t("Cancel")}
              </Button>
              <Button
                variant="danger"
                icon="delete"
                onClick={() => {
                  deleteProject(toDelete.id);
                  setToDelete(null);
                  refresh();
                }}
              >
                {t("Delete")}
              </Button>
            </>
          }
        >
          <p className="text-[14px] text-muted">
            &quot;{toDelete.name}{t("\" will be deleted permanently. This cannot be undone.")}
          </p>
        </Modal>
      )}
    </div>
  );
}

const SAMPLE_TINTS = [
  "linear-gradient(135deg,#eef2ff,#e0e7ff)",
  "linear-gradient(135deg,#ecfdf5,#d1fae5)",
  "linear-gradient(135deg,#fff7ed,#ffedd5)",
  "linear-gradient(135deg,#fdf2f8,#fce7f3)",
];

/** Bosh sahifadagi sodda illyustratsiya: telefon va bloklar. */
function HeroArt() {
  return (
    <div className="relative mx-auto hidden h-[340px] w-full max-w-[380px] md:block" aria-hidden>
      <div className="absolute left-6 top-0 h-[330px] w-[176px] rounded-[30px] border-[6px] border-text bg-panel p-3 shadow-pop">
        <div className="mx-auto h-1.5 w-12 rounded-full bg-panel-3" />
        <div className="mt-4 h-16 rounded-xl bg-gradient-to-br from-[#1f6feb] to-[#a78bfa]" />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="h-12 rounded-lg border border-line bg-panel-2" />
          <div className="h-12 rounded-lg border border-line bg-panel-2" />
        </div>
        <div className="mt-3 space-y-2">
          <div className="h-2.5 w-3/4 rounded-full bg-panel-3" />
          <div className="h-2.5 w-1/2 rounded-full bg-panel-3" />
        </div>
        <div className="mt-5 h-9 rounded-xl bg-text" />
      </div>
      <div className="absolute right-0 top-14 space-y-2">
        <div className="w-fit rounded-t-[14px] rounded-b-[3px] bg-[#C88330] px-3 py-1.5 text-[11px] font-semibold text-white shadow-card">When button clicked</div>
        <div className="ml-2 w-fit rounded-[3px] bg-[#EE7D16] px-3 py-1.5 text-[11px] font-semibold text-white shadow-card">set count to 1</div>
        <div className="ml-2 w-fit rounded-[3px] bg-[#4A6CD4] px-3 py-1.5 text-[11px] font-semibold text-white shadow-card">Text setText</div>
        <div className="ml-2 w-fit rounded-[3px] bg-[#8A55D7] px-3 py-1.5 text-[11px] font-semibold text-white shadow-card">showMessage</div>
      </div>
    </div>
  );
}

function ago(at: number): string {
  const m = Math.floor((Date.now() - at) / 60000);
  if (m < 1) return t("just now");
  if (m < 60) return t("{n} min ago", { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return t("{n} h ago", { n: h });
  const d = Math.floor(h / 24);
  if (d === 1) return t("yesterday");
  if (d < 7) return t("{n} days ago", { n: d });
  return new Date(at).toLocaleDateString(locale);
}

function ProjectCard({
  p,
  onDuplicate,
  onExport,
  onDelete,
}: {
  p: Project;
  onDuplicate: () => void;
  onExport: () => void;
  onDelete: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const widgets = p.screens.reduce((a, s) => a + [...walk(s.root)].length - 1, 0);
  const blocks = p.screens.reduce(
    (a, s) => a + Object.values(s.events).reduce((x, l) => x + l.flatMap((b) => [...walkBlocks(b)]).length, 0),
    0,
  );
  return (
    <div className="group relative rounded-2xl border border-line bg-panel transition hover:border-line-strong hover:shadow-pop">
      <Link href={`/editor/${p.id}`} className="flex items-center gap-3.5 p-4">
        {p.icon ? (
          // eslint-disable-next-line @next/next/no-img-element -- data URL ikonka
          <img src={p.icon} alt="" className="h-14 w-14 shrink-0 rounded-[16px] object-cover shadow-card" />
        ) : (
          <span
            className="grid h-14 w-14 shrink-0 place-items-center rounded-[16px] text-[22px] font-semibold text-white shadow-card"
            style={{ background: p.primaryColor }}
          >
            {(p.name.trim()[0] ?? "A").toUpperCase()}
          </span>
        )}
        <span className="min-w-0 flex-1 pr-6">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[14px] font-semibold">{p.name}</span>
            <ModeBadge mode={modeOf(p)} className="shrink-0" />
          </span>
          <span className="block truncate font-mono text-[11.5px] text-muted">{p.packageId}</span>
          <span className="mt-2 flex items-center gap-3 text-[12px] text-muted">
            <span className="flex items-center gap-1" title={t("Screens")}>
              <Icon name="smartphone" size={14} /> {p.screens.length}
            </span>
            <span className="flex items-center gap-1" title={t("Widgets")}>
              <Icon name="widgets" size={14} /> {widgets}
            </span>
            <span className="flex items-center gap-1" title={t("Blocks")}>
              <Icon name="extension" size={14} /> {blocks}
            </span>
            <span className="ml-auto truncate">{ago(p.updatedAt)}</span>
          </span>
        </span>
      </Link>
      <div className="absolute right-2 top-2">
        <IconButton icon="more_horiz" title={t("Actions")} onClick={() => setMenu(!menu)} size={30} active={menu} />
        {menu && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setMenu(false)} />
            <div className="absolute right-0 top-9 z-30 w-44 rounded-xl border border-line bg-panel p-1 shadow-pop">
              {(
                [
                  ["content_copy", t("Copy"), onDuplicate],
                  ["download", t("Export (.json)"), onExport],
                  ["delete", t("Delete"), onDelete],
                ] as [string, string, () => void][]
              ).map(([icon, label, fn]) => (
                <button
                  key={label}
                  onClick={() => {
                    setMenu(false);
                    fn();
                  }}
                  className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] hover:bg-panel-3 ${
                    icon === "delete" ? "text-danger" : ""
                  }`}
                >
                  <Icon name={icon} size={17} />
                  {label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** "Mening do'konim" → "fluttersketch.example.meningdokonim" (Android package rules). */
export function packageFromName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/^[0-9]+/, "")
    .slice(0, 30);
  return `fluttersketch.example.${slug || "myapp"}`;
}

function NewProjectModal({ mode, onClose, onCreate }: { mode: ProjectMode; onClose: () => void; onCreate: (p: Project) => void }) {
  const [name, setName] = useState(t("My app"));
  const [pkg, setPkg] = useState(() => packageFromName(t("My app")));
  // Once the package name is edited by hand it no longer follows the app name.
  const [pkgTouched, setPkgTouched] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = () => {
    if (!isValidPackageId(pkg.trim())) return setErr(t("E.g. com.example.myapp (lowercase, dot-separated)"));
    onCreate(createProject(name.trim() || t("App"), pkg.trim(), mode));
  };
  return (
    <Modal
      title={`${t("New project")} · ${t(MODES.find((m) => m.key === mode)!.title)}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" onClick={submit}>
            {t("Create")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="space-y-4"
      >
        <label className="block">
          <span className="field-label">{t("App name")}</span>
          <input
            className="field"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!pkgTouched) setPkg(packageFromName(e.target.value));
            }}
            autoFocus
          />
        </label>
        <label className="block">
          <span className="field-label">{t("Package name")}</span>
          <input
            className="field font-mono"
            value={pkg}
            onChange={(e) => {
              setPkgTouched(true);
              setPkg(e.target.value);
            }}
          />
          {err && <span className="mt-1.5 block text-[12px] text-danger">{err}</span>}
        </label>
        <p className="flex items-start gap-2 rounded-lg bg-panel-2 p-2.5 text-[12px] text-muted">
          <Icon name={MODES.find((m) => m.key === mode)!.icon} size={16} className="mt-px shrink-0 text-accent" />
          <span>
            {t(MODES.find((m) => m.key === mode)!.desc)} {t("The mode can be switched later in the editor's top bar.")}
          </span>
        </p>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
