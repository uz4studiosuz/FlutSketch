// Web eksport: Flutter preview engine + loyiha (app.json) = har qanday statik hostingda ishlaydigan sayt.
import type { Project } from "./model";
import { shareable } from "./share";

export async function buildWebZip(p: Project, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const files = (await fetch("/preview/files.json", { cache: "no-store" }).then((r) => {
    if (!r.ok) throw new Error("Preview fayllari ro'yxati topilmadi (preview:build qiling)");
    return r.json();
  })) as string[];
  const zip = new JSZip();
  const root = zip.folder(p.name.replace(/[^\p{L}\p{N}_-]+/gu, "_") || "app")!;
  let done = 0;
  for (const f of files) {
    const res = await fetch(`/preview/${f}`);
    if (!res.ok) throw new Error(`${f} yuklanmadi`);
    if (f === "index.html") {
      const title = p.name.replace(/[<>&"]/g, "");
      const html = (await res.text())
        .replace(/<base href="[^"]*">/, '<base href="./">')
        .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
      root.file(f, html);
    } else {
      root.file(f, await res.arrayBuffer());
    }
    onProgress?.(++done, files.length);
  }
  root.file("app.json", JSON.stringify(shareable(p)));
  root.file(
    "README.txt",
    `${p.name} — FlutSketch web ilovasi.\n\nPapkani istalgan statik hostingga yuklang (Netlify Drop, GitHub Pages, Vercel, Firebase Hosting).\n` +
      `Kompyuterda sinash: papkada "npx serve" yoki "python -m http.server" buyrug'ini ishga tushiring.\n` +
      `index.html ni to'g'ridan-to'g'ri (file://) ochib bo'lmaydi — server kerak.\n`,
  );
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
