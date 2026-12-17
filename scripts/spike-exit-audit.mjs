#!/usr/bin/env node
// Report-only spike: audit the exits of the code implementing each
// requirement of a Kibi workspace and write one JSON object per line.
//
//   node scripts/spike-exit-audit.mjs [--root <workspace>] [--tool <kibi checkout>]
//        [--out <file.jsonl>] [--req REQ-a,REQ-b] [--ranges <ranges.json>]
//        [--untied] [--base <git ref>]
//   node scripts/spike-exit-audit.mjs --diff <old.jsonl> <new.jsonl>
//
// --root  workspace whose .kb and sources are audited (default: cwd)
// --tool  checkout whose built dist supplies the walker (default: this one)
// --ranges  optional JSON [{ "id", "file", "from", "to" }]: reports, per range,
//         the unaccounted exits inside it and their rank within the requirement
//
// --untied  round 1: rank every undischarged exit (default: only the tied ones,
//         those that drop or bypass members of the claim's quantified collection)
// --base  report only the tied exits new or changed since this git ref
//
// Line types: summary, requirement, exit, unresolved, range (diff mode: summary, diff).
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : fallback;
};
const here = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  "..",
);

if (args[0] === "--diff") {
  const read = (file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line))
      .filter((row) => row.type === "exit");
  const key = (row) => `${row.requirement}\u0000${row.exitId}`;
  const before = new Set(read(args[1]).map(key));
  const after = read(args[2]);
  const added = after.filter((row) => !before.has(key(row)));
  const gone = new Set(after.map(key));
  const removed = read(args[1]).filter((row) => !gone.has(key(row)));
  console.log(JSON.stringify({ added: added.length, removed: removed.length }));
  for (const row of added)
    console.log(
      `+ ${row.requirement} ${row.kind} ${row.file}:${row.line} ${row.predicate}${row.discharge ? ` [${row.discharge.rule}]` : ` rank ${row.rank}`}`,
    );
  process.exit(0);
}

const root = path.resolve(flag("--root", process.cwd()));
const tool = path.resolve(flag("--tool", here));
const out = flag("--out", "exit-audit.jsonl");
const only = (flag("--req", "") || "").split(",").filter(Boolean);
const ranges = flag("--ranges")
  ? JSON.parse(readFileSync(flag("--ranges"), "utf8"))
  : [];

const { auditClaimExits } = await import(
  pathToFileURL(
    path.join(tool, "packages/cli/dist/traceability/claim-exits.js"),
  ).href
);
if (flag("--base")) {
  const { diffClaimExits } = await import(
    pathToFileURL(
      path.join(tool, "packages/cli/dist/traceability/claim-exit-diff.js"),
    ).href
  );
  const diff = diffClaimExits(root, flag("--base"), { only });
  const diffLines = [
    {
      type: "summary",
      root,
      base: diff.base,
      tied: diff.tied,
      reported: diff.reported,
    },
    ...diff.requirements.flatMap((r) =>
      r.rows.map((row) => ({
        type: "diff",
        requirement: r.requirement,
        change: row.change,
        rank: row.rank,
        kind: row.kind,
        file: row.file,
        line: row.line,
        predicate: row.predicate,
        carriers: row.tie?.carriers,
        relations: row.tie?.relations,
        unmatchedReads: row.unmatchedReads,
        exitId: row.exitId,
      })),
    ),
  ];
  writeFileSync(out, `${diffLines.map((l) => JSON.stringify(l)).join("\n")}\n`);
  console.log(JSON.stringify(diffLines[0]));
  process.exit(0);
}
const started = Date.now();
const audit = auditClaimExits(root, { only, tie: !args.includes("--untied") });
const seconds = (Date.now() - started) / 1000;

const lines = [];
const sum = (pick) => audit.requirements.reduce((n, r) => n + pick(r), 0);
const discharged = (r) =>
  Object.values(r.discharged).reduce((a, b) => a + b, 0);
lines.push({
  type: "summary",
  root,
  seconds,
  requirements: audit.requirements.length,
  symbols: audit.symbols,
  exits: sum((r) => r.exits),
  discharged: sum(discharged),
  unaccounted: sum((r) => r.unaccounted),
  untied: sum((r) => r.untied ?? 0),
  untiedMode: args.includes("--untied"),
});
for (const req of audit.requirements) {
  const { rows, cases, ...rest } = req;
  lines.push({ type: "requirement", ...rest });
  const caseByExit = new Map(cases.map((c) => [c.exitId, c]));
  for (const row of rows)
    lines.push({
      type: "exit",
      ...row,
      reads: row.reads.map((r) => r.text),
      draftCase: caseByExit.get(row.exitId),
    });
}
for (const symbol of audit.unresolved)
  lines.push({ type: "unresolved", ...symbol });
for (const range of ranges) {
  const hits = [];
  for (const req of audit.requirements)
    for (const row of req.rows)
      if (
        row.file === range.file &&
        ((row.line >= range.from && row.line <= range.to) ||
          (row.predicateLine >= range.from && row.predicateLine <= range.to))
      )
        hits.push({
          viaPredicateLine: !(row.line >= range.from && row.line <= range.to),
          requirement: req.requirement,
          exitId: row.exitId,
          kind: row.kind,
          line: row.line,
          predicate: row.predicate,
          rank: row.rank ?? null,
          unaccountedInRequirement: req.unaccounted,
          discharge: row.discharge?.rule ?? null,
        });
  lines.push({ type: "range", ...range, hits });
}
writeFileSync(out, `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`);
console.log(JSON.stringify(lines[0]));
