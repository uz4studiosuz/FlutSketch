// Checks every ready-made template: each {name} / {item.field} shown in a widget must resolve —
// a variable that exists, or a field the bound collection really has. Catches typos before users see them.
const fs = require("fs");
const path = require("path");
const dir = path.join(__dirname, "../src/lib/templates");
const walk = (n, f) => (f(n), (n.children || []).forEach((c) => walk(c, f)));
let bad = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const p = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  const globals = new Set((p.globals || []).map((g) => g.name));
  const cols = Object.fromEntries((p.collections || []).map((c) => [c.name, new Set(c.fields.map((f) => f.name))]));
  const problems = [];
  for (const s of p.screens) {
    const vars = new Set([...globals, ...(s.variables || []).map((v) => v.name)]);
    // Fields a list can show: its collection's fields, or — for lists filled by blocks — the fields of a collection the screen reads.
    const readFields = new Set(Object.values(cols).flatMap((f) => [...f]));
    // Lists filled by blocks (json_set(row, "name", �)): the keys are text literals in the project's events.
    JSON.stringify(p.screens.map((x) => x.events)).replace(/"([A-Za-z_]\w*)"/g, (_, k) => (readFields.add(k), _));
    const visit = (n, listSource) => {
      const src = n.type === "listview" && n.props && n.props.source ? n.props.source : listSource;
      for (const v of Object.values(n.props || {})) {
        if (typeof v !== "string") continue;
        for (const m of v.matchAll(/\{([A-Za-z_][\w]*)(?:\.([\w.]+))?\}/g)) {
          const [, head, field] = m;
          if (head === "item" || head === "index") {
            if (head === "item" && field && listSource === undefined && n.type !== "listview") problems.push(`${s.name}/${n.name}: {item.${field}} outside a list`);
            else if (field && cols[listSource] && !cols[listSource].has(field.split(".")[0])) problems.push(`${s.name}/${n.name}: ${listSource} has no field "${field}"`);
            else if (field && !cols[listSource] && !readFields.has(field.split(".")[0])) problems.push(`${s.name}/${n.name}: no collection has a field "${field}"`);
          } else if (!vars.has(head)) problems.push(`${s.name}/${n.name}: {${head}} is not a variable`);
        }
      }
      (n.children || []).forEach((c) => visit(c, src));
    };
    visit(s.root, undefined);
  }
  console.log(`${problems.length ? "✕" : "✓"} ${file}`);
  problems.forEach((x) => console.log("   " + x));
  bad += problems.length;
}
console.log(bad ? `\n${bad} problem(s)` : "\nAll templates resolve.");
process.exit(bad ? 1 : 0);
