import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter } from "next/font/google";

import AppShell from "@/components/AppShell";
import { SITE_URL, SITE } from "@/lib/site";
import { THEME_BOOT } from "@/lib/themeBoot";

import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "cyrillic"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE.title, template: "%s · FlutSketch" },
  description: SITE.description,
  applicationName: "FlutSketch",
  keywords: SITE.keywords,
  authors: [{ name: "FlutSketch contributors", url: SITE.repo }],
  creator: "FlutSketch",
  category: "developer tools",
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

// The editor behaves like an app: no accidental zoom or sideways scroll on phones.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f5f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0e11" },
  ],
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "FlutSketch",
  url: SITE_URL,
  description: SITE.description,
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Web, Android",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  license: "https://opensource.org/licenses/MIT",
  codeRepository: SITE.repo,
  inLanguage: ["en", "uz"],
  featureList: SITE.features,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Theme before first paint — no light flash in dark mode. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        {/* Icon font: display=block so ligature names never flash as text. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font, @next/next/google-font-display */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block"
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </head>
      <body className="h-full">
        <noscript>
          <main style={{ maxWidth: 640, margin: "48px auto", padding: 16, fontFamily: "system-ui" }}>
            <h1>FlutSketch — visual Flutter app builder</h1>
            <p>{SITE.description}</p>
            <ul>
              {SITE.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <p>FlutSketch needs JavaScript. Source code: {SITE.repo}</p>
          </main>
        </noscript>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
