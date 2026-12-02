"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { use, useEffect, useState } from "react";

import { loadProject } from "@/lib/storage";
import { useEditor } from "@/lib/store";

import { t } from "@/lib/i18n";

function EditorShimmer() {
  return (
    <div className="flex h-full bg-bg" aria-busy="true" aria-label={t("Loading editor…")}>
      {/* Activity bar skeleton */}
      <div className="hidden w-[52px] shrink-0 flex-col items-center gap-3 border-r border-line bg-panel py-3 sm:flex">
        <div className="shimmer h-8 w-8 rounded-lg" />
        <div className="shimmer h-8 w-8 rounded-md" />
        <div className="shimmer h-8 w-8 rounded-md" />
        <div className="shimmer h-8 w-8 rounded-md" />
        <div className="shimmer h-8 w-8 rounded-md" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header skeleton */}
        <div className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-panel px-4">
          <div className="shimmer h-4 w-32 rounded" />
          <div className="flex-1" />
          <div className="shimmer hidden h-8 w-56 rounded-lg xl:block" />
          <div className="flex-1" />
          <div className="shimmer h-8 w-20 rounded-lg" />
          <div className="shimmer h-8 w-24 rounded-lg" />
        </div>
        {/* 3-pane workspace skeleton */}
        <div className="flex min-h-0 flex-1">
          <div className="hidden w-[280px] shrink-0 flex-col gap-3 border-r border-line bg-panel p-4 md:flex">
            <div className="shimmer h-9 w-full rounded-lg" />
            <div className="shimmer mt-1 h-3 w-24 rounded" />
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="shimmer h-[68px] rounded-lg" />
              ))}
            </div>
            <div className="shimmer mt-2 h-3 w-28 rounded" />
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="shimmer h-[68px] rounded-lg" />
              ))}
            </div>
          </div>
          <div className="dots flex min-w-0 flex-1 items-center justify-center p-6">
            <div className="flex h-[540px] w-[280px] flex-col gap-3 rounded-[32px] border border-line bg-panel p-5">
              <div className="shimmer h-10 w-full rounded-xl" />
              <div className="shimmer h-36 w-full rounded-2xl" />
              <div className="shimmer h-4 w-3/4 rounded" />
              <div className="shimmer h-4 w-1/2 rounded" />
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div className="shimmer h-20 rounded-xl" />
                <div className="shimmer h-20 rounded-xl" />
              </div>
              <div className="shimmer mt-auto h-11 w-full rounded-xl" />
            </div>
          </div>
          <div className="hidden w-[310px] shrink-0 flex-col gap-4 border-l border-line bg-panel p-4 lg:flex">
            <div className="flex items-center gap-3">
              <div className="shimmer h-10 w-10 rounded-lg" />
              <div className="flex-1 space-y-2">
                <div className="shimmer h-4 w-28 rounded" />
                <div className="shimmer h-3 w-20 rounded" />
              </div>
            </div>
            <div className="shimmer h-9 w-full rounded-lg" />
            <div className="shimmer h-10 w-full rounded-lg" />
            <div className="shimmer h-10 w-full rounded-lg" />
            <div className="shimmer h-24 w-full rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}

const Editor = dynamic(() => import("./Editor"), {
  ssr: false,
  loading: () => <EditorShimmer />,
});

export default function EditorEntry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const load = useEditor((s) => s.load);
  const [state, setState] = useState<"loading" | "ok" | "missing">("loading");

  useEffect(() => {
    let alive = true;
    void loadProject(id).then((p) => {
      if (!alive) return;
      if (p) load(p);
      setState(p ? "ok" : "missing");
    });
    return () => {
      alive = false;
    };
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
  if (state === "loading") return <EditorShimmer />;
  return <Editor />;
}
