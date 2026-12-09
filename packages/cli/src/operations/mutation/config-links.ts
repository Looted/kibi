import { readFileSync, statSync } from "node:fs";
import * as path from "node:path";
import fg from "fast-glob";
import {
  type ManifestSymbolRecord,
  extractManifestSymbolRecordsString,
} from "../../extractors/manifest.js";
import { analyzeSourceText } from "../../extractors/symbols-coordinator.js";
import { isQualifiedSourcePath } from "../../plugins/source-classification.js";
import { declarationLocator } from "../../traceability/staged-declaration-change.js";
import { resolveSymbolsManifestPaths } from "../../utils/manifest-paths.js";
import { authoredSourcesSync } from "../../vcs/source-inventory.js";

/**
 * A requirement linked only to settings says what a rule is, not where it is
 * applied. When a write leaves it so, the functions that read those settings
 * are listed, so the one that applies the rule can be linked too.
 */

/** Functions listed, files scanned and the time the scan may take. */
const MAX_READERS = 5;
const MAX_FILES = 4000;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_SCAN_MS = 2000;
/** Shortest object key taken for the name of a setting. */
const MIN_SETTING_KEY = 6;
/** Shortest symbol name taken for the name of a setting. */
const MIN_SETTING_NAME = 4;

const CONFIGURATION_WORDS = new Set([
  "config",
  "configs",
  "configuration",
  "configurations",
  "settings",
  "setting",
]);
const TEST_WORDS = new Set([
  "test",
  "tests",
  "spec",
  "specs",
  "e2e",
  "fixture",
  "fixtures",
  "mock",
  "mocks",
]);

/** The words of a path segment: split at punctuation and camel case. */
function words(segment: string): string[] {
  return segment
    .split(/[^A-Za-z0-9]+|(?<=[a-z0-9])(?=[A-Z])/)
    .filter((word) => word !== "")
    .map((word) => word.toLowerCase());
}

function segmentsOf(file: string): string[] {
  return file.replaceAll("\\", "/").split("/");
}

/**
 * Whether a file holds configuration: a path segment or the file name has
 * config, configuration or settings as a word (`config/`, `app.config.ts`,
 * `appSettings.ts`), or the file is an `.env`-style one (`.env`,
 * `.env.production`, `prod.env`).
 */
export function isConfigurationFile(file: string): boolean {
  const segments = segmentsOf(file);
  const name = segments.at(-1) as string;
  if (/^\.env(\.|$)/i.test(name) || /\.env$/i.test(name)) return true;
  return segments.some((segment) =>
    words(segment).some((word) => CONFIGURATION_WORDS.has(word)),
  );
}

