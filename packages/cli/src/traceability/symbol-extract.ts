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
  /** A Prolog predicate or CHR constraint: see `isClauseGroup`. */
  clauses?: true;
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
  nestedSpans: readonly HunkLineRange[],
  callable: boolean,
  clauses: boolean,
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
    hunkRanges: ownedHunks(span, nestedSpans, stagedFile.hunkRanges),
    reqLinks,
    ...(relationships !== undefined ? { relationships } : {}),
    ...(callable ? { callable: true as const } : {}),
    ...(clauses ? { clauses: true as const } : {}),
  };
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

  return symbolsFromAnalysis(stagedFile, cached.result, manifestLookup);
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
    return symbolsFromAnalysis(stagedFile, analysis, manifestLookup);
  if (analysis?.status === "failed" || analysis?.status === "partial") {
    throw new Error(
      `Source analysis ${analysis.status} for ${stagedFile.path}; complete symbol validation is unavailable`,
    );
  }
  return symbolsFromAnalysis(stagedFile, analysis, manifestLookup);
}

type HunkLineRange = { startLine: number; endLine: number };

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

function symbolsFromAnalysis(
  stagedFile: StagedFile,
  analysis: SourceAnalysisResult | null,
  manifestLookup?: ManifestLookup,
): ExtractedSymbol[] {
  if (!analysis) return [];
  if (analysis.status !== undefined) {
    const kindsByLocator = new Map<string, string[]>();
    for (const symbol of analysis.symbols) {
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

  for (const symbol of analysis.symbols) {
    results.push(
      buildSymbolResult(
        stagedFile,
        sourceSymbolLocator(
          symbol,
          analysis.symbols,
          stagedFile.path,
          manifestLookup,
        ),
        symbol.kind as ExtractedSymbol["kind"],
        { startLine: symbol.startLine, endLine: symbol.endLine },
        manifestLookup,
        nestedSpans(symbol, analysis.symbols),
        (symbol as { callable?: boolean }).callable === true,
        isClauseGroup(symbol),
      ),
    );
  }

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

const CLAUSE_GROUPS: ReadonlySet<string> = new Set([
  "predicate",
  "dcg_rule",
  "chr_constraint",
]);

/**
 * A Prolog predicate or CHR constraint gathers clauses from anywhere in its
 * file, and one CHR rule belongs to every constraint in its head. So the span
 * of one covering the span of another does not nest it: lines in both are
 * judged for both, rather than taken from either.
 */
function isClauseGroup(symbol: object): boolean {
  return CLAUSE_GROUPS.has(
    (symbol as { nativeKind?: string }).nativeKind ?? "",
  );
}

/** Spans of the other declarations strictly inside a declaration's span. */
function nestedSpans(
  symbol: HunkLineRange,
  symbols: readonly HunkLineRange[],
): HunkLineRange[] {
  return symbols
    .filter(
      (other) =>
        !(isClauseGroup(symbol) && isClauseGroup(other)) &&
        symbol.startLine <= other.startLine &&
        other.endLine <= symbol.endLine &&
        (other.startLine !== symbol.startLine ||
          other.endLine !== symbol.endLine),
    )
    .sort((left, right) => left.startLine - right.startLine);
}

/**
 * Hunks with a changed line inside the span that no nested declaration
 * contains: a line inside a member changes the member, not its class.
 */
function ownedHunks(
  span: HunkLineRange,
  nested: readonly HunkLineRange[],
  hunks: readonly HunkRange[],
): HunkRange[] {
  return hunks.filter((hunk) => {
    const end = Math.min(span.endLine, hunk.end);
    let line = Math.max(span.startLine, hunk.start);
    // No changed line inside the span.
    if (line > end) return false;
    for (const child of nested) {
      if (child.endLine < line) continue;
      if (child.startLine > line) return true;
      line = child.endLine + 1;
      if (line > end) return false;
    }
    return true;
  });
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
