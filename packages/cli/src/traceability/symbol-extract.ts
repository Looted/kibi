import { createHash } from "node:crypto";
import type { SourceAnalysisResult as SdkSourceAnalysisResult } from "@getkibi/plugin-sdk";
import { readManifestWithCoordinateOverlay } from "../extractors/manifest.js";
import {
  declarationTitleAliases,
  matchDeclarationTitle,
} from "../extractors/symbol-title-match.js";
import {
  createTsMorphSourceAnalysisProvider,
  isPrivateClassMember,
} from "../extractors/symbols-ts.js";
import {
  type SymbolKind,
  type SymbolRole,
  inferSymbolRole,
} from "../public/symbol-granularity.js";
import { afterAnalysisObligation } from "./analysis-gate.js";
import type { HunkRange, StagedFile } from "./git-staged.js";
import {
  type LineHolder,
  type LineRange,
  lineOwnership,
} from "./line-ownership.js";

type SourceAnalysisResult = SdkSourceAnalysisResult & {
  providerId?: string | null;
  status?: "ok" | "partial" | "unsupported" | "failed";
};

type TraceabilityRelationship = { type: string; to: string };
const TRACEABILITY_RELATIONSHIP_TYPES = new Set([
  "implements",
  "covered_by",
  "executable_for",
]);
const REQUIREMENT_ID_PATTERN = /^[A-Za-z][A-Za-z0-9\-_]*$/;
const LOCAL_MANIFEST_NAMES = ["symbols.yaml", "symbols.yml"];
const MANIFEST_SENTINEL_PREFIX = "__manifest__:";

export interface ExtractedSymbol {
  id: string;
  name: string;
  kind: SymbolKind;
  role: SymbolRole;
  location: {
    file: string;
    startLine: number;
    endLine: number;
  };
  hunkRanges: HunkRange[]; // intersecting hunks from staged file
  reqLinks: string[]; // requirement IDs the symbol manifest links with implements
  relationships?: TraceabilityRelationship[];
  /** A variable whose value is a function: it needs a link like one. */
  callable?: true;
  /** `false` for a declaration its file does not export. */
  exported?: false;
  /**
   * A change inside it is also a change inside a declaration around it that
   * implements a requirement: it is linked to a requirement itself, or its
   * file does not export it, so it is listed only because a record names it.
   */
  partOfEnclosing?: true;
  /** The lines of each clause, when the declaration is made of several. */
  clauses?: readonly LineRange[];
  /** The parts of a declaration written in two places of the file. */
  spans?: readonly (LineRange & { file: string })[];
  /**
   * Of a declaration with clauses, the lines of its span that others own,
   * such as their clauses standing between its own: not part of its code.
   */
  otherLines?: () => ReadonlySet<number>;
}

export interface ManifestLookupEntry {
  id: string;
  relationships?: TraceabilityRelationship[];
}

export type ManifestLookup = Map<string, ManifestLookupEntry>;

export function createManifestLookupSentinelKey(manifestPath: string): string {
  return `${MANIFEST_SENTINEL_PREFIX}${manifestPath}`;
}

function getCandidateManifestPaths(filePath: string): string[] {
  const dir = filePath.substring(0, filePath.lastIndexOf("/"));
  if (!dir) {
    return [];
  }

  return LOCAL_MANIFEST_NAMES.map((manifestName) => `${dir}/${manifestName}`);
}

function createHashFallbackId(filePath: string, name: string): string {
  const h = createHash("sha256");
  h.update(`${filePath}:${name}`);
  return h.digest("hex").slice(0, 16);
}

function filterTraceabilityRelationships(
  relationships: TraceabilityRelationship[] | undefined,
): TraceabilityRelationship[] {
  if (!relationships?.length) {
    return [];
  }

  return relationships.filter((relationship) =>
    TRACEABILITY_RELATIONSHIP_TYPES.has(relationship.type),
  );
}

function getRequirementLinks(
  relationships: TraceabilityRelationship[] | undefined,
): string[] {
  return filterTraceabilityRelationships(relationships)
    .filter(
      (relationship) =>
        relationship.type === "implements" &&
        REQUIREMENT_ID_PATTERN.test(relationship.to),
    )
    .map((relationship) => relationship.to);
}

