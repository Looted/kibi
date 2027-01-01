import { readFile } from "node:fs/promises";
import path from "node:path";
import { stillRestedOnTexts } from "@getkibi/agent-core/assumption-text";
import { contradictionQuestionText } from "@getkibi/agent-core/code-contradictions";
import {
  describeCodeChange,
  describeCodeOrigin,
} from "@getkibi/agent-core/code-drift";
import {
  type EntitySummary,
  codePredatingRecord,
  isRetiredStatus,
  readEntitySummary,
} from "@getkibi/agent-core/knowledge-index";
import type { PluginOfferNotice } from "@getkibi/agent-core/plugin-offers";
import type { OtherRule } from "@getkibi/agent-core/read-context";
import { earlierReasonsText } from "@getkibi/agent-core/reason-text";
import {
  type DecisionCard,
  formatCardLine,
} from "@getkibi/agent-core/retrieval";
import { sessionBriefFor } from "@getkibi/agent-core/session-brief";
import {
  BranchResolutionFailure,
  KbRejection,
  OperationError,
  codedErrorOf,
} from "../../cli-errors.js";
import {
  compilerFingerprintReason,
  sourceExtractionFailureReasons,
} from "../../commands/sync/cache.js";
import { sourceQuarantineReasons } from "../../commands/sync/quarantine.js";
import { untrackedAuthoredSourceReasons } from "../../commands/sync/untracked-targets.js";
import { effectiveFirmness } from "../../decision-firmness.js";
import {
  type AnswerSeed,
  DECISION_CARD_LIMIT,
  type DecisionSearchResult,
  cardSubjectsNote,
  searchDecisions,
} from "../../decision-search.js";
import { EngineClient } from "../../engine.js";
import {
  type IntentSearchAnalysis,
  type IntentSearchFacets,
  type IntentSearchMatch,
  type SourceLocation,
  executeIntentSearch,
  questionPaths,
  relativizeQuestionPaths,
  validateIntentSearchInput,
} from "../../intent-search.js";
import type { NegativePathMarker } from "../../negative-path-facts.js";
import { classifyActivation } from "../../operations/bootstrap/activation.js";
import { workspacePluginOfferReport } from "../../operations/workspace-plugin-offers.js";
import { normalizeEntityId, parseAtomList } from "../../prolog/codec.js";
import { SwiplResolutionError } from "../../prolog/swipl-resolver.js";
import {
  type AmbiguousSymbol,
  type InferredSourceLocation,
  type SourceAnchors,
  anchorAnalysis,
  anchorLocations,
  inferSourceAnchors,
  inferredAnchorHint,
  weakAnchorActions,
  withAnchorAnalysis,
} from "../../search-anchors.js";
import {
  type CompactSearchAnswer,
  type SearchAnswer,
  answerQuotedIds,
  buildSearchAnswer,
  governingLabel,
} from "../../search-answer.js";
import {
  type SearchHintsAnalysis,
  providerMeaningRanker,
  searchHintsAnalysis,
  searchHintsNote,
} from "../../search-hints.js";
import { rankEntities } from "../../search-ranking.js";
import type { SearchMatch } from "../../search-ranking.js";
import {
  type SearchRerankAnalysis,
  providerDecisionReranker,
  searchConfidenceNote,
} from "../../search-rerank.js";
import { resolveBranchAttachment } from "../../utils/branch-resolver.js";
import {
  BRANCH_STORE_NOT_COMPILED,
  type BranchStoreInspection,
  branchStoreReason,
  inspectBranchStore,
  storeLockJournalReason,
  storeLockTakeoverReason,
  storeRepairReason,
  uncompiledBranchStoreReason,
} from "../../utils/branch-store.js";
import {
  QUARANTINE_REASON_CODES,
  UNTRACKED_REASON_CODE,
  confirmSourceNewerReasons,
  missingCachedKbSourceReasons,
  readSyncCacheRecord,
  staleStoreWarningNote,
} from "../../utils/content-freshness.js";
import { KB_ROOT } from "../../utils/kb-paths.js";
import {
  type NoGitRepositoryDiagnostic,
  noGitRepositoryDiagnostic,
} from "../../vcs/advisory.js";
import { workspaceRelativePath } from "../../workspace-path.js";
import {
  loadSearchCandidates,
  paginateResults,
  queryEntitiesViaQuery,
  reloadFullEntities,
  validateEntityType,
} from "./discovery-entities.js";
import { readAuthoredEntity } from "./entity-context.js";
import {
  type MigrationConfigStatus,
  type MigrationPlan,
  buildActionsFromStatus,
  readMigrationConfigStatus,
} from "./migration-plan.js";
import { type OtherRulesAction, otherRulesOf } from "./other-rules.js";
import {
  OperationJsonDecodeError,
  runOperationJsonQuery,
  toPrologAtom,
} from "./prolog-json.js";
import { distinctActions } from "./result-envelope.js";
import type { OperationContext, PrologPort } from "./runtime-types.js";
import {
  type SubjectDomain,
  definitionQuote,
  readSubjectDomain,
} from "./subject-domain.js";
import type { OperationResult } from "./types.js";
import { readWorkspaceSnapshot } from "./workspace-snapshot.js";

export type QueryInput = {
  readonly type?: string;
  readonly id?: string;
  readonly tags?: readonly string[];
  readonly sourceFile?: string;
  readonly limit?: number;
  readonly offset?: number;
  /** Typed fact filters (fact entities only); see `FACT_KINDS`. */
  readonly factKind?: string;
  readonly predicate?: string;
  readonly namespace?: string;
  readonly where?: Readonly<Record<string, string>>;
  readonly args?: readonly (string | null)[];
  readonly polarity?: "assert" | "deny";
  readonly scope?: "all" | "current_requirements";
  readonly distinct?: string;
  readonly subjectKey?: string;
  readonly propertyKey?: string;
  /** With `id`: also return the entity's authored Markdown body. */
  readonly includeBody?: boolean;
  /**
   * summary (default without `id`): each listed entity's identifying fields;
   * full: every field. A lookup by `id` always returns the full entity.
   */
  readonly fields?: "summary" | "full";
};

/** A ready-to-run follow-up call the query suggests. */
export type QueryNextCall = Readonly<{ call: string; why: string }>;

/**
 * Typed-fact view of a kb_query answer: which predicate, property or fact
 * kind was asked, the schema that names its arguments, distinct value counts,
 * the values that do exist when nothing matched, warnings about the question
 * itself and the follow-up calls that make sense next.
 */
export type FactQueryPayload = Readonly<{
  mode: "predicate" | "property" | "schemas" | "fact_kind" | "subject";
  predicate?: Record<string, unknown>;
  property?: Record<string, unknown>;
  factKind?: string;
  schema?: Record<string, unknown> | null;
  subjectFacts?: readonly string[];
  /** mode subject: the subject's definition and everything that governs it. */
  domain?: SubjectDomain;
  distinct?: Record<string, unknown> | null;
  suggestions?: Record<string, unknown> | null;
  warnings: readonly string[];
  next: readonly QueryNextCall[];
}>;

export type QueryPayload = {
  readonly entities: readonly Record<string, unknown>[];
  readonly count: number;
  readonly factQuery?: FactQueryPayload;
  /** Present when an empty answer came from a store never compiled for this branch. */
  readonly branchStore?: SearchBranchStoreNotice;
  /** Present when the queried compiled branch store is confirmed stale. */
  readonly meta?: Readonly<Record<string, unknown>>;
  /** Present when `includeBody` was requested for an `id`. */
  readonly body?: QueryBody;
  /**
   * Present when the page shows a firm requirement: the other current
   * requirements on its code path (see `otherRulesOnCodePath`).
   */
  readonly otherRules?: readonly OtherRule[];
  /** The one question to the person that names every rule listed. */
  readonly nextActions?: readonly OtherRulesAction[];
};

/**
 * The authored Markdown body of the entity a kb_query `id` names: the text
 * after its front matter, which kb_upsert `document.body` replaces. `text` is
 * null when the entity has no readable authored document (a symbol, or a
 * source that is not a workspace Markdown file).
 */
export type QueryBody = Readonly<{
  id: string;
  path: string | null;
  text: string | null;
  truncated?: boolean;
}>;

/** Bodies longer than this are cut; the file itself stays the full record. */
export const QUERY_BODY_MAX_CHARS = 32_000;

export const FACT_KINDS = [
  "subject",
  "property_value",
  "predicate",
  "predicate_schema",
  "observation",
  "meta",
  "rule",
  "rule_schema",
] as const;

/** Which typed filters each question mode reads; any other is refused. */
const MODE_FILTERS: Record<FactQueryPayload["mode"], ReadonlySet<string>> = {
  schemas: new Set(["factKind", "predicate", "namespace"]),
  predicate: new Set([
    "predicate",
    "namespace",
    "where",
    "args",
    "polarity",
    "scope",
    "distinct",
  ]),
  property: new Set(["subjectKey", "propertyKey", "scope"]),
  fact_kind: new Set(["factKind"]),
  subject: new Set(["factKind", "subjectKey"]),
};

const TYPED_FACT_FILTERS = [
  "factKind",
  "predicate",
  "namespace",
  "where",
  "args",
  "polarity",
  "scope",
  "distinct",
  "subjectKey",
  "propertyKey",
] as const satisfies readonly (keyof QueryInput)[];

export type SearchInput = {
  readonly query: string;
  readonly type?: string;
  readonly limit?: number;
  readonly offset?: number;
  readonly rankingMode?: "legacy" | "intent-v1";
  readonly semanticFacets?: IntentSearchFacets;
  readonly sourceLocations?: readonly SourceLocation[];
  readonly minScore?: number;
  readonly fields?: "summary" | "full";
  readonly answer?: boolean;
  readonly hints?: boolean;
};

export type SearchPayload = {
  readonly results: readonly (
    | SearchMatch
    | IntentSearchMatch
    | DecisionCardRow
  )[];
  /** Matches in the whole ranking, before `limit` and `offset`. */
  readonly count: number;
  /** Rows in `results`: the page this call returned. */
  readonly returned: number;
  readonly truncated?: boolean;
  readonly queryAnalysis?: (IntentSearchAnalysis | DecisionSearchAnalysis) & {
    readonly hints?: SearchHintsAnalysis;
    /** What the reranker did with the cards, when it did anything. */
    readonly rerank?: SearchRerankAnalysis;
    /**
     * Files the question named (a file path, or a symbol the KB records) that
     * the search used as `sourceLocations` because none were passed.
     */
    readonly inferredSourceLocations?: readonly InferredSourceLocation[];
    /** Symbol names the question used that live in several files: no file was chosen. */
    readonly ambiguousSymbols?: readonly AmbiguousSymbol[];
  };
  readonly answer?: SearchAnswer | CompactSearchAnswer;
  /**
   * What to do next, for harnesses that show only the structured result:
   * list the requirement titles after an abstained or weak search with no
   * hint shown, re-ask with sourceLocations for a file path the question
   * names, run the contradiction check for a question about conflicts.
   */
  readonly nextActions?: readonly SearchNextAction[];
  /** Sentences the text digest holds that the structured result must hold too. */
  readonly notes?: readonly string[];
  /**
   * Present when the first result is a firm requirement: the other current
   * requirements on its code path (see `otherRulesOnCodePath`).
   */
  readonly otherRules?: readonly OtherRule[];
  /** The Kibi branch whose store was searched, when the runtime attached one. */
  readonly branch?: string | null;
  /** Present when the searched store was never compiled for this branch. */
  readonly branchStore?: SearchBranchStoreNotice;
  /** Present when the searched compiled branch store is confirmed stale. */
  readonly meta?: Readonly<Record<string, unknown>>;
};

/** One decision card of a kb_search answer. */
export type DecisionCardRow = {
  readonly entity: Record<string, unknown>;
  readonly score: number;
  /** Why the card is here, in short phrases. */
  readonly reasons: readonly string[];
  /** The card as one line of at most 300 characters. */
  readonly line: string;
  readonly scope: DecisionCard["scope"];
  /** Near-identical or replaced decisions shown through this card. */
  readonly folded?: readonly string[];
};

/** How a decision search ranked the question. */
export type DecisionSearchAnalysis = {
  readonly rankingMode: "intent-v1";
  readonly unit: "decision";
  /** Requirements and ADRs ranked. */
  readonly decisionCount: number;
  /** Whether an embedding provider's ranking was fused in. */
  readonly fused: boolean;
  /** No card covers enough of the question to govern it. */
  readonly weak?: boolean;
  /** Top governing requirements are close and should be confirmed as candidates. */
  readonly ambiguous?: boolean;
  /** No decision shares a word of the question. */
  readonly abstained?: boolean;
  /** Share of the question's weight the best card covers, 0 to 1. */
  readonly coverage: number;
  /** Words of the question no returned decision contains. */
  readonly uncoveredTerms?: readonly string[];
  /** Matching decisions linked only to files this workspace lacks. */
  readonly otherScopes?: {
    readonly count: number;
    readonly ids: readonly string[];
  };
};

export type SearchNextAction = {
  readonly operation: "kb_query" | "kb_search" | "kb_check" | "ask_person";
  readonly input: Record<string, unknown>;
  readonly reason: string;
  readonly required: false;
};

export type SearchBranchStoreNotice = {
  readonly state: "not_compiled";
  readonly code: typeof BRANCH_STORE_NOT_COMPILED;
  readonly path: string;
  readonly detail: string;
  readonly remediation: Readonly<Record<string, unknown>>;
};

/**
 * An empty result from a store that was never compiled says nothing about
 * the authored requirements, so search reports the store state itself (the
 * same reason kb_status and kb_check use) instead of a bare "no results".
 */
function uncompiledSearchNotice(
  context: OperationContext,
): SearchBranchStoreNotice | null {
  const attachment = context.branchAttachment;
  if (attachment === undefined) return null;
  const store = inspectBranchStore(context.workspaceRoot, attachment.kbBranch);
  const reason = uncompiledBranchStoreReason(
    context.workspaceRoot,
    store,
    attachment.kbBranch,
  );
  if (reason === null) return null;
  return {
    state: "not_compiled",
    code: BRANCH_STORE_NOT_COMPILED,
    path: store.path,
    detail: String(reason.detail),
    remediation: reason.remediation as Readonly<Record<string, unknown>>,
  };
}

