"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * The studio renders on the client only: the UI language and theme live in the
 * browser (localStorage), so rendering after mount avoids hydration mismatches
 * and a flash of the wrong language. Search engines get the metadata, JSON-LD
 * and the <noscript> summary from the server.
 */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (!mounted) return <div className="h-full bg-bg" />;
  return <>{children}</>;
}