function resolveSymbolTraceability(
  filePath: string,
  name: string,
  manifestLookup?: ManifestLookup,
): { id: string; relationships?: TraceabilityRelationship[] } {
  if (manifestLookup) {
    const lookupKey = `${filePath}:${name}`;
    const entry = manifestLookup.get(lookupKey);
    if (entry) {
      return {
        id: entry.id,
        relationships: filterTraceabilityRelationships(entry.relationships),
      };
    }
  }

  const candidateManifestPaths = getCandidateManifestPaths(filePath);
  if (
    manifestLookup &&
    (manifestLookup.has(createManifestLookupSentinelKey(".kb/symbols.yaml")) ||
      candidateManifestPaths.some((manifestPath) =>
        manifestLookup.has(createManifestLookupSentinelKey(manifestPath)),
      ))
  ) {
    return { id: createHashFallbackId(filePath, name) };
  }

  for (const manifestPath of candidateManifestPaths) {
    try {
      const records = readManifestWithCoordinateOverlay(manifestPath);
      for (const record of records) {
        if (record.title === name && typeof record.id === "string") {
          return {
            id: record.id,
            relationships: extractRelationshipsFromManifestRecord(record),
          };
        }
      }
    } catch {
      // ignore - no local manifest or parse error
    }
  }

  return { id: createHashFallbackId(filePath, name) };
}

function extractRelationshipsFromManifestRecord(record: {
  links?: Array<string | { type?: unknown; target?: unknown }>;
  relationships?: Array<{ type?: unknown; target?: unknown }>;
}): TraceabilityRelationship[] {
  const links = Array.isArray(record.links) ? record.links : [];
  const relationships = Array.isArray(record.relationships)
    ? record.relationships
    : // rationale: a placeholder entry is not a relationship record, so
      // manifestRelationship drops it just as it finds nothing in [].
      // Stryker disable next-line ArrayDeclaration
      [];
  return [
    ...links.map((link) =>
      typeof link === "string" ? { type: "implements", target: link } : link,
    ),
    ...relationships,
  ].flatMap(manifestRelationship);
}

/** A traceability relationship from one manifest link or relationship row. */
function manifestRelationship(
  entry: { type?: unknown; target?: unknown } | null,
): TraceabilityRelationship[] {
  const { type, target } = entry ?? {};
  return TRACEABILITY_RELATIONSHIP_TYPES.has(type as string) &&
    typeof target === "string"
    ? [{ type: type as string, to: target }]
    : [];
}

function buildSymbolResult(
  stagedFile: StagedFile,
  name: string,
  kind: ExtractedSymbol["kind"],
  span: { startLine: number; endLine: number },
  manifestLookup: ManifestLookup | undefined,
  owns: (from: number, to: number) => boolean,
  callable: boolean,
  lines: LineHolder,
  ownedLines: () => readonly number[],
): ExtractedSymbol {
  const { id, relationships } = resolveSymbolTraceability(
    stagedFile.path,
    name,
    manifestLookup,
  );
  // Source comments are never read: the symbol manifest is the only record
  // of which requirements a symbol implements.
  const reqLinks = getRequirementLinks(relationships);

  return {
    id,
    name,
    kind,
    role: inferSymbolRole(kind),
    location: {
      file: stagedFile.path,
      startLine: span.startLine,
      endLine: span.endLine,
    },
    hunkRanges: stagedFile.hunkRanges.filter((hunk) =>
      owns(hunk.start, hunk.end),
    ),
    reqLinks,
    ...(relationships !== undefined ? { relationships } : {}),
    ...(callable ? { callable: true as const } : {}),
    // A declaration written in two places has a span for each.
    ...(lines.spans.length > 1
      ? {
          spans: lines.spans.map((part) => ({
            file: stagedFile.path,
            ...part,
          })),
        }
      : {}),
    ...(lines.clauses === undefined
      ? {}
      : {
          clauses: lines.clauses,
          otherLines: () => linesNotIn(span, ownedLines()),
        }),
  };
}

