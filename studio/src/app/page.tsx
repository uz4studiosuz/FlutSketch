import type { Metadata } from "next";

import Dashboard from "@/components/dashboard/Dashboard";
import { SITE, SITE_URL } from "@/lib/site";

// Social cards live on the home page (the only indexed route).
export const metadata: Metadata = {
  alternates: { canonical: SITE_URL },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "FlutSketch",
    title: SITE.title,
    description: SITE.description,
    locale: "en_US",
    alternateLocale: ["uz_UZ"],
    images: [{ url: `${SITE_URL}/og`, width: 1200, height: 630, alt: "FlutSketch — visual Flutter app builder with blocks" }],
  },
  twitter: { card: "summary_large_image", title: SITE.title, description: SITE.description, images: [`${SITE_URL}/og`] },
};

export default function Home() {
  return <Dashboard />;
}
