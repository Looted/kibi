import fs from "node:fs";
import path from "node:path";

import { type IndexedSymbol, isCurrentFirmSummary } from "./knowledge-index.js";
import type { Summarize } from "./snippets.js";

/**
 * Static reverse-import lookup over KB-linked files.
 *
 * When an agent reads or edits an upstream file `A`, downstream modules `B`
 * that depend on `A` may hold firm requirements that `A` itself never mentions.
 * Scanning only the KB-linked source files in `files` (never the whole repo)
 * keeps this sub-10ms and language-safe, while a strict fan-in cap prevents
 * shared utility modules from spamming unrelated edits.
 */

/** Most consumer headers read; a larger KB-linked index is read most relevant first. */
const MAX_SCAN_FILES = 1500;
/** Time after which no further consumer header is read. */
const MAX_SCAN_MS = 120;
const MAX_HEADER_BYTES = 12 * 1024;
/** Skip direct-import surfacing when more KB-linked files than this import the target. */
const MAX_DIRECT_FAN_IN = 6;
/** Skip domain-module surfacing when more distinct consumer directories than this import from the target directory. */
const MAX_MODULE_FAN_IN = 4;
/**
 * A term is common when it is in more than this many candidate requirements,
 * or in more than 1/COMMON_TERM_DENOMINATOR of them in a large index.
 */
const COMMON_TERM_MIN_DF = 10;
const COMMON_TERM_DENOMINATOR = 50;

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
  /**
   * Names of the symbols being read or edited. Requirements that share more
   * meaningful words with them (and with `contextTerms`) come first, and a
   * consumer that references one of them outranks one that does not.
   */
  readonly inView?: readonly string[] | undefined;
  /** Further words describing the code in view, such as the edited file's stem. */
  readonly contextTerms?: readonly string[] | undefined;
};

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "are",
  "was",
  "were",
  "not",
  "but",
  "with",
  "that",
  "this",
  "these",
  "those",
  "from",
  "into",
  "onto",
  "its",
  "has",
  "have",
  "had",
  "can",
  "will",
  "shall",
  "must",
  "should",
  "may",
  "when",
  "then",
  "than",
  "any",
  "all",
  "each",
  "every",
  "one",
  "two",
  "who",
  "what",
  "which",
  "where",
  "while",
  "also",
  "only",
  "never",
  "always",
  "does",
  "did",
  "done",
  "been",
  "being",
  "their",
  "there",
  "they",
  "them",
  "his",
  "her",
  "our",
  "your",
  "use",
  "used",
  "uses",
  "via",
  "per",
  "out",
  "off",
  "own",
  "such",
  "same",
  "more",
  "most",
  "less",
  "else",
  "after",
  "before",
  "about",
  "over",
  "under",
  "both",
  "either",
  "whose",
]);

function stemPlural(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 5 && word.endsWith("sses")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !/(?:ss|us|is)$/.test(word))
    return word.slice(0, -1);
  return word;
}

/**
 * The distinct meaningful words of `text`: camelCase and snake_case split,
 * lower-cased, plural endings removed, stopwords and words shorter than three
 * letters dropped.
 */
export function meaningfulTerms(text: string): Set<string> {
  const terms = new Set<string>();
  const spaced = text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2");
  for (const raw of spaced.split(/[^A-Za-z0-9]+/)) {
    const lower = raw.toLowerCase();
    if (lower.length < 3 || STOPWORDS.has(lower)) continue;
    const word = stemPlural(lower);
    if (word.length < 3 || STOPWORDS.has(word)) continue;
    terms.add(word);
  }
  return terms;
}

function sharedTerms(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let count = 0;
  for (const term of a) if (b.has(term)) count++;
  return count;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Identifier-like names of `inView` long enough to be told apart in a header. */
function referencedNames(inView: readonly string[]): string[] {
  const names = new Set<string>();
  for (const name of inView)
    for (const part of name.split(/[^\w$]+/))
      if (part.length >= 3) names.add(part);
  return [...names];
}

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
  for (const match of header.matchAll(IMPORT_SPEC_RE)) {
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
      if (!isCurrentFirmSummary(summarize(id))) continue;
      seen.add(id);
      out.push({ id, symbol: symbol.title });
    }
  }
  return out;
}

type ScoredHit = DownstreamCandidate & {
  readonly score: number;
  readonly references: boolean;
};

