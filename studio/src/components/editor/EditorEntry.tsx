"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { use, useEffect, useState } from "react";

import { loadProject } from "@/lib/storage";
import { useEditor } from "@/lib/store";

import { t } from "@/lib/i18n";
const Editor = dynamic(() => import("./Editor"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-muted">{t("Loading editor…")}</div>,
});

export default function EditorEntry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const load = useEditor((s) => s.load);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");

  useEffect(() => {
    const p = loadProject(id);
    if (p) load(p);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage faqat klientda o'qiladi
    setState(p ? "ok" : "missing");
  }, [id, load]);

  if (state === "missing") {
    return (
      <div className="grid h-full place-items-center text-center">
        <div>
          <p className="text-muted">{t("Project not found.")}</p>
          <Link href="/projects" className="mt-3 inline-block text-accent hover:underline">
            {t("Back to projects")}
          </Link>
        </div>
      </div>
    );
  }
  if (state === "loading") return null;
  return <Editor />;
}
