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
/** Fewest module rules before any word counts as common to them. */
const COMMON_TERM_MIN_RULES = 3;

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
 * view are kept (all are kept when the code in view yields no words). Fan-in
 * caps count importers whose rules share any such word. Among the rows the
 * caps allow, words found in more than half of the current firm requirements
 * of the module (the target's directory plus its direct importers, at least
 * three rules) are common and do not count; if no row passes without them,
 * every shared word counts. Hits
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
  for (const [rawPath, symbols] of Object.entries(input.files)) {
    const candidatePath = toPosix(rawPath);
    if (candidatePath === targetPath || TEST_FILE.test(candidatePath)) continue;
    const firm = currentFirmRequirements(symbols, input.summarize, ownIds);
    if (firm.length === 0) continue;
    gathered.push({ candidatePath, firm });
  }

  // A requirement sharing no term with the code in view is noise. With no
  // terms at all there is nothing to compare against, so nothing is dropped.
  const floor = viewTerms.size === 0 ? 0 : 1;
  const rawScores = new Map<string, number>();
  const rawScoreOf = (id: string): number => {
    let score = rawScores.get(id);
    if (score === undefined) {
      score = sharedTerms(termsOf(id), viewTerms);
      rawScores.set(id, score);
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
    const best = Math.max(...firm.map((item) => rawScoreOf(item.id)));
    candidates.push({ candidatePath, firm, best });
  }
  candidates.sort(
    (a, b) => b.best - a.best || a.candidatePath.localeCompare(b.candidatePath),
  );

  // The module of the code in view: the rules of files in its directory and of
  // the files that import it directly. Only they decide what is common.
  const localIds = new Set<string>();
  const addLocal = (firm: ReadonlyArray<{ id: string }>): void => {
    for (const { id } of firm) localIds.add(id);
  };
  for (const { candidatePath, firm } of gathered)
    if (path.posix.dirname(candidatePath) === targetDir) addLocal(firm);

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
    if (isDirect) addLocal(firm);

    // Fan-in counts every importer whose rules share any word with the view.
    const shared = firm.filter((item) => rawScoreOf(item.id) >= floor);
    if (shared.length === 0) continue;
    const references = viewNames.some((name) =>
      new RegExp(`(?<![\\w$])${escapeRegExp(name)}(?![\\w$])`).test(header),
    );
    const hits = isDirect ? directHits : moduleHits;
    if (isDirect) directFiles.add(candidatePath);
    else moduleDirs.add(path.posix.dirname(candidatePath));
    for (const item of shared) {
      hits.push({
        id: item.id,
        symbol: item.symbol,
        relativePath: candidatePath,
        tier: isDirect ? "direct" : "module",
        score: 0,
        references,
      });
    }
  }

  const capped: ScoredHit[] = [];
  if (directFiles.size <= MAX_DIRECT_FAN_IN) capped.push(...directHits);
  if (moduleDirs.size <= MAX_MODULE_FAN_IN) capped.push(...moduleHits);

  // A word in more than half of the module's rules (at least
  // COMMON_TERM_MIN_RULES of them) describes the module, not the code in view.
  // Such words are left out while any rule still shares another word; when
  // none does, every shared word counts.
  const isCommon = (term: string): boolean => {
    if (localIds.size < COMMON_TERM_MIN_RULES) return false;
    let count = 0;
    for (const id of localIds) if (termsOf(id).has(term)) count++;
    return count > localIds.size / 2;
  };
  const rareViewTerms = new Set<string>();
  for (const term of viewTerms) if (!isCommon(term)) rareViewTerms.add(term);
  const rareScoreOf = (id: string): number =>
    sharedTerms(termsOf(id), rareViewTerms);
  const rareHits = capped.filter((hit) => rareScoreOf(hit.id) >= floor);
  const useRare = rareHits.length > 0;
  const ordered = (useRare ? rareHits : capped).map((hit) => ({
    ...hit,
    score: useRare ? rareScoreOf(hit.id) : rawScoreOf(hit.id),
  }));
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
