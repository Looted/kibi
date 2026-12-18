#!/usr/bin/env bun
import { execFileSync } from "node:child_process";
// Entry point of the differential run: wires the real file system, process
// spawning and network into `runDifferential`. Logic lives in main.ts.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { defaultTmpRoot, spawnCaptured } from "./harness.js";
import { runDifferential } from "./main.js";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const cacheRoot =
  process.env.KIBI_DIFFERENTIAL_CACHE ??
  path.join(os.homedir(), ".cache", "kibi-differential");
const sideDeps = {
  spawn: spawnCaptured,
  exists: existsSync,
  mkdir: (directory: string) => void mkdirSync(directory, { recursive: true }),
  writeFile: (file: string, text: string) => writeFileSync(file, text),
  readFile: (file: string) => readFileSync(file, "utf8"),
  env: process.env,
};

const code = await runDifferential({
  argv: process.argv.slice(2),
  repoRoot,
  cacheRoot,
  tmpRoot: defaultTmpRoot(),
  sources: {
    env: process.env,
    readFile: (file) => readFileSync(file, "utf8"),
    fetchText: async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    },
    gitShow: (ref, file) =>
      execFileSync("git", ["show", `${ref}:${file}`], {
        cwd: repoRoot,
        encoding: "utf8",
      }),
  },
  sideDeps,
  scenarioDeps: {
    spawn: spawnCaptured,
    tmpRoot: defaultTmpRoot(),
    baseEnv: process.env,
    node: "node",
  },
  listDirectory: (directory) =>
    existsSync(directory) ? readdirSync(directory) : [],
  readFile: (file) => readFileSync(file, "utf8"),
  writeFile: (file, text) => {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, text);
  },
  importModule: (file) => import(pathToFileURL(file).href),
  log: (line) => console.log(line),
});
process.exit(code);
