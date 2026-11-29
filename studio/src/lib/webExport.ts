// Web eksport: Flutter preview engine + loyiha (app.json) = har qanday statik hostingda ishlaydigan sayt.
import { liveItems, type Project } from "./model";
import { shareable } from "./share";

export async function buildWebZip(p: Project, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const files = (await fetch("/preview/files.json", { cache: "no-store" }).then((r) => {
    if (!r.ok) throw new Error("Preview file list not found (run preview:build)");
    return r.json();
  })) as string[];
  const zip = new JSZip();
  const root = zip.folder(p.name.replace(/[^\p{L}\p{N}_-]+/gu, "_") || "app")!;
  let done = 0;
  for (const f of files) {
    const res = await fetch(`/preview/${f}`);
    if (!res.ok) throw new Error(`Could not load ${f}`);
    if (f === "index.html") {
      const title = p.name.replace(/[<>&"]/g, "");
      const html = (await res.text())
        .replace(/<base href="[^"]*">/, '<base href="./">')
        .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
        // PWA: installable, works offline after the first visit.
        .replace(/<link rel="manifest"[^>]*>/, "")
        .replace(
          "</head>",
          `<link rel="manifest" href="pwa.webmanifest"><meta name="theme-color" content="${p.primaryColor || "#1F6FEB"}">` +
            `<link rel="apple-touch-icon" href="pwa-icon-512.png"><script>if("serviceWorker" in navigator)addEventListener("load",()=>navigator.serviceWorker.register("pwa-sw.js"))</script></head>`,
        );
      root.file(f, html);
    } else {
      root.file(f, await res.arrayBuffer());
    }
    onProgress?.(++done, files.length);
  }
  root.file("app.json", JSON.stringify({ ...shareable(p), collections: (p.collections ?? []).map((c) => ({ ...c, items: liveItems(c), history: undefined })) }));
  // PWA files: manifest, icons and a simple offline cache.
  const icon = p.icon ? await (await fetch(p.icon)).arrayBuffer() : await (await fetch("/icon-512.png")).arrayBuffer();
  root.file("pwa-icon-512.png", icon);
  root.file(
    "pwa.webmanifest",
    JSON.stringify(
      {
        name: p.name,
        short_name: p.name.slice(0, 12),
        start_url: "./",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: p.primaryColor || "#1F6FEB",
        icons: [{ src: "pwa-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" }],
      },
      null,
      2,
    ),
  );
  root.file(
    "pwa-sw.js",
    `const C="fs-app-v1";self.addEventListener("install",e=>self.skipWaiting());self.addEventListener("activate",e=>self.clients.claim());` +
      `self.addEventListener("fetch",e=>{if(e.request.method!=="GET")return;e.respondWith(caches.open(C).then(c=>fetch(e.request).then(r=>{if(r.ok&&new URL(e.request.url).origin===location.origin)c.put(e.request,r.clone());return r}).catch(()=>c.match(e.request))))});`,
  );
  root.file(
    "README.txt",
    `${p.name} — a FlutterSketch web app.\n\nUpload this folder to any static host (Netlify Drop, GitHub Pages, Vercel, Firebase Hosting).\n` +
      "To test locally, run \"npx serve\" or \"python -m http.server\" in the folder.\n" +
      "index.html can't be opened directly (file://) — it needs a server.\n",
  );
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
