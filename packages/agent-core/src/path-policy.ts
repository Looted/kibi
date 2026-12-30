import path from "node:path";
import { isOwnedByWorkspace } from "./workspace-optin.js";

/**
 * What a workspace path means for Kibi guidance.
 *
 * - `source`: production code whose behavior requirements may own.
 * - `test`: test code (owned through TEST entities / executable_for).
 * - `kb`: Kibi-managed knowledge under `.kb/`.
 * - `other`: docs, config, generated output, dependencies — no snippets.
 *
 * Source detection deliberately does not require a `src/` segment: `lib/`,
 * `app/`, and root-level packages are source too.
 */
export type PathKind = "source" | "test" | "kb" | "other";

const codeExtensions = new Set([
  ".c",
  ".cc",
  ".cjs",
  ".cpp",
  ".cs",
  ".css",
  ".dart",
  ".ex",
  ".exs",
  ".gd",
  ".go",
  ".h",
  ".hpp",
  ".html",
  ".java",
  ".js",
  ".jsx",
  ".kt",
  ".kts",
  ".lua",
  ".mjs",
  ".mts",
  ".cts",
  ".php",
  ".pl",
  ".ps1",
  ".psm1",
  ".py",
  ".rb",
  ".rs",
  ".sc",
  ".scala",
  ".sh",
  ".swift",
  ".ts",
  ".tsx",
  ".vue",
  ".svelte",
  ".zig",
  ".m",
  ".mm",
]);

/** Directories whose contents are generated, vendored, or tool state. */
const ignoredSegments = new Set([
  "node_modules",
  "dist",
  "build",
  "out",
  "coverage",
  "vendor",
  "target",
  ".git",
  ".next",
  ".turbo",
  ".cache",
  "__pycache__",
]);

const testSegments = new Set([
  "test",
  "tests",
  "__tests__",
  "spec",
  "specs",
  "e2e",
  "__mocks__",
  "fixtures",
]);

/** Test directories that mean test code even inside a `src` tree. */
const testSegmentsInsideSource = new Set(["__tests__", "__mocks__"]);
/** `src/test/<language>` is the Maven and Gradle test root. */
const jvmTestLanguages = new Set(["java", "kotlin", "scala", "groovy"]);

/**
 * Below a `src` directory a name such as `specs`, `test` or `fixtures` is
 * usually a production module, so it does not make a file a test by itself.
 */
function isInTestDirectory(segments: readonly string[]): boolean {
  const sourceRoot = segments.indexOf("src");
  return segments.some(
    (segment, index) =>
      testSegments.has(segment) &&
      (sourceRoot === -1 ||
        // rationale: the segment at sourceRoot is "src", never a test directory name
        // Stryker disable next-line EqualityOperator
        index < sourceRoot ||
        testSegmentsInsideSource.has(segment) ||
        (segment === "test" &&
          index === sourceRoot + 1 &&
          jvmTestLanguages.has(segments[index + 1] as string))),
  );
}

const testBasename = /(\.|_)(test|spec|e2e)\.[^.]+$|^test_[^/]+\.py$/;

const documentationExtensions = new Set([".md", ".mdx", ".rst", ".txt"]);
const documentationSegments = new Set(["docs", "documentation"]);
const canonicalKbKnowledgeLanes = new Set([
  "requirements",
  "scenarios",
  "tests",
  "facts",
  "adr",
  "flags",
  "events",
]);
const canonicalKbKnowledgeFiles = new Set([
  "symbols.yaml",
  "symbol-coordinates.yaml",
]);
const explicitPathKeys = new Set([
  "absolute_path",
  "file",
  "file_path",
  "filepath",
  "new_path",
  "old_path",
  "path",
  "paths",
  "relative_path",
  "target_path",
]);

export type WorkspacePath = {
  /** Path relative to the workspace root, forward slashes. */
  relative: string;
  absolute: string;
};