/** Whether a file is a test or test support file. */
function isTestFile(file: string): boolean {
  return segmentsOf(file).some((segment) =>
    words(segment).some((word) => TEST_WORDS.has(word)),
  );
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** The requirement's implementing symbol records of the workspace manifest. */
function linkedRecords(
  workspaceRoot: string,
  requirementId: string,
): ManifestSymbolRecord[] {
  const manifest = resolveSymbolsManifestPaths(workspaceRoot).symbolsPath;
  let records: ManifestSymbolRecord[];
  try {
    records = extractManifestSymbolRecordsString(
      readFileSync(manifest, "utf8"),
      manifest,
    );
  } catch {
    return [];
  }
  return records.filter((record) =>
    [...(record.relationships ?? []), ...(record.links ?? [])].some(
      (link) =>
        typeof link === "object" &&
        link.type === "implements" &&
        link.target === requirementId,
    ),
  );
}

function readSource(workspaceRoot: string, file: string): string | undefined {
  const absolute = path.join(workspaceRoot, file);
  try {
    if (statSync(absolute).size > MAX_FILE_BYTES) return undefined;
    return readFileSync(absolute, "utf8");
  } catch {
    return undefined;
  }
}

/**
 * The setting names a configuration symbol defines: its own name and, for an
 * object literal, the keys of its properties at any depth.
 */
function settingNames(
  workspaceRoot: string,
  record: ManifestSymbolRecord,
): string[] {
  const title = String(record.title ?? "");
  const names = new Set<string>();
  if (title.length >= MIN_SETTING_NAME && /^[A-Za-z_$][\w$]*$/.test(title))
    names.add(title);
  const file = String(record.sourceFile ?? "");
  const content = readSource(workspaceRoot, file);
  if (content === undefined) return [...names];
  const declaration = analyzeSourceText(file, content).symbols.find(
    (symbol) => declarationLocator(symbol) === title || symbol.name === title,
  );
  if (declaration === undefined) return [...names];
  const text = content
    .split(/\r?\n/)
    .slice(declaration.startLine - 1, declaration.endLine)
    .join("\n");
  for (const match of text.matchAll(/(?:^|[\s,{])([A-Za-z_$][\w$]*)\s*:/g)) {
    const key = match[1] as string;
    if (key.length >= MIN_SETTING_KEY) names.add(key);
  }
  return [...names];
}

/** Workspace-relative source files that may read settings. */
function candidateFiles(
  workspaceRoot: string,
  exclude: ReadonlySet<string>,
): string[] {
  const inventory = authoredSourcesSync(workspaceRoot);
  const all =
    inventory.kind === "git"
      ? [...inventory.tracked]
      : fg.sync(["**/*"], {
          cwd: workspaceRoot,
          dot: false,
          ignore: ["**/node_modules/**", "**/.git/**", "**/.kb/**"],
        });
  return all
    .filter(
      (file) =>
        !exclude.has(file) &&
        !file.startsWith(".kb/") &&
        isQualifiedSourcePath(file) &&
        !isConfigurationFile(file) &&
        !isTestFile(file),
    )
    .sort()
    .slice(0, MAX_FILES);
}

type Reader = { name: string | undefined; file: string; settings: Set<string> };

/**
 * The declarations of the repository's source files that mention one of the
 * setting names, best first: those mentioning the most settings.
 */
function readersOf(
  workspaceRoot: string,
  names: readonly string[],
  exclude: ReadonlySet<string>,
): Reader[] {
  if (names.length === 0) return [];
  const pattern = new RegExp(
    `(?<![\\w$])(${names.map(escapeRegExp).join("|")})(?![\\w$])`,
    "g",
  );
  const deadline = Date.now() + MAX_SCAN_MS;
  const found = new Map<string, Reader>();
  for (const file of candidateFiles(workspaceRoot, exclude)) {
    if (Date.now() > deadline) break;
    const content = readSource(workspaceRoot, file);
    if (content === undefined || !pattern.test(content)) continue;
    pattern.lastIndex = 0;
    const symbols = analyzeSourceText(file, content).symbols;
    const lines = content.split(/\r?\n/);
    for (const [position, line] of lines.entries()) {
      const hits = [...line.matchAll(pattern)].map((hit) => hit[1] as string);
      if (hits.length === 0) continue;
      const lineNumber = position + 1;
      const enclosing = symbols
        .filter(
          (symbol) =>
            symbol.startLine <= lineNumber && lineNumber <= symbol.endLine,
        )
        .sort(
          (left, right) =>
            left.endLine - left.startLine - (right.endLine - right.startLine),
        )[0];
      const name = enclosing ? declarationLocator(enclosing) : undefined;
      const key = `${file}\0${name ?? ""}`;
      const reader = found.get(key) ?? { name, file, settings: new Set() };
      for (const hit of hits) reader.settings.add(hit);
      found.set(key, reader);
    }
  }
  return [...found.values()].sort(
    (left, right) =>
      right.settings.size - left.settings.size ||
      left.file.localeCompare(right.file) ||
      String(left.name).localeCompare(String(right.name)),
  );
}

/**
 * A note when a requirement is linked only to symbols of configuration
 * files: the functions that read those settings, and a request to link the
 * one that applies the rule. Undefined when the requirement has no
 * implementing symbol, or one outside configuration.
 */
export function configurationOnlyNote(
  workspaceRoot: string,
  requirementId: string,
): string | undefined {
  const linked = linkedRecords(workspaceRoot, requirementId);
  if (linked.length === 0) return undefined;
  const files = linked.map((record) => String(record.sourceFile ?? ""));
  if (!files.every((file) => file !== "" && isConfigurationFile(file)))
    return undefined;
  const names = [
    ...new Set(linked.flatMap((record) => settingNames(workspaceRoot, record))),
  ];
  const readers = readersOf(workspaceRoot, names, new Set(files)).slice(
    0,
    MAX_READERS,
  );
  const where = [...new Set(files)].join(", ");
  const found =
    readers.length === 0
      ? "No function reading these settings was found in the source."
      : `Functions that read these settings: ${readers
          .map((reader) =>
            reader.name === undefined
              ? reader.file
              : `${reader.name} (${reader.file})`,
          )
          .join(", ")}.`;
  return `${requirementId} is linked only to configuration (${where}), which holds the setting but not the code that applies it. ${found} Link the function that applies the rule too, with implementedBy on ${requirementId}, so a change to that code is checked against it.`;
}
