import { execFileSync } from "node:child_process";
/**
 * Regenerate release approval only after reviewing the plugin's executable closure.
 * Default mode checks committed approval. This script never imports analyzer code.
 */
import { createHash } from "node:crypto";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * A plugin's manifest and its runtime packages, which must be exactly the ones
 * named, each pinned and with no dependency of its own.
 */
function closure(directory, runtimeNames) {
  const pluginRoot = join(root, directory);
  const manifest = JSON.parse(
    readFileSync(join(pluginRoot, "package.json"), "utf8"),
  );
  if (
    JSON.stringify(Object.keys(manifest.dependencies ?? {}).sort()) !==
    JSON.stringify(runtimeNames)
  )
    throw new Error(
      `${manifest.name}: dependency closure changed; review and extend qualification before approval`,
    );
  const runtimes = runtimeNames.map((name) => {
    // The package's folder is above its entry, however deep that is.
    let at = dirname(
      createRequire(join(pluginRoot, "package.json")).resolve(name),
    );
    for (;;) {
      const file = join(at, "package.json");
      if (existsSync(file)) {
        const found = JSON.parse(readFileSync(file, "utf8"));
        if (found.name === name) return { root: at, manifest: found };
      }
      if (dirname(at) === at) throw new Error(`Cannot find ${name}`);
      at = dirname(at);
    }
  });
  for (const runtime of runtimes) {
    const { name, version, dependencies } = runtime.manifest;
    if (Object.keys(dependencies ?? {}).length !== 0)
      throw new Error(
        `${name}: dependency closure changed; review and extend qualification before approval`,
      );
    if (manifest.dependencies[name] !== version)
      throw new Error(`Runtime dependency ${name} must be pinned exactly`);
  }
  return { pluginRoot, manifest, runtimes };
}

function filesBelow(directory, prefix = "") {
  return readdirSync(join(directory, prefix), { withFileTypes: true }).flatMap(
    (entry) => {
      const name = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink())
        throw new Error(`Unexpected symlink in approved closure: ${name}`);
      return entry.isDirectory() ? filesBelow(directory, name) : [name];
    },
  );
}
function hashes(directory, files) {
  return Object.fromEntries(
    [...new Set(files)].sort().map((file) => {
      if (!statSync(join(directory, file)).isFile())
        throw new Error(`Missing approval input: ${file}`);
      return [
        file,
        createHash("sha256")
          .update(readFileSync(join(directory, file)))
          .digest("hex"),
      ];
    }),
  );
}
/** What a runtime package runs: its code, WebAssembly and extension data. */
const RUNTIME_FILE = /(?:\.(?:[cm]?js|json|wasm|data|tar\.gz)|^LICENSE)$/;
/** What a runtime package ships and never runs. */
const RUNTIME_UNUSED = /\.(?:d\.[cm]?ts|map|md)$/;

/**
 * The files of `names` that run. A file of a type neither list knows fails the
 * qualification, so a new kind of runtime file cannot be left out unseen.
 */
function running(names, runs, unused) {
  return names.filter((name) => {
    if (runs.test(name)) return true;
    if (unused.test(name)) return false;
    throw new Error(`Unknown file type in the closure: ${name}`);
  });
}

function approve(plugin, pluginFiles) {
  return {
    packageName: plugin.manifest.name,
    version: plugin.manifest.version,
    files: hashes(plugin.pluginRoot, pluginFiles),
    dependencies: plugin.runtimes.map((runtime) => ({
      packageName: runtime.manifest.name,
      version: runtime.manifest.version,
      files: hashes(
        runtime.root,
        running(filesBelow(runtime.root), RUNTIME_FILE, RUNTIME_UNUSED),
      ),
    })),
  };
}

/** The built modules of a plugin, and the named files beside them. */
const built = (plugin, ...beside) => [
  "package.json",
  "THIRD_PARTY_NOTICES.md",
  ...beside,
  ...running(
    filesBelow(plugin.pluginRoot, "dist"),
    /\.(?:[cm]?js|json|wasm)$/,
    /\.(?:d\.[cm]?ts|map|tsbuildinfo)$/,
  ),
];

const treesitter = closure("packages/plugin-treesitter", ["web-tree-sitter"]);
const sql = closure("packages/plugin-sql", [
  "@electric-sql/pglite",
  "@sqlite.org/sqlite-wasm",
]);
const approvals = {
  qualifiedSourceAnalyzers: [
    approve(treesitter, [
      ...built(treesitter, "catalog.json", "integrity.json", "SBOM.spdx.json"),
      ...filesBelow(treesitter.pluginRoot, "assets"),
      ...filesBelow(treesitter.pluginRoot, "licenses"),
    ]),
  ],
  qualifiedSchemaReaders: [approve(sql, built(sql))],
};
const destination =
  "packages/cli/src/plugins/approved-source-analyzers.generated.ts";
const source = `// Generated by scripts/qualify-source-analyzers.mjs after release qualification.\n// Do not approve changed bytes without reviewing the executable and asset closure.\n${Object.entries(
  approvals,
)
  .map(
    ([name, list]) =>
      `export const ${name} = ${JSON.stringify(list, null, 2)} as const;\n`,
  )
  .join("\n")}`;
const formatted = execFileSync(
  join(root, "node_modules/.bin/biome"),
  ["format", `--stdin-file-path=${destination}`],
  { cwd: root, input: source, encoding: "utf8" },
);
const approved = Object.values(approvals)
  .flat()
  .map((item) => `${item.packageName}@${item.version}`)
  .join(", ");
if (process.argv.includes("--write")) {
  writeFileSync(join(root, destination), formatted);
  console.log(`Wrote release approval for ${approved}`);
} else if (readFileSync(join(root, destination), "utf8") !== formatted) {
  throw new Error(
    "Approved source analyzer closure is stale; review and run qualification with --write",
  );
} else {
  console.log(`Verified release approval for ${approved}`);
}
