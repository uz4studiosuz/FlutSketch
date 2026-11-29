import type { Metadata } from "next";

import LiveLanding from "@/components/LiveLanding";

export const metadata: Metadata = { title: "Live test", robots: { index: false } };

export default async function LivePage({ params }: PageProps<"/live/[id]">) {
  const { id } = await params;
  return <LiveLanding id={id.toUpperCase()} />;
}