export type CanonicalWorkspacePath = {
  workspaceRelative: string;
  absolute: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeWorkspacePath(candidate: string): string {
  return candidate.trim().replaceAll("\\", "/");
}

function pathSegments(candidate: string): string[] {
  return normalizeWorkspacePath(candidate).split("/").filter(Boolean);
}

function collectPathValues(value: unknown, output: string[]): void {
  if (typeof value === "string") {
    const normalized = normalizeWorkspacePath(value);
    if (normalized.length > 0) output.push(normalized);
    return;
  }
  if (!Array.isArray(value)) return;
  for (const item of value) collectPathValues(item, output);
}

function visitExplicitPathFields(value: unknown, output: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) visitExplicitPathFields(item, output);
    return;
  }
  if (!isRecord(value)) return;

  for (const [key, child] of Object.entries(value)) {
    if (explicitPathKeys.has(key.toLowerCase()))
      collectPathValues(child, output);
    visitExplicitPathFields(child, output);
  }
}

export function extractExplicitPathFields(input: unknown): string[] {
  const paths: string[] = [];
  visitExplicitPathFields(input, paths);
  return [...new Set(paths)];
}

const patchFileHeader = /^\*\*\* (?:Update|Add|Delete) File: (.+)/;
const patchTextKeys = ["command", "patch", "input", "patchText"] as const;

/**
 * Files named by an `apply_patch` envelope (`*** Update File: <path>`,
 * `*** Add File:`, `*** Delete File:`), in patch order.
 */
export function extractPatchFilePaths(patch: string): string[] {
  const paths: string[] = [];
  for (const line of patch.split(/\r?\n/)) {
    const match = patchFileHeader.exec(line.trim());
    const candidate = match?.[1] ? normalizeWorkspacePath(match[1]) : "";
    if (candidate.length > 0) paths.push(candidate);
  }
  return [...new Set(paths)];
}

/**
 * The patch texts of an edit tool call: the string values of the fields an
 * `apply_patch` call carries its envelope in (Codex uses `command`).
 */
export function extractPatchTexts(toolInput: unknown): string[] {
  const fields: Record<string, unknown> = isRecord(toolInput) ? toolInput : {};
  return patchTextKeys
    .map((key) => fields[key])
    .filter((value): value is string => typeof value === "string");
}

export type PatchSection = {
  kind: string;
  path: string;
  lines: string[];
};

const PATCH_SECTION_HEADER = /^\*\*\* (Update|Add|Delete) File: (.+)$/;

/**
 * The file sections of an `apply_patch` envelope, or undefined when the text
 * is not one envelope from `*** Begin Patch` to `*** End Patch`.
 */
export function parsePatchSections(patch: string): PatchSection[] | undefined {
  const lines = patch.trim().split(/\r?\n/);
  // rationale: split always yields at least one line, so the first and the
  // last line exist.
  // Stryker disable next-line OptionalChaining
  if (lines[0]?.trim() !== "*** Begin Patch") return undefined;
  // rationale: as above, the last line exists.
  // Stryker disable next-line OptionalChaining
  if (lines.at(-1)?.trim() !== "*** End Patch") return undefined;
  const sections: PatchSection[] = [];
  let current: PatchSection | undefined;
  for (const line of lines.slice(1, -1)) {
    const header = PATCH_SECTION_HEADER.exec(line.trim());
    if (header?.[1] && header[2]) {
      current = {
        kind: header[1],
        path: normalizeWorkspacePath(header[2]),
        lines: [],
      };
      sections.push(current);
    } else if (current === undefined) {
      return undefined;
    } else {
      // A `*** Move to:` line lands here too, and no section that holds one
      // only removes comments.
      current.lines.push(line);
    }
  }
  return sections;
}

/**
 * Paths an edit tool call targets: explicit path fields plus the files named
 * in patch text (Codex sends `apply_patch` with the patch in `command`).
 */
export function extractEditedPaths(toolInput: unknown): string[] {
  const paths = extractExplicitPathFields(toolInput);
  if (isRecord(toolInput)) {
    for (const key of patchTextKeys) {
      const value = toolInput[key];
      if (typeof value === "string") {
        paths.push(...extractPatchFilePaths(value));
      }
    }
  }
  return [...new Set(paths)];
}

