"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { catalog } from "@/lib/catalog";
import { clone, createProject, isValidPackageId, newId, walk, walkBlocks, type Project } from "@/lib/model";
import { deleteProject, downloadBlob, listProjects, pickFile, saveProject } from "@/lib/storage";

import { Button, Icon, IconButton, Modal } from "../ui";

export default function Dashboard() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => setProjects(listProjects());
  // localStorage faqat klientda mavjud — birinchi renderdan keyin o'qiymiz.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setProjects(listProjects()), []);

  const open = (p: Project) => {
    saveProject(p);
    router.push(`/editor/${p.id}`);
  };

  const openSample = (key = "counter") => {
    const sample = catalog.samples.find((x) => x.key === key) ?? catalog.samples[0];
    const p = clone(sample.project);
    p.id = newId();
    open(p);
  };

  const importJson = async () => {
    const f = await pickFile(".json,application/json");
    if (!f) return;
    try {
      const p = JSON.parse(await f.text()) as Project;
      if (p.format !== "flutsketch" || !Array.isArray(p.screens)) throw new Error("Bu FlutSketch loyiha fayli emas");
      p.id = newId();
      open(p);
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    }
  };

  return (
    <div className="min-h-full">
      <header className="border-b border-line bg-panel">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-6">
          <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-text text-white">
            <Icon name="widgets" size={20} fill />
          </span>
          <span className="text-[16px] font-semibold tracking-tight">FlutSketch</span>
          <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent">Studio</span>
          <div className="flex-1" />
          <Button variant="ghost" icon="upload_file" onClick={importJson} className="max-sm:!px-2">
            <span className="max-sm:hidden">Import</span>
          </Button>
          <Button variant="primary" icon="add" onClick={() => setCreating(true)}>
            Yangi loyiha
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <section className="mb-14 grid items-center gap-10 md:grid-cols-[1.25fr_1fr]">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-3 py-1 text-[12px] font-medium text-muted shadow-card">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Flutter uchun vizual muharrir
            </span>
            <h1 className="mt-5 text-[32px] font-semibold leading-[1.08] tracking-[-0.03em] md:text-[44px]">
              Bloklar bilan
              <br />
              Flutter ilovalar yarating
            </h1>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-muted">
              Ekranni sudrab yig&apos;ing, mantiqni bloklar bilan yozing va natijani haqiqiy Flutter preview&apos;da
              darhol ko&apos;ring. Tayyor bo&apos;lgach — toza Dart kodi yoki APK.
            </p>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <Button variant="primary" icon="add" onClick={() => setCreating(true)} className="!h-10 !px-4">
                Yangi loyiha
              </Button>
              <Button icon="auto_awesome" onClick={() => openSample()} className="!h-10 !px-4">
                Namunani ochish
              </Button>
            </div>
            {error && <p className="mt-3 text-[13px] text-danger">{error}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              ["design_services", "Dizayn", "Sudrab tashlash, haqiqiy widgetlar"],
              ["extension", "Bloklar", "Kod yozmasdan mantiq"],
              ["bolt", "Jonli preview", "Kompilyatsiyasiz, darhol"],
              ["android", "APK va kod", "Toza Dart, bulutda yig'ish"],
            ].map(([icon, t, d]) => (
              <div key={t} className="rounded-2xl border border-line bg-panel p-4 shadow-card">
                <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-accent-soft text-accent">
                  <Icon name={icon} size={20} />
                </span>
                <div className="mt-3 text-[14px] font-semibold">{t}</div>
                <div className="mt-0.5 text-[12px] leading-snug text-muted">{d}</div>
              </div>
            ))}
          </div>
        </section>

        <h2 className="mb-4 text-[18px] font-semibold tracking-tight">Namunalar</h2>
        <div className="mb-12 grid gap-4 sm:grid-cols-3">
          {catalog.samples.map((x) => (
            <button
              key={x.key}
              onClick={() => openSample(x.key)}
              className="group flex items-start gap-3 rounded-2xl border border-line bg-panel p-4 text-left shadow-card transition hover:border-line-strong hover:shadow-pop"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                <Icon name={x.icon} size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-[14px] font-semibold">
                  {x.title}
                  <Icon name="arrow_forward" size={16} className="text-faint opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                </span>
                <span className="mt-0.5 block text-[12px] leading-snug text-muted">{x.description}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="mb-4 flex items-end justify-between">
          <h2 className="text-[18px] font-semibold tracking-tight">Loyihalarim</h2>
          {projects && projects.length > 0 && <span className="text-[13px] text-muted">{projects.length} ta loyiha</span>}
        </div>

        {projects === null ? null : projects.length === 0 ? (
          <div className="grid place-items-center rounded-2xl border border-dashed border-line-strong bg-panel py-16 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-panel-3 text-muted">
              <Icon name="folder_open" size={24} />
            </span>
            <p className="mt-3 text-[14px] font-medium">Hali loyiha yo&apos;q</p>
            <p className="mt-1 text-[13px] text-muted">Namunadan boshlang yoki yangi loyiha yarating.</p>
            <Button icon="auto_awesome" onClick={() => openSample()} className="mt-4">
              Namunani ochish
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <ProjectCard
                key={p.id}
                p={p}
                onDuplicate={() => {
                  const c = clone(p);
                  c.id = newId();
                  c.name = `${p.name} (nusxa)`;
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
        )}
      </main>

      {creating && <NewProjectModal onClose={() => setCreating(false)} onCreate={open} />}
      {toDelete && (
        <Modal
          title="Loyihani o'chirish?"
          onClose={() => setToDelete(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setToDelete(null)}>
                Bekor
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
                O&apos;chirish
              </Button>
            </>
          }
        >
          <p className="text-[14px] text-muted">
            &quot;{toDelete.name}&quot; butunlay o&apos;chiriladi. Bu amalni qaytarib bo&apos;lmaydi.
          </p>
        </Modal>
      )}
    </div>
  );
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
  const widgets = p.screens.reduce((a, s) => a + [...walk(s.root)].length - 1, 0);
  const blocks = p.screens.reduce(
    (a, s) => a + Object.values(s.events).reduce((x, l) => x + l.flatMap((b) => [...walkBlocks(b)]).length, 0),
    0,
  );
  const d = new Date(p.updatedAt);
  return (
    <div className="group relative rounded-2xl border border-line bg-panel p-1.5 shadow-card transition hover:border-line-strong hover:shadow-pop">
      <Link href={`/editor/${p.id}`} className="block">
        <div className="dots relative grid h-28 place-items-center overflow-hidden rounded-xl">
          <div className="h-20 w-12 rounded-[10px] border-[3px] border-text bg-panel shadow-card">
            <div className="h-3 rounded-t-[6px]" style={{ background: p.primaryColor }} />
          </div>
        </div>
        <div className="px-2.5 pb-2 pt-3">
          <div className="truncate text-[14px] font-semibold">{p.name}</div>
          <div className="truncate text-[12px] text-muted">{p.packageId}</div>
          <div className="mt-3 flex items-center gap-3 text-[12px] text-muted">
            <span className="flex items-center gap-1">
              <Icon name="smartphone" size={14} /> {p.screens.length}
            </span>
            <span className="flex items-center gap-1">
              <Icon name="widgets" size={14} /> {widgets}
            </span>
            <span className="flex items-center gap-1">
              <Icon name="extension" size={14} /> {blocks}
            </span>
            <span className="ml-auto">{d.toLocaleDateString("uz-UZ")}</span>
          </div>
        </div>
      </Link>
      <div className="absolute right-3 top-3 flex gap-0.5 rounded-[10px] border border-line bg-panel p-0.5 opacity-0 shadow-card transition group-hover:opacity-100">
        <IconButton icon="content_copy" title="Nusxa" onClick={onDuplicate} size={28} />
        <IconButton icon="download" title="Eksport (.json)" onClick={onExport} size={28} />
        <IconButton icon="delete" title="O'chirish" onClick={onDelete} size={28} className="hover:!text-danger" />
      </div>
    </div>
  );
}

function NewProjectModal({ onClose, onCreate }: { onClose: () => void; onCreate: (p: Project) => void }) {
  const [name, setName] = useState("Mening ilovam");
  const [pkg, setPkg] = useState("uz.example.myapp");
  const [err, setErr] = useState<string | null>(null);
  const submit = () => {
    if (!isValidPackageId(pkg.trim())) return setErr("Masalan: uz.example.myapp (kichik harflar, nuqta bilan)");
    onCreate(createProject(name.trim() || "Ilova", pkg.trim()));
  };
  return (
    <Modal
      title="Yangi loyiha"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor
          </Button>
          <Button variant="primary" onClick={submit}>
            Yaratish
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
          <span className="field-label">Ilova nomi</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <label className="block">
          <span className="field-label">Paket nomi</span>
          <input className="field font-mono" value={pkg} onChange={(e) => setPkg(e.target.value)} />
          {err && <span className="mt-1.5 block text-[12px] text-danger">{err}</span>}
        </label>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
