/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/**
 * What a receipt depends on beyond the files its contract names: the files
 * the proved code imports or reads, and the steps the test declares. Both
 * enter the receipt binding, so changing one stales the receipt.
 */

import { createHash } from "node:crypto";
import { readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import {
  DEFAULT_PROOF_STEPS_DIR,
  DEFAULT_PROOF_STEPS_PATH,
} from "../../proof/step-runner.js";
import { scriptImports } from "../../public/proof-sources.js";
import { compiledToSourcePath } from "./code-certificates.js";
import { codeLanguage, prologLoadSpecs } from "./code-languages.js";

/** Direct dependencies of files already read in one pass over the tests. */
export type DependencyCache = Map<string, readonly string[]>;

const MAX_FILES = 5000;

// A quoted text ending in an extension, such as the path of a data file.
const PATH_LITERAL = /["'`]([^"'`\n\\]*[^"'`\n\\./]\.[A-Za-z0-9]{1,8})["'`]/g;
// An `import type` or `export type ... from` statement is erased before the
// code runs. The braces hold no brace of their own, so a commented-out opening
// cannot reach into the import that follows it.
const TYPE_ONLY_IMPORT =
  /^[ \t]*(?:import|export)\s+type\s+(?:\{[^{}]*\}|\*(?:\s*as\s+[\w$]+)?|[\w$]+)\s+from\s*["'][^"'\n]+["']/gm;
const PYTHON_FROM =
  /^[ \t]*from[ \t]+(\.*)([\w.]*)[ \t]+import[ \t]+(\([^)]*\)|[^\n#]+)/gm;
const PYTHON_IMPORT = /^[ \t]*import[ \t]+([\w.]+(?:[ \t]*,[ \t]*[\w.]+)*)/gm;

/**
 * The workspace-relative form of `candidate` when it is a file Kibi may bind:
 * inside the workspace, outside node_modules and the knowledge base (whose
 * test documents change on every proof run).
 */
function bound(root: string, candidate: string): string | null {
  const absolute = path.resolve(root, candidate);
  if (within(root, absolute) === null) return null;
  if (statSync(absolute, { throwIfNoEntry: false })?.isFile() !== true)
    return null;
  // A link may lead out of the workspace, so the file it names decides.
  return within(realpathSync(root), realpathSync(absolute));
}

// `file` relative to `root`, when that is a path Kibi may bind.
function within(root: string, file: string): string | null {
  const relative = path.relative(root, file).split(path.sep).join("/");
  const parts = relative.split("/");
  return parts[0] === ".." ||
    parts[0] === ".kb" ||
    parts.includes("node_modules")
    ? null
    : relative;
}

// A compiled file stands for its source: the source is what a person edits,
// and the same commit builds it on every machine.
function sourceOf(root: string, file: string): string {
  const mapped = compiledToSourcePath(root, file);
  if (mapped === null) return file;
  const stem = mapped.replace(/\.[cm]?js$/, "");
  const [source] = [".ts", ".tsx", ".mts", ".cts"].flatMap((suffix) => {
    const found = bound(root, `${stem}${suffix}`);
    return found === null ? [] : [found];
  });
  return source ?? file;
}

// The directory of `file` and each one above it, up to the workspace root.
function ancestors(file: string): string[] {
  const parts = file.split("/").slice(0, -1);
  return parts
    .map((_, index) => parts.slice(0, parts.length - index).join("/"))
    .concat("");
}

function pythonModule(root: string, base: string, dotted: string): string[] {
  const stem = path.join(base, ...dotted.split("."));
  return [`${stem}.py`, path.join(stem, "__init__.py")].flatMap((candidate) => {
    const file = bound(root, candidate);
    return file === null ? [] : [file];
  });
}

/**
 * The files a Python module imports from the workspace: a relative import
 * from its package, an absolute one from any directory above it.
 */
function pythonImports(root: string, file: string, text: string): string[] {
  const out: string[] = [];
  const add = (bases: readonly string[], dotted: string) => {
    for (const base of bases) out.push(...pythonModule(root, base, dotted));
  };
  for (const match of text.matchAll(PYTHON_FROM)) {
    const dots = (match[1] as string).length;
    const module = match[2] as string;
    let base = path.posix.dirname(file);
    for (let level = 1; level < dots; level++) base = path.posix.dirname(base);
    const bases = dots === 0 ? ancestors(file) : [base];
    if (module !== "") add(bases, module);
    // An imported name may itself be a module of the package.
    for (const name of (match[3] as string).replace(/[()]/g, "").split(",")) {
      const imported = name.trim().split(/\s+/)[0] as string;
      if (/^\w+$/.test(imported))
        add(bases, module === "" ? imported : `${module}.${imported}`);
    }
  }
  for (const match of text.matchAll(PYTHON_IMPORT))
    for (const dotted of (match[1] as string).split(","))
      add(ancestors(file), dotted.trim());
  return out;
}

/** The files a SWI-Prolog source loads from the workspace. */
function prologImports(root: string, file: string, text: string): string[] {
  return prologLoadSpecs(text).flatMap((spec) => {
    const bases =
      "library" in spec
        ? ancestors(file).map((dir) => path.join(dir, "prolog", spec.library))
        : [path.join(path.posix.dirname(file), spec.path)];
    return bases.flatMap((base) =>
      ["", ".pl", ".plt", ".pro", ".prolog"].flatMap((suffix) => {
        const found = bound(root, `${base}${suffix}`);
        return found === null ? [] : [found];
      }),
    );
  });
}

// The files the code names by a literal path: beside the module, or, for a
// path with a directory, from the workspace root.
function literalPaths(root: string, file: string, text: string): string[] {
  return [...text.matchAll(PATH_LITERAL)].flatMap((match) => {
    const literal = match[1] as string;
    const beside = bound(root, path.join(path.posix.dirname(file), literal));
    const fromRoot = literal.includes("/") ? bound(root, literal) : null;
    return [beside, fromRoot].filter(
      (found): found is string => found !== null,
    );
  });
}

function directDependencies(
  root: string,
  file: string,
  types: boolean,
): readonly string[] {
  const language = codeLanguage(file);
  if (language === null || bound(root, file) === null) return [];
  const read = readFileSync(path.join(root, file), "utf8");
  const text =
    language === "js" && !types ? read.replace(TYPE_ONLY_IMPORT, "") : read;
  const imports =
    language === "js"
      ? scriptImports(root, file, text)
      : language === "python"
        ? pythonImports(root, file, text)
        : prologImports(root, file, text);
  return [...imports, ...literalPaths(root, file, text)].map((found) =>
    sourceOf(root, found),
  );
}

/**
 * Every workspace file the code of `files` imports or names by a literal
 * path, directly or not. Tracked and ignored files both count; `files`
 * themselves are left out. A path the code computes at run time is not seen.
 * A type-only import counts only when `types` are what the proof reads.
 *
 * The closure is by whole file on purpose: loading a module runs its top
 * level, so an edit to any loaded file can change a value another one exports,
 * whether or not the proof uses one of its names.
 */
export function dependencyClosure(
  workspaceRoot: string,
  files: readonly string[],
  cache: DependencyCache = new Map(),
  types = false,
): string[] {
  const root = path.resolve(workspaceRoot);
  const seen = new Set(files);
  const queue = [...seen];
  while (queue.length > 0 && seen.size < MAX_FILES) {
    const current = queue.pop() as string;
    const key = `${types}:${current}`;
    let direct = cache.get(key);
    if (direct === undefined) {
      direct = directDependencies(root, current, types);
      cache.set(key, direct);
    }
    for (const next of direct)
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
  }
  for (const file of files) seen.delete(file);
  return [...seen].sort();
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function declaredSteps(source: unknown, testId: string): unknown {
  const rows = Array.isArray(source) ? source : [source];
  const row = rows.find(
    (entry) => (Object(entry) as { test_id?: unknown }).test_id === testId,
  );
  return (Object(row) as { steps?: unknown }).steps;
}

/**
 * A digest of the steps `testId` declares, or null when it declares none.
 * They are read where `kibi proof run-steps` reads them: the source the
 * integration's command names, else proof/steps/, else proof/steps.json.
 * Only the test's own steps count, however its file is written.
 */
export function proofStepsDigest(
  workspaceRoot: string,
  testId: string,
  command: readonly string[] = [],
): string | null {
  const runner = command.indexOf("run-steps");
  const argument = runner < 0 ? undefined : command[runner + 1];
  const named =
    argument === undefined || argument.startsWith("-") ? undefined : argument;
  const directory = path.resolve(
    workspaceRoot,
    named ?? DEFAULT_PROOF_STEPS_DIR,
  );
  const isDirectory =
    statSync(directory, { throwIfNoEntry: false })?.isDirectory() === true;
  const source = isDirectory
    ? path.join(directory, `${path.basename(testId)}.json`)
    : path.resolve(workspaceRoot, named ?? DEFAULT_PROOF_STEPS_PATH);
  const steps = declaredSteps(readJson(source), testId);
  return steps === undefined
    ? null
    : createHash("sha256").update(JSON.stringify(steps)).digest("hex");
}