export function canonicalizeWorkspacePath(
  workspaceRoot: string,
  options: {
    eventCwd?: string | undefined;
    base?: string | undefined;
    rawPath: string;
  },
): CanonicalWorkspacePath | undefined {
  // An empty path resolves to the base itself and is refused below.
  const trimmed = normalizeWorkspacePath(options.rawPath);
  const base = options.base ?? options.eventCwd ?? workspaceRoot;
  const absolute = path.isAbsolute(trimmed)
    ? path.resolve(trimmed)
    : path.resolve(base, trimmed);
  // rationale: path.relative only emits backslashes on Windows.
  // Stryker disable StringLiteral
  const workspaceRelative = path
    .relative(workspaceRoot, absolute)
    .replaceAll("\\", "/");
  // Stryker restore StringLiteral
  if (
    workspaceRelative.length === 0 ||
    workspaceRelative === ".." ||
    workspaceRelative.startsWith("../") ||
    path.isAbsolute(workspaceRelative) ||
    !isOwnedByWorkspace(workspaceRoot, absolute)
  ) {
    return undefined;
  }
  return { workspaceRelative, absolute };
}

/**
 * Resolve a tool-call path against the event cwd and express it relative to
 * the Kibi workspace root. Paths outside the workspace return undefined.
 */
export function toWorkspacePath(
  workspaceRoot: string,
  rawPath: string,
  eventCwd?: string,
): WorkspacePath | undefined {
  const canonical = canonicalizeWorkspacePath(workspaceRoot, {
    rawPath,
    eventCwd,
  });
  return canonical
    ? { relative: canonical.workspaceRelative, absolute: canonical.absolute }
    : undefined;
}

export function classifyPath(relativePath: string): PathKind {
  const segments = pathSegments(relativePath);
  if (segments[0] === ".kb") return "kb";
  if (segments.some((segment) => ignoredSegments.has(segment))) return "other";
  if (segments.some((segment) => documentationSegments.has(segment))) {
    return "other";
  }

  const basename = segments.at(-1);
  if (basename === undefined) return "other";
  const extension = path.extname(basename).toLowerCase();
  if (!codeExtensions.has(extension)) return "other";

  // A code file's own name never equals a test directory name, so the
  // basename may take part in the segment check.
  if (testBasename.test(basename) || isInTestDirectory(segments)) {
    return "test";
  }
  return "source";
}

export function isKbPath(candidate: string): boolean {
  return pathSegments(candidate).includes(".kb");
}

export function isRootKbPath(candidate: string): boolean {
  return pathSegments(candidate)[0] === ".kb";
}

/** Called only for paths with a `.kb` segment. */
function isCanonicalKbKnowledgePath(segments: readonly string[]): boolean {
  const lane = segments[segments.indexOf(".kb") + 1] as string;
  return (
    canonicalKbKnowledgeFiles.has(lane) || canonicalKbKnowledgeLanes.has(lane)
  );
}

export function isMeaningfulTrackedPath(candidate: string): boolean {
  const segments = pathSegments(candidate);
  if (segments.some((segment) => ignoredSegments.has(segment))) return false;
  if (segments.includes(".kb")) return isCanonicalKbKnowledgePath(segments);

  const basename = segments.at(-1);
  if (basename === undefined) return false;
  const extension = path.extname(basename).toLowerCase();
  if (basename === "README.md") return true;
  if (segments.some((segment) => documentationSegments.has(segment))) {
    return documentationExtensions.has(extension);
  }
  if (
    testBasename.test(basename) ||
    segments.some((segment) => testSegments.has(segment))
  ) {
    return (
      codeExtensions.has(extension) || documentationExtensions.has(extension)
    );
  }
  return codeExtensions.has(extension);
}

export function isSourceImpactRelevantPath(candidate: string): boolean {
  return classifyPath(normalizeWorkspacePath(candidate)) === "source";
}

export function isDocumentationTrackedPath(candidate: string): boolean {
  const segments = pathSegments(candidate);
  const basename = segments.at(-1);
  if (basename === undefined) return false;
  // README.md is covered by the .md extension.
  return (
    segments.some((segment) => documentationSegments.has(segment)) ||
    documentationExtensions.has(path.extname(basename).toLowerCase())
  );
}
