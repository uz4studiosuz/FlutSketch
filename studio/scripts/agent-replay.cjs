// Replays recorded agent sessions (tests/agent/*.jsonl) through the real tool pipeline — no model,
// no API key, the same result every time. Each line: {project} | {tool, args, expect} | {check, expect}.
//   node scripts/agent-replay.cjs [file.jsonl …]
const fs = require("fs");
const path = require("path");
const studio = path.resolve(__dirname, "..");
const { createJiti } = require(path.join(studio, "node_modules/jiti"));
const jiti = createJiti(__filename, { alias: { "@": path.join(studio, "src") }, interopDefault: true });
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

(async () => {
  const { useEditor } = await jiti.import(path.join(studio, "src/lib/store.ts"));
  const { createProject, walk } = await jiti.import(path.join(studio, "src/lib/model.ts"));
  const { execTool } = await jiti.import(path.join(studio, "src/lib/agent/tools.ts"));
  const dir = path.join(studio, "tests/agent");
  const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(dir).filter((f) => f.endsWith(".jsonl")).map((f) => path.join(dir, f));
  let failed = 0;
  let steps = 0;
  for (const file of files) {
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/).filter((l) => l.trim());
    const errs = [];
    lines.forEach((line, i) => {
      const s = JSON.parse(line);
      const at = `${path.basename(file)}:${i + 1}`;
      if (s.project) {
        useEditor.getState().load(createProject(s.project.name, s.project.packageId, s.project.mode ?? "pro"));
        return;
      }
      steps++;
      if (s.tool) {
        const r = execTool(s.tool, s.args, "replay");
        const exp = s.expect ?? { ok: true };
        if (exp.ok !== undefined && r.ok !== exp.ok) errs.push(`${at} ${s.tool}: ok=${r.ok}, expected ${exp.ok} → ${String(r.result).slice(0, 200)}`);
        if (exp.includes && !String(r.result).includes(exp.includes)) errs.push(`${at} ${s.tool}: result lacks "${exp.includes}"`);
        return;
      }
      if (s.check) {
        const p = useEditor.getState().project;
        const e = s.expect ?? {};
        const names = new Set(p.screens.flatMap((sc) => [...walk(sc.root)].map((n) => n.name)));
        const events = new Set(
          p.screens.flatMap((sc) =>
            Object.keys(sc.events).map((k) => {
              const [id, ev] = k.split(":");
              const n = [...walk(sc.root)].find((x) => x.id === id);
              return `${n ? n.name : id}:${ev}`;
            }),
          ),
        );
        for (const sc of e.screens ?? []) if (!p.screens.some((x) => x.name === sc)) errs.push(`${at} no screen "${sc}"`);
        for (const w of e.widgets ?? []) if (!names.has(w)) errs.push(`${at} no widget "${w}"`);
        for (const w of e.noWidgets ?? []) if (names.has(w)) errs.push(`${at} widget "${w}" should be gone`);
        for (const ev of e.events ?? []) if (!events.has(ev)) errs.push(`${at} no event "${ev}"`);
        for (const c of e.collections ?? []) if (!(p.collections ?? []).some((x) => x.name === c)) errs.push(`${at} no collection "${c}"`);
        const chk = execTool("check_project", {}, "replay");
        const bad = String(chk.result).split("\n").filter((l) => l.includes("[XATO]"));
        if (bad.length) errs.push(`${at} check_project: ${bad.slice(0, 3).join(" | ")}`);
      }
    });
    console.log(`${errs.length ? "✕" : "✓"} ${path.basename(file)} (${lines.length - 1} steps)`);
    for (const e of errs) console.log("   " + e);
    failed += errs.length;
  }
  console.log(failed ? `\n${failed} failure(s)` : `\nAll ${files.length} sessions passed (${steps} steps).`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
