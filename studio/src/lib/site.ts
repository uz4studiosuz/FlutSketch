// Site-wide facts used by metadata, robots, sitemap, the manifest and the OG image.

/** Public URL (set NEXT_PUBLIC_SITE_URL when self-hosting). */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://flutsketch.vercel.app").replace(/\/$/, "");

export const SITE = {
  title: "FlutterSketch — Visual Flutter App Builder with Blocks",
  description:
    "Build real Flutter apps without code: drag & drop UI, Sketchware-style logic blocks, a live Flutter preview, an AI agent, clean Dart export and one-click APK builds. Free and open source.",
  repo: "https://github.com/uz4studiosuz/FlutSketch",
  keywords: [
    "Flutter app builder",
    "visual Flutter builder",
    "no-code Flutter",
    "low-code mobile app builder",
    "drag and drop app builder",
    "Sketchware alternative",
    "Blockly",
    "block programming",
    "Flutter UI designer",
    "Dart code generator",
    "APK builder online",
    "AI app builder",
    "open source app builder",
    "Android app maker",
  ],
  features: [
    "Drag & drop UI with 37 Flutter widgets, Widget Studio and Figma import",
    "Sketchware-style logic blocks (Blockly)",
    "Live preview rendered by real Flutter",
    "AI agent: build apps from a prompt or a screenshot",
    "Clean Dart code that passes flutter analyze",
    "One-click APK builds (local, cloud or GitHub Actions)",
    "Web export, Supabase, HTTP/JSON, list templates, animations",
  ],
};