const COMPACT_STALE_REASON_LIMIT = 10;
const COMPACT_STALE_ENTITY_LIMIT = 10;

/** The sync state and stale reasons of a Prolog freshness answer, if it is one. */
function readFreshnessPayload(
  value: unknown,
): { syncState: string; staleReasons: Record<string, unknown>[] } | undefined {
  const payload = value as
    | { syncState?: unknown; staleReasons?: unknown }
    | null
    | undefined;
  if (typeof payload?.syncState !== "string") return undefined;
  return {
    syncState: payload.syncState,
    staleReasons: Array.isArray(payload.staleReasons)
      ? (payload.staleReasons as Record<string, unknown>[])
      : [],
  };
}

type QueryFreshnessResult =
  | { readonly state: "fresh" }
  | {
      readonly state: "stale";
      readonly meta: Readonly<Record<string, unknown>>;
      readonly note: string;
      readonly staleReasonCount: number;
      /** Every reason, before `meta` keeps the first few. */
      readonly reasons: readonly Readonly<Record<string, unknown>>[];
      /** The authored files among the reasons that Git does not track. */
      readonly untracked: readonly string[];
      /** The quarantined sources among the reasons, with how to fix each. */
      readonly quarantined: readonly {
        readonly path: string;
        readonly remediation: string;
      }[];
    }
  | { readonly state: "unknown" };

function compactStaleReason(
  reason: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const code = typeof reason.code === "string" ? reason.code : "stale_source";
  const reasonPath = typeof reason.path === "string" ? reason.path : undefined;
  const entityIds = Array.isArray(reason.entityIds)
    ? reason.entityIds
        .filter((id): id is string => typeof id === "string")
        .slice(0, COMPACT_STALE_ENTITY_LIMIT)
    : [];
  return {
    code,
    ...(reasonPath !== undefined ? { path: reasonPath } : {}),
    entityIds,
  };
}

function buildCompactStaleMeta(
  reasons: readonly Readonly<Record<string, unknown>>[],
): Readonly<Record<string, unknown>> {
  const compact = reasons
    .slice(0, COMPACT_STALE_REASON_LIMIT)
    .map(compactStaleReason);
  return {
    syncState: "stale",
    dirty: true,
    staleReasonCount: reasons.length,
    staleReasons: compact,
    ...(reasons.length > COMPACT_STALE_REASON_LIMIT
      ? { staleReasonsTruncated: true }
      : {}),
  };
}

function normalizeFilterPath(
  workspaceRoot: string,
  rawFilter: string,
): string | null {
  const hash = rawFilter.indexOf("#");
  const withoutFragment = (
    hash < 0 ? rawFilter : rawFilter.slice(0, hash)
  ).trim();
  if (withoutFragment === "") return null;
  const rel = path
    .relative(workspaceRoot, path.resolve(workspaceRoot, withoutFragment))
    .replaceAll(path.sep, "/");
  if (rel === ".." || rel.startsWith("../")) return null;
  return rel;
}

function sourcePathsOverlap(
  workspaceRoot: string,
  rawFilter: string,
  reasonPosix: string,
): boolean {
  const rel = normalizeFilterPath(workspaceRoot, rawFilter);
  if (rel === null) return false;
  if (rel === "") return true;
  return (
    rel === reasonPosix ||
    reasonPosix.startsWith(`${rel}/`) ||
    rel.startsWith(`${reasonPosix}/`)
  );
}

function isRelevantQueryStaleReason(
  reason: Readonly<Record<string, unknown>>,
  workspaceRoot: string,
  sourceFilterPaths: readonly string[],
): boolean {
  if (reason.code !== "indexed_source_newer") return true;
  if (typeof reason.path !== "string") return true;
  const posix = reason.path.replaceAll("\\", "/").replace(/^\.\//, "");
  if (posix === KB_ROOT || posix.startsWith(`${KB_ROOT}/`)) return true;
  return sourceFilterPaths.some((candidate) =>
    sourcePathsOverlap(workspaceRoot, candidate, posix),
  );
}

function sortReasons(
  reasons: readonly Readonly<Record<string, unknown>>[],
): Record<string, unknown>[] {
  return [...reasons].sort((left, right) =>
    String(left.path ?? "").localeCompare(String(right.path ?? "")),
  );
}

type HealthyStoreEvidence = Readonly<{
  confirmed: ReturnType<typeof confirmSourceNewerReasons>;
  compilerReason: ReturnType<typeof compilerFingerprintReason>;
  extractionReasons: Record<string, unknown>[];
  untrackedReasons: Record<string, unknown>[];
  missingShardReasons: ReturnType<typeof missingCachedKbSourceReasons>;
}>;

function collectHealthyStoreEvidence(
  workspaceRoot: string,
  storePath: string,
  prologReasons: readonly Readonly<Record<string, unknown>>[],
  includeHealthyOnlyReasons: boolean,
): HealthyStoreEvidence {
  const syncCache = readSyncCacheRecord(storePath);
  const cachedArgs =
    syncCache !== null ? ([syncCache] as const) : ([] as const);
  const depCacheArgs =
    syncCache !== null ? ([undefined, syncCache] as const) : ([] as const);
  return {
    confirmed: confirmSourceNewerReasons(
      workspaceRoot,
      storePath,
      prologReasons,
      ...cachedArgs,
    ),
    compilerReason: compilerFingerprintReason(storePath, ...depCacheArgs),
    extractionReasons: includeHealthyOnlyReasons
      ? [
          ...sourceExtractionFailureReasons(
            workspaceRoot,
            storePath,
            ...depCacheArgs,
          ),
          ...sourceQuarantineReasons(workspaceRoot, storePath, syncCache),
        ]
      : [],
    untrackedReasons: includeHealthyOnlyReasons
      ? untrackedAuthoredSourceReasons(workspaceRoot)
      : [],
    missingShardReasons: includeHealthyOnlyReasons
      ? missingCachedKbSourceReasons(
          workspaceRoot,
          storePath,
          undefined,
          ...cachedArgs,
        )
      : [],
  };
}

/** Names the matched entities whose source sync quarantined, and the fix. */
function quarantineSearchNote(
  ids: readonly string[],
  source: string,
  remediation: string,
): string {
  return `${ids.join(", ")} ${ids.length === 1 ? "comes" : "come"} from ${source}, a quarantined source: it is not compiled as written, so it may be missing from the governing answer or differ from the compiled KB.${remediation === "" ? "" : ` ${remediation}`}`;
}

const UNKNOWN_FRESHNESS: QueryFreshnessResult = { state: "unknown" };

function staleFreshness(
  reasons: readonly Readonly<Record<string, unknown>>[],
  note: string,
): QueryFreshnessResult {
  return {
    state: "stale",
    meta: buildCompactStaleMeta(reasons),
    note,
    staleReasonCount: reasons.length,
    reasons,
    untracked: reasons
      .filter((reason) => reason.code === UNTRACKED_REASON_CODE)
      .map((reason) => String(reason.path)),
    quarantined: reasons
      .filter((reason) => QUARANTINE_REASON_CODES.has(String(reason.code)))
      .map((reason) => ({
        path: String(reason.path),
        remediation: String(reason.remediation ?? ""),
      })),
  };
}

/** What a query answer says about the compiled store behind it. */
type QueryStoreState = {
  /** Set when an empty answer comes from a store that was never compiled. */
  readonly notice: SearchBranchStoreNotice | null;
  readonly freshness: QueryFreshnessResult;
};

async function readQueryStoreState(
  context: OperationContext,
  prolog: PrologPort,
  options: {
    readonly empty: boolean;
    readonly sourceFilterPaths: readonly string[];
  },
): Promise<QueryStoreState> {
  const notice = options.empty ? uncompiledSearchNotice(context) : null;
  return {
    notice,
    freshness:
      notice === null
        ? await inspectQueryFreshness(context, prolog, {
            sourceFilterPaths: options.sourceFilterPaths,
          })
        : UNKNOWN_FRESHNESS,
  };
}

function uncompiledQueryNote(notice: SearchBranchStoreNotice): string {
  return `Note: ${notice.detail} Run kibi sync before relying on query results.`;
}

/** The store note a query answer ends with, if the store needs one. */
function queryStoreNote(state: QueryStoreState): string | undefined {
  if (state.notice !== null) return uncompiledQueryNote(state.notice);
  return (state.freshness as { readonly note?: string }).note;
}

/** The structured fields that carry the store state of a query answer. */
function queryStoreFields(state: QueryStoreState): Record<string, unknown> {
  return {
    ...(state.notice !== null ? { branchStore: state.notice } : {}),
    ...(state.freshness.state === "stale"
      ? { meta: state.freshness.meta }
      : {}),
  };
}

async function inspectQueryFreshness(
  context: OperationContext,
  prolog: PrologPort,
  options: { readonly sourceFilterPaths: readonly string[] },
): Promise<QueryFreshnessResult> {
  const attachment = context.branchAttachment;
  if (attachment === undefined) return UNKNOWN_FRESHNESS;
  const store = inspectBranchStore(context.workspaceRoot, attachment.kbBranch);
  if (store.state === "missing") return UNKNOWN_FRESHNESS;
  if (store.state !== "healthy") {
    const storeReason = branchStoreReason(store);
    if (storeReason === null) return UNKNOWN_FRESHNESS;
    return staleFreshness(
      [storeReason],
      staleStoreWarningNote(1, [store.path]),
    );
  }

  const normalizedScopePaths = [
    ...new Set(
      options.sourceFilterPaths
        .map((raw) => normalizeFilterPath(context.workspaceRoot, raw))
        .filter((rel): rel is string => rel !== null),
    ),
  ];
  const scopeAtoms = normalizedScopePaths.map(toPrologAtom).join(",");
  let statusPayload: unknown;
  try {
    statusPayload = await runOperationJsonQuery<unknown>(
      prolog,
      "status.pl",
      `status:kb_query_freshness_json([${scopeAtoms}], JsonString)`,
      "Query freshness",
      context.signal,
    );
  } catch {
    if (!context.signal?.aborted) {
      try {
        statusPayload = await runOperationJsonQuery<unknown>(
          prolog,
          "status.pl",
          "status:kb_status_json(JsonString)",
          "Status execution",
          context.signal,
        );
      } catch {
        // No answer from Prolog: freshness rests on the local evidence alone.
      }
    }
  }
  const prologStatus = readFreshnessPayload(statusPayload);
  const prologReasons = prologStatus?.staleReasons ?? [];

  // Filter to query-relevant paths before content hashing so unrequested
  // production code edits do not trigger disk reads even on the fallback path.
  const relevantPrologReasons = prologReasons.filter((reason) =>
    isRelevantQueryStaleReason(
      reason,
      context.workspaceRoot,
      options.sourceFilterPaths,
    ),
  );
  const evidence = collectHealthyStoreEvidence(
    context.workspaceRoot,
    store.path,
    relevantPrologReasons,
    true,
  );
  const allReasons = sortReasons([
    ...evidence.confirmed.kept,
    ...(evidence.compilerReason ? [evidence.compilerReason] : []),
    ...evidence.extractionReasons,
    ...evidence.untrackedReasons,
    ...evidence.missingShardReasons,
  ]);
  const relevantReasons = allReasons.filter((reason) =>
    isRelevantQueryStaleReason(
      reason,
      context.workspaceRoot,
      options.sourceFilterPaths,
    ),
  );
  if (relevantReasons.length > 0) {
    const paths = relevantReasons.map((reason) => String(reason.path ?? ""));
    return staleFreshness(
      relevantReasons,
      staleStoreWarningNote(
        relevantReasons.length,
        paths,
        relevantReasons.map((reason) => reason.code),
      ),
    );
  }
  if (prologStatus === undefined || prologStatus.syncState === "unknown") {
    return UNKNOWN_FRESHNESS;
  }
  return { state: "fresh" };
}

export type StatusInput = Readonly<Record<string, never>>;

export type StatusPayload = {
  readonly branch: string;
  readonly snapshotId: string;
  readonly syncedAt: string | null;
  readonly dirty: boolean;
  readonly syncState: string;
  readonly kbPath?: string;
  readonly lastSyncSource?: string;
  readonly proofSnapshot?: string;
  readonly proofSnapshotAvailable?: boolean;
  readonly proofSnapshotDirty?: boolean;
  readonly proofSnapshotFileCount?: number;
  readonly proofSnapshotVersion?: string;
  readonly proofSnapshotError?: string;
  readonly staleReasons?: readonly Record<string, unknown>[];
  readonly staleReasonCount?: number;
  readonly staleReasonsTruncated?: boolean;
  /** Informational, non-blocking observations (never make the KB stale). */
  readonly notices?: readonly Record<string, unknown>[];
  readonly branchAttachment?: {
    readonly gitBranch: string;
    readonly kbBranch: string;
    readonly kind:
      | "exact"
      | "explicit_override"
      | "legacy_compat"
      | "detached_snapshot"
      | "no_git";
    readonly migrationRequired: boolean;
  };
  readonly proofSnapshotChanges?: readonly Record<string, unknown>[];
  readonly proofSnapshotChangeCount?: number;
  readonly proofSnapshotChangesTruncated?: boolean;
  readonly branchStore?: BranchStoreInspection;
  readonly engineStatus?: {
    readonly state: "healthy" | "unavailable";
    readonly errorCode?: string;
    readonly detail?: string;
    readonly recoveryRequired: boolean;
  };
  readonly schemaStatus?: MigrationConfigStatus;
  readonly migrationPlan?: MigrationPlan;
  /** The Kibi session brief (kibi-agent-core), the same on every surface. */
  readonly sessionBrief?: string;
  /** Optional plugins that fit and are neither activated nor declined. */
  readonly pluginOffers?: readonly PluginOfferNotice[];
  readonly bootstrap?: {
    readonly incompleteApplications?: readonly Readonly<
      Record<string, unknown>
    >[];
    readonly activationState: string;
    readonly activationMode: string;
    readonly planEligible: boolean;
    readonly reason: string;
    readonly nextAction?: Readonly<Record<string, unknown>>;
  };
};

function requireProlog(context: OperationContext): PrologPort {
  if (!context.prolog) {
    throw new Error("Discovery operation requires a Prolog context");
  }
  return context.prolog;
}

function isStatusPayload(value: unknown): value is StatusPayload {
  // Object() boxes a primitive and makes null and undefined an empty record.
  const record = Object.fromEntries(Object.entries(Object(value)));
  return (
    typeof record.branch === "string" &&
    typeof record.snapshotId === "string" &&
    (typeof record.syncedAt === "string" || record.syncedAt === null) &&
    typeof record.dirty === "boolean" &&
    typeof record.syncState === "string"
  );
}

/**
 * A kb_query input Kibi refuses, as the coded error the envelope carries
 * (VALIDATION_FAILED, not retryable). The message names the field to change,
 * so the caller fixes the call instead of reading a failure of the tool.
 */
export function queryRefusal(message: string): OperationError {
  return new OperationError("VALIDATION_FAILED", message, false);
}

/** The largest page size or offset a query can page by. */
const MAX_PAGE_VALUE = Number.MAX_SAFE_INTEGER;

/**
 * `limit` and `offset` are row counts. A fraction is cut to its whole part,
 * and a value above the largest count the engine pages by is that count: a
 * limit past the rows is every row from the offset on, an offset past the
 * rows is an empty page. A negative, infinite or non-numeric value is
 * refused: it has no meaning to clamp. Returns the values the query uses,
 * which the result text reports.
 */
export function resolvePage(
  limit: number,
  offset: number,
): { limit: number; offset: number } {
  for (const [field, value] of [
    ["limit", limit],
    ["offset", offset],
  ] as const) {
    if (!(value >= 0 && Number.isFinite(value))) {
      throw queryRefusal(
        `limit and offset must be non-negative numbers. Got ${field} ${value}: pass a whole number from 0 to ${MAX_PAGE_VALUE}, or leave it out for the default (limit 100, offset 0).`,
      );
    }
  }
  return {
    limit: Math.trunc(Math.min(limit, MAX_PAGE_VALUE)),
    offset: Math.trunc(Math.min(offset, MAX_PAGE_VALUE)),
  };
}

function hasTypedFactFilters(input: QueryInput): boolean {
  return TYPED_FACT_FILTERS.some((key) => input[key] !== undefined);
}

function requireAtomString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw queryRefusal(
      `${field} must be a non-empty string. Pass a value, or leave the field out.`,
    );
  }
  return value.trim();
}

function requireEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
): T {
  if (!allowed.includes(value as T)) {
    throw queryRefusal(`${field} must be one of: ${allowed.join(", ")}.`);
  }
  return value as T;
}

/**
 * Builds the Prolog argument spec of a predicate question. Named `where`
 * entries are resolved against the predicate's declared argument names in
 * Prolog; positional `args` use `null` as a wildcard.
 */
function predicateArgSpec(input: QueryInput): string {
  if (input.where !== undefined && input.args !== undefined) {
    throw queryRefusal(
      "Use either where (named arguments) or args (positional), not both.",
    );
  }
  if (input.where !== undefined) {
    if (
      input.where === null ||
      typeof input.where !== "object" ||
      Array.isArray(input.where)
    ) {
      throw queryRefusal("where must be an object of argument name to value.");
    }
    const pairs = Object.entries(input.where).map(([key, value]) => {
      const name = requireAtomString(key, "where argument name");
      const atom = requireAtomString(value, `where.${key}`);
      return `${toPrologAtom(name)}=${toPrologAtom(atom)}`;
    });
    return `where([${pairs.join(",")}])`;
  }
  if (input.args !== undefined) {
    if (!Array.isArray(input.args)) {
      throw queryRefusal("args must be an array of constants (null = any).");
    }
    const entries = input.args.map((value, index) =>
      value === null || value === "*"
        ? "'$any'"
        : toPrologAtom(requireAtomString(value, `args[${index}]`)),
    );
    return `[${entries.join(",")}]`;
  }
  return "[]";
}

type FactQueryResponse = Readonly<{
  mode: FactQueryPayload["mode"];
  rows: readonly Record<string, unknown>[];
  count: number;
  warnings?: readonly string[];
  predicate?: Record<string, unknown>;
  property?: Record<string, unknown>;
  factKind?: string;
  schema?: Record<string, unknown> | null;
  subjectFacts?: readonly string[];
  distinct?: Record<string, unknown> | null;
  suggestions?: Record<string, unknown> | null;
}>;

function callText(args: Record<string, unknown>): string {
  return `kb_query(${JSON.stringify(args)})`;
}

/**
 * Every typed answer names the exact call that makes sense next, so an
 * agent never has to guess the follow-up from the shape of the data.
 */
function factQueryNext(
  input: QueryInput,
  response: FactQueryResponse,
): QueryNextCall[] {
  const next: QueryNextCall[] = [];
  const first = response.rows[0];
  const firstId = typeof first?.id === "string" ? first.id : undefined;
  switch (response.mode) {
    case "predicate": {
      if (firstId !== undefined) {
        next.push({
          call: callText({ id: firstId }),
          why: "full fact text and relationships of one row",
        });
      }
      // The call text is JSON, which leaves out the filters not given.
      const filters = {
        predicate: input.predicate,
        namespace: input.namespace,
        where: input.where,
        args: input.args,
        polarity: input.polarity,
        scope: input.scope,
      };
      const names = Array.isArray(
        (response.schema as { argumentNames?: unknown } | null)?.argumentNames,
      )
        ? (
            response.schema as { argumentNames: unknown[] }
          ).argumentNames.filter(
            (name): name is string => typeof name === "string",
          )
        : [];
      // Positional args name the same arguments as where, by schema position.
      const requested: Record<string, string> = {
        ...Object.fromEntries(
          names.flatMap((name, index) => {
            const value = input.args?.[index];
            return typeof value === "string" && value !== "*"
              ? [[name, value]]
              : [];
          }),
        ),
        ...input.where,
      };
      const bound = new Set(Object.keys(requested));
      const free = names.filter((name) => !bound.has(name));
      if (
        input.distinct === undefined &&
        response.count > 0 &&
        free.length > 0
      ) {
        const argument = free[free.length - 1] as string;
        next.push({
          call: callText({ ...filters, distinct: argument }),
          why: `count the distinct values of '${argument}' across these facts`,
        });
      }
      if (
        response.count === 0 &&
        response.suggestions &&
        // The executor passes the warnings as a list.
        (response.warnings as readonly string[]).length === 0
      ) {
        // Suggest a correction only for an argument whose requested value
        // does not exist; a key whose value exists is not the cause.
        for (const [key, values] of Object.entries(response.suggestions)) {
          if (!Array.isArray(values)) continue;
          if (values.includes(requested[key])) continue;
          const value = values[0];
          if (typeof value === "string") {
            next.push({
              // kb_query takes where or args, never both.
              call: callText({
                ...filters,
                args: undefined,
                where: { ...requested, [key]: value },
              }),
              why: `'${key}' has no fact with that value; '${value}' is one that exists`,
            });
            break;
          }
        }
      }
      if (next.length === 0) {
        next.push({
          call: callText({ factKind: "predicate_schema" }),
          why: "list the predicates this KB can answer about and their argument names",
        });
      }
      break;
    }
    case "property": {
      if (firstId !== undefined) {
        next.push({
          call: callText({ id: firstId }),
          why: "full fact text and relationships of one row",
        });
      }
      if (input.propertyKey !== undefined) {
        next.push({
          call: callText({ subjectKey: input.subjectKey }),
          why: "every property stated about this subject",
        });
      } else if (response.count === 0) {
        next.push({
          call: callText({ factKind: "subject" }),
          why: "list the subject keys that exist",
        });
      }
      break;
    }
    case "schemas": {
      const name = typeof first?.name === "string" ? first.name : undefined;
      if (name !== undefined) {
        next.push({
          call: callText({ predicate: name }),
          why: "every stored fact of the first listed predicate",
        });
      }
      break;
    }
    case "fact_kind": {
      if (input.factKind === "predicate") {
        next.push({
          call: callText({ factKind: "predicate_schema" }),
          why: "argument names and constants for asking by name",
        });
      } else if (input.factKind === "property_value" && first) {
        const subjectKey =
          typeof first.subject_key === "string" ? first.subject_key : undefined;
        if (subjectKey !== undefined) {
          next.push({
            call: callText({ subjectKey }),
            why: "the properties of the first listed subject",
          });
        }
      } else if (firstId !== undefined) {
        next.push({
          call: callText({ id: firstId }),
          why: "full fact text of one row",
        });
      }
      break;
    }
  }
  return next;
}

function factRowSummary(row: Record<string, unknown>): string {
  const id = String(row.id ?? "");
  if (typeof row.name === "string" && Array.isArray(row.args)) {
    const effect = typeof row.effect === "string" ? ` -> ${row.effect}` : "";
    const polarity = row.polarity === "deny" ? " [deny]" : "";
    return `${id}: ${row.name}(${row.args.map(String).join(", ")})${effect}${polarity}`;
  }
  if (
    typeof row.subjectKey === "string" &&
    typeof row.propertyKey === "string"
  ) {
    const unit = typeof row.unit === "string" && row.unit ? ` ${row.unit}` : "";
    return `${id}: ${row.subjectKey} ${row.propertyKey} ${String(row.operator ?? "")} ${String(row.value ?? "")}${unit}`;
  }
  if (typeof row.name === "string" && typeof row.arity === "number") {
    const names = Array.isArray(row.argumentNames)
      ? row.argumentNames.map(String).join(", ")
      : "";
    // A built-in schema is no stored entity: its id is for kb_model's
    // schemaId, not for a kb_query by id.
    const builtin =
      row.builtin === true
        ? ` [builtin${id ? ` ${id}` : ""}, not a stored entity]`
        : "";
    return `${row.name}(${names})${builtin}`;
  }
  return `${id} (${String(row.title ?? "")})`;
}

/**
 * Typed fact questions run as validated Prolog goals in the discovery module;
 * the executor never forwards caller-written Prolog.
 */
async function executeFactQuery(
  input: QueryInput,
  context: OperationContext,
  requestedLimit: number,
  requestedOffset: number,
): Promise<OperationResult<QueryPayload>> {
  if (input.type !== undefined && input.type !== "fact") {
    throw queryRefusal(
      "Typed fact filters (factKind, predicate, subjectKey, ...) apply to type 'fact' only.",
    );
  }
  for (const key of ["id", "tags", "sourceFile"] as const) {
    if (input[key] !== undefined) {
      throw queryRefusal(
        `${key} cannot be combined with typed fact filters; run a separate kb_query.`,
      );
    }
  }
  const prolog = requireProlog(context);
  const { limit, offset } = resolvePage(requestedLimit, requestedOffset);
  if (input.factKind === "subject" && input.subjectKey !== undefined) {
    return executeSubjectDomainQuery(input, context, prolog);
  }
  const page = `${limit}, ${offset}`;
  const namespace =
    input.namespace === undefined
      ? "none"
      : toPrologAtom(requireAtomString(input.namespace, "namespace"));
  const mode =
    input.factKind === "predicate_schema"
      ? "schemas"
      : input.predicate !== undefined
        ? "predicate"
        : input.subjectKey !== undefined
          ? "property"
          : input.factKind !== undefined
            ? "fact_kind"
            : undefined;
  if (mode === undefined) {
    throw queryRefusal(
      "Typed fact filters need a predicate, a subjectKey or a factKind; where/args/polarity/distinct/propertyKey refine one of those.",
    );
  }
  const unused = TYPED_FACT_FILTERS.filter(
    (key) => input[key] !== undefined && !MODE_FILTERS[mode].has(key),
  );
  if (unused.length > 0) {
    throw queryRefusal(
      `${unused.join(", ")} do${unused.length === 1 ? "es" : ""} not apply to a ${mode} question; allowed with it: ${[...MODE_FILTERS[mode]].join(", ")}.`,
    );
  }
  const scope =
    input.scope === undefined
      ? "all"
      : requireEnum(input.scope, "scope", ["all", "current_requirements"]);
  const factKind =
    input.factKind === undefined
      ? undefined
      : requireEnum(input.factKind, "factKind", FACT_KINDS);
  let goal: string;
  if (mode === "schemas") {
    goal = `discovery:ask_schemas_json(${namespace}, ${input.predicate === undefined ? "none" : toPrologAtom(requireAtomString(input.predicate, "predicate"))}, ${page}, JsonString)`;
  } else if (mode === "predicate") {
    const name = requireAtomString(input.predicate, "predicate");
    const polarity =
      input.polarity === undefined
        ? "none"
        : toPrologAtom(
            requireEnum(input.polarity, "polarity", ["assert", "deny"]),
          );
    const distinct =
      input.distinct === undefined
        ? "none"
        : toPrologAtom(requireAtomString(input.distinct, "distinct"));
    goal = `discovery:ask_predicate_json(${namespace}, ${toPrologAtom(name)}, ${predicateArgSpec(input)}, ${polarity}, ${scope}, ${distinct}, ${page}, JsonString)`;
  } else if (mode === "property") {
    const subject = requireAtomString(input.subjectKey, "subjectKey");
    const property =
      input.propertyKey === undefined
        ? "none"
        : toPrologAtom(requireAtomString(input.propertyKey, "propertyKey"));
    goal = `discovery:ask_property_json(${toPrologAtom(subject)}, ${property}, ${scope}, ${page}, JsonString)`;
  } else {
    goal = `discovery:ask_fact_kind_json(${toPrologAtom(factKind)}, ${page}, JsonString)`;
  }
  const response = await runOperationJsonQuery<FactQueryResponse>(
    prolog,
    "discovery.pl",
    goal,
    "Query execution",
    context.signal,
  );
  const rows = Array.isArray(response.rows) ? response.rows : [];
  const count =
    typeof response.count === "number" ? response.count : rows.length;
  const warnings = Array.isArray(response.warnings) ? response.warnings : [];
  const factQuery: FactQueryPayload = {
    mode: response.mode,
    ...(response.predicate ? { predicate: response.predicate } : {}),
    ...(response.property ? { property: response.property } : {}),
    ...(response.factKind ? { factKind: response.factKind } : {}),
    ...(response.schema !== undefined ? { schema: response.schema } : {}),
    ...(response.subjectFacts ? { subjectFacts: response.subjectFacts } : {}),
    ...(response.distinct !== undefined ? { distinct: response.distinct } : {}),
    ...(response.suggestions !== undefined
      ? { suggestions: response.suggestions }
      : {}),
    warnings,
    next: factQueryNext(input, { ...response, rows, count, warnings }),
  };
  const subject =
    response.mode === "predicate"
      ? `${String(input.predicate)} facts`
      : response.mode === "property"
        ? `properties of ${String(input.subjectKey)}`
        : response.mode === "schemas"
          ? "predicate schemas"
          : `${String(factKind)} facts`;
  const storeState = await readQueryStoreState(context, prolog, {
    empty: count === 0,
    sourceFilterPaths: [],
  });
  const storeNote = queryStoreNote(storeState);
  const lines = [
    count === 0
      ? `No ${subject} matched.`
      : `${count} ${subject}. Showing ${rows.length} (offset ${offset}, limit ${limit}): ${rows.map(factRowSummary).join("; ")}`,
    ...(factQuery.distinct && typeof factQuery.distinct === "object"
      ? [
          `Distinct ${String((factQuery.distinct as { argument?: unknown }).argument)}: ${JSON.stringify((factQuery.distinct as { values?: unknown }).values ?? [])}`,
        ]
      : []),
    ...(factQuery.suggestions && typeof factQuery.suggestions === "object"
      ? [`Values that exist: ${JSON.stringify(factQuery.suggestions)}`]
      : []),
    ...warnings.map((warning) => `Warning: ${warning}`),
    ...factQuery.next.map((entry) => `Next: ${entry.call} (${entry.why})`),
    ...(storeNote !== undefined ? [storeNote] : []),
  ];
  return {
    content: [{ type: "text", text: lines.join("\n") }],
    structuredContent: {
      entities: rows,
      count,
      factQuery,
      ...queryStoreFields(storeState),
    },
  };
}

