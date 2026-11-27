import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "cyrillic"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "FlutSketch — bloklar bilan Flutter ilovalar",
  description: "Vizual muharrir: dizayn, bloklar va toza Flutter kodi.",
};

// Muharrir ilova kabi ishlaydi: telefonda tasodifiy zoom va gorizontal siljish bo'lmasin.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#f5f5f7",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uz" className={`${inter.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        {/* Ikonka shrifti: display=block — ligatura matni yonib-o'chmasligi uchun. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font, @next/next/google-font-display */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block"
        />
      </head>
      <body className="h-full">{children}</body>
    </html>
  );
}
