import AppShell from "@/components/AppShell";

// Studio routes render on the client (language and theme live in the browser).
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
