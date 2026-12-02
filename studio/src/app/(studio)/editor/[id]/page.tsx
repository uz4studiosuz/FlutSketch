import { Suspense } from "react";

import EditorEntry from "@/components/editor/EditorEntry";

export const instant = false;

export default function EditorPage({ params }: PageProps<"/editor/[id]">) {
  return (
    <Suspense fallback={<div className="h-full bg-bg p-6"><div className="shimmer h-full w-full rounded-xl" /></div>}>
      <EditorEntry params={params} />
    </Suspense>
  );
}