/**
 * kb_query factKind subject + subjectKey: the domain view of one subject. Its
 * definition, broader and narrower subjects, every current requirement about
 * it (through constrains links, grounding facts or claim anchors), the claims
 * on it and the scenarios that assume them.
 */
async function executeSubjectDomainQuery(
  input: QueryInput,
  context: OperationContext,
  prolog: ReturnType<typeof requireProlog>,
): Promise<OperationResult<QueryPayload>> {
  const unused = TYPED_FACT_FILTERS.filter(
    (key) => input[key] !== undefined && !MODE_FILTERS.subject.has(key),
  );
  if (unused.length > 0) {
    throw queryRefusal(
      `${unused.join(", ")} do${unused.length === 1 ? "es" : ""} not apply to a subject question; allowed with it: factKind, subjectKey.`,
    );
  }
  const subjectKey = requireAtomString(input.subjectKey, "subjectKey");
  const domain = await readSubjectDomain(
    prolog,
    context.workspaceRoot,
    subjectKey,
  );
  const warnings = domain.defined
    ? domain.subjectFacts.some((fact) => fact.definition === "")
      ? [
          `Subject ${subjectKey} has no definition in its fact body; requirements that name it can mean different things by it.`,
        ]
      : []
    : [
        `No active subject fact defines ${subjectKey}. Define it (fact_kind subject) before claims or requirements name it.`,
      ];
  const next: QueryNextCall[] = [
    ...domain.broader.map((key) => ({
      call: callText({ factKind: "subject", subjectKey: key }),
      why: "the broader subject's rules also apply here",
    })),
    ...(domain.claims.length > 0
      ? [
          {
            call: callText({ subjectKey }),
            why: "typed values of the property claims on this subject",
          },
        ]
      : []),
  ];
  const factQuery: FactQueryPayload = {
    mode: "subject",
    subjectFacts: domain.subjectFacts.map((fact) => fact.id),
    domain,
    warnings,
    next,
  };
  const definition = definitionQuote(domain);
  const lines = [
    domain.defined
      ? `Subject ${subjectKey}${definition === "" ? "" : `: ${definition}`}`
      : `Subject ${subjectKey} is not defined.`,
    ...(domain.broader.length > 0
      ? [`Broader: ${domain.broader.join(", ")}`]
      : []),
    ...(domain.narrower.length > 0
      ? [`Narrower: ${domain.narrower.join(", ")}`]
      : []),
    ...(domain.distinctFrom.length > 0
      ? [`Distinct from: ${domain.distinctFrom.join(", ")}`]
      : []),
    `${domain.requirements.length} current requirement(s) govern it${domain.requirements.length === 0 ? "." : `: ${domain.requirements.map((req) => `${req.id} (${req.title}; ${[...new Set(req.via.map((via) => `${via.link} ${via.subjectKey}`))].join(", ")})`).join("; ")}`}`,
    `${domain.claims.length} claim(s), ${domain.scenarios.length} scenario(s) assuming them.`,
    ...warnings.map((warning) => `Warning: ${warning}`),
    ...next.map((entry) => `Next: ${entry.call} (${entry.why})`),
  ];
  const rows = domain.subjectFacts.map((fact) => ({
    id: fact.id,
    type: "fact",
    title: fact.title,
    subjectKey,
    definition: fact.definition,
  }));
  const storeState = await readQueryStoreState(context, prolog, {
    empty: rows.length === 0,
    sourceFilterPaths: [],
  });
  const storeNote = queryStoreNote(storeState);
  const allLines = [...lines, ...(storeNote !== undefined ? [storeNote] : [])];
  return {
    content: [{ type: "text", text: allLines.join("\n") }],
    structuredContent: {
      entities: rows,
      count: rows.length,
      factQuery,
      ...queryStoreFields(storeState),
    },
  };
}

/** A page with more firm requirements than this is a listing, which lists no other rules. */
const MAX_FIRM_ON_PAGE = 5;

export async function executeQuery(
  input: QueryInput,
  context: OperationContext,
): Promise<OperationResult<QueryPayload>> {
  const { type, id, tags } = input;
  const requestedLimit = input.limit ?? 100;
  const requestedOffset = input.offset ?? 0;
  let sourceFile = input.sourceFile;
  try {
    validateEntityType(type);
    if (sourceFile !== undefined) {
      // The filter matches the workspace-relative path the KB records, so
      // every spelling of a file in the workspace is that path.
      const relative = workspaceRelativePath(context.workspaceRoot, sourceFile);
      if (relative === null)
        throw new OperationError(
          "VALIDATION_FAILED",
          `sourceFile ${sourceFile} is outside the workspace ${context.workspaceRoot}; the KB records only workspace files. Pass a path inside it, relative or absolute.`,
        );
      sourceFile = relative;
    }
    if (input.includeBody === true && (id === undefined || id === "")) {
      throw queryRefusal(
        "includeBody needs id: it returns the authored body of one entity. Pass the entity's id.",
      );
    }
    if (hasTypedFactFilters(input)) {
      return await executeFactQuery(
        input,
        context,
        requestedLimit,
        requestedOffset,
      );
    }
    const prolog = requireProlog(context);
    const { limit, offset } = resolvePage(requestedLimit, requestedOffset);
    const signal = context.signal;
    const pageInput = {
      ...(type !== undefined ? { type } : {}),
      ...(id !== undefined ? { id } : {}),
      ...(tags !== undefined ? { tags } : {}),
      ...(sourceFile !== undefined ? { sourceFile } : {}),
      limit,
      offset,
    };
    // Both paths return one bounded page plus the total count. Ports without
    // the engine method page kb_query_entities through `query` instead of
    // materializing every matching entity (receipt histories make an
    // all-tests answer exceed the bounded engine output).
    const indexedPage = prolog.queryEntities
      ? await prolog.queryEntities(pageInput, signal)
      : await queryEntitiesViaQuery(prolog, pageInput, signal);
    // A requirement or ADR without authored firmness reads as its origin
    // implies (`default` when an agent wrote it, else `firm`); the row says
    // so, so a reader never has to know the rule.
    const summaryRows =
      (id === undefined || id === "") && input.fields !== "full";
    const paginated = indexedPage.entities.map((entity) => {
      const firmness = effectiveFirmness(
        entity.type,
        entity.firmness,
        entity.origin,
      );
      const row =
        entity.firmness === firmness ? entity : { ...entity, firmness };
      return summaryRows ? summaryEntity(row) : row;
    });
    // A firm requirement looked up by id says when it is in doubt, as search
    // and the hooks do. A list page skips it: each check reads Git history.
    const only = paginated.length === 1 ? paginated[0] : undefined;
    const looked =
      id !== undefined &&
      id !== "" &&
      only?.type === "req" &&
      only.firmness === "firm"
        ? readEntitySummary(context.workspaceRoot, id)
        : undefined;
    const doubt = looked && doubtOf(looked);
    const codeNote = looked && predatingNote(context.workspaceRoot, looked);
    if (doubt !== undefined) paginated[0] = { ...only, doubt: doubt.reason };
    if (codeNote !== undefined) paginated[0] = { ...only, codeNote };
    // A current requirement that supersedes others also shows what a closed
    // one rested on that it does not hold, and the reason each of them
    // recorded ("reason not recorded" for one without). Rows that carry no
    // `rests_on` (list pages) and long pages skip the read.
    const closedRests: string[] = [];
    if (
      !summaryRows &&
      paginated.filter((entity) => entity.type === "req").length <=
        MAX_FIRM_ON_PAGE
    )
      for (const [index, entity] of paginated.entries()) {
        if (entity.type !== "req") continue;
        const { stillRestedOn: rested, earlierReasons: earlier } =
          readEntitySummary(context.workspaceRoot, String(entity.id), {
            doubt: false,
          });
        // A requirement that supersedes nothing has no earlier reasons.
        if (earlier === undefined) continue;
        paginated[index] = {
          ...entity,
          ...(rested === undefined ? {} : { stillRestedOn: rested }),
          earlierReasons: earlier,
        };
        if (rested !== undefined)
          closedRests.push(
            `${String(entity.id)}: ${stillRestedOnTexts(rested).join("; ")}.`,
          );
        closedRests.push(
          `${String(entity.id)}: ${earlierReasonsText(earlier)}.`,
        );
      }
    // An empty page from a never-compiled store says nothing about the
    // authored entities, so the answer names the store state.
    const storeState = await readQueryStoreState(context, prolog, {
      empty: indexedPage.count === 0,
      sourceFilterPaths: sourceFile !== undefined ? [sourceFile] : [],
    });
    const { freshness } = storeState;
    const baseText =
      indexedPage.count === 0
        ? `No entities found${type ? ` of type '${type}'` : ""}.${storeState.notice !== null ? ` ${uncompiledQueryNote(storeState.notice)}` : ""}`
        : `Found ${indexedPage.count} entities${type ? ` of type '${type}'` : ""}. Showing ${paginated.length} (offset ${offset}, limit ${limit}): ${paginated
            .map((entity) => {
              const entityId = String(entity.id ?? "").replace(
                /^file:\/\/.*\//,
                "",
              );
              return `${entityId} (${String(entity.title ?? "")}, status=${String(entity.status ?? "")})`;
            })
            .join(", ")}`;
    // A page that shows firm requirements also lists the other current
    // requirements on their code path; a listing of many is a title list.
    const firmShown = paginated
      .filter(
        (entity) =>
          entity.type === "req" &&
          entity.firmness === "firm" &&
          !isRetiredStatus(String(entity.status)),
      )
      .map((entity) => String(entity.id ?? ""));
    const others =
      firmShown.length > 0 && firmShown.length <= MAX_FIRM_ON_PAGE
        ? otherRulesOf(context.workspaceRoot, firmShown)
        : undefined;
    const doubtText =
      doubt === undefined ? baseText : `${baseText} ${id} is ${doubt.reason}.`;
    const restedText =
      closedRests.length > 0
        ? `${doubtText} ${closedRests.join(" ")}`
        : doubtText;
    const staleText =
      freshness.state === "stale"
        ? `${restedText} ${freshness.note}`
        : restedText;
    // An id lookup returns metadata only; say that the authored body is one
    // flag away so the reader does not have to know the parameter exists.
    const text =
      id !== undefined &&
      id !== "" &&
      indexedPage.count > 0 &&
      input.includeBody !== true
        ? `${staleText} Pass includeBody: true to read its authored body.`
        : staleText;
    const body =
      input.includeBody === true
        ? await readQueryBody(
            // includeBody without an id was refused above.
            id as string,
            paginated.find((entity) => entity.id === id),
            context,
          )
        : undefined;
    const bodyText = body ? `${text}\n${queryBodyText(body)}` : text;
    return {
      content: [
        {
          type: "text",
          text: others ? `${bodyText}\n${others.text}` : bodyText,
        },
      ],
      structuredContent: {
        entities: paginated,
        count: indexedPage.count,
        ...(others
          ? { otherRules: others.rules, nextActions: [others.nextAction] }
          : {}),
        ...queryStoreFields(storeState),
        ...(body ? { body } : {}),
      },
    };
  } catch (error) {
    throw queryFailure(error);
  }
}

/**
 * The error a failed kb_query throws. A refusal or another coded error keeps
 * its code; any other failure keeps the error underneath as its cause.
 */
export function queryFailure(error: unknown): unknown {
  return executionFailure("Query", error);
}

function executionFailure(operation: string, error: unknown): unknown {
  if (error instanceof KbRejection || codedErrorOf(error) !== null)
    return error;
  const message = error instanceof Error ? error.message : String(error);
  const prefix = `${operation} execution failed:`;
  // A failure that already carries the prefix is not wrapped again.
  if (message.startsWith(prefix)) return error;
  return new Error(`${prefix} ${message}`, { cause: error });
}

