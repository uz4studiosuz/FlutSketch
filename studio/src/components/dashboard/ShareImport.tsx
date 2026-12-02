"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { newId, type Project } from "@/lib/model";
import { decodeProject } from "@/lib/share";
import { saveProject } from "@/lib/storage";

import { Button, Icon } from "../ui";

import { t } from "@/lib/i18n";
/** Ulashilgan havola: loyiha nusxasini o'z studiyangizga qo'shish. */
export default function ShareImport({ shortId }: { shortId?: string } = {}) {
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (shortId) {
      fetch(`/api/share/${encodeURIComponent(shortId)}`)
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((j: { code: string }) => decodeProject(j.code))
        .then(setProject, () => setErr(t("The link is broken or was not copied completely")));
      return;
    }
    const code = new URLSearchParams(window.location.hash.slice(1)).get("p");
    if (!code) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- havola faqat klientda o'qiladi
      setErr(t("The link contains no project"));
      return;
    }
    decodeProject(code).then(setProject, () => setErr(t("The link is broken or was not copied completely")));
  }, [shortId]);

  const add = async () => {
    if (!project) return;
    const copy: Project = { ...project, id: newId(), name: t("{name} (copy)", { name: project.name }), updatedAt: Date.now() };
    if (!(await saveProject(copy))) return setErr(t("Browser storage is full — could not save"));
    router.push(`/editor/${copy.id}`);
  };

  const widgets = project ? project.screens.reduce((a, s) => a + countNodes(s.root) - 1, 0) : 0;

  return (
    <main className="grid min-h-full place-items-center bg-bg p-4">
      <div className="w-full max-w-[420px] rounded-2xl border border-line bg-panel p-6 shadow-pop">
        <div className="mb-4 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-soft text-accent">
            <Icon name="share" size={22} />
          </span>
          <div>
            <h1 className="text-[17px] font-semibold">{t("Shared project")}</h1>
            <p className="text-[12.5px] text-muted">FlutterSketch</p>
          </div>
        </div>
        {err && <p className="mb-3 text-[13px] text-danger">{err}</p>}
        {!project && !err && <p className="text-[13px] text-muted">{t("Opening…")}</p>}
        {project && (
          <>
            <div className="mb-4 rounded-xl bg-panel-2 p-4">
              <p className="text-[16px] font-semibold">{project.name}</p>
              <p className="mt-1 text-[12.5px] text-muted">
                {project.screens.length} {t("screens ·")} {widgets} {t("widgets ·")} {project.packageId}
              </p>
            </div>
            <p className="mb-4 text-[12.5px] leading-relaxed text-muted">
              {t("A copy of the project is added to your projects in this browser — feel free to change it.")}
            </p>
            <Button variant="primary" icon="add" onClick={add}>
              {t("Add to my projects")}
            </Button>
          </>
        )}
      </div>
    </main>
  );
}

function countNodes(n: { children: unknown[] }): number {
  return 1 + (n.children as { children: unknown[] }[]).reduce((a, c) => a + countNodes(c), 0);
}