function linesNotIn(
  span: LineRange,
  owned: readonly number[],
): ReadonlySet<number> {
  const own = new Set(owned);
  const others = new Set<number>();
  for (let line = span.startLine; line <= span.endLine; line += 1)
    if (!own.has(line)) others.add(line);
  return others;
}

// Simple in-memory caches keyed by blob sha with 30s TTL: one for injected
// analyzers and one for the builtin fallback.
type AnalysisCache = Map<
  string,
  { result: SourceAnalysisResult | null; ts: number }
>;
const injectedAnalysisCache: AnalysisCache = new Map();
const builtinAnalysisCache: AnalysisCache = new Map();

const CACHE_TTL_MS = 30 * 1000;

function computeContentSha(content: string): string {
  const h = createHash("sha256");
  h.update(content);
  return h.digest("hex");
}

export type ExtractSymbolsOptions = Readonly<{
  /**
   * Host-owned analysis. Prefer SourceAnalysisService / capability registry.
   * When omitted, falls back to the builtin ts-morph provider for parity.
   */
  analyzeText?: (
    filePath: string,
    content: string,
  ) => SourceAnalysisResult | null | Promise<SourceAnalysisResult | null>;
  /**
   * Include internal (`exported: false`) declarations even when they have no
   * `.kb/symbols.yaml` entry (used for rename pairing). Default: `false`, so
   * unlinked internal helpers never steal line ownership or trigger coverage
   * obligations.
   */
  includeInternal?: boolean;
}>;

function analyzeWithBuiltinFallback(
  filePath: string,
  content: string,
): SourceAnalysisResult | null {
  const provider = createTsMorphSourceAnalysisProvider();
  if (!provider.supportsFile(filePath)) return null;
  return provider.analyzeText(filePath, content);
}

export function extractSymbolsFromStagedFile(
  stagedFile: StagedFile,
  manifestLookup?: ManifestLookup,
  options?: ExtractSymbolsOptions,
): ExtractedSymbol[] {
  const content = stagedFile.content ?? "";
  const sha = computeContentSha(`${content}|${stagedFile.path}`);
  const analysisCache = options?.analyzeText
    ? injectedAnalysisCache
    : builtinAnalysisCache;

  // TTL cache lookup
  const now = Date.now();
  let cached = analysisCache.get(sha);
  if (!cached || now - cached.ts > CACHE_TTL_MS) {
    try {
      const analyze = options?.analyzeText ?? analyzeWithBuiltinFallback;
      const raw = analyze(stagedFile.path, content);
      if (raw instanceof Promise) {
        throw new Error(
          "extractSymbolsFromStagedFile received async analyzeText; use extractSymbolsFromStagedFileAsync",
        );
      }
      cached = { result: raw, ts: now };
      analysisCache.set(sha, cached);
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes("extractSymbolsFromStagedFileAsync")
      ) {
        throw error;
      }
      // on parse error, cache null to avoid retry storms briefly
      cached = { result: null, ts: now };
      analysisCache.set(sha, cached);
    }
  }

  return symbolsFromAnalysis(
    stagedFile,
    cached.result,
    manifestLookup,
    options?.includeInternal,
  );
}

/**
 * Async extraction from supplied snapshot bytes. Maintenance callers inject the
 * shared, host-approved v2 analysis; legacy direct callers retain v1 behavior.
 */
export async function extractSymbolsFromStagedFileAsync(
  stagedFile: StagedFile,
  manifestLookup: ManifestLookup | undefined,
  options: ExtractSymbolsOptions &
    Readonly<{
      registry?: import("../plugins/registry.js").CapabilityRegistry;
    }>,
): Promise<ExtractedSymbol[]> {
  const content = stagedFile.content ?? "";
  // Do not cache by a generic "custom" provider key: provider/query versions
  // and snapshot contexts differ. The host owns any structural-analysis cache.
  let analysis: SourceAnalysisResult | null;
  if (options.analyzeText) {
    analysis = await options.analyzeText(stagedFile.path, content);
  } else if (options.registry) {
    const { createSourceAnalysisService } = await import(
      "../plugins/source-analysis-service.js"
    );
    analysis = await createSourceAnalysisService({
      registry: options.registry,
    }).analyzeText(stagedFile.path, content);
  } else {
    analysis = analyzeWithBuiltinFallback(stagedFile.path, content);
  }
  // A local gap (a macro, an include, a dynamic definition) does not hide the
  // declarations the parser placed, so those are validated; a changed line
  // that no placed declaration contains is reviewed at file level instead.
  if (analysis && partialAnalysisSymbolsUsable(analysis))
    return symbolsFromAnalysis(
      stagedFile,
      analysis,
      manifestLookup,
      options.includeInternal,
    );
  if (analysis?.status === "failed" || analysis?.status === "partial") {
    throw new Error(
      `Source analysis ${analysis.status} for ${stagedFile.path}; complete symbol validation is unavailable`,
    );
  }
  return symbolsFromAnalysis(
    stagedFile,
    analysis,
    manifestLookup,
    options.includeInternal,
  );
}

