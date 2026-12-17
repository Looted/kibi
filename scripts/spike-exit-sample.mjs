#!/usr/bin/env node
// Report-only spike: draw a seeded random sample of tied exits from an audit
// JSONL (scripts/spike-exit-audit.mjs) and write them, with the predicate, the
// source around it and the claim text, as a markdown file with blank verdicts.
//
//   node scripts/spike-exit-sample.mjs <audit.jsonl> --root <workspace>
//        [--tool <kibi checkout>] [--seed 20261217] [--count 30] [--out review.md]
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
const file = args[0];
const root = path.resolve(flag("--root", process.cwd()));
const tool = path.resolve(flag("--tool", here));
const seed = Number(flag("--seed", "20261217"));
const count = Number(flag("--count", "30"));
const out = flag("--out", "review-sample.md");

const { loadRequirementClaims } = await import(
  pathToFileURL(
    path.join(tool, "packages/cli/dist/traceability/claim-exit-discharge.js"),
  ).href
);
const lines = readFileSync(file, "utf8")
  .split("\n")
  .filter(Boolean)
  .map((l) => JSON.parse(l));
const reqInfo = new Map(
  lines.filter((l) => l.type === "requirement").map((l) => [l.requirement, l]),
);
// One row per distinct exit site, under the alphabetically first requirement.
const sites = new Map();
for (const row of lines.filter(
  (l) => l.type === "exit" && l.tie && !l.discharge,
)) {
  const known = sites.get(row.exitId);
  if (!known || row.requirement < known.requirement) sites.set(row.exitId, row);
}
const pool = [...sites.values()].sort((a, b) =>
  a.exitId.localeCompare(b.exitId),
);

// mulberry32
let state = seed >>> 0;
const random = () => {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const picked = [];
const bag = [...pool];
while (picked.length < count && bag.length > 0)
  picked.push(bag.splice(Math.floor(random() * bag.length), 1)[0]);

const claims = loadRequirementClaims(root);
const context = (row) => {
  let text;
  try {
    text = readFileSync(path.join(root, row.file), "utf8").split("\n");
  } catch {
    return "(source not readable)";
  }
  const anchor = Math.min(row.line, row.predicateLine);
  const from = Math.max(1, anchor - 3);
  const to = Math.min(text.length, from + 7);
  const width = String(to).length;
  return text
    .slice(from - 1, to)
    .map((l, i) => `${String(from + i).padStart(width + 1)}  ${l}`)
    .join("\n");
};

const parts = [
  `# Review sample: ${picked.length} random tied exits (seed ${seed})`,
  "",
  `Drawn uniformly from the ${pool.length} distinct tied, undischarged exit sites of the audit \`${path.basename(file)}\` (an exit reachable from several requirements appears once, under the alphabetically first). Nothing here is hand-judged: for each, decide *real* (an unstated exception or an untested no-effect belief) or *noise*, and write it on the \`Verdict:\` line.`,
  "",
];
picked.forEach((row, index) => {
  const info = reqInfo.get(row.requirement);
  const claim = claims.get(row.requirement);
  parts.push(
    `## ${index + 1}. \`${row.exitId}\` ${row.kind} ${row.file}:${row.line}`,
    "",
    `- Requirement: ${row.requirement} (rank ${row.rank} of ${info?.unaccounted ?? "?"} tied exits; unmatched share ${row.score.toFixed(2)})`,
    `- Shape: ${row.shape}; container \`${row.container}\`; depth ${row.depth}${row.via.length ? ` via ${row.via.join(" > ")}` : ""}`,
    `- Predicate: \`${row.predicate}\``,
    `- Reads: ${row.reads
      .slice(0, 12)
      .map((r) => `\`${r}\``)
      .join(", ")}`,
    `- Unmatched reads (vary these): ${row.unmatchedReads.map((r) => `\`${r}\``).join(", ") || "none"}`,
    `- Quantified collection: ${row.tie.carriers.map((c) => `\`${c}\``).join(", ")} (${row.tie.relations.join(", ")}; ${row.tie.basis})`,
    `- Claims: ${
      (claim?.claims ?? [])
        .filter((c) => c.role !== "exception")
        .map((c) => `"${c.text}"`)
        .join(" | ") ||
      claim?.statement ||
      "(none)"
    }`,
    "",
    "```ts",
    context(row),
    "```",
    "",
    "Verdict: ",
    "",
  );
});
writeFileSync(out, parts.join("\n"));
console.log(`${picked.length} of ${pool.length} written to ${out}`);