/**
 * Finds current firm requirements implemented by downstream KB-linked source
 * files that import `relativePath` (or its domain module directory, subject to
 * fan-in caps).
 *
 * Only requirements sharing at least one meaningful word with the code in
 * view are kept (all are kept when the code in view yields no words). Words
 * found in more than ten (or, in a large index, more than a fiftieth) of the
 * candidate requirements are common to the module and do not count; if every word of the
 * view is common, all shared words count. Hits
 * are ranked by how many meaningful words the requirement's title and
 * statement share with the code in view (`inView`, `contextTerms`), then
 * direct before module, then consumers that reference a symbol in view, then
 * by id.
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

  const inView = input.inView ?? [];
  const viewTerms = meaningfulTerms(
    [...inView, ...(input.contextTerms ?? [])].join(" "),
  );
  const viewNames = referencedNames(inView);
  const termsCache = new Map<string, ReadonlySet<string>>();
  const termsOf = (id: string): ReadonlySet<string> => {
    let terms = termsCache.get(id);
    if (terms === undefined) {
      const summary = input.summarize(id);
      terms = meaningfulTerms(
        `${summary.title ?? ""} ${summary.statement ?? ""}`,
      );
      termsCache.set(id, terms);
    }
    return terms;
  };

  // Cheap, in-memory pass: files with a current firm requirement.
  const gathered: Array<{
    candidatePath: string;
    firm: Array<{ id: string; symbol: string }>;
  }> = [];
  const documentFrequency = new Map<string, number>();
  const candidateIds = new Set<string>();
  for (const [rawPath, symbols] of Object.entries(input.files)) {
    const candidatePath = toPosix(rawPath);
    if (candidatePath === targetPath || TEST_FILE.test(candidatePath)) continue;
    const firm = currentFirmRequirements(symbols, input.summarize, ownIds);
    if (firm.length === 0) continue;
    gathered.push({ candidatePath, firm });
    for (const { id } of firm) {
      if (candidateIds.has(id)) continue;
      candidateIds.add(id);
      for (const term of termsOf(id))
        documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
    }
  }

  // A word found in more than COMMON_TERM_MIN_DF of the candidate
  // requirements, or in more than 1/COMMON_TERM_DENOMINATOR of them in a large
  // index, describes the whole module, not the code in view, so it neither
  // passes the floor nor adds to the score. When every word of the view is
  // that common, the floor would drop everything, so all shared words count as
  // before.
  const commonAbove = Math.max(
    COMMON_TERM_MIN_DF,
    candidateIds.size / COMMON_TERM_DENOMINATOR,
  );
  const isCommon = (term: string): boolean =>
    (documentFrequency.get(term) ?? 0) > commonAbove;
  const rareViewTerms = new Set<string>();
  for (const term of viewTerms) if (!isCommon(term)) rareViewTerms.add(term);
  const countedTerms = rareViewTerms.size === 0 ? viewTerms : rareViewTerms;

  // A requirement sharing no counted term with the code in view is noise.
  // With no terms at all there is nothing to compare against, so nothing is
  // dropped.
  const floor = viewTerms.size === 0 ? 0 : 1;
  const scores = new Map<string, number>();
  const scoreOf = (id: string): number => {
    let score = scores.get(id);
    if (score === undefined) {
      score = sharedTerms(termsOf(id), countedTerms);
      scores.set(id, score);
    }
    return score;
  };

  // Files most relevant first, so the read budget below reaches them in a
  // large index.
  const candidates: Array<{
    candidatePath: string;
    firm: Array<{ id: string; symbol: string }>;
    best: number;
  }> = [];
  for (const { candidatePath, firm } of gathered) {
    const best = Math.max(...firm.map((item) => scoreOf(item.id)));
    if (best < floor) continue;
    candidates.push({ candidatePath, firm, best });
  }
  candidates.sort(
    (a, b) => b.best - a.best || a.candidatePath.localeCompare(b.candidatePath),
  );

  const directFiles = new Set<string>();
  const moduleDirs = new Set<string>();
  const directHits: ScoredHit[] = [];
  const moduleHits: ScoredHit[] = [];

  const deadline = Date.now() + MAX_SCAN_MS;
  let scanned = 0;
  for (const { candidatePath, firm } of candidates) {
    if (scanned >= MAX_SCAN_FILES || Date.now() > deadline) break;
    scanned++;
    const header = readHeader(path.join(input.workspaceRoot, candidatePath));
    if (!header) continue;
    const imports = resolvedRelativeImports(candidatePath, header);
    if (imports.length === 0) continue;

    const isDirect = imports.some(
      (stem) => stem === targetStem || stem === targetDir,
    );
    const importsTargetModule =
      !isDirect &&
      allowModuleTier &&
      path.posix.dirname(candidatePath) !== targetDir &&
      imports.some((stem) => path.posix.dirname(stem) === targetDir);
    if (!isDirect && !importsTargetModule) continue;

    const references = viewNames.some((name) =>
      new RegExp(`(?<![\\w$])${escapeRegExp(name)}(?![\\w$])`).test(header),
    );
    const hits = isDirect ? directHits : moduleHits;
    if (isDirect) directFiles.add(candidatePath);
    else moduleDirs.add(path.posix.dirname(candidatePath));
    for (const item of firm) {
      if (scoreOf(item.id) < floor) continue;
      hits.push({
        id: item.id,
        symbol: item.symbol,
        relativePath: candidatePath,
        tier: isDirect ? "direct" : "module",
        score: scoreOf(item.id),
        references,
      });
    }
  }

  const ordered: ScoredHit[] = [];
  if (directFiles.size <= MAX_DIRECT_FAN_IN) ordered.push(...directHits);
  if (moduleDirs.size <= MAX_MODULE_FAN_IN) ordered.push(...moduleHits);
  ordered.sort(
    (a, b) =>
      b.score - a.score ||
      (a.tier === b.tier ? 0 : a.tier === "direct" ? -1 : 1) ||
      Number(b.references) - Number(a.references) ||
      a.id.localeCompare(b.id) ||
      a.relativePath.localeCompare(b.relativePath),
  );

  const seenIds = new Set<string>();
  const results: DownstreamCandidate[] = [];
  for (const hit of ordered) {
    if (seenIds.has(hit.id)) continue;
    seenIds.add(hit.id);
    results.push({
      id: hit.id,
      symbol: hit.symbol,
      relativePath: hit.relativePath,
      tier: hit.tier,
    });
    if (results.length >= maxResults) break;
  }
  return results;
}
