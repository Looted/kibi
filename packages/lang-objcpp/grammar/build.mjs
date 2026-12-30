// Builds tree-sitter-objcpp.wasm from this folder and checks that re-encoding
// the parse tables changed nothing.
//
// Usage: node build.mjs [--write] [more .mm files to compare the trees of]
//
// Without --write it fails unless the build is, byte for byte, the file the
// pack ships. It needs npm and tree-sitter-cli 0.26.7 (`tree-sitter`) on PATH.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const shipped = resolve(here, "../tree-sitter-objcpp.wasm");
const write = process.argv.includes("--write");
const more = process.argv.slice(2).filter((arg) => arg !== "--write");
const work = mkdtempSync(join(tmpdir(), "objcpp-"));
const run = (command, ...args) =>
  execFileSync(command, args, {
    cwd: work,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });

if (!run("tree-sitter", "--version").startsWith("tree-sitter 0.26.7"))
  throw new Error("tree-sitter-cli 0.26.7 is needed");
for (const file of [
  "grammar.js",
  "extra.json",
  "compact-tables.mjs",
  "package.json",
  "package-lock.json",
])
  cpSync(join(here, file), join(work, file));
// The lockfile holds the digest of every tarball; no package script runs.
run("npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund");
const scanner = readFileSync(
  join(work, "node_modules/tree-sitter-cpp/src/scanner.c"),
  "utf8",
);
run("tree-sitter", "generate", "--abi", "14", "grammar.js");
writeFileSync(
  join(work, "src/scanner.c"),
  scanner.replaceAll("tree_sitter_cpp_", "tree_sitter_objcpp_"),
);
// The output file name is embedded in the file, so both builds use one name.
const build = (name) => {
  run("tree-sitter", "build", "--wasm", "-o", "tree-sitter-objcpp.wasm", ".");
  cpSync(join(work, "tree-sitter-objcpp.wasm"), join(work, name));
  return join(work, name);
};
const dense = build("dense.wasm");
run("node", "compact-tables.mjs", "src/parser.c");
const compact = build("compact.wasm");

// Both encodings must give the same tree for every sample and file named.
const { Parser, Language } = await import(
  createRequire(join(work, "package.json")).resolve("web-tree-sitter")
);
await Parser.init();
const parsers = [];
for (const wasm of [dense, compact]) {
  const parser = new Parser();
  parser.setLanguage(await Language.load(wasm));
  parsers.push(parser);
}
const samples = readdirSync(join(here, "samples")).map((name) =>
  join(here, "samples", name),
);
for (const file of [...samples, ...more.map((path) => resolve(path))]) {
  const content = readFileSync(file, "utf8");
  const [before, after] = parsers.map((parser) =>
    parser.parse(content).rootNode.toString(),
  );
  if (before !== after)
    throw new Error(`the two encodings read ${file} differently`);
}
console.log(`same trees for ${samples.length + more.length} files`);

const built = readFileSync(compact);
if (write) writeFileSync(shipped, built);
else if (!built.equals(readFileSync(shipped)))
  throw new Error("the build is not the file the pack ships");
console.log(
  write ? `wrote ${shipped}` : "the build is the file the pack ships",
);
rmSync(work, { recursive: true, force: true });
