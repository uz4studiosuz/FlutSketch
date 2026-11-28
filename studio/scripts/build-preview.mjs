// Flutter preview engine ni studio/public/preview ga yig'adi.
// Flutter `-o` ga nisbiy yo'l berilsa assets/ papkasini yozmaydi — shuning
// uchun to'liq (absolute) yo'l ishlatiladi. CanvasKit Google CDN dan
// yuklanadi, lokal nusxasi (~37 MB) o'chiriladi.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const studio = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(studio, "..");
const out = path.join(studio, "public", "preview");

// Flutter build inkremental: chiqish papkasidan o'chirilgan fayllarni (masalan
// canvaskit ni o'chirgandan keyin) qayta ko'chirmasligi mumkin — har doim toza yig'amiz.
rmSync(out, { recursive: true, force: true });

// Windows da `flutter` — .bat, shell kerak; buyruq satri faqat o'zimizning qiymatlardan tuziladi.
const r = spawnSync(`flutter build web --release --base-href /preview/ -o "${out}"`, {
  cwd: root,
  stdio: "inherit",
  shell: true,
});
if (r.status !== 0) process.exit(r.status ?? 1);

for (const must of ["index.html", "main.dart.js", "assets/FontManifest.json", "assets/fonts/MaterialIcons-Regular.otf"]) {
  if (!existsSync(path.join(out, must))) {
    console.error(`Preview build to'liq emas: ${must} topilmadi`);
    process.exit(1);
  }
}
rmSync(path.join(out, "canvaskit"), { recursive: true, force: true });

// Web eksport uchun fayllar ro'yxati (studiya ularni zip ga yig'adi).
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else files.push(path.relative(out, full).split(path.sep).join("/"));
  }
};
walk(out);
writeFileSync(path.join(out, "files.json"), JSON.stringify(files.filter((f) => f !== "files.json").sort()));
console.log(`Preview tayyor: ${out}`);
