import fs from "node:fs";
import path from "node:path";

import type { IndexedSymbol } from "./knowledge-index.js";
import { type Summarize, isRetiredStatus } from "./snippets.js";

/**
 * Static reverse-import lookup over KB-linked files.
 *
 * When an agent reads or edits an upstream file `A`, downstream modules `B`
 * that depend on `A` may hold firm requirements that `A` itself never mentions.
 * Scanning only the KB-linked source files in `files` (never the whole repo)
 * keeps this sub-10ms and language-safe, while a strict fan-in cap prevents
 * shared utility modules from spamming unrelated edits.
 */

const MAX_SCAN_FILES = 300;
const MAX_HEADER_BYTES = 12 * 1024;
/** Skip direct-import surfacing when more KB-linked files than this import the target. */
const MAX_DIRECT_FAN_IN = 6;
/** Skip domain-module surfacing when more distinct consumer directories than this import from the target directory. */
const MAX_MODULE_FAN_IN = 4;

const TEST_FILE = /(?:^|\/)(?:__tests__|tests?|e2e)\/|\.(?:test|spec)\.[^.]+$/i;
const GENERIC_DIR = new Set([
  ".",
  "src",
  "lib",
  "app",
  "shared",
  "common",
  "utils",
  "util",
  "helpers",
  "types",
  "core",
  "db",
  "database",
  "config",
  "constants",
  "errors",
  "middleware",
  "schemas",
  "models",
  "test",
  "tests",
  "__tests__",
]);

const EXT_RE = /\.(?:[cm]?[jt]sx?|d\.ts)$/i;
const IMPORT_SPEC_RE =
  /(?:\b(?:import|export)\b[^"'`\n;]*?\bfrom\s*["']([^"']+)["']|\b(?:require|import)\s*\(\s*["']([^"']+)["']\s*\))/g;

export type DownstreamCandidate = {
  readonly id: string;
  readonly symbol: string;
  readonly relativePath: string;
  readonly tier: "direct" | "module";
};

export type DownstreamInput = {
  readonly workspaceRoot: string;
  readonly relativePath: string;
  readonly files: Readonly<Record<string, readonly IndexedSymbol[]>>;
  readonly summarize: Summarize;
  readonly maxResults?: number | undefined;
};

function toPosix(filePath: string): string {
  return filePath.replaceAll("\\", "/").replace(/^\.\//, "");
}

function moduleStem(posixPath: string): string {
  const withoutExt = posixPath.replace(EXT_RE, "");
  return withoutExt.endsWith("/index")
    ? withoutExt.slice(0, -"/index".length)
    : withoutExt;
}

function isGenericDirectory(posixDir: string): boolean {
  const leaf = path.posix.basename(posixDir).toLowerCase();
  return leaf === "" || GENERIC_DIR.has(leaf);
}

function readHeader(absolutePath: string): string | undefined {
  let fd: number | undefined;
  try {
    fd = fs.openSync(absolutePath, "r");
    const buf = Buffer.alloc(MAX_HEADER_BYTES);
    const bytes = fs.readSync(fd, buf, 0, MAX_HEADER_BYTES, 0);
    return buf.toString("utf8", 0, bytes);
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close errors on read-only handles.
      }
    }
  }
}

/** Resolves relative import specifiers in `header` against `candidatePath`. */
export function resolvedRelativeImports(
  candidatePath: string,
  header: string,
): string[] {
  const dir = path.posix.dirname(candidatePath);
  const stems: string[] = [];
  IMPORT_SPEC_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = IMPORT_SPEC_RE.exec(header)) !== null) {
    const spec = match[1] ?? match[2];
    if (!spec || (!spec.startsWith("./") && !spec.startsWith("../"))) continue;
    const joined = path.posix.normalize(path.posix.join(dir, spec));
    if (joined.startsWith("..")) continue;
    stems.push(moduleStem(joined));
  }
  return stems;
}

