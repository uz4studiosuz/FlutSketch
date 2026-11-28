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
          justifyContent: "center",
          padding: 80,
          background: "linear-gradient(135deg, #17171c 0%, #2a2350 100%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 18, background: "#1f6feb", display: "flex" }} />
          <div style={{ fontSize: 56, fontWeight: 700 }}>FlutterSketch</div>
        </div>
        <div style={{ fontSize: 64, fontWeight: 700, marginTop: 48, lineHeight: 1.1 }}>Build Flutter apps with blocks</div>
        <div style={{ fontSize: 30, marginTop: 28, color: "#b9b4d8" }}>
          Drag & drop UI · Logic blocks · Live preview · AI agent · APK
        </div>
      </div>
    ),
    { ...size, headers: { "Cache-Control": "public, max-age=86400, immutable" } },
  );
}
