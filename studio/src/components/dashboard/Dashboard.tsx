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

  const openSample = () => {
    const p = clone(catalog.sampleProject);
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
      <header className="sticky top-0 z-10 border-b border-line bg-bg/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-6">
          <Logo />
          <span className="text-lg font-semibold tracking-tight">FlutSketch</span>
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent">studio</span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10">
        <section className="mb-12 grid gap-8 md:grid-cols-[1.3fr_1fr] md:items-center">
          <div>
            <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
              Bloklar bilan <span className="bg-gradient-to-r from-accent to-accent-2 bg-clip-text text-transparent">Flutter</span> ilovalar
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted">
              Ekranni sudrab yig&apos;ing, mantiqni bloklar bilan yozing, natijani darhol haqiqiy Flutter preview&apos;da
              ko&apos;ring — va toza Dart kodini yuklab oling.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button variant="primary" icon="add" onClick={() => setCreating(true)} className="!px-4 !py-2.5">
                Yangi loyiha
              </Button>
              <Button icon="auto_awesome" onClick={openSample} className="!px-4 !py-2.5">
                Namuna: Hisoblagich
              </Button>
              <Button variant="ghost" icon="upload_file" onClick={importJson} className="!px-4 !py-2.5">
                Import (.json)
              </Button>
            </div>
            {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
          </div>
          <div className="grid grid-cols-3 gap-3 text-[13px]">
            {[
              ["design_services", "Dizayn", "15 ta widget, drag & drop"],
              ["extension", "Bloklar", "Blockly asosida mantiq"],
              ["bolt", "Jonli preview", "Kompilyatsiyasiz, darhol"],
              ["code", "Toza kod", "flutter analyze — 0 xato"],
              ["history", "Undo/Redo", "Avtomatik saqlash"],
              ["folder_zip", "Eksport", "ZIP va JSON"],
            ].map(([icon, t, d]) => (
              <div key={t} className="rounded-xl border border-line bg-panel p-3">
                <Icon name={icon} className="text-accent" />
                <div className="mt-2 font-medium">{t}</div>
                <div className="text-[12px] text-muted">{d}</div>
              </div>
            ))}
          </div>
        </section>

        <h2 className="mb-4 text-lg font-semibold">Loyihalarim</h2>
        {projects === null ? null : projects.length === 0 ? (
          <div className="grid place-items-center rounded-2xl border border-dashed border-line py-16 text-muted">
            <Icon name="folder_open" size={40} />
            <p className="mt-2 text-sm">Hali loyiha yo&apos;q. Namunadan boshlab ko&apos;ring!</p>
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
          <p className="text-sm text-muted">
            &quot;{toDelete.name}&quot; butunlay o&apos;chiriladi. Bu amalni qaytarib bo&apos;lmaydi.
          </p>
        </Modal>
      )}
    </div>
  );
}

function Logo() {
  return (
    <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-2 shadow-lg shadow-accent/20">
      <Icon name="widgets" className="text-white" />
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
    <div className="group relative overflow-hidden rounded-2xl border border-line bg-panel transition hover:border-accent/60">
      <Link href={`/editor/${p.id}`} className="block">
        <div className="h-20" style={{ background: `linear-gradient(135deg, ${p.primaryColor}, ${p.primaryColor}88)` }}>
          <Icon name="smartphone" className="m-4 text-white/90" size={28} />
        </div>
        <div className="p-4">
          <div className="truncate font-semibold">{p.name}</div>
          <div className="truncate text-[12px] text-muted">{p.packageId}</div>
          <div className="mt-3 text-[12px] text-muted">
            {p.screens.length} ekran · {widgets} widget · {blocks} blok
          </div>
          <div className="text-[12px] text-muted">{d.toLocaleString("uz-UZ")}</div>
        </div>
      </Link>
      <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition group-hover:opacity-100">
        <IconButton icon="content_copy" title="Nusxa" onClick={onDuplicate} className="bg-black/30 !text-white" />
        <IconButton icon="download" title="Eksport (.json)" onClick={onExport} className="bg-black/30 !text-white" />
        <IconButton icon="delete" title="O'chirish" onClick={onDelete} className="bg-black/30 !text-white" />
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
        className="space-y-3"
      >
        <label className="block">
          <span className="field-label">Ilova nomi</span>
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <label className="block">
          <span className="field-label">Paket nomi</span>
          <input className="field" value={pkg} onChange={(e) => setPkg(e.target.value)} />
          {err && <span className="mt-1 block text-[12px] text-red-400">{err}</span>}
        </label>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