function currentFirmRequirements(
  symbols: readonly IndexedSymbol[],
  summarize: Summarize,
  exclude: ReadonlySet<string>,
): Array<{ id: string; symbol: string }> {
  const seen = new Set<string>();
  const out: Array<{ id: string; symbol: string }> = [];
  for (const symbol of symbols) {
    for (const id of symbol.implements) {
      if (exclude.has(id) || seen.has(id)) continue;
      const summary = summarize(id);
      if (
        summary.firmness !== "firm" ||
        isRetiredStatus(summary.status) ||
        summary.supersededBy !== undefined
      ) {
        continue;
      }
      seen.add(id);
      out.push({ id, symbol: symbol.title });
    }
  }
  return out;
}

/**
 * Finds current firm requirements implemented by downstream KB-linked source
 * files that import `relativePath` (or its domain module directory, subject to
 * fan-in caps).
 */
export function downstreamFirmRequirements(
  input: DownstreamInput,
): DownstreamCandidate[] {
  const targetPath = toPosix(input.relativePath);
  if (TEST_FILE.test(targetPath)) return [];
  const targetStem = moduleStem(targetPath);
  const targetDir = path.posix.dirname(targetPath);
  const allowModuleTier = !isGenericDirectory(targetDir);
  const maxResults = input.maxResults ?? 2;
  if (maxResults <= 0) return [];

  const ownIds = new Set<string>();
  for (const sym of input.files[targetPath] ?? []) {
    for (const id of sym.implements) ownIds.add(id);
  }

  const directFiles = new Set<string>();
  const moduleDirs = new Set<string>();
  const directHits: DownstreamCandidate[] = [];
  const moduleHits: DownstreamCandidate[] = [];

  let scanned = 0;
  for (const [rawPath, symbols] of Object.entries(input.files)) {
    if (scanned >= MAX_SCAN_FILES) break;
    const candidatePath = toPosix(rawPath);
    if (candidatePath === targetPath || TEST_FILE.test(candidatePath)) continue;
    const firm = currentFirmRequirements(symbols, input.summarize, ownIds);
    if (firm.length === 0) continue;

    scanned++;
    const header = readHeader(path.join(input.workspaceRoot, candidatePath));
    if (!header) continue;
    const imports = resolvedRelativeImports(candidatePath, header);
    if (imports.length === 0) continue;

    const isDirect = imports.some(
      (stem) => stem === targetStem || stem === targetDir,
    );
    if (isDirect) {
      directFiles.add(candidatePath);
      for (const item of firm) {
        directHits.push({
          id: item.id,
          symbol: item.symbol,
          relativePath: candidatePath,
          tier: "direct",
        });
      }
      continue;
    }

    if (!allowModuleTier) continue;
    const candidateDir = path.posix.dirname(candidatePath);
    if (candidateDir === targetDir) continue;
    const importsTargetModule = imports.some(
      (stem) => path.posix.dirname(stem) === targetDir,
    );
    if (importsTargetModule) {
      moduleDirs.add(candidateDir);
      for (const item of firm) {
        moduleHits.push({
          id: item.id,
          symbol: item.symbol,
          relativePath: candidatePath,
          tier: "module",
        });
      }
    }
  }

  const ordered: DownstreamCandidate[] = [];
  if (directFiles.size <= MAX_DIRECT_FAN_IN) {
    ordered.push(
      ...directHits.sort(
        (a, b) =>
          a.id.localeCompare(b.id) ||
          a.relativePath.localeCompare(b.relativePath),
      ),
    );
  }
  if (moduleDirs.size <= MAX_MODULE_FAN_IN) {
    ordered.push(
      ...moduleHits.sort(
        (a, b) =>
          a.id.localeCompare(b.id) ||
          a.relativePath.localeCompare(b.relativePath),
      ),
    );
  }

  const seenIds = new Set<string>();
  const results: DownstreamCandidate[] = [];
  for (const hit of ordered) {
    if (seenIds.has(hit.id)) continue;
    seenIds.add(hit.id);
    results.push(hit);
    if (results.length >= maxResults) break;
  }
  return results;
}
