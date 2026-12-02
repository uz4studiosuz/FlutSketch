import type { Metadata } from "next";

import Dashboard from "@/components/dashboard/Dashboard";

export const instant = false;
export const metadata: Metadata = { title: "Projects", robots: { index: false } };

export default function ProjectsPage() {
  return <Dashboard />;
}