// The body is read from the entity's authored document inside the
// workspace, the same file kb_upsert rewrites; nothing outside it is read.
async function readQueryBody(
  id: string,
  entity: Readonly<Record<string, unknown>> | undefined,
  context: OperationContext,
): Promise<QueryBody> {
  if (typeof entity?.source !== "string") return { id, path: null, text: null };
  const relative = (entity.source.split("#", 1)[0] as string).trim();
  const root = path.resolve(context.workspaceRoot);
  const resolved = path.resolve(root, relative);
  if (!relative.endsWith(".md") || !resolved.startsWith(root + path.sep)) {
    return { id, path: null, text: null };
  }
  const bodyPath = path.relative(root, resolved).split(path.sep).join("/");
  let raw: string;
  try {
    raw = String(
      context.fs
        ? await context.fs.readFile(resolved)
        : await readFile(resolved),
    );
  } catch {
    return { id, path: bodyPath, text: null };
  }
  const authored = readAuthoredEntity(raw, bodyPath)?.body;
  if (authored === undefined) {
    return { id, path: bodyPath, text: null };
  }
  return authored.length > QUERY_BODY_MAX_CHARS
    ? {
        id,
        path: bodyPath,
        text: authored.slice(0, QUERY_BODY_MAX_CHARS),
        truncated: true,
      }
    : { id, path: bodyPath, text: authored };
}

function queryBodyText(body: QueryBody): string {
  if (body.text === null) {
    return body.path === null
      ? `No authored document for ${body.id}, so there is no body to return.`
      : `The authored document ${body.path} of ${body.id} could not be read.`;
  }
  return `Body of ${body.id} (${body.path}${body.truncated ? `, first ${QUERY_BODY_MAX_CHARS} characters` : ""}; replace it with kb_upsert document.body):\n${body.text}`;
}

/**
 * Identifying metadata a caller needs to decide which hits to open.
 *
 * Search is a discovery step, so returning complete entity bodies for every
 * hit spends a large share of an agent's context before it has chosen
 * anything. Full bodies stay available through `fields: "full"` or a follow-up
 * kb_query for the exact ids.
 */
const SUMMARY_ENTITY_FIELDS = [
  "id",
  "type",
  "title",
  "status",
  "priority",
  "tags",
  "source",
  "sourceFile",
  "updated_at",
] as const;

/**
 * A listed entity as a list needs it: identifying metadata, and its
 * firmness when it has one. `fields: "full"` or a lookup by id returns the
 * rest.
 */
export function summaryEntity(
  entity: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const summary: Record<string, unknown> = {};
  for (const field of [...SUMMARY_ENTITY_FIELDS, "firmness"]) {
    if (entity[field] !== undefined) summary[field] = entity[field];
  }
  return summary;
}

/**
 * A match as discovery needs it: identifying metadata, and evidence without
 * its traceability graph paths. The paths name every symbol and link that
 * reached the entity; `reasons` already says a graph match counted, and
 * `fields: "full"` or kb_graph returns them.
 */
export function summarizeMatch<
  TMatch extends { readonly entity: Record<string, unknown> },
>(match: TMatch): TMatch {
  const row = match.entity;
  const summary: Record<string, unknown> = {};
  for (const field of SUMMARY_ENTITY_FIELDS) {
    if (row[field] !== undefined) summary[field] = row[field];
  }
  if (!("evidence" in match)) return { ...match, entity: summary };
  const { graphPaths: _graphPaths, ...evidence } = (
    match as unknown as IntentSearchMatch
  ).evidence;
  return { ...match, entity: summary, evidence };
}

/**
 * Each entity once: a match whose entity the answer already quotes (a
 * requirement with its whole statement, a fact with its claim) keeps only
 * its id, type, title, score and match reasons. Every other match is
 * returned as it is.
 */
export function slimAnsweredMatches<
  TMatch extends {
    readonly entity: Record<string, unknown>;
    readonly score: number;
    readonly reasons: readonly string[];
  },
>(matches: readonly TMatch[], quoted: ReadonlySet<string>): readonly TMatch[] {
  if (quoted.size === 0) return matches;
  return matches.map((match) => {
    const id = match.entity.id as string;
    if (!quoted.has(id)) return match;
    const entity: Record<string, unknown> = { id };
    if (match.entity.type !== undefined) entity.type = match.entity.type;
    if (match.entity.title !== undefined) entity.title = match.entity.title;
    return {
      entity,
      score: match.score,
      reasons: match.reasons,
    } as unknown as TMatch;
  });
}

