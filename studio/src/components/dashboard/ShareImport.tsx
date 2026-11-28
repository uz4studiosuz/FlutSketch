"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { newId, type Project } from "@/lib/model";
import { decodeProject } from "@/lib/share";
import { saveProject } from "@/lib/storage";

import { Button, Icon } from "../ui";

/** Ulashilgan havola: loyiha nusxasini o'z studiyangizga qo'shish. */
export default function ShareImport() {
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const code = new URLSearchParams(window.location.hash.slice(1)).get("p");
    if (!code) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- havola faqat klientda o'qiladi
      setErr("Havolada loyiha yo'q");
      return;
    }
    decodeProject(code).then(setProject, () => setErr("Havola buzilgan yoki to'liq nusxalanmagan"));
  }, []);

  const add = () => {
    if (!project) return;
    const copy: Project = { ...project, id: newId(), name: `${project.name} (nusxa)`, updatedAt: Date.now() };
    if (!saveProject(copy)) return setErr("Brauzer xotirasi to'lgan — saqlab bo'lmadi");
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
            <h1 className="text-[17px] font-semibold">Ulashilgan loyiha</h1>
            <p className="text-[12.5px] text-muted">FlutSketch</p>
          </div>
        </div>
        {err && <p className="mb-3 text-[13px] text-danger">{err}</p>}
        {!project && !err && <p className="text-[13px] text-muted">Ochilmoqda…</p>}
        {project && (
          <>
            <div className="mb-4 rounded-xl bg-panel-2 p-4">
              <p className="text-[16px] font-semibold">{project.name}</p>
              <p className="mt-1 text-[12.5px] text-muted">
                {project.screens.length} ekran · {widgets} widget · {project.packageId}
              </p>
            </div>
            <p className="mb-4 text-[12.5px] leading-relaxed text-muted">
              Loyihaning nusxasi shu brauzerdagi loyihalaringizga qo&apos;shiladi — erkin o&apos;zgartirishingiz mumkin.
            </p>
            <Button variant="primary" icon="add" onClick={add}>
              Loyihalarimga qo&apos;shish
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