type HunkLineRange = LineRange;

/**
 * Whether a partial result still places its declarations: every gap is local
 * (no parser, timeout or integrity finding) and no output cap hid symbols.
 */
export function partialAnalysisSymbolsUsable(analysis: {
  status?: string;
  diagnostics?: readonly { code: string }[];
  uncoveredRanges?: readonly (HunkLineRange & { reason: string })[];
}): boolean {
  if (analysis.status !== "partial") return false;
  // rationale: a placeholder entry has no code, which matches neither the
  // output-cap nor the whole-file markers, just like no diagnostics.
  // Stryker disable next-line ArrayDeclaration
  const codes = (analysis.diagnostics ?? []).map((item) => item.code);
  if (codes.some((code) => /LIMIT/i.test(code))) return false;
  return (
    afterAnalysisObligation(
      {
        status: analysis.status,
        diagnosticCodes: codes,
        uncoveredRanges: analysis.uncoveredRanges ?? [],
      },
      // rationale: only "blocked" matters here, and it is decided before any
      // hunk is compared.
      // Stryker disable next-line ArrayDeclaration
      [],
    ).kind !== "blocked"
  );
}

const TYPE_SIDE_KINDS: ReadonlySet<string> = new Set(["type", "interface"]);

/** Whether `kinds` are one type-side declaration and one value-side one. */
export function isValueAndTypePair(kinds: readonly string[]): boolean {
  return (
    kinds.length === 2 &&
    kinds.filter((kind) => TYPE_SIDE_KINDS.has(kind)).length === 1
  );
}

function isSymbolInManifest(
  symbol: SdkSourceAnalysisResult["symbols"][number] & {
    qualifiedName?: string;
  },
  symbols: SdkSourceAnalysisResult["symbols"],
  filePath: string,
  manifestLookup?: ManifestLookup,
): boolean {
  if (!manifestLookup) return false;
  const locator = sourceSymbolLocator(
    symbol,
    symbols,
    filePath,
    manifestLookup,
  );
  return manifestLookup.has(`${filePath}:${locator}`);
}

