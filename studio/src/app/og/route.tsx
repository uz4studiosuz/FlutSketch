import { ImageResponse } from "next/og";

const size = { width: 1200, height: 630 };

// Social preview card (/og) — referenced from the root metadata (Open Graph + Twitter).
export function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 80,
          background: "#ffffff",
          color: "#0c0c0e",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: "#0c0c0e", display: "flex" }} />
          <div style={{ fontSize: 34, fontWeight: 600 }}>FlutterSketch</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2, maxWidth: 900 }}>
            Build Flutter apps without writing the boilerplate.
          </div>
          <div style={{ fontSize: 28, marginTop: 28, color: "#5d5e66", display: "flex" }}>
            Free and open source · runs in your browser ·&nbsp;<span style={{ color: "#2b59ff" }}>flutsketch.vercel.app</span>
          </div>
        </div>
      </div>
    ),
    { ...size, headers: { "Cache-Control": "public, max-age=86400, immutable" } },
  );
}
