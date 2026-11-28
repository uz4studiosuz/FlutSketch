import type { Metadata } from "next";

import ShareImport from "@/components/dashboard/ShareImport";

export const metadata: Metadata = { title: "Shared project", robots: { index: false } };

export default async function ShortSharePage({ params }: PageProps<"/s/[id]">) {
  const { id } = await params;
  return <ShareImport shortId={id} />;
}
