// Re-encodes the dense rows of a generated parser.c as small-table rows. A
// dense row holds a word for every symbol, and this grammar has 8,665 of them,
// which is most of the WebAssembly. The tables say the same either way.
//
// Usage: node compact-tables.mjs src/parser.c
import { readFileSync, writeFileSync } from "node:fs";

const path = process.argv[2];
const source = readFileSync(path, "utf8");
const denseAt = source.indexOf("static const uint16_t ts_parse_table[");
const smallAt = source.indexOf(
  "static const uint16_t ts_small_parse_table[] = {",
);
const mapAt = source.indexOf(
  "static const uint32_t ts_small_parse_table_map[] = {",
);
const mapEnd = source.indexOf("\n};", mapAt);
const dense = source.slice(denseAt, smallAt);
const small = source.slice(smallAt, mapAt);
const large = Number(/#define LARGE_STATE_COUNT (\d+)/.exec(source)[1]);

// The words the generator wrote, so that new rows start after them.
let offset = small
  .slice(small.indexOf("{") + 1, small.lastIndexOf("};"))
  .replace(/\[\d+\] =/g, "")
  .split(",")
  .filter((word) => word.trim() !== "").length;

const kept = [];
const added = [];
const mapped = [];
const seen = new Map();
let found = 0;
for (const [text, id, body] of dense.matchAll(
  /\n {2}\[(?:STATE\()?(\d+)\)?\] = \{(.*?)\n {2}\},/gs,
)) {
  found += 1;
  // The runtime takes the error state and the start state as dense.
  if (Number(id) < 2) {
    kept.push(text);
    continue;
  }
  const groups = new Map();
  let entries = 0;
  for (const [, symbol, value] of body.matchAll(
    /\[(\w+)\]\s*=\s*((?:ACTIONS|STATE)\(\d+\))/g,
  )) {
    if (!groups.has(value)) groups.set(value, []);
    groups.get(value).push(symbol);
    entries += 1;
  }
  if (entries !== body.split("] =").length - 1)
    throw new Error(`state ${id}: an entry was not read`);
  // The largest groups first: a lookup reads the groups in order.
  const row = [...groups].sort((a, b) => b[1].length - a[1].length);
  const lines = row
    .map(
      ([value, symbols]) =>
        `\n    ${value}, ${symbols.length},${symbols.map((symbol) => `\n      ${symbol},`).join("")}`,
    )
    .join("");
  if (!seen.has(lines)) {
    seen.set(lines, offset);
    added.push(`\n  [${offset}] = ${row.length},${lines}`);
    offset += 1 + row.length * 2 + entries;
  }
  mapped.push(`\n  [SMALL_STATE(${id})] = ${seen.get(lines)},`);
}
if (found !== large)
  throw new Error(`read ${found} dense rows of ${large} in ${path}`);

writeFileSync(
  path,
  [
    source.slice(0, denseAt),
    dense.slice(0, dense.indexOf("\n  [")),
    ...kept,
    "\n};\n\n",
    small.slice(0, small.lastIndexOf("\n};")),
    ...added,
    "\n};\n\n",
    source.slice(mapAt, mapEnd),
    ...mapped,
    source.slice(mapEnd),
  ]
    .join("")
    .replace(/#define LARGE_STATE_COUNT \d+/, "#define LARGE_STATE_COUNT 2"),
);