function symbolsFromAnalysis(
  stagedFile: StagedFile,
  analysis: SourceAnalysisResult | null,
  manifestLookup?: ManifestLookup,
  includeInternal = false,
): ExtractedSymbol[] {
  if (!analysis) return [];
  const activeSymbols = includeInternal
    ? analysis.symbols
    : analysis.symbols.filter(
        (symbol) =>
          (symbol as { exported?: boolean }).exported !== false ||
          isSymbolInManifest(
            symbol,
            analysis.symbols,
            stagedFile.path,
            manifestLookup,
          ),
      );
  if (analysis.status !== undefined) {
    const kindsByLocator = new Map<string, string[]>();
    for (const symbol of activeSymbols) {
      // A declaration the file does not export and no record names has no
      // authored identity to assign, however many share its name.
      if (
        includeInternal &&
        (symbol as { exported?: boolean }).exported === false &&
        !isSymbolInManifest(
          symbol,
          analysis.symbols,
          stagedFile.path,
          manifestLookup,
        )
      )
        continue;
      const locator =
        (symbol as { qualifiedName?: string }).qualifiedName ?? symbol.name;
      const kinds = kindsByLocator.get(locator) ?? [];
      // A value and a type of one name (a `const` and the `type` inferred from
      // it, a class merged with an interface) are one declaration to
      // TypeScript, so they share the identity of the record titled with
      // their name. Any other two declarations of a name cannot both have it.
      if (kinds.length > 0 && !isValueAndTypePair([...kinds, symbol.kind]))
        throw new Error(
          `Ambiguous declaration locator '${locator}' in ${stagedFile.path}; authored identity cannot be assigned`,
        );
      kindsByLocator.set(locator, [...kinds, symbol.kind]);
    }
  }

  const results: ExtractedSymbol[] = [];

  const ownership = lineOwnership(activeSymbols.map(declarationLines));
  for (const [index, symbol] of activeSymbols.entries()) {
    results.push({
      ...((symbol as { exported?: boolean }).exported === false
        ? { exported: false as const }
        : {}),
      ...buildSymbolResult(
        stagedFile,
        sourceSymbolLocator(
          symbol,
          activeSymbols,
          stagedFile.path,
          manifestLookup,
        ),
        symbol.kind as ExtractedSymbol["kind"],
        { startLine: symbol.startLine, endLine: symbol.endLine },
        manifestLookup,
        (from, to) => ownership.owns(index, from, to),
        (symbol as { callable?: boolean }).callable === true,
        declarationLines(symbol),
        () => ownership.linesOf(index),
      ),
    });
  }

  addNestedHunks(results, activeSymbols.map(declarationLines));

  // Filter to only include symbols that intersect with at least one hunk
  // (unless it's a new file or rename, in which case we include all)
  const shouldFilterByHunks =
    stagedFile.status === "M" && stagedFile.hunkRanges.length > 0;

  if (shouldFilterByHunks) {
    return results.filter((r) => r.hunkRanges.length > 0);
  }

  return results;
}

export { isPrivateClassMember };

/**
 * A line belongs to the innermost declaration around it, but a change inside a
 * linked or unexported declaration nested in one that implements a requirement
 * is a change inside that one too: the outer one keeps those hunks as well, and
 * the nested one is marked as part of it.
 */
function addNestedHunks(
  results: ExtractedSymbol[],
  holders: readonly LineHolder[],
): void {
  const owned = results.map((result) => result.hunkRanges);
  for (const [index, result] of results.entries()) {
    if (result.reqLinks.length === 0) continue;
    const holder = holders[index] as LineHolder;
    const hunks = new Set(result.hunkRanges);
    for (const [at, nested] of results.entries()) {
      if (at === index) continue;
      if (nested.reqLinks.length === 0 && nested.exported !== false) continue;
      const { startLine, endLine } = nested.location;
      const inside = (holder.clauses ?? holder.spans).some(
        (held) => held.startLine <= startLine && endLine <= held.endLine,
      );
      if (!inside) continue;
      nested.partOfEnclosing = true;
      for (const hunk of owned[at] as HunkRange[]) hunks.add(hunk);
    }
    result.hunkRanges = [...hunks];
  }
}

/** The lines an analyzed declaration covers, for `lineOwnership`. */
export function declarationLines(symbol: LineRange): LineHolder {
  const { startLine, endLine } = symbol;
  const { clauses, apart } = symbol as {
    clauses?: readonly LineRange[];
    apart?: true;
  };
  if (apart === true && clauses !== undefined) return { spans: clauses };
  return {
    spans: [{ startLine, endLine }],
    ...(clauses === undefined ? {} : { clauses }),
  };
}

function sourceSymbolLocator(
  symbol: SdkSourceAnalysisResult["symbols"][number] & {
    qualifiedName?: string;
  },
  symbols: SdkSourceAnalysisResult["symbols"],
  filePath: string,
  lookup?: ManifestLookup,
): string {
  const qualified = symbol.qualifiedName;
  if (!qualified) return symbol.name;
  if (lookup?.has(`${filePath}:${qualified}`)) return qualified;
  // Another title sync places on this declaration alone: a Terraform
  // address, a bare name no other declaration shares, a class named like
  // its constructors.
  for (const title of [...declarationTitleAliases(symbol), symbol.name]) {
    if (!lookup?.has(`${filePath}:${title}`)) continue;
    const match = matchDeclarationTitle(title, symbols, filePath);
    if ("symbol" in match && match.symbol === symbol) return title;
  }
  return qualified;
}
