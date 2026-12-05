import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Instrument_Serif, JetBrains_Mono } from "next/font/google";

import { SITE_URL, SITE } from "@/lib/site";
import { THEME_BOOT } from "@/lib/themeBoot";

import "./globals.css";

// FlutterSketch 2.2 type: Instrument Sans (UI), Instrument Serif (display accents), JetBrains Mono (code).
const ui = Instrument_Sans({ variable: "--font-ui", subsets: ["latin", "latin-ext"] });
const display = Instrument_Serif({ variable: "--font-display-serif", subsets: ["latin", "latin-ext"], weight: "400", style: ["normal", "italic"] });
const code = JetBrains_Mono({ variable: "--font-code", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE.title, template: "%s · FlutterSketch" },
  description: SITE.description,
  applicationName: "FlutterSketch",
  keywords: SITE.keywords,
  authors: [{ name: "FlutterSketch contributors", url: SITE.repo }],
  creator: "FlutterSketch",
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
    { media: "(prefers-color-scheme: light)", color: "#f5f3ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0f0e0c" },
  ],
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "FlutterSketch",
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
    <html lang="en" className={`${ui.variable} ${display.variable} ${code.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Theme before first paint — no light flash in dark mode. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        {/* Icon font: display=block so ligature names never flash as text. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font, @next/next/google-font-display */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,400,0..1,0&display=block"
        />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </head>
      <body className="h-full">
        <noscript>
          <main style={{ maxWidth: 640, margin: "48px auto", padding: 16, fontFamily: "system-ui" }}>
            <h1>FlutterSketch — visual Flutter app builder</h1>
            <p>{SITE.description}</p>
            <ul>
              {SITE.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <p>FlutterSketch needs JavaScript. Source code: {SITE.repo}</p>
          </main>
        </noscript>
        {children}
      </body>
    </html>
  );
}
