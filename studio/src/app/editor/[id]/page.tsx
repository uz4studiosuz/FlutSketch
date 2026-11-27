import { Suspense } from "react";

import EditorEntry from "@/components/editor/EditorEntry";

export default function EditorPage({ params }: PageProps<"/editor/[id]">) {
  return (
    <Suspense fallback={<div className="grid h-full place-items-center text-muted">Yuklanmoqda…</div>}>
      <EditorEntry params={params} />
    </Suspense>
  );
}
