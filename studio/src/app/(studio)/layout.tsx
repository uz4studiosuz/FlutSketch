import AppShell from "@/components/AppShell";

// Studio routes render on the client only (AppShell defers until mount for browser language/theme).
export const instant = false;

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
