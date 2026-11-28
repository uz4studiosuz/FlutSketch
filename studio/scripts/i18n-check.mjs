// Lists t("…") strings that a language file does not translate yet.
//
//   npm run i18n:check          # all languages
//   npm run i18n:check -- uz    # one language
//
// Only literal keys are found (t("Save"), t("{n} screens", …)). Exit code 1 when
// something is missing, so it can run in CI.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== "locales" && name !== "generated") walk(p, out);
    } else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

const keys = new Set();
const re = /\bt\(\s*("(?:[^"\\]|\\.)*")/g;
for (const f of walk(root)) {
  for (const m of readFileSync(f, "utf8").matchAll(re)) keys.add(JSON.parse(m[1]));
}

function load(code) {
  const src = readFileSync(join(root, "locales", `${code}.ts`), "utf8");
  const dict = new Map();
  for (const m of src.matchAll(/^\s*("(?:[^"\\]|\\.)*"):\s*("(?:[^"\\]|\\.)*"),?$/gm)) dict.set(JSON.parse(m[1]), JSON.parse(m[2]));
  return dict;
}

const langs = process.argv[2]
  ? [process.argv[2]]
  : readdirSync(join(root, "locales"))
      .filter((f) => /^[a-z]{2}(-[A-Z]{2})?\.ts$/.test(f))
      .map((f) => f.slice(0, -3));

let missing = 0;
for (const code of langs) {
  const dict = load(code);
  const miss = [...keys].filter((k) => !dict.has(k)).sort();
  const unused = [...dict.keys()].filter((k) => !keys.has(k));
  console.log(`\n${code}: ${keys.size - miss.length}/${keys.size} translated, ${unused.length} unused`);
  for (const k of miss) console.log(`  missing: ${JSON.stringify(k)}`);
  missing += miss.length;
}
process.exit(missing ? 1 : 0);