const LINE_HEAD = /^([^\s:]+)((?: \[[a-z][a-z-]*\])*): /;
const LINE_TITLE_END = / — | \(|\n| \+\d+ similar/;

/**
 * The title a card line spells out after its head (`ID [tags]: `): the text up
 * to the first ` — `, ` (`, line break or ` +N similar`. Undefined when the
 * line has no such head.
 */
export function titleOfCardLine(line: string): string | undefined {
  const head = LINE_HEAD.exec(line);
  if (head === null) return undefined;
  const rest = line.slice(head[0].length);
  const end = rest.search(LINE_TITLE_END);
  return end < 0 ? rest : rest.slice(0, end);
}

/**
 * A card row says its text once: the entity fields its `line` already spells
 * out are left out. `id` and `type` stay. `firmness` goes when the line
 * carries `[firm]`, `status` when it carries `[status]`, and `title` when
 * the line reads back as exactly that title (a clipped line, or a title with
 * ` — `, ` (` or a line break in it, keeps the title).
 */
export function withoutFieldsOfLine<
  TRow extends { readonly entity: Record<string, unknown>; line?: string },
>(row: TRow): TRow {
  const head = row.line?.match(LINE_HEAD);
  if (!head || head[1] !== row.entity.id) return row;
  const tags = head[2] as string;
  const { title, status, firmness, ...kept } = row.entity;
  const stays = (field: string, value: unknown, spelledOut: boolean) =>
    value === undefined || spelledOut ? {} : { [field]: value };
  const entity: Record<string, unknown> = {
    ...kept,
    ...stays(
      "title",
      title,
      title !== "" && titleOfCardLine(row.line as string) === title,
    ),
    ...stays("status", status, tags.includes(` [${status}]`)),
    ...stays(
      "firmness",
      firmness,
      firmness === "firm" && tags.includes(" [firm]"),
    ),
  };
  return { ...row, entity };
}

// Candidates are projected rows, so `fields: "full"` reloads the final page's
// complete entities by id (one bounded query each).
async function projectMatches<
  TMatch extends { readonly entity: Record<string, unknown> },
>(
  prolog: Pick<PrologPort, "query">,
  matches: readonly TMatch[],
  fields: SearchInput["fields"],
): Promise<readonly TMatch[]> {
  return fields === "full"
    ? reloadFullEntities(prolog, matches)
    : matches.map(summarizeMatch);
}

// A question about contradictions is answered by the check, not by the
// entities that happen to mention the word.
const CONTRADICTION_QUESTION =
  /\b(contradict\w*|conflict\w*|inconsisten\w*)\b/i;
const CONTRADICTION_HINT =
  ' Search only finds entities that mention a conflict. Whether current requirements contradict each other is decided by kb_check with rules ["domain-contradictions"]; what a proposed rule would conflict with, by kb_model mode predicates (decisionConflicts) on its text or a kb_upsert dryRun.';

// A file path written in the question is left out of its topic. Passed as
// sourceLocations it also brings the requirements linked to that file.
function questionPathsNotLocated(
  query: string,
  locations: readonly SourceLocation[] | undefined,
): string[] {
  const located = new Set(
    (locations ?? []).map((location) => location.path.replace(/^\.\//, "")),
  );
  return questionPaths(query).filter((file) => !located.has(file));
}

function questionPathHint(named: readonly string[]): string {
  if (named.length === 0) return "";
  const list = named.join(", ");
  return named.length === 1
    ? ` The question names ${list}; its words were left out of the topic. Pass it as sourceLocations to also see the requirements linked to that file.`
    : ` The question names ${list}; their words were left out of the topic. Pass them as sourceLocations to also see the requirements linked to those files.`;
}

/**
 * The sentence an abstained search carries in its structured result, so the
 * advice never depends on the text digest.
 */
const ABSTENTION_NOTE =
  "The search abstained: no entity shares enough of the question's words. That is not evidence that nothing is recorded: ask again in the words and language the KB is written in, or pass sourceLocations.";

/**
 * The next calls the structured result names. They mirror the advice in the
 * text digest and never change when it is given.
 */
export function searchNextActions(options: {
  readonly query: string;
  readonly type: string | undefined;
  readonly abstained: boolean;
  /** An abstained or weak first page whose hints (if any) showed nothing. */
  readonly listTitles: boolean;
  readonly unlocatedPaths: readonly string[];
  readonly sourceLocations: readonly SourceLocation[] | undefined;
  /** Anchors the question named; a weak search points at them before it lists titles. */
  readonly anchors?: SourceAnchors;
}): SearchNextAction[] {
  const actions: SearchNextAction[] = [];
  // A weak search whose question names code the KB records points at that code
  // first; listing the titles stays the last resort.
  if (options.listTitles) {
    actions.push(
      ...weakAnchorActions({
        anchors: options.anchors,
        query: options.query,
        abstained: options.abstained,
      }),
      {
        operation: "kb_query",
        input: { type: options.type ?? "req" },
        reason: `The search ${options.abstained ? "abstained" : "matched weakly"}: no entity shares enough of the question's words. That is not evidence that nothing is recorded. List the ${options.type ?? "requirement"} titles to find the words the knowledge base uses, then search again in those words.`,
        required: false,
      },
    );
  }
  if (options.unlocatedPaths.length > 0)
    actions.push({
      operation: "kb_search",
      input: {
        query: options.query,
        sourceLocations: [
          ...(options.sourceLocations ?? []),
          ...options.unlocatedPaths.map((path) => ({ path })),
        ],
      },
      reason: questionPathHint(options.unlocatedPaths).trimStart(),
      required: false,
    });
  if (CONTRADICTION_QUESTION.test(options.query))
    actions.push({
      operation: "kb_check",
      input: { rules: ["domain-contradictions"] },
      reason: CONTRADICTION_HINT.trim(),
      required: false,
    });
  return distinctActions(actions);
}

/**
 * Below this top score a typed intent search (scenarios, tests, facts,
 * symbols) matched weakly, and the next actions suggest listing titles.
 */
const WEAK_TOP_SCORE = 0.44;

/**
 * A top match as the text digest names it. A negative-path fact describes a
 * situation that must not happen, so the digest says so beside its id.
 */
function topMatchLabel(match: {
  readonly entity: Record<string, unknown>;
  readonly negativePath?: NegativePathMarker;
}): string {
  const id = String(match.entity.id ?? "");
  return match.negativePath === undefined ? id : `${id} (forbidden situation)`;
}

/** The note for a page with no rows from a ranking that has some. */
function emptyPageNote(ranked: number, offset: number): string {
  return `No rows on this page: the question matched ${ranked} ${ranked === 1 ? "decision" : "decisions"}, and this page starts at offset ${offset} with the limit given. Lower the offset or raise the limit to see them.`;
}

/**
 * The sentence a weak decision search carries in its structured result. A
 * missing match is not evidence that nothing governs the question.
 */
const WEAK_DECISION_NOTE =
  "No decision in this workspace's scope matches the question strongly, so no requirement is named as governing. That is not evidence that nothing governs it: the cards are the nearest decisions, and the words listed in queryAnalysis.uncoveredTerms appear in none of them. Ask again in the KB's words, or read the nearest card with kb_query.";

/** The abstention note when the question names code, so the way on is that code. */
const ANCHORED_ABSTENTION_NOTE =
  "The search abstained: no entity shares enough of the question's words, though the question names code the KB records. That is not evidence that nothing is recorded: read what is linked to that code with kb_query sourceFile (see nextActions), or ask again in the words the KB is written in.";

/** The weak-search note when the question names code, so the way on is that code. */
const WEAK_ANCHORED_DECISION_NOTE =
  "No decision in this workspace's scope matches the question strongly, so no requirement is named as governing. That is not evidence that nothing governs it: the question names code the KB records, and the cards are the nearest decisions. Read what is linked to that code with kb_query sourceFile (see nextActions), or ask again in the KB's words.";

/** The same two notes for a name that lives in several files: no file is chosen. */
const ANCHORED_AMBIGUOUS_ABSTENTION_NOTE =
  "The search abstained: no entity shares enough of the question's words, though the question names code the KB records in several files. That is not evidence that nothing is recorded: search again with sourceLocations for the file you will change (see nextActions), or ask again in the words the KB is written in.";

const WEAK_ANCHORED_AMBIGUOUS_DECISION_NOTE =
  "No decision in this workspace's scope matches the question strongly, so no requirement is named as governing. That is not evidence that nothing governs it: the question names code the KB records in several files, and the cards are the nearest decisions. Search again with sourceLocations for the file you will change (see nextActions), or ask again in the KB's words.";

/** What the question's named code leaves to do: read a file, or pick one. */
type NamedCode = "file" | "ambiguous" | undefined;

function weakDecisionNote(named: NamedCode): string {
  if (named === "file") return WEAK_ANCHORED_DECISION_NOTE;
  return named === "ambiguous"
    ? WEAK_ANCHORED_AMBIGUOUS_DECISION_NOTE
    : WEAK_DECISION_NOTE;
}

function abstentionNote(named: NamedCode): string {
  if (named === "file") return ANCHORED_ABSTENTION_NOTE;
  return named === "ambiguous"
    ? ANCHORED_AMBIGUOUS_ABSTENTION_NOTE
    : ABSTENTION_NOTE;
}

const EMPTY_KB_DECISION_NOTE =
  "No decisions (requirements or ADRs) are recorded in this knowledge base yet.";

/**
 * Checks which corpus ids actually exist in the attached compiled branch store.
 * Returns an empty set when the Prolog port does not answer (e.g. a mock port
 * in a unit test), so callers only drop seeds on a confirmed store mismatch.
 */
async function findUnindexedCorpusIds(
  prolog: PrologPort,
  ids: readonly string[],
): Promise<Set<string>> {
  const uniqueIds = [...new Set(ids.filter((id) => id.length > 0))];
  if (uniqueIds.length === 0) return new Set();
  const list = uniqueIds.map(toPrologAtom).join(",");
  let result: Awaited<ReturnType<PrologPort["query"]>>;
  try {
    result = await prolog.query(
      `findall(Id, (member(Id, [${list}]), kb_entity(Id, _, _)), Present)`,
    );
  } catch {
    return new Set();
  }
  const present = result.bindings.Present;
  if (typeof present !== "string") return new Set();
  const stored = new Set(parseAtomList(present).map(normalizeEntityId));
  return new Set(uniqueIds.filter((id) => !stored.has(id)));
}

/**
 * The firm requirement cards in doubt, with the reason each leads with: the
 * agent recorded the code as contradicting it (`EntitySummary.contradicted`),
 * or its code changed in Git after the change it records
 * (`EntitySummary.codeChanged`).
 */
function contradictedCards(
  workspaceRoot: string,
  cards: readonly DecisionCard[],
): Map<string, Doubt> {
  const doubts = new Map<string, Doubt>();
  for (const card of cards) {
    if (card.type !== "req") continue;
    const doubt = doubtOf(readEntitySummary(workspaceRoot, card.id));
    if (doubt !== undefined) doubts.set(card.id, doubt);
  }
  return doubts;
}

/**
 * The note on a current firm requirement whose implementing code got its
 * current behaviour before the requirement was recorded. It puts nothing in
 * doubt: it says the record was not checked against that code.
 */
export function predatingNote(
  workspaceRoot: string,
  summary: EntitySummary,
): string | undefined {
  const history = codePredatingRecord(workspaceRoot, summary);
  return history === undefined
    ? undefined
    : `not checked against code: ${history.file} got its current behaviour in ${describeCodeOrigin(history)} (${history.date}), before ${summary.id} was recorded (${history.recordedDate}); not doubt`;
}

/** `predatingNote` of each firm requirement card, by id. */
function predatingCards(
  workspaceRoot: string,
  cards: readonly DecisionCard[],
): Map<string, string> {
  const notes = new Map<string, string>();
  for (const card of cards) {
    // rationale: codePredatingRecord answers nothing for a card that is no
    // current firm requirement; this only spares reading its record.
    // Stryker disable next-line ConditionalExpression
    if (card.type !== "req" || !card.firm) continue;
    const note = predatingNote(
      workspaceRoot,
      readEntitySummary(workspaceRoot, card.id),
    );
    if (note !== undefined) notes.set(card.id, note);
  }
  return notes;
}

/** Why a card is in doubt: the reason its row leads with, and the short form the search text names. */
type Doubt = { reason: string; brief: string };

function doubtOf(summary: EntitySummary): Doubt | undefined {
  const record = summary.contradicted;
  if (record !== undefined)
    return {
      reason: `in doubt: the code was recorded as contradicting it (${record.symbol} in ${record.sourceFile}${record.madeBy ?? ""}: ${record.note.replace(/\s+/g, " ").trim()}${contradictionQuestionText(record)}); not support for a change: ask the person which holds`,
      brief: "the code was recorded as contradicting it",
    };
  if (summary.codeChanged !== undefined) {
    const change = describeCodeChange(summary.codeChanged);
    return {
      reason: `in doubt: ${change}; check the code and that change before relying on it; not support for a change: ask the person which holds`,
      brief: change,
    };
  }
  return undefined;
}

/** A decision card as a result row; the line is what an agent reads. */
function decisionCardRow(card: DecisionCard): DecisionCardRow {
  return {
    entity: {
      id: card.id,
      type: card.type,
      title: card.title,
      status: card.status,
      ...(card.firm ? { firmness: "firm" } : {}),
    },
    score: Math.round(card.score * 10_000) / 10_000,
    reasons: card.evidence,
    line: formatCardLine(card),
    scope: card.scope,
    ...(card.folded.length > 0 ? { folded: card.folded } : {}),
  };
}

/**
 * The answer layer's seeds as ranked matches: the cards and the decisions
 * folded into them that cover enough of the question. The answer names the
 * current requirements among them as governing, proposes the replacement
 * of a replaced one that matched about as well as the best, and takes the
 * ADRs as rationale.
 */
function answerSeeds(seeds: readonly AnswerSeed[]): IntentSearchMatch[] {
  return seeds.map((seed) => ({
    entity: {
      id: seed.id,
      type: seed.type,
      title: seed.title,
      status: seed.status,
    },
    score: seed.score,
    reasons: [...seed.reasons],
    evidence: {
      normalizedScore: seed.score,
      matchedFacets: [],
      sourceMatches: [],
      abstentionEligible: false,
    },
  }));
}

function decisionSearchText(options: {
  readonly query: string;
  readonly found: DecisionSearchResult;
  readonly answer: SearchAnswer | CompactSearchAnswer | undefined;
  readonly hints: SearchHintsAnalysis | undefined;
  readonly offset: number;
  readonly ambiguous: boolean;
}): string {
  const { found, answer, query } = options;
  const lines = found.cards.map((card) => formatCardLine(card));
  // With a meaning ranking, cards can be listed though none shares a word.
  const abstained = found.retrieval.cards.every((card) => card.coverage === 0);
  if (lines.length === 0 && found.retrieval.ranking.length > 0)
    return emptyPageNote(found.retrieval.ranking.length, options.offset);
  if (lines.length === 0)
    return `No decision in this workspace's scope shares the words of '${query}'${found.retrieval.uncoveredTerms.length > 0 ? ` (no decision contains: ${found.retrieval.uncoveredTerms.join(", ")})` : ""}. That is not evidence that nothing governs it: ask again in the KB's words.`;
  const head = abstained
    ? `No decision in this workspace's scope shares the words of '${query}'. That is not evidence that nothing governs it. Close in meaning, as hints only:`
    : found.weak
      ? `No strong match for '${query}' in this workspace's scope; the nearest decisions are:`
      : `Decisions for '${query}'${options.offset > 0 ? ` (from rank ${options.offset + 1})` : ""}:`;
  const tail: string[] = [];
  if (answer)
    tail.push(
      `${governingLabel(options.ambiguous, answer.governing.length)}: ${answer.governing.map((req) => req.id).join(", ") || "no current requirement among the cards"}.`,
    );
  if (found.retrieval.uncoveredTerms.length > 0)
    tail.push(`Not in any card: ${found.retrieval.uncoveredTerms.join(", ")}.`);
  if (found.subjects) tail.push(cardSubjectsNote(found.subjects));
  if (found.retrieval.otherScopes.count > 0)
    tail.push(
      `${found.retrieval.otherScopes.count} more in other scopes (${found.retrieval.otherScopes.ids.join(", ")}).`,
    );
  return `${head}\n${lines.join("\n")}${tail.length > 0 ? `\n${tail.join(" ")}` : ""}${searchHintsNote(options.hints)}`;
}

/**
 * A kb_search result's data with the answer layer first, ahead of the ranked
 * cards and the query analysis: an agent that reads only the first characters
 * of a result still sees what governs.
 */
export function leadWithAnswer<T extends object>(data: T): T {
  const { answer, ...rest } = data as T & { readonly answer?: unknown };
  return (answer === undefined ? rest : { answer, ...rest }) as T;
}

/**
 * kb_search over decisions: five cards from the words of the question with
 * the meaning ranking fused in, the decisions related by meaning beside
 * them, and the answer layer over the cards unless the match is weak.
 */
async function executeDecisionSearch(
  input: SearchInput,
  context: OperationContext,
  prolog: PrologPort,
  shared: {
    readonly query: string;
    readonly storeNotice: SearchBranchStoreNotice | null;
    readonly branchFields: Record<string, unknown>;
    readonly storeNote: string;
    readonly anchors: SourceAnchors;
    readonly sourceLocations: SearchInput["sourceLocations"];
  },
): Promise<OperationResult<SearchPayload>> {
  const {
    type,
    offset = 0,
    semanticFacets,
    fields,
    answer,
    hints: meaningWanted = true,
  } = input;
  const limit = input.limit ?? DECISION_CARD_LIMIT;
  const { query, storeNotice, sourceLocations } = shared;
  const facetWords = semanticFacets
    ? Object.values(semanticFacets).flatMap((values) => values ?? [])
    : [];
  let ranker: ReturnType<typeof providerMeaningRanker> | undefined;
  let unavailable: SearchHintsAnalysis | undefined;
  let reranker: ReturnType<typeof providerDecisionReranker> | undefined;
  if (meaningWanted && context.ensurePlugins) {
    try {
      const plugins = await context.ensurePlugins();
      const resolved = await plugins.resolveSearchHints();
      ranker = providerMeaningRanker(resolved, context.workspaceRoot);
      try {
        reranker = providerDecisionReranker(
          await plugins.resolveSearchRerank(),
        );
      } catch {
        // A reranker that cannot load leaves the order as it is; kibi doctor
        // reports the configuration.
      }
    } catch (error) {
      // A provider that cannot load is reported, not thrown: the word
      // ranking answers on its own.
      unavailable = {
        provider: null,
        items: [],
        diagnostics: [
          {
            pluginId: "unresolved",
            packageName: null,
            mode: "replace",
            code: "provider_unavailable",
            message: error instanceof Error ? error.message : String(error),
          },
        ],
      };
    }
  }
  // inspectQueryFreshness sends its Prolog IPC request before its first await,
  // so starting it first lets the engine daemon run kb_query_freshness_json in
  // parallel with searchDecisions's synchronous corpus load and index build.
  const [freshness, found] = await Promise.all([
    storeNotice === null
      ? inspectQueryFreshness(context, prolog, {
          sourceFilterPaths: (sourceLocations ?? []).map((loc) => loc.path),
        })
      : Promise.resolve(UNKNOWN_FRESHNESS),
    searchDecisions(context.workspaceRoot, {
      query: [query, ...facetWords].join(" "),
      ...(type === "req" || type === "adr" ? { types: [type] } : {}),
      paths: (sourceLocations ?? []).map((location) =>
        location.path.replace(/^\.\//, ""),
      ),
      limit,
      offset,
      ...(ranker ? { meaning: ranker.rank } : {}),
      ...(reranker ? { reranker } : {}),
    }),
  ]);
  const hints =
    offset !== 0
      ? undefined
      : (unavailable ?? searchHintsAnalysis(found.meaning, ranker?.report()));
  const rerank = reranker?.analysis(found.confidence);
  const stale = freshness.state === "stale" ? freshness : undefined;
  // Cross-check corpus cards and answer seeds against the attached branch store
  // so un-ingested or sync-refused files are never named as Governing, and any
  // corpus-vs-store divergence emits a stale notice.
  const unindexedIds =
    storeNotice === null
      ? await findUnindexedCorpusIds(prolog, [
          ...found.cards.map((card) => card.id),
          ...found.seeds.map((seed) => seed.id),
        ])
      : new Set<string>();
  const missingList = [...unindexedIds].sort();
  const sources = found.sources ?? {};
  const supersededBy = found.supersededBy ?? {};
  const ambiguous = found.ambiguous ?? false;
  const quarantinedSources = stale?.quarantined ?? [];
  const heldBack = (source: string | undefined): boolean =>
    stale !== undefined &&
    (stale.untracked.includes(source as string) ||
      stale.quarantined.some(({ path }) => path === source));
  // An entity of a quarantined or untracked source is already reported.
  const unindexedReasons: Record<string, unknown>[] = missingList
    .filter((id) => !heldBack(sources[id]))
    .map((id) => {
      const source = sources[id];
      return {
        code: "unindexed_corpus_entity",
        ...(source ? { path: source } : {}),
        entityIds: [id],
      };
    });
  const matchedIds = new Set([
    ...found.cards.map((card) => card.id),
    ...found.seeds.map((seed) => seed.id),
  ]);
  const quarantineNotes = quarantinedSources.flatMap(
    ({ path: source, remediation }) => {
      const ids = [...matchedIds].filter((id) => sources[id] === source);
      return ids.length === 0
        ? []
        : [quarantineSearchNote(ids, source, remediation)];
    },
  );
  const storedSeeds = found.seeds.filter((seed) => !unindexedIds.has(seed.id));
  const combinedStaleReasons = [...(stale?.reasons ?? []), ...unindexedReasons];
  const staleMeta =
    combinedStaleReasons.length > 0
      ? buildCompactStaleMeta(combinedStaleReasons)
      : undefined;
  const staleWarningNote =
    stale !== undefined
      ? stale.note
      : staleStoreWarningNote(
          unindexedReasons.length,
          unindexedReasons.map((reason) => String(reason.path ?? "")),
        );
  const syncState: "fresh" | "stale" | "unknown" =
    storeNotice !== null || staleMeta !== undefined ? "stale" : freshness.state;
  // Only cards that cover enough of the question and exist in the compiled
  // branch store seed the answer: the rest are the nearest decisions, not ones
  // known to govern it.
  const answerLayer =
    (answer ?? true) &&
    offset === 0 &&
    found.cards.length > 0 &&
    storedSeeds.length > 0
      ? await buildSearchAnswer(prolog, answerSeeds(storedSeeds), {
          workspaceRoot: context.workspaceRoot,
          branch: context.branchAttachment?.kbBranch ?? null,
          detail: fields === "full" ? "full" : "summary",
          syncState,
          ...(ambiguous ? { ambiguous: true } : {}),
          ...(Object.keys(supersededBy).length > 0 ? { supersededBy } : {}),
          ...(storeNotice !== null
            ? {
                staleReasonCount: 1,
                staleWarningNote: shared.storeNote.trim(),
              }
            : staleMeta !== undefined
              ? {
                  staleReasonCount: combinedStaleReasons.length,
                  staleWarningNote,
                }
              : {}),
        })
      : undefined;
  const unlocatedPaths = questionPathsNotLocated(query, sourceLocations);
  // With a meaning ranking fused in, the nearest decisions are cards even
  // when none shares a word: the search abstains on its words alone.
  const abstained = found.retrieval.cards.every((card) => card.coverage === 0);
  const nextActions = searchNextActions({
    query,
    type,
    abstained,
    listTitles: offset === 0 && found.weak,
    unlocatedPaths,
    sourceLocations,
    anchors: shared.anchors,
  });
  const doubts = contradictedCards(context.workspaceRoot, found.cards);
  // When the first result is a firm requirement, the others on its code path
  // follow it, so the change is not weighed against that one rule alone.
  // An abstained search's cards are hints, so nothing is asked about them.
  const first = found.cards[0];
  const others =
    offset === 0 &&
    !abstained &&
    // A search that did not abstain lists at least one card on its first page.
    // Stryker disable next-line ConditionalExpression
    first !== undefined &&
    first.type === "req" &&
    first.firm &&
    !isRetiredStatus(first.status)
      ? otherRulesOf(context.workspaceRoot, [first.id], {
          questionByInput: true,
        })
      : undefined;
  const predating = predatingCards(context.workspaceRoot, found.cards);
  // A governing requirement in doubt says so in the answer too, not only in
  // its card's reasons.
  const answerWithDoubts =
    answerLayer === undefined
      ? answerLayer
      : {
          ...answerLayer,
          governing: answerLayer.governing.map((requirement) => {
            const doubt = doubts.get(requirement.id);
            const codeNote = predating.get(requirement.id);
            return {
              ...requirement,
              ...(doubt === undefined ? {} : { doubt: doubt.reason }),
              ...(codeNote === undefined ? {} : { codeNote }),
            };
          }),
        };
  const rows = found.cards.map((card) => {
    const row = decisionCardRow(card);
    const doubt = doubts.get(card.id);
    const codeNote = predating.get(card.id);
    if (doubt !== undefined)
      return { ...row, reasons: [doubt.reason, ...row.reasons] };
    return codeNote === undefined
      ? row
      : { ...row, reasons: [...row.reasons, codeNote] };
  });
  const doubtNote =
    doubts.size === 0
      ? ""
      : ` In doubt: ${[...doubts.entries()].map(([id, doubt]) => `${id} (${doubt.brief})`).join(", ")}. A record in doubt is not support for a change: ask the person which holds.`;
  const staleOrStoreNote =
    shared.storeNote || (staleMeta !== undefined ? ` ${staleWarningNote}` : "");
  const summaryMode = fields !== "full";
  const compactHints: SearchHintsAnalysis | undefined =
    hints === undefined
      ? undefined
      : summaryMode && found.fused && !found.weak && !abstained
        ? (() => {
            const compactItems = hints.items?.map(({ id, score }) => ({
              id,
              score,
            }));
            if (
              (!compactItems || compactItems.length === 0) &&
              !hints.diagnostics &&
              !hints.shadow
            )
              return undefined;
            return {
              ...(compactItems && compactItems.length > 0
                ? { items: compactItems }
                : {}),
              ...(hints.shadow ? { shadow: hints.shadow } : {}),
              ...(hints.diagnostics ? { diagnostics: hints.diagnostics } : {}),
            };
          })()
        : hints;
  const text = `${decisionSearchText({
    query,
    found,
    answer: answerLayer,
    hints: compactHints,
    offset,
    ambiguous,
  })}${searchConfidenceNote(found.confidence)}${inferredAnchorHint(shared.anchors)}${questionPathHint(unlocatedPaths)}${CONTRADICTION_QUESTION.test(query) ? CONTRADICTION_HINT : ""}${doubtNote}${predating.size === 0 ? "" : ` ${[...predating].map(([id, note]) => `${id} is ${note}.`).join(" ")}`}${others ? `\n${others.text}` : ""}${staleOrStoreNote}`;
  const analysis: DecisionSearchAnalysis = summaryMode
    ? {
        rankingMode: "intent-v1",
        unit: "decision",
        decisionCount: found.decisionCount,
        fused: found.fused,
        ...(found.weak ? { weak: true } : {}),
        ...(ambiguous ? { ambiguous: true } : {}),
        ...(abstained ? { abstained: true } : {}),
        coverage: Math.round(found.retrieval.coverage * 1000) / 1000,
        ...(found.retrieval.uncoveredTerms.length > 0
          ? { uncoveredTerms: found.retrieval.uncoveredTerms }
          : {}),
        ...(found.retrieval.otherScopes.count > 0
          ? { otherScopes: found.retrieval.otherScopes }
          : {}),
      }
    : {
        rankingMode: "intent-v1",
        unit: "decision",
        decisionCount: found.decisionCount,
        fused: found.fused,
        weak: found.weak,
        ambiguous,
        abstained,
        coverage: Math.round(found.retrieval.coverage * 1000) / 1000,
        uncoveredTerms: found.retrieval.uncoveredTerms,
        otherScopes: found.retrieval.otherScopes,
      };
  const truncated = offset + rows.length < found.retrieval.ranking.length;
  // A named file is read with kb_query; an ambiguous name needs a file chosen.
  const namesCode: NamedCode =
    shared.anchors.inferred.length > 0
      ? "file"
      : shared.anchors.ambiguous.length > 0
        ? "ambiguous"
        : undefined;
  const baseNotes =
    found.decisionCount === 0
      ? [EMPTY_KB_DECISION_NOTE]
      : found.cards.length === 0 && found.retrieval.ranking.length > 0
        ? [emptyPageNote(found.retrieval.ranking.length, offset)]
        : abstained
          ? [abstentionNote(namesCode)]
          : found.weak
            ? [weakDecisionNote(namesCode)]
            : undefined;
  const subjectsNote = cardSubjectsNote(found.subjects);
  const answerNotes = [
    ...(baseNotes ?? []),
    ...(subjectsNote ? [subjectsNote] : []),
    ...quarantineNotes,
  ];
  return {
    content: [{ type: "text", text }],
    structuredContent: leadWithAnswer({
      // A card whose statement the answer already quotes is cut to its
      // identity, score and reasons.
      results:
        fields === "full"
          ? await reloadFullEntities(prolog, rows)
          : slimAnsweredMatches(
              rows,
              answerLayer ? answerQuotedIds(answerLayer) : new Set<string>(),
            ).map(withoutFieldsOfLine),
      count: found.retrieval.ranking.length,
      returned: rows.length,
      ...(!summaryMode || truncated ? { truncated } : {}),
      queryAnalysis: {
        ...analysis,
        ...(compactHints !== undefined ? { hints: compactHints } : {}),
        ...(rerank ? { rerank } : {}),
        ...anchorAnalysis(shared.anchors),
      },
      ...(answerWithDoubts ? { answer: answerWithDoubts } : {}),
      ...(answerNotes.length > 0 ? { notes: answerNotes } : {}),
      ...(others ? { otherRules: others.rules } : {}),
      ...(nextActions.length > 0 || others
        ? {
            nextActions: distinctActions([
              ...nextActions,
              ...(others ? [others.nextAction] : []),
            ]),
          }
        : {}),
      ...shared.branchFields,
      ...(staleMeta !== undefined ? { meta: staleMeta } : {}),
    }),
  };
}

export async function executeSearch(
  input: SearchInput,
  context: OperationContext,
): Promise<OperationResult<SearchPayload>> {
  const {
    query,
    type,
    limit = 10,
    offset = 0,
    rankingMode = "intent-v1",
    semanticFacets,
    minScore,
    fields,
    answer,
  } = input;
  if (!query.trim()) {
    throw queryRefusal(
      "Search execution failed: query must be a non-empty string",
    );
  }
  // A file named by absolute path or with backslashes is the workspace's
  // own file, anchored like a relative one.
  const trimmedQuery = relativizeQuestionPaths(
    query.trim(),
    context.workspaceRoot,
  );
  validateEntityType(type);
  try {
    const prolog = requireProlog(context);
    const branch = context.branchAttachment?.kbBranch ?? null;
    const storeNotice = uncompiledSearchNotice(context);
    const branchFields = {
      branch,
      ...(storeNotice ? { branchStore: storeNotice } : {}),
    };
    const storeNote = storeNotice
      ? ` Note: ${storeNotice.detail} Run kibi sync before relying on search results.`
      : "";
    const intentMode =
      rankingMode === "intent-v1" ||
      semanticFacets !== undefined ||
      input.sourceLocations !== undefined;
    // A question that names code the KB records is searched as if its files
    // had been passed as sourceLocations.
    const anchors: SourceAnchors =
      intentMode && (input.sourceLocations?.length ?? 0) === 0
        ? inferSourceAnchors(context.workspaceRoot, trimmedQuery)
        : { inferred: [], ambiguous: [] };
    const sourceLocations =
      anchors.inferred.length > 0
        ? anchorLocations(anchors)
        : input.sourceLocations;
    // Requirements and ADRs are ranked as decisions; scenarios, tests, facts
    // and symbols are rows of their own only when the caller asks for them.
    if (intentMode && (type === undefined || type === "req" || type === "adr"))
      return await executeDecisionSearch(input, context, prolog, {
        query: trimmedQuery,
        storeNotice,
        branchFields,
        storeNote,
        anchors,
        sourceLocations,
      });
    if (intentMode) {
      const intentInput = {
        query: trimmedQuery,
        ...(type !== undefined ? { type } : {}),
        ...(semanticFacets !== undefined ? { semanticFacets } : {}),
        ...(sourceLocations !== undefined ? { sourceLocations } : {}),
        ...(minScore !== undefined ? { minScore } : {}),
      } as const;
      validateIntentSearchInput(intentInput);
      const intentResult = await executeIntentSearch(
        intentInput,
        prolog,
        context.workspaceRoot,
      );
      const paginated = paginateResults(intentResult.matches, limit, offset);
      const freshness =
        storeNotice === null
          ? await inspectQueryFreshness(context, prolog, {
              sourceFilterPaths: (sourceLocations ?? []).map((loc) => loc.path),
            })
          : UNKNOWN_FRESHNESS;
      const answerSyncState: "fresh" | "stale" | "unknown" =
        storeNotice !== null ? "stale" : freshness.state;
      // The answer layer summarizes the whole ranking, so it belongs to the
      // first page only.
      const answerLayer =
        (answer ?? true) && offset === 0 && intentResult.matches.length > 0
          ? await buildSearchAnswer(prolog, intentResult.matches, {
              workspaceRoot: context.workspaceRoot,
              branch: context.branchAttachment?.kbBranch ?? null,
              detail: fields === "full" ? "full" : "summary",
              syncState: answerSyncState,
              ...(intentResult.analysis.ambiguous ? { ambiguous: true } : {}),
              ...(storeNotice !== null
                ? { staleReasonCount: 1 }
                : freshness.state === "stale"
                  ? {
                      staleReasonCount: freshness.staleReasonCount,
                      staleWarningNote: freshness.note,
                    }
                  : {}),
            })
          : undefined;
      // The structured payload carries every row; the text is a short
      // human-readable digest instead of a second copy of the results.
      // A top match no requirement owns is said in the digest too, so the
      // governing list is never read as the top match's requirement.
      const topUngoverned = answerLayer?.ungoverned?.find(
        (entry) => entry.rank === 1,
      );
      const unlocatedPaths = questionPathsNotLocated(
        trimmedQuery,
        sourceLocations,
      );
      const abstained = intentResult.matches.length === 0;
      const nextActions = searchNextActions({
        query: trimmedQuery,
        type,
        abstained,
        listTitles:
          offset === 0 &&
          (intentResult.analysis.abstained ||
            (intentResult.analysis.topScore ?? 0) < WEAK_TOP_SCORE),
        unlocatedPaths,
        sourceLocations,
        anchors,
      });
      const staleOrStoreNote =
        storeNote || (freshness.state === "stale" ? ` ${freshness.note}` : "");
      const text = `${
        intentResult.matches.length === 0
          ? `No intent search results for '${trimmedQuery}' (abstained). No entity shares enough of the question's words: ask again in the words and language the KB is written in, or pass sourceLocations.`
          : `Found ${intentResult.matches.length} intent search results for '${trimmedQuery}'${intentResult.analysis.ambiguous ? " (top matches are close; confirm before relying on one)" : ""}. Top: ${paginated
              .slice(0, 5)
              .map((match) => topMatchLabel(match))
              .join(
                ", ",
              )}${answerLayer ? `. ${governingLabel(intentResult.analysis.ambiguous, answerLayer.governing.length)}: ${answerLayer.governing.map((req) => req.id).join(", ") || "none found"}` : ""}${topUngoverned ? ` (the top match ${topUngoverned.id} is linked to no requirement)` : ""}.`
      }${inferredAnchorHint(anchors)}${questionPathHint(unlocatedPaths)}${CONTRADICTION_QUESTION.test(trimmedQuery) ? CONTRADICTION_HINT : ""}${staleOrStoreNote}`;
      return {
        content: [{ type: "text", text }],
        structuredContent: leadWithAnswer({
          results: slimAnsweredMatches(
            await projectMatches(prolog, paginated, fields),
            answerLayer !== undefined && fields !== "full"
              ? answerQuotedIds(answerLayer)
              : new Set<string>(),
          ),
          count: intentResult.matches.length,
          returned: paginated.length,
          truncated: offset + paginated.length < intentResult.matches.length,
          queryAnalysis: withAnchorAnalysis(intentResult.analysis, anchors),
          ...(answerLayer ? { answer: answerLayer } : {}),
          ...(abstained ? { notes: [ABSTENTION_NOTE] } : {}),
          ...(nextActions.length > 0 ? { nextActions } : {}),
          ...branchFields,
          ...(freshness.state === "stale" ? { meta: freshness.meta } : {}),
        }),
      };
    }
    // Candidates are projected rows (no receipt histories or other large
    // structured properties); ports without the engine method run the same
    // bounded Prolog search through `query`.
    const entities = await loadSearchCandidates(
      prolog,
      {
        query: trimmedQuery,
        ...(type !== undefined ? { type } : {}),
      },
      context.signal,
    );
    const matches = await rankEntities(
      entities,
      trimmedQuery,
      context.workspaceRoot,
    );
    const paginated = paginateResults(matches, limit, offset);
    const freshness =
      storeNotice === null
        ? await inspectQueryFreshness(context, prolog, {
            sourceFilterPaths: [],
          })
        : UNKNOWN_FRESHNESS;
    const staleOrStoreNote =
      storeNote || (freshness.state === "stale" ? ` ${freshness.note}` : "");
    const text = `${
      matches.length === 0
        ? `No search results for '${trimmedQuery}'.`
        : `Found ${matches.length} search results for '${trimmedQuery}'. Showing ${paginated.length} (offset ${offset}, limit ${limit}): ${paginated
            .map(
              (match) =>
                `${String(match.entity.id ?? "")} [${match.reasons.join(", ")}]`,
            )
            .join(", ")}`
    }${staleOrStoreNote}`;
    return {
      content: [{ type: "text", text }],
      structuredContent: {
        results: await projectMatches(prolog, paginated, fields),
        count: matches.length,
        returned: paginated.length,
        truncated: offset + paginated.length < matches.length,
        ...branchFields,
        ...(freshness.state === "stale" ? { meta: freshness.meta } : {}),
      },
    };
  } catch (error) {
    throw executionFailure("Search", error);
  }
}

/**
 * `kb_status` itself: the status, plus the optional plugins that fit the
 * project. The operations that call `executeStatus` only for freshness do not
 * list the workspace for offers.
 */
export async function executeStatusWithPluginOffers(
  input: StatusInput,
  context: OperationContext,
): Promise<OperationResult<StatusPayload>> {
  const result = await executeStatus(input, context);
  const { notices, note } = await workspacePluginOfferReport(
    context.workspaceRoot,
  );
  if (note === null) return result;
  return {
    content: result.content.map((entry) => ({
      ...entry,
      text: `${entry.text}\n${note}`,
    })),
    structuredContent: {
      ...(result.structuredContent as StatusPayload),
      pluginOffers: notices,
    },
  };
}

export async function executeStatus(
  _input: StatusInput,
  context: OperationContext,
): Promise<OperationResult<StatusPayload>> {
  try {
    const attachment =
      context.branchAttachment ??
      resolveBranchAttachment(context.workspaceRoot);
    if ("error" in attachment) {
      throw new BranchResolutionFailure(attachment);
    }
    let payload: StatusPayload;
    const store = inspectBranchStore(
      context.workspaceRoot,
      attachment.kbBranch,
    );
    let engineStatus: StatusPayload["engineStatus"];
    let ownedEngine: EngineClient | undefined;
    if (store.state !== "healthy") {
      // Status is deliberately safe before first sync and during recovery. Starting
      // EngineClient would initialise (or attempt to repair) the store, which turns
      // a diagnostic read into an accidental mutation.
      payload = {
        branch: attachment.kbBranch,
        snapshotId: store.state === "missing" ? "missing" : "unavailable",
        syncedAt: null,
        dirty: true,
        syncState: "unknown",
        kbPath: store.path,
        lastSyncSource: "unavailable",
        staleReasons: [],
        staleReasonCount: 0,
      };
    } else
      try {
        // Prefer an injected or session-backed engine so MCP status shares the
        // same client as discovery tools. Only spawn an owned fallback when no
        // host session is available (CLI status without a live runtime port).
        let prolog = context.prolog;
        if (!prolog && context.ensureProlog) {
          prolog = await context.ensureProlog();
        }
        if (!prolog) {
          ownedEngine = new EngineClient({
            workspaceRoot: context.workspaceRoot,
            branch: attachment.kbBranch,
            timeout: 15_000,
          });
          prolog = ownedEngine;
        }
        payload = await runOperationJsonQuery<StatusPayload>(
          prolog,
          "status.pl",
          "status:kb_status_json(JsonString)",
          "Status execution",
          context.signal,
        );
        if (!isStatusPayload(payload)) {
          throw new Error("Status execution query returned an invalid payload");
        }
        // The Prolog status module sees the compiled directory key. The public
        // contract exposes the exact Git branch identity instead.
        payload = { ...payload, branch: attachment.kbBranch };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        engineStatus = {
          state: "unavailable",
          errorCode:
            error instanceof OperationJsonDecodeError
              ? error.code
              : error instanceof SwiplResolutionError
                ? error.code
                : "engine_status_unavailable",
          detail: message,
          recoveryRequired: false,
        };
        payload = {
          branch: attachment.kbBranch,
          snapshotId: "unavailable",
          syncedAt: null,
          dirty: true,
          syncState: "unknown",
          kbPath: store.path,
          lastSyncSource: "unavailable",
          staleReasons: [],
          staleReasonCount: 0,
        };
      } finally {
        await ownedEngine?.terminate();
      }
    const snapshotEvidence = await readWorkspaceSnapshot(context);
    // Prolog compares file times only. A fresh clone or a checkout rewrites
    // every mtime without changing a byte, so confirm each "newer" source
    // against the content hashes the last compilation recorded.
    const prologReasons = payload.staleReasons ?? [];
    const {
      confirmed,
      compilerReason,
      extractionReasons,
      untrackedReasons,
      missingShardReasons,
    } = collectHealthyStoreEvidence(
      context.workspaceRoot,
      store.path,
      prologReasons,
      store.state === "healthy",
    );
    const existingReasons = confirmed.kept;
    if (
      confirmed.dropped.length > 0 &&
      confirmed.kept.length === 0 &&
      payload.staleReasonsTruncated !== true &&
      payload.syncState === "stale"
    ) {
      payload = { ...payload, syncState: "fresh", dirty: false };
    }
    // A missing or empty store beside authored sources gets the one reason
    // whose remediation works (kibi sync); `kibi branch ensure` alone would
    // leave the store empty.
    const storeReason =
      uncompiledBranchStoreReason(
        context.workspaceRoot,
        store,
        attachment.kbBranch,
      ) ?? branchStoreReason(store);
    const storeUncompiled = storeReason?.code === BRANCH_STORE_NOT_COMPILED;
    const lockReason = storeLockJournalReason(store.path);
    // A stale-lock takeover heals itself; report it without making the KB stale.
    const takeoverNotice = storeLockTakeoverReason(store.path);
    // A duplicate-triple repair on attach has already fixed the store.
    const repairNotice = storeRepairReason(store.path);
    const notices = [
      ...(takeoverNotice ? [takeoverNotice] : []),
      ...(repairNotice ? [repairNotice] : []),
    ];
    // A status the engine could not give always carries its code and detail.
    const engineReason = engineStatus
      ? {
          code: engineStatus.errorCode as string,
          path: store.path,
          entityIds: [],
          detail: engineStatus.detail as string,
          // A missing or unusable SWI-Prolog is not fixed by restarting the
          // engine; point at the diagnostic that reports the resolution.
          remediation: {
            command_argv: (engineStatus.errorCode as string).startsWith(
              "swipl_",
            )
              ? ["kibi", "doctor"]
              : ["kibi", "engine", "stop"],
            applyRequired: false,
          },
        }
      : null;
    const staleReasons = sortReasons([
      ...existingReasons,
      ...(storeReason ? [storeReason] : []),
      ...(lockReason ? [lockReason] : []),
      ...(compilerReason ? [compilerReason] : []),
      ...extractionReasons,
      ...untrackedReasons,
      ...missingShardReasons,
      ...(engineReason ? [engineReason] : []),
    ]);
    const enrichedPayload: StatusPayload = {
      ...payload,
      // Source hashes can all match while the compilation itself is lossy, so
      // a compiler contract change alone makes the store stale.
      ...(compilerReason ? { syncState: "stale", dirty: true } : {}),
      // An authored source sync cannot extract leaves its entities out of
      // the store, so the KB is not current until the file is fixed.
      ...(extractionReasons.length > 0 || untrackedReasons.length > 0
        ? { syncState: "stale", dirty: true }
        : {}),
      // A deleted relationship shard leaves stale edges in RDF until sync runs.
      ...(missingShardReasons.length > 0
        ? { syncState: "stale", dirty: true }
        : {}),
      // A missing or empty store has no stale file to report, yet nothing in
      // it is current: the authored sources were never compiled. (A missing
      // store without authored sources, and an unreadable or incomplete one,
      // stay "unknown".)
      ...(storeUncompiled ? { syncState: "stale", dirty: true } : {}),
      branchAttachment: attachment,
      branchStore: store,
      // The session brief every host opens with, for an agent whose host
      // has no Kibi plugin and only calls kb_status.
      sessionBrief: sessionBriefFor(attachment.noGit !== undefined),
      // Only a workspace without Git says so: a repository's status is
      // unchanged.
      ...(attachment.noGit !== undefined
        ? {
            versionControl: (
              noGitRepositoryDiagnostic(attachment) as NoGitRepositoryDiagnostic
            ).detail,
          }
        : {}),
      ...(notices.length > 0 ? { notices } : {}),
      ...(engineStatus ? { engineStatus } : {}),
      staleReasons,
      staleReasonCount: staleReasons.length,
      staleReasonsTruncated: false,
      proofSnapshot: snapshotEvidence.available
        ? snapshotEvidence.snapshot.hash
        : "unknown",
      proofSnapshotAvailable: snapshotEvidence.available,
      ...(snapshotEvidence.available
        ? {
            proofSnapshotDirty: snapshotEvidence.snapshot.dirty,
            proofSnapshotFileCount: snapshotEvidence.snapshot.fileCount,
            proofSnapshotVersion: snapshotEvidence.snapshot.version,
            proofSnapshotChanges: snapshotEvidence.snapshot.changes ?? [],
            proofSnapshotChangeCount:
              snapshotEvidence.snapshot.changeCount ?? 0,
            proofSnapshotChangesTruncated:
              snapshotEvidence.snapshot.changesTruncated ?? false,
          }
        : { proofSnapshotError: snapshotEvidence.error }),
    };
    const schemaStatus = readMigrationConfigStatus(context.workspaceRoot);
    // A schema upgrade plans the source rewrites kibi migrate performs with
    // it; the planner loads only when an upgrade is due.
    const sourcePlanner = schemaStatus.needsMigration
      ? (await import("../../operations/migration/schema6.js"))
          .buildSchema6MigrationFragment
      : undefined;
    const migrationPlan = buildActionsFromStatus({
      workspaceRoot: context.workspaceRoot,
      branchAttachment: attachment,
      branchStore: store,
      staleReasons,
      proofSnapshotAvailable: snapshotEvidence.available,
      ...(snapshotEvidence.available
        ? { proofSnapshotDirty: snapshotEvidence.snapshot.dirty }
        : {}),
      kbSnapshotId: payload.snapshotId,
      workspaceSnapshot: snapshotEvidence.available
        ? snapshotEvidence.snapshot.hash
        : null,
      configStatus: schemaStatus,
      ...(sourcePlanner !== undefined
        ? {
            planSchemaUpgradeSources: (currentSchemaVersion: number | null) =>
              sourcePlanner({
                workspaceRoot: context.workspaceRoot,
                currentSchemaVersion,
              }),
          }
        : {}),
    });
    const listed = context.fs?.glob
      ? await context.fs.glob(
          [
            ".kb/requirements/**/*.md",
            ".kb/scenarios/**/*.md",
            ".kb/tests/**/*.md",
            ".kb/adrs/**/*.md",
            ".kb/adr/**/*.md",
            ".kb/flags/**/*.md",
            ".kb/events/**/*.md",
            ".kb/facts/**/*.md",
          ],
          { cwd: context.workspaceRoot },
        )
      : [];
    const bootstrapSourceFiles = Array.isArray(listed) ? listed : [];
    const bootstrapActivation = await classifyActivation(
      context,
      bootstrapSourceFiles,
    );
    const incompleteApplications: Readonly<Record<string, unknown>>[] = [];
    if (context.fs?.glob) {
      // Scope the scan to recovery itself: workspace globs intentionally exclude
      // compiled and recovery internals from source discovery.
      const recoveryRoot = path.join(context.workspaceRoot, ".kb", "recovery");
      const journals = await context.fs.glob(["bootstrap-*.json"], {
        cwd: recoveryRoot,
      });
      for (const journalPath of journals) {
        try {
          const journal = JSON.parse(
            await context.fs.readFile(path.resolve(recoveryRoot, journalPath)),
          );
          if (
            journal.kind === "bootstrap" &&
            ["rejected", "repair_required", "applying"].includes(journal.state)
          )
            incompleteApplications.push({
              journalId: path.basename(journalPath, ".json"),
              state: journal.state,
              appliedActions:
                journal.results?.filter(
                  (row: { outcome?: string }) => row.outcome === "applied",
                ).length ?? 0,
              failedActions:
                journal.results?.filter(
                  (row: { outcome?: string }) => row.outcome === "failed",
                ) ?? [],
              nextOperation:
                journal.state === "rejected"
                  ? "kb_plan_bootstrap"
                  : "kb_apply_plan",
            });
        } catch (error) {
          incompleteApplications.push({
            journalId: path.basename(journalPath, ".json"),
            state: "unreadable",
            detail: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }
    const statusWithPlan: StatusPayload = {
      ...enrichedPayload,
      schemaStatus,
      migrationPlan,
      bootstrap: {
        ...(incompleteApplications.length > 0
          ? { incompleteApplications }
          : {}),
        activationState: bootstrapActivation.activationState,
        activationMode: bootstrapActivation.activationMode,
        planEligible:
          bootstrapActivation.activationState === "root_active_thin" &&
          !bootstrapActivation.applyBlocked,
        reason: bootstrapActivation.reason,
        nextAction:
          bootstrapActivation.nextOperation !== undefined
            ? {
                operation: bootstrapActivation.nextOperation,
                reason: bootstrapActivation.reason,
                required: true,
              }
            : bootstrapActivation.activationState === "root_uninitialized"
              ? {
                  operation: "kibi init",
                  reason: bootstrapActivation.reason,
                  required: true,
                }
              : bootstrapActivation.activationState === "root_partial"
                ? {
                    operation: "kibi doctor",
                    reason: bootstrapActivation.reason,
                    required: true,
                  }
                : bootstrapActivation.activationState === "vendored_only"
                  ? {
                      operation: "move-to-project-root",
                      reason: bootstrapActivation.reason,
                      required: true,
                    }
                  : bootstrapActivation.activationState === "root_active_thin"
                    ? {
                        operation: "kb_plan_bootstrap",
                        reason: bootstrapActivation.reason,
                        required: true,
                      }
                    : {
                        operation: "continue-kibi-workflow",
                        reason: bootstrapActivation.reason,
                        required: false,
                      },
      },
    };
    return {
      content: [
        {
          type: "text",
          text: `Branch ${payload.branch} is ${enrichedPayload.syncState} (snapshot ${payload.snapshotId}, dirty=${enrichedPayload.dirty}, proofSnapshot=${enrichedPayload.proofSnapshot})${storeUncompiled ? `. Blocking: ${String((storeReason as NonNullable<typeof storeReason>).detail)} Run kibi sync.` : ""}${notices.map((notice) => `. Note: ${String(notice.detail)}`).join("")}`,
        },
      ],
      structuredContent: statusWithPlan,
    };
  } catch (error) {
    // A coded refusal reaches the caller with its code and its own message.
    throw executionFailure("Status", error);
  }
}
