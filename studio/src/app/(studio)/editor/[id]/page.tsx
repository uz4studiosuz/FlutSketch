import { Suspense } from "react";

import EditorEntry from "@/components/editor/EditorEntry";

import { t } from "@/lib/i18n";
export default function EditorPage({ params }: PageProps<"/editor/[id]">) {
  return (
    <Suspense fallback={<div className="grid h-full place-items-center text-muted">{t("Loading…")}</div>}>
      <EditorEntry params={params} />
    </Suspense>
  );
}
