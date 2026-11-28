import type { Metadata } from "next";

import RunApp from "@/components/RunApp";

export const metadata: Metadata = { title: "Run app", robots: { index: false } };

export default async function ShortRunPage({ params }: PageProps<"/r/[id]">) {
  const { id } = await params;
  return <RunApp shortId={id} />;
}
