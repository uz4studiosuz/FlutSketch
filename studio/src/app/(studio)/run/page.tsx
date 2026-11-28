import type { Metadata } from "next";

import RunApp from "@/components/RunApp";

export const metadata: Metadata = { title: "Run app", robots: { index: false } };

export default function RunPage() {
  return <RunApp />;
}
