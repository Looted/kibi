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

import * as path from "node:path";
import { withRollback } from "@getkibi/agent-core/assumptions";
import { contradictedCodeNote } from "@getkibi/agent-core/code-drift";
import { stagedGeneratedPaths } from "@getkibi/agent-core/generated-sources";
import {
  type KibiLevel,
  kibiLevelInSettings,
  readKibiLevel,
} from "@getkibi/agent-core/kibi-level";
import type { SourceAnalysisResult } from "@getkibi/plugin-sdk";
import {
  redactCredentialValues,
  stagedCredentialViolations,
} from "../credential-values.js";
import { EngineClient } from "../engine.js";
import { getPrologTimeoutMs } from "../env.js";
import { extractFromManifestString } from "../extractors/manifest.js";
import {
  type ExtractionResult,
  extractFromMarkdownString,
} from "../extractors/markdown.js";
import {
  type CommitWarning,
  readCommitWarningConfig,
  renderCommitWarnings,
  stagedWeakeningWarnings,
} from "../operations/proof/replay-base-commit.js";
import {
  createMaintenanceSourceAnalysisService,
  fingerprintMaintenanceSourceSet,
  readSnapshotSourceConfig,
} from "../plugins/maintenance-source-analysis.js";
import {
  type SourceChangeAnalysis,
  analyzeSourceChanges,
  assertSourceAnalysisGate,
  partialAnalysisReviews,
} from "../plugins/source-change-analysis.js";
import { PrologProcess } from "../prolog.js";
import {
  escapeAtom,
  normalizeEntityId,
  parseAtomList,
  parseTriples,
  parseViolationRows,
} from "../prolog/codec.js";
import {
  createSemanticReviewDiagnostics,
  createSymbolGranularityDiagnostics,
  createSymbolQualityDiagnostics,
  hasBlockingImpactDiagnostics,
} from "../public/impact-diagnostics.js";
import type { QualityDiagnostic } from "../public/impact-diagnostics.js";
import { createDeadReceiptDiagnostics } from "../public/impact/dead-receipts.js";
import { createDecisionGateDiagnostics } from "../public/impact/decision-gate.js";
import {
  createFirmEditGateDiagnostics,
  firmEditReviewPlan,
  treeAssumptions,
  treeCodeContradictions,
} from "../public/impact/firm-edit-gate.js";
import { stagedFirmEditGateOptions } from "../public/impact/firm-edit-staged.js";
import { readImpactManifestResults } from "../public/impact/manifest.js";
import {
  mergeInheritsKnowledge,
  readBaseKnowledgeForSnapshot,
  siblingReviewListing,
} from "../public/impact/sibling-rules-range.js";
import {
  createSiblingRuleDiagnostics,
  renamedFilesOf,
  siblingCodeReader,
} from "../public/impact/sibling-rules.js";
import { executeCheck } from "../public/operations/check-executor.js";
import { reportOpenAssumptionsToCi } from "../public/operations/code-contradictions.js";
import {
  AGENT_REQUIREMENT_UNAPPROVED_IMPLEMENTED_RULE,
  EVIDENCE_FLOOR_RULE,
} from "../public/operations/evidence-floor.js";
import { tagBlocks } from "../public/operations/finding-blocks.js";
import type { MigrationPlan } from "../public/operations/migration-plan.js";
import { nodeFilesystem, nodeGit } from "../public/operations/node-ports.js";
import {
  quarantineViolations,
  recordedQuarantine,
} from "../public/operations/source-quarantine.js";
import type { SymbolDebt } from "../public/operations/symbol-debt.js";
import { refreshDetachedSnapshot } from "../runtime/detached-snapshot.js";
import { collectDecisions } from "../signoff/collect.js";
import {
  DECISION_APPROVALS_DIR,
  readApprovals,
} from "../signoff/decision-approvals.js";
import { amendsRootCommit } from "../traceability/commit-amend.js";
import { createEarlyWork } from "../traceability/early-work.js";
import {
  KIBI_SYMBOLS_MANIFEST_PATH,
  type KibiEntityType,
  type KibiImpactEvidence,
  type KibiImpactSymbolsManifestFileDetail,
} from "../traceability/evidence-model.js";
import { captureStagedSnapshot } from "../traceability/git-change-snapshot.js";
import {
  type StagedFile,
  supportedStagedFiles,
} from "../traceability/git-staged.js";
import {
  evaluateImpactReview,
  fingerprintImpactEvaluator,
  hasValidBaseImpactPolicy,
} from "../traceability/impact-evaluator.js";
import { IMPACT_REVIEW_PATH } from "../traceability/impact-review.js";
import { validateStagedMarkdown } from "../traceability/markdown-validate.js";
import {
  type MergeDroppedLinkWarning,
  judgeMergeDroppedRecords,
  mergeDroppedSymbolRecords,
} from "../traceability/merge-dropped-links.js";
import {
  type OwnerFinding,
  collectOwnerFindings,
  coveringTests,
  formatOwnerFindings,
  withoutOwnedCauses,
} from "../traceability/owner-findings.js";
import { projectionCacheLocation } from "../traceability/projection-cache.js";
import {
  SnapshotDanglingRelationshipError,
  readBaseSnapshotKnowledge,
  readSnapshotKnowledge,
} from "../traceability/snapshot-knowledge.js";
import {
  collectIntroducedConsistencyViolations,
  formatConsistencyViolations,
  stagesKnowledge,
} from "../traceability/staged-consistency.js";
import { danglingViolations } from "../traceability/staged-dangling.js";
import {
  type DeclarationSource,
  declarationSpanKey,
  declarationsInChange,
  judgedByCommit,
} from "../traceability/staged-declaration-change.js";
import {
  type AmbiguousManifestEntry,
  type KibiImpactDiagnostic,
  collectStagedKibiDiagnostics,
  createAmbiguousManifestEntryDiagnostics,
  createPendingSymbolDiagnostics,
  pendingSymbolBlockers,
} from "../traceability/staged-diagnostics.js";
import {
  collectIntroducedEntityContextViolations,
  collectStagedSupersedesReasonViolations,
} from "../traceability/staged-entity-context.js";
import { createStagedEntityIdStyleDiagnostics } from "../traceability/staged-entity-id-style.js";
import {
  addedRequirementIds,
  collectStagedDomainCoverageViolations,
  collectStagedEvidenceFloorViolations,
  floorChangedRequirementIds,
  partitionStagedFloorFindings,
  stagedRequirementIds,
  stagedRequirementProofRules,
} from "../traceability/staged-evidence-floor.js";
import {
  type StagedFileCoverageResult,
  analyzeStagedFileCoverage,
} from "../traceability/staged-file-coverage.js";
import {
  classifyKibiImpactEvidence,
  isBehaviorSourceEdit,
} from "../traceability/staged-impact-contract.js";
import {
  stagedInventoryDriftViolations,
  stagedStatementDriftViolations,
} from "../traceability/staged-inventory-drift.js";
import { manifestLayoutViolations } from "../traceability/staged-manifest-layout.js";
import { stagedCommitCarriesMigration } from "../traceability/staged-migration.js";
import {
  readTreeManifest,
  stagedRequirementRules,
} from "../traceability/staged-requirement-rules.js";
import {
  type StagedSymbolsBaseSource,
  assessStagedSymbolsManifest,
  collectStagedAuthoredSymbolsManifestEvidence,
} from "../traceability/staged-symbols-manifest.js";
import { stagedTitleViolations } from "../traceability/staged-title-rules.js";
import {
  type ManifestLookup,
  createManifestLookupSentinelKey,
  extractSymbolsFromStagedFileAsync,
  partialAnalysisSymbolsUsable,
} from "../traceability/symbol-extract.js";
import {
  cleanupTempKb,
  consultOverlay,
  createOverlayFacts,
  projectStagedEntities,
  projectedTempKb,
  symbolProjection,
} from "../traceability/temp-kb.js";
import {
  changedMacroPlaces,
  describeMacroPlaces,
} from "../traceability/unread-macro-places.js";
import {
  formatCoverageViolations,
  formatViolations as formatStagedViolations,
  validateStagedSymbolCoverage,
  validateStagedSymbols,
} from "../traceability/validate.js";
import { ensureBranchStoreCompiled } from "../utils/auto-compile.js";
import { resolveReadBranchAttachment } from "../utils/branch-resolver.js";
import { readKbManifest } from "../utils/kb-manifest.js";
import { CANONICAL_ENTITY_PATHS, isEntityLanePath } from "../utils/kb-paths.js";
import { safeCleanupProlog } from "../utils/prolog-cleanup.js";
import { type Violation, layerRunsAtLevel } from "../utils/rule-registry.js";
import { getSchemaVersionStatus } from "../utils/schema-version.js";
import { refuseWithoutGit } from "../vcs/git-boundary.js";

export type { Violation };

export interface CheckOptions {
  fix?: boolean;
  kbPath?: string;
  rules?: string; // comma separated allowlist
  staged?: boolean;
  minLinks?: string | number;
  dryRun?: boolean;
  format?: "text" | "json";
  freshEvidence?: boolean;
  /** List the unrecorded declarations per file, not only their count. */
  symbolDebt?: boolean;
}

function getMatchGroup(
  match: RegExpMatchArray | null,
  index = 1,
): string | null {
  return match?.[index] ?? null;
}

export function buildManifestLookup(
  stagedFiles: StagedFile[],
  snapshotEntities: readonly ExtractionResult[],
): {
  manifestLookup: ManifestLookup;
  manifestResults: ExtractionResult[];
  authoredSymbolResults: ExtractionResult[];
  stagedAuthoredSymbolResults: ExtractionResult[];
  ambiguousManifestEntries: ReadonlyMap<string, AmbiguousManifestEntry>;
} {
  const manifestLookup: ManifestLookup = new Map();
  const manifestResults: ExtractionResult[] = [];
  const authoredSymbolResults: ExtractionResult[] = [];
  const stagedAuthoredSymbolResults: ExtractionResult[] = [];

  const makeLookupKey = (entry: ExtractionResult): string => {
    if (entry.entity.id) return `id:${entry.entity.id}`;
    return `fallback:${entry.sourceFile ?? entry.entity.source}\u0000${entry.entity.title}`;
  };

  const authoredSymbolIndexByKey = new Map<string, number>();
  const manifestResultIndexByKey = new Map<string, number>();
  const stagedAuthoredSymbolIndexByKey = new Map<string, number>();

  const upsertResult = (
    results: ExtractionResult[],
    indexByKey: Map<string, number>,
    result: ExtractionResult,
    preferNew = false,
  ): void => {
    const key = makeLookupKey(result);
    const existingIndex = indexByKey.get(key);
    if (existingIndex === undefined) {
      indexByKey.set(key, results.length);
      results.push(result);
      return;
    }
    if (preferNew) {
      results[existingIndex] = result;
    }
  };

  // Authored ownership comes exclusively from the captured index tree.
  // A sentinel prevents symbol extraction from consulting working-tree manifests.
  manifestLookup.set(
    createManifestLookupSentinelKey(CANONICAL_ENTITY_PATHS.symbols),
    { id: CANONICAL_ENTITY_PATHS.symbols },
  );
  const idsByLocator = new Map<string, string[]>();
  const ambiguousManifestEntries = new Map<string, AmbiguousManifestEntry>();
  for (const entry of snapshotEntities.filter(
    (entry) => entry.entity.type === "symbol",
  )) {
    upsertResult(authoredSymbolResults, authoredSymbolIndexByKey, entry);
    const sourceFile = entry.sourceFile || entry.entity.source;
    if (!sourceFile) continue;
    const key = `${sourceFile}:${entry.entity.title}`;
    const ids = idsByLocator.get(key) ?? [];
    ids.push(entry.entity.id);
    idsByLocator.set(key, ids);
    if (ids.length > 1) {
      manifestLookup.delete(key);
      ambiguousManifestEntries.set(key, {
        sourceFile,
        title: entry.entity.title,
        ids: [...ids].sort(),
      });
      continue;
    }
    manifestLookup.set(key, {
      id: entry.entity.id,
      relationships: entry.relationships
        .filter((r) =>
          ["implements", "covered_by", "executable_for"].includes(r.type),
        )
        .map((r) => ({ type: r.type, to: r.to })),
    });
  }

  const stagedManifestFiles = stagedFiles.filter(
    (file): file is StagedFile & { content: string } =>
      file.content !== undefined &&
      (file.path === CANONICAL_ENTITY_PATHS.symbols ||
        file.path === ".kb/symbols.yml"),
  );

  for (const manifestFile of stagedManifestFiles) {
    manifestLookup.set(createManifestLookupSentinelKey(manifestFile.path), {
      id: manifestFile.path,
      relationships: [],
    });

    try {
      const entries = extractFromManifestString(
        manifestFile.content,
        manifestFile.path,
      );
      for (const entry of entries) {
        upsertResult(manifestResults, manifestResultIndexByKey, entry, true);
        upsertResult(
          authoredSymbolResults,
          authoredSymbolIndexByKey,
          entry,
          true,
        );
        upsertResult(
          stagedAuthoredSymbolResults,
          stagedAuthoredSymbolIndexByKey,
          entry,
        );
      }
    } catch {
      // Ignore manifest parsing errors
    }
  }

  return {
    manifestLookup,
    manifestResults,
    authoredSymbolResults,
    stagedAuthoredSymbolResults,
    ambiguousManifestEntries,
  };
}

const KIBI_ENTITY_TYPES = new Set<KibiEntityType>([
  "req",
  "scenario",
  "test",
  "adr",
  "flag",
  "event",
  "symbol",
  "fact",
]);

export function isKibiEntityType(value: string): value is KibiEntityType {
  return KIBI_ENTITY_TYPES.has(value as KibiEntityType);
}

/** Whether a path is a test file or lies under a `tests/` folder. */
export function isTestOnlySourcePath(filePath: string): boolean {
  return /(^|\/)tests\/|\.(test|spec)\.[jt]sx?$/.test(filePath);
}

export function formatStagedKibiDiagnostics(
  diagnostics: KibiImpactDiagnostic[],
): string {
  return diagnostics
    .map((diagnostic) => {
      const lines = [
        `[${diagnostic.severity.toUpperCase()} ${diagnostic.id}] ${diagnostic.message}`,
      ];
      if (diagnostic.files.length > 0) {
        lines.push(`  Files: ${diagnostic.files.join(", ")}`);
      }
      for (const detail of diagnostic.details ?? []) {
        lines.push(`  Detail: ${detail}`);
      }
      if (diagnostic.docs.length > 0) {
        lines.push(`  Docs: ${diagnostic.docs.join(", ")}`);
      }
      lines.push(`  Suggestion: ${diagnostic.suggestion}`);
      return lines.join("\n");
    })
    .join("\n\n");
}

export function formatQualityDiagnostics(
  diagnostics: readonly QualityDiagnostic[],
): string {
  if (diagnostics.length === 0) {
    return "";
  }

  const details = diagnostics.map((diagnostic) => {
    const lines = [
      `[${diagnostic.severity.toUpperCase()} ${diagnostic.id}] ${diagnostic.message}`,
    ];
    if (diagnostic.entityId !== undefined) {
      lines.push(`  Entity: ${diagnostic.entityId}`);
    }
    if (diagnostic.files !== undefined && diagnostic.files.length > 0) {
      lines.push(`  Files: ${diagnostic.files.join(", ")}`);
    }
    if (diagnostic.docs !== undefined && diagnostic.docs.length > 0) {
      lines.push(`  Docs: ${diagnostic.docs.join(", ")}`);
    }
    lines.push(`  Blocking: ${diagnostic.blocking ? "yes" : "no"}`);
    lines.push(`  Suggestion: ${diagnostic.suggestion}`);
    return lines.join("\n");
  });

  return `Quality diagnostics (${diagnostics.length}):\n${details.join("\n\n")}`;
}

export function printStructuredCheckResult(input: {
  violations: readonly Violation[];
  qualityDiagnostics: readonly QualityDiagnostic[];
  diagnostics?: readonly Readonly<{
    category?: string;
    severity?: string;
    message?: string;
    suggestion?: string;
  }>[];
  migrationPlan?: MigrationPlan | undefined;
  symbolDebt?: SymbolDebt | undefined;
}): void {
  console.log(
    JSON.stringify({
      structuredContent: {
        violations: input.violations,
        count: input.violations.length,
        diagnostics: input.diagnostics ?? [],
        qualityDiagnostics: input.qualityDiagnostics,
        // The same migration plan kb_check returns, so the CLI and MCP agree
        // (JSON leaves the key out when there is none).
        migrationPlan: input.migrationPlan,
        symbolDebt: input.symbolDebt,
      },
    }),
  );
}

/** Read the Kibi level from an immutable Git tree (`package.json`, else `.kb/setup.json`). */
function readSnapshotKibiLevel(
  snapshot: { readGit(args: readonly string[]): Buffer },
  tree: string,
  fallback: () => KibiLevel,
): KibiLevel {
  const readTreeJson = (file: string): string | undefined => {
    try {
      const raw = snapshot
        .readGit(["show", `${tree}:${file}`])
        .toString("utf8");
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null) return raw;
    } catch {
      // A tree without the file, or with text that is no JSON, records no level.
    }
    return undefined;
  };
  const pkg = readTreeJson("package.json");
  // rationale: only the level of the result is read, and a source that is
  // not "setup.json" parses the text as a package.json whatever it is.
  // Stryker disable next-line StringLiteral
  if (pkg !== undefined) return kibiLevelInSettings(pkg, "package.json").level;
  const setup = readTreeJson(".kb/setup.json");
  if (setup !== undefined)
    return kibiLevelInSettings(setup, "setup.json").level;
  return fallback();
}

const countFormat = new Intl.NumberFormat("en-US");

/**
 * The text check's one sentence on declarations without a symbol record,
 * or nothing when there are none. It names the flag that lists them.
 */
export function formatSymbolDebtCount(debt: SymbolDebt | undefined): string {
  if (debt === undefined || debt.total === 0) return "";
  const declarations = `${countFormat.format(debt.total)} unrecorded declaration${debt.total === 1 ? "" : "s"}`;
  const files = `${countFormat.format(debt.fileCount)} file${debt.fileCount === 1 ? "" : "s"}`;
  return `${declarations} in ${files} ${debt.total === 1 ? "does" : "do"} not block (kibi check --symbol-debt lists them).`;
}

/**
 * The per-file list of declarations without a symbol record, printed only
 * when kibi check --symbol-debt asked for it; nothing otherwise.
 */
export function formatSymbolDebt(debt: SymbolDebt | undefined): string {
  if (debt?.files === undefined || debt.total === 0) return "";
  return [
    `Symbol records (not blocking): ${debt.total} unrecorded declaration(s) in ${debt.fileCount} file(s) that have symbol records. A commit is judged on them only when it adds or changes them.`,
    ...debt.files.map(
      (file) =>
        `  ${file.path} (${file.unrecorded.length}): ${file.unrecorded.join(", ")}`,
    ),
  ].join("\n");
}

/**
 * The verdict of a passing full check on one line: the rules evaluated and
 * the non-blocking symbol debt as a count.
 */
export function formatCheckPassLine(
  ruleCount: number,
  debt: SymbolDebt | undefined,
): string {
  const debtCount = formatSymbolDebtCount(debt);
  return `✓ No violations. ${countFormat.format(ruleCount)} rule${ruleCount === 1 ? "" : "s"}.${debtCount.length > 0 ? ` ${debtCount}` : ""}`;
}

export function formatStagedCoverage(result: StagedFileCoverageResult): string {
  const counts = {
    symbol: result.files.filter((file) => file.analysisDepth === "symbol")
      .length,
    metadata: result.files.filter((file) => file.analysisDepth === "metadata")
      .length,
    file: result.files.filter((file) => file.analysisDepth === "file").length,
    skipped: result.files.filter((file) => file.disposition === "skipped")
      .length,
  };
  const lines = [
    `Staged files: ${result.files.length} total; ${counts.symbol} symbol-level; ${counts.metadata} metadata; ${counts.file} file-level; ${counts.skipped} skipped.`,
  ];
  for (const file of result.files) {
    const details: string[] = [file.analysisDepth, file.disposition];
    if (file.reason) details.push(file.reason);
    if (file.requirementIds.length > 0) {
      details.push(`requirements: ${file.requirementIds.join(", ")}`);
    }
    if (file.evidencePaths.length > 0) {
      details.push(`evidence: ${file.evidencePaths.join(", ")}`);
    }
    lines.push(`  ${file.status} ${file.path} [${details.join("; ")}]`);
  }
  if (result.diagnostics.length > 0) {
    lines.push(
      "",
      `Advisory staged-file diagnostics (${result.diagnostics.length}):`,
    );
    for (const diagnostic of result.diagnostics) {
      lines.push(`  [${diagnostic.id}] ${diagnostic.message}`);
      lines.push(`    Suggestion: ${diagnostic.suggestion}`);
    }
  }
  return lines.join("\n");
}

/** A staged file's symbol gaps that the commit did not cause. */
export interface InheritedSymbolGaps {
  path: string;
  unrecorded: ReadonlyArray<{ title: string; line: number }>;
  orphaned: readonly string[];
}

/**
 * The staged gate's findings, each saying what it stops: a violation, or a
 * blocking diagnostic, refuses the commit; any other diagnostic is advice.
 */
export function tagStagedFindings(
  violations: readonly unknown[],
  diagnostics: readonly unknown[],
  qualityDiagnostics: readonly unknown[],
): {
  violations: object[];
  count: number;
  diagnostics: object[];
  qualityDiagnostics: object[];
} {
  return {
    violations: tagBlocks(violations as object[], "commit", true),
    count: violations.length,
    diagnostics: tagBlocks(diagnostics as object[], "commit"),
    qualityDiagnostics: tagBlocks(qualityDiagnostics as object[], "commit"),
  };
}

/** Text to print, with any issued key it quotes replaced. */
function withoutKeys(text: string): string {
  return redactCredentialValues(text, "<redacted>", "text");
}

export function printStagedResult(input: {
  format: "text" | "json" | undefined;
  coverage: StagedFileCoverageResult | null;
  violations?: readonly unknown[];
  qualityDiagnostics?: readonly unknown[];
  messages?: readonly string[];
  operationalError?: string;
  inheritedSymbolGaps?: readonly InheritedSymbolGaps[];
  ownerFindings?: readonly OwnerFinding[];
  /** Warnings that never block the commit, listed for integrations. */
  advisories?: readonly object[];
}): void {
  const violations = input.violations ?? [];
  const qualityDiagnostics = input.qualityDiagnostics ?? [];
  if (input.format === "json") {
    const coverageDiagnostics = input.coverage?.diagnostics ?? [];
    // A staged file's path can hold an issued key; no line of this repeats it.
    const printed = {
      structuredContent: {
        ...tagStagedFindings(
          violations,
          coverageDiagnostics,
          qualityDiagnostics,
        ),
        staged: input.coverage,
        // JSON leaves the key out when no firm edit is unreviewed.
        firmEditReviewPlan: firmEditReviewPlan([
          ...coverageDiagnostics,
          ...qualityDiagnostics,
        ] as readonly object[]),
        messages: input.messages ?? [],
        ...(input.ownerFindings !== undefined && input.ownerFindings.length > 0
          ? { ownerFindings: input.ownerFindings }
          : {}),
        ...(input.inheritedSymbolGaps
          ? { inheritedSymbolGaps: input.inheritedSymbolGaps }
          : {}),
        ...(input.advisories !== undefined && input.advisories.length > 0
          ? { advisories: tagBlocks(input.advisories, "commit") }
          : {}),
        ...(input.operationalError
          ? { operationalError: input.operationalError }
          : {}),
      },
    };
    console.log(
      JSON.stringify(
        redactCredentialValues(
          // What JSON leaves out stays out of what is walked.
          JSON.parse(JSON.stringify(printed)),
          "<redacted>",
          "text",
        ),
      ),
    );
    return;
  }
  if (input.coverage)
    console.log(withoutKeys(formatStagedCoverage(input.coverage)));
  for (const message of input.messages ?? []) console.log(withoutKeys(message));
  if (input.operationalError)
    console.error(withoutKeys(input.operationalError));
}

export function clearResolvedImpactReviewAdvisories(
  coverage: StagedFileCoverageResult,
): void {
  const transport = coverage.files.find(
    (file) => file.path === IMPACT_REVIEW_PATH,
  );
  const plainTransportChange =
    transport !== undefined &&
    (transport.status === "A" || transport.status === "M") &&
    transport.oldPath === undefined;
  const reviewedPaths = new Set(
    coverage.files
      .filter((file) => file.path !== IMPACT_REVIEW_PATH)
      .map((file) => file.path),
  );

  coverage.diagnostics = coverage.diagnostics.filter((diagnostic) => {
    if (
      diagnostic.id === "staged_file_impact_review_needed" &&
      reviewedPaths.has(diagnostic.path)
    ) {
      return false;
    }
    return !(
      diagnostic.id === "staged_file_ownership_missing" &&
      diagnostic.path === IMPACT_REVIEW_PATH &&
      plainTransportChange
    );
  });
}

/** An impact review, whose refusal also names the places `named` lists. */
function evaluateNamingPlaces(
  named: string,
  ...args: Parameters<typeof evaluateImpactReview>
): ReturnType<typeof evaluateImpactReview> {
  try {
    return evaluateImpactReview(...args);
  } catch (error) {
    if (error instanceof Error) error.message += named;
    throw error;
  }
}

export function noValidatedSymbolsMessage(
  sourceAnalysis: ReadonlyMap<string, SourceChangeAnalysis>,
): string {
  const partialFiles = [...sourceAnalysis.values()].flatMap((analysis) => {
    const partialSide = [analysis.before, analysis.after].find(
      (side) => side?.status === "partial",
    );
    if (!partialSide) return [];
    const provider = partialSide.providerId
      ? ` via ${partialSide.providerId}`
      : "";
    return [`${analysis.path}${provider}`];
  });
  if (partialFiles.length > 0) {
    return `Partial source analysis was reviewed for ${partialFiles.join(", ")}; the staged change touches no declaration the analyzer placed and no staged entity.`;
  }
  return "No exported symbols or staged entities found in staged files.";
}

/** The Baseline-style line naming records changed only by a migration. */
export function migrationOnlyNote(entityIds: readonly string[]): string {
  const shown = entityIds.slice(0, 5).join(", ");
  const more = entityIds.length > 5 ? ` and ${entityIds.length - 5} more` : "";
  return `Migration commit: ${entityIds.length} symbol record(s) changed only by kibi migrate (legacy-link marks, review:context-missing tags) are not judged as changed by this commit: ${shown}${more}. Run kibi check for the full report.`;
}

/**
 * A staged file's gaps that the commit did not cause: unchanged
 * declarations without a record, and untouched records whose declaration is
 * gone. Nothing when the file has none.
 */
export function inheritedSymbolGapsOf(
  detail: KibiImpactSymbolsManifestFileDetail,
): InheritedSymbolGaps | undefined {
  const inherited = detail.inherited;
  if (inherited === undefined) return undefined;
  if (inherited.missing.length === 0 && inherited.extra.length === 0)
    return undefined;
  return {
    path: detail.path,
    unrecorded: inherited.missing,
    orphaned: inherited.extra,
  };
}

/** The Baseline-style line for a staged file's inherited gaps. */
export function inheritedSymbolGapsNote(gaps: InheritedSymbolGaps): string {
  const parts = [
    ...(gaps.unrecorded.length > 0
      ? [
          `${gaps.unrecorded.length} declaration(s) without a .kb/symbols.yaml record that this commit did not add or change`,
        ]
      : []),
    ...(gaps.orphaned.length > 0
      ? [
          `${gaps.orphaned.length} record(s) whose declaration was already gone before this commit`,
        ]
      : []),
  ];
  return `Symbol records: ${gaps.path} has ${parts.join(" and ")}. They are not judged by this commit and no action is required. Run kibi check for the list.`;
}

/**
 * The violations of symbols that are not pending. A pending symbol is planned
 * code, which the staged check already blocks as pending_symbol_unresolved.
 */
function withoutPendingSymbols<V extends { entityId: string }>(
  violations: readonly V[],
  records: readonly ExtractionResult[],
): V[] {
  const pending = new Set(
    records
      .filter((record) => record.entity.status === "pending")
      .map((record) => record.entity.id),
  );
  return violations.filter((violation) => !pending.has(violation.entityId));
}

export function hasYamlFrontmatter(content: string): boolean {
  const trimmed = content.trimStart();
  return trimmed.startsWith("---") && trimmed.includes("\n---");
}

export function buildStagedKibiImpactEvidence(options: {
  stagedFiles: StagedFile[];
  sourceFiles: StagedFile[];
  markdownFiles: StagedFile[];
  markdownResultsByPath: ReadonlyMap<string, ExtractionResult>;
  symbolsByFile: Map<
    string,
    Awaited<ReturnType<typeof extractSymbolsFromStagedFileAsync>>
  >;
  symbolsManifestPath: string;
  readBaseFile?: (filePath: string) => string | null;
  analyzeSource?: (filePath: string, content: string) => SourceAnalysisResult;
  ignoreMigrationOwnedEdits?: boolean;
  onMigrationOnlySymbols?: (entityIds: readonly string[]) => void;
  baseSource?: StagedSymbolsBaseSource;
}): KibiImpactEvidence {
  const {
    stagedFiles,
    sourceFiles,
    markdownFiles,
    markdownResultsByPath,
    symbolsByFile,
    symbolsManifestPath,
  } = options;
  const sourceChanges = sourceFiles.map((file) => {
    const symbolsForFile = symbolsByFile.get(file.path) ?? [];
    const behaviorCandidate =
      !isTestOnlySourcePath(file.path) &&
      isBehaviorSourceEdit({
        path: file.path,
        diffText: file.diffText ?? "",
        intersectsBehaviorBearingSymbol: symbolsForFile.length > 0,
        knownUserFacingSurface: false,
      });

    return {
      path: file.path,
      kind: behaviorCandidate
        ? ("behavior_source_edit" as const)
        : ("non_behavior_source_edit" as const),
    };
  });

  const behaviorSourcePaths = sourceChanges
    .filter((change) => change.kind === "behavior_source_edit")
    .map((change) => change.path);
  const behaviorSourceFiles = sourceFiles.filter((file) =>
    behaviorSourcePaths.includes(file.path),
  );
  const stagedSymbolsManifest = assessStagedSymbolsManifest({
    ...(options.analyzeSource ? { analyzeSource: options.analyzeSource } : {}),
    ...(options.readBaseFile ? { readBaseFile: options.readBaseFile } : {}),
    ...(options.baseSource ? { baseSource: options.baseSource } : {}),
    symbolsManifestPath,
    stagedFiles,
    sourceFiles: behaviorSourceFiles,
  });
  const stagedAuthoredSymbolsEvidence =
    collectStagedAuthoredSymbolsManifestEvidence({
      ...(options.readBaseFile ? { readBaseFile: options.readBaseFile } : {}),
      stagedFiles,
      sourceFiles: behaviorSourceFiles,
      ignoreMigrationOwnedEdits: options.ignoreMigrationOwnedEdits === true,
    });
  if (stagedAuthoredSymbolsEvidence.migrationOnlyEntityIds !== undefined)
    options.onMigrationOnlySymbols?.(
      stagedAuthoredSymbolsEvidence.migrationOnlyEntityIds,
    );

  type KbArtifact = Extract<
    KibiImpactEvidence["mode"],
    { kind: "kb_changes" }
  >["kbArtifacts"][number];

  const resolvedKbArtifacts: KbArtifact[] = [];

  for (const file of markdownFiles) {
    const evidenceKind = classifyKibiImpactEvidence({ filePath: file.path });

    if (evidenceKind === "entity_markdown") {
      const result = markdownResultsByPath.get(file.path);
      if (result && isKibiEntityType(result.entity.type)) {
        resolvedKbArtifacts.push({
          kind: "entity_markdown",
          path: file.path,
          entityTypes: [result.entity.type],
          entityIds: [result.entity.id],
          sourcePaths: [...behaviorSourcePaths],
        });
      }
    }
  }

  if (stagedAuthoredSymbolsEvidence.changedEntityIds.length > 0) {
    resolvedKbArtifacts.push({
      kind: "symbols_manifest",
      path: stagedAuthoredSymbolsEvidence.path,
      entityTypes: ["symbol"],
      entityIds: stagedAuthoredSymbolsEvidence.changedEntityIds,
      sourcePaths: [
        ...new Set(
          stagedAuthoredSymbolsEvidence.entries.map(
            (entry) => entry.sourcePath,
          ),
        ),
      ].sort(),
    });
  }

  return {
    sourceChanges,
    symbolsManifest: {
      path: stagedSymbolsManifest.path,
      state: stagedSymbolsManifest.state,
      sourcePaths: stagedSymbolsManifest.sourcePaths,
      ...(stagedSymbolsManifest.fileDetails
        ? { fileDetails: stagedSymbolsManifest.fileDetails }
        : {}),
      ...(stagedSymbolsManifest.coveredSourcePaths
        ? { coveredSourcePaths: stagedSymbolsManifest.coveredSourcePaths }
        : {}),
    },
    mode:
      resolvedKbArtifacts.length > 0
        ? { kind: "kb_changes", kbArtifacts: resolvedKbArtifacts }
        : { kind: "missing" },
  };
}

/**
 * A suggestion's first sentence, the rest pointed to: text `kibi check`
 * lists every blocking finding with how to fix it, and `--fix` (or
 * `--format json`) carries the whole suggestion.
 */
function conciseSuggestion(suggestion: string): string {
  // A full stop that another sentence follows ends the first sentence,
  // unless it closes an abbreviation such as "e.g." or "i.e.".
  for (const next of suggestion.matchAll(/\.\s+\S/g)) {
    const head = suggestion.slice(0, next.index);
    if (SUGGESTION_ABBREVIATION.test(head)) continue;
    return `${head}. (kibi check --fix shows more)`;
  }
  return suggestion;
}

/** Abbreviations whose full stop does not end a suggestion's sentence. */
const SUGGESTION_ABBREVIATION = /(?:^|[\s(])(?:e\.g|i\.e)$/i;

export function requireActiveProlog<E, P>(
  engine: E | null | undefined,
  prolog: P | null | undefined,
): NonNullable<E | P> {
  const activeProlog = engine ?? prolog;
  if (activeProlog == null) {
    throw new Error("Prolog runtime not initialized");
  }
  return activeProlog as NonNullable<E | P>;
}

/**
 * Resolve the branch a check reads, refreshing a detached snapshot and
 * compiling a store nothing compiled yet, and return its KB branch.
 */
async function attachReadBranch(
  workspaceRoot: string,
  staged: boolean,
): Promise<string> {
  const attachment = resolveReadBranchAttachment(workspaceRoot);
  if ("error" in attachment) throw new Error(attachment.error);
  if (attachment.readOnly !== undefined) {
    // Check reads only: a detached HEAD checks its read-only snapshot.
    console.warn(`[KIBI] ${attachment.readOnly.notice}`);
    await refreshDetachedSnapshot(workspaceRoot, attachment);
  }
  if (attachment.migrationRequired) {
    console.warn(
      `Warning: reading legacy KB attachment ${attachment.gitBranch} -> ${attachment.kbBranch}; migrate before writes or sync.`,
    );
  }
  // A fresh clone's first commit must not fail on a store nothing compiled.
  await ensureBranchStoreCompiled(workspaceRoot, attachment, {
    name: "kb_check",
    syncDrift: !staged,
  });
  return attachment.kbBranch;
}

/**
 * The per-user directory the staged gate keeps its projection cache in,
 * outside the branch store: none for an explicit store, an unresolvable
 * branch, or the read-only snapshot of a detached checkout.
 */
export function projectionCacheDirectory(
  workspaceRoot: string,
  store: { kbPath: string } | { branch: string },
): string | undefined {
  if (!("branch" in store)) return undefined;
  const attachment = resolveReadBranchAttachment(workspaceRoot);
  // rationale: an unresolvable attachment has no store path, so reading it
  // as resolvable ends in the same undefined from projectionCacheLocation.
  // Stryker disable next-line ConditionalExpression,StringLiteral
  if ("error" in attachment) return undefined;
  if (attachment.readOnly !== undefined) return undefined;
  return projectionCacheLocation(attachment.storePath);
}

/** A file's text in a captured tree; empty when the tree has no such file. */
function readSnapshotText(
  snapshot: Pick<ReturnType<typeof captureStagedSnapshot>, "readGit">,
  tree: string,
  file: string | undefined,
): string {
  if (file === undefined) return "";
  try {
    return snapshot.readGit(["show", `${tree}:${file}`]).toString("utf8");
  } catch {
    return "";
  }
}

/**
 * The staged gate's warnings about a test that lost a check (see
 * replay-base-commit.ts): they never block, so a failure here leaves none.
 */
export function collectWeakeningWarnings(
  snapshot: ReturnType<typeof captureStagedSnapshot>,
  knowledge: readonly ExtractionResult[],
  inventory: ReturnType<typeof captureStagedSnapshot>["inventory"],
): Promise<CommitWarning[]> {
  return stagedWeakeningWarnings({
    workspaceRoot: process.cwd(),
    baseCommit: snapshot.headCommit,
    headTree: snapshot.headTree,
    knowledge,
    readBaseKnowledge: () =>
      readBaseSnapshotKnowledge(
        snapshot.readGit,
        snapshot.baseTree,
        snapshot.readBlobs,
      ),
    changes: inventory,
    readSources: (file) => ({
      base: readSnapshotText(snapshot, snapshot.baseTree, file.basePath),
      head: file.deleted
        ? ""
        : readSnapshotText(snapshot, snapshot.headTree, file.path),
    }),
    config: readCommitWarningConfig(),
  }).catch(() => []);
}

/** What the gate reports about requirement proofs without refusing the commit. */
function nonBlockingFloorLines(reported: readonly Violation[]): string[] {
  const unapproved = reported.filter(
    (finding) => finding.rule === AGENT_REQUIREMENT_UNAPPROVED_IMPLEMENTED_RULE,
  );
  const floor = reported.filter((finding) => !unapproved.includes(finding));
  const groups: Array<[Violation[], string]> = [
    [floor, "non-blocking evidence floor"],
    [unapproved, "non-blocking unapproved requirement"],
  ];
  return groups
    .filter(([findings]) => findings.length > 0)
    .flatMap(([findings, label]) =>
      formatConsistencyViolations(findings, label),
    );
}

export async function checkCommand(
  options: CheckOptions,
): Promise<{ exitCode: number }> {
  if (options.staged && !options.kbPath) {
    const refusal = refuseWithoutGit(
      process.cwd(),
      "commit_gate",
      "kibi check --staged",
    );
    if (refusal !== null) return refusal;
  }
  let prolog: PrologProcess | null = null;
  let engine: EngineClient | null = null;
  try {
    // An explicit store is read as given; otherwise the attached branch.
    const store: { kbPath: string } | { branch: string } = options.kbPath
      ? { kbPath: options.kbPath }
      : {
          branch: await attachReadBranch(
            process.cwd(),
            options.staged === true,
          ),
        };

    if (options.staged) {
      const minLinks = options.minLinks ? Number(options.minLinks) : 1;
      let stagedCoverage: StagedFileCoverageResult | null = null;
      let tempCtx: {
        tempDir: string;
        kbPath: string;
        overlayPath: string;
        prolog: PrologProcess;
      } | null = null;
      const early = createEarlyWork();
      try {
        const snapshot = captureStagedSnapshot(process.cwd());
        // The commit gate judges the commit itself, so the Kibi level comes
        // from the staged snapshot, never from unstaged working-tree edits.
        const level = readSnapshotKibiLevel(
          snapshot,
          snapshot.headTree,
          () => readKibiLevel(process.cwd()).level,
        );
        const baseLevel = readSnapshotKibiLevel(
          snapshot,
          snapshot.baseTree,
          () => level,
        );
        const levelChangeNotice =
          baseLevel !== level
            ? `Note: this commit changes the Kibi level from ${baseLevel} to ${level}.`
            : undefined;
        const stagedInventory = snapshot.inventory;
        const trustedSourceConfig = readSnapshotSourceConfig(
          snapshot,
          snapshot.baseTree,
        );
        const sourceService = createMaintenanceSourceAnalysisService(
          process.cwd(),
          trustedSourceConfig,
        );
        const sourceAnalysis = await analyzeSourceChanges(
          stagedInventory,
          sourceService,
        );
        // A partial result still places its declarations: they are checked
        // like fully analyzed ones, and only a staged line in a gap outside
        // them keeps the file at file-level review.
        const partialReviews = partialAnalysisReviews(
          stagedInventory,
          sourceAnalysis,
        );
        const partialReviewPaths = new Set(
          partialReviews.map((review) => review.path),
        );
        const impactPolicyEnabled =
          stagedInventory.length > 0 && hasValidBaseImpactPolicy(snapshot);
        const partialSymbolPaths = new Set<string>();
        for (const file of stagedInventory) {
          const after = sourceAnalysis.get(file.path)?.after;
          if (after?.status === "ok") {
            file.analysisDepth = "symbol";
            file.disposition = "checked";
          } else if (
            after &&
            file.status !== "D" &&
            !file.skipReason &&
            partialAnalysisSymbolsUsable(after)
          ) {
            partialSymbolPaths.add(file.path);
            // An impact review binds the classified depth; keep it there.
            if (!impactPolicyEnabled && !partialReviewPaths.has(file.path)) {
              file.analysisDepth = "symbol";
              file.disposition = "checked";
            }
          }
        }
        const mergeInherited = snapshot.mergeInherited ?? [];
        const mergeNote =
          mergeInherited.length > 0
            ? `Merge commit: ${mergeInherited.length} staged file(s) are taken unchanged from the merged branch and are not judged here; only what the merge itself changed is checked. Any debt in those files was inherited from that branch.`
            : undefined;
        const renameResolved = snapshot.renameResolved ?? [];
        const renameNote =
          renameResolved.length > 0
            ? `Baseline: HEAD with ${renameResolved.length} staged knowledge rename(s) into .kb/ resolved; renamed files are judged only on what this commit changed in them. Run kibi check for the full report.`
            : undefined;
        const baselineNotes = [
          mergeNote,
          renameNote,
          ...partialReviews.map(
            (review) =>
              `Partial source analysis: staged line(s) ${review.lines.map((range) => (range.startLine === range.endLine ? `${range.startLine}` : `${range.startLine}-${range.endLine}`)).join(", ")} of ${review.path} fall outside every declaration the analyzer placed (${review.detail}); review that change at file level.`,
          ),
        ].filter((note): note is string => note !== undefined);
        type NotedResult = Parameters<typeof printStagedResult>[0] & {
          messages: readonly string[];
        };
        // Set once the staged evidence is built; empty when nothing is inherited.
        const inheritedSymbolGaps: InheritedSymbolGaps[] = [];
        // Non-blocking warnings the gate adds to every result it prints.
        const commitWarnings: (CommitWarning | MergeDroppedLinkWarning)[] = [];
        const printNotedResult = (input: NotedResult): void => {
          printStagedResult({
            ...input,
            messages: [...baselineNotes, ...input.messages],
            ...(inheritedSymbolGaps.length > 0 ? { inheritedSymbolGaps } : {}),
            advisories: commitWarnings,
          });
        };
        const printSnapshotResult = (input: NotedResult): void => {
          snapshot.assertUnchanged();
          printNotedResult(input);
        };
        const generatedStaged = stagedGeneratedPaths(
          process.cwd(),
          stagedInventory,
          trustedSourceConfig.generatedPaths,
          snapshot.baseTree,
        );
        stagedCoverage = analyzeStagedFileCoverage(
          stagedInventory,
          snapshot.readGit,
          (file) => generatedStaged.has(file),
          snapshot.readBlobs,
        );
        stagedCoverage.snapshot = {
          baseTree: snapshot.baseTree,
          headTree: snapshot.headTree,
          headCommit: snapshot.headCommit,
        };
        for (const record of stagedCoverage.files) {
          const analysis = sourceAnalysis.get(record.path);
          if (!analysis) continue;
          const describe = (side: typeof analysis.before) =>
            side
              ? {
                  status: side.status,
                  language: side.language,
                  symbolCount: side.symbols.length,
                  providerId: side.providerId,
                  inputFingerprint: side.inputFingerprint,
                  providerFingerprint: side.providerFingerprint,
                }
              : null;
          record.sourceAnalysis = {
            before: describe(analysis.before),
            after: describe(analysis.after),
          };
          record.providerId =
            analysis.after?.providerId ?? analysis.before?.providerId ?? null;
        }
        // A secret value in staged knowledge blocks before anything else is
        // judged, so no later finding quotes the text that holds it.
        const secrets = stagedCredentialViolations(stagedInventory);
        if (secrets.length > 0) {
          printSnapshotResult({
            format: options.format,
            coverage: stagedCoverage,
            violations: secrets,
            messages: secrets.map((violation) => violation.message),
          });
          return { exitCode: options.dryRun ? 0 : 1 };
        }
        // One rule decides which analysis gaps block (see analysis-gate): the
        // committed side never blocks, and an after-side local gap blocks only
        // where it overlaps the staged lines. With a policy, the impact review
        // evaluates the same obligations and accepts reviewed partial gaps.
        // A change to what a macro keeps Kibi from reading blocks like a gap
        // of the whole file, for that place only.
        const macroPlaces = changedMacroPlaces(stagedInventory, sourceAnalysis);
        if (!impactPolicyEnabled) {
          assertSourceAnalysisGate(stagedInventory, sourceAnalysis);
          if (macroPlaces.length > 0)
            throw new Error(describeMacroPlaces(macroPlaces));
        } else {
          const named =
            macroPlaces.length > 0
              ? `\n${describeMacroPlaces(macroPlaces)}`
              : "";
          const impactEvaluation = evaluateNamingPlaces(named, snapshot, {
            providerSetFingerprint: fingerprintMaintenanceSourceSet(
              process.cwd(),
              trustedSourceConfig,
            ),
            evaluatorFingerprint: fingerprintImpactEvaluator(),
            analyses: sourceAnalysis,
          });
          if (!impactEvaluation.passed)
            throw new Error(
              `Staged impact review failed:\n${impactEvaluation.diagnostics.map((item) => `${item.code}: ${item.message}`).join("\n")}${named}`,
            );
          clearResolvedImpactReviewAdvisories(stagedCoverage);
        }
        // A quarantined source is a problem the project already has, so it
        // blocks every commit, whether or not the commit touches it.
        const quarantinedSources = recordedQuarantine(process.cwd());
        if (quarantinedSources.length > 0) {
          const findings = quarantineViolations(quarantinedSources);
          printSnapshotResult({
            format: options.format,
            coverage: stagedCoverage,
            violations: findings.map((finding) => ({
              rule: finding.rule,
              message: finding.description,
            })),
            messages: [
              `${quarantinedSources.length} quarantined source(s) block this commit; kibi sync left them out of the compiled KB:`,
              ...quarantinedSources.map(
                (item) => `${item.source} [${item.code}]: ${item.fix}`,
              ),
            ],
          });
          return { exitCode: options.dryRun ? 0 : 1 };
        }
        // A merge can lose a code link by taking a side's manifest or shard
        // unchanged, which leaves nothing for it in the inventory.
        // The staged knowledge is read only for a merge, which alone can drop
        // a link.
        const droppedByMerge = (
          result: () => readonly ExtractionResult[],
        ): ExtractionResult[] =>
          snapshot.mergeSides === undefined
            ? []
            : mergeDroppedSymbolRecords({
                sides: snapshot.mergeSides,
                result: result(),
                readGit: snapshot.readGit,
                readBlobs: snapshot.readBlobs,
              });
        const readHeadKnowledge = () =>
          readSnapshotKnowledge(
            snapshot.readGit,
            snapshot.headTree,
            snapshot.readBlobs,
          );
        const stagedFiles = supportedStagedFiles(stagedInventory);
        // The same canonical-form comparison CI runs (check-generated), so a
        // drifted manifest is refused at the commit that stages it. It is
        // listed with the other findings, not instead of them.
        const layoutViolations = stagedInventory.some(
          (file) =>
            file.path === KIBI_SYMBOLS_MANIFEST_PATH && file.status !== "D",
        )
          ? manifestLayoutViolations(
              snapshot.readGit([
                "show",
                `${snapshot.headTree}:${KIBI_SYMBOLS_MANIFEST_PATH}`,
              ]),
            )
          : [];
        if (
          stagedInventory.length === 0 &&
          !mergeInheritsKnowledge(snapshot.mergeInherited) &&
          droppedByMerge(readHeadKnowledge).length === 0
        ) {
          printSnapshotResult({
            format: options.format,
            coverage: stagedCoverage,
            messages: [
              renameResolved.length > 0
                ? "No staged changes beyond the resolved renames."
                : "No staged files found.",
            ],
          });
          return { exitCode: 0 };
        }

        const symbolPaths = new Set(
          stagedInventory
            .filter(
              (file) =>
                file.analysisDepth === "symbol" ||
                partialSymbolPaths.has(file.path),
            )
            .map((file) => file.path),
        );
        const sourceFiles = supportedStagedFiles(
          stagedInventory.map((file) =>
            partialSymbolPaths.has(file.path)
              ? { ...file, analysisDepth: "symbol" as const }
              : file,
          ),
        ).filter((file) => symbolPaths.has(file.path));
        const markdownFiles = stagedFiles.filter(
          (file) => file.path.endsWith(".md") && isEntityLanePath(file.path),
        );

        const markdownErrors: string[] = [];
        for (const f of markdownFiles) {
          const result = validateStagedMarkdown(f.path, f.content || "");
          for (const err of result.errors) {
            markdownErrors.push(err.toString());
          }
        }

        if (markdownErrors.length > 0) {
          printSnapshotResult({
            format: options.format,
            coverage: stagedCoverage,
            violations: markdownErrors.map((message) => ({
              rule: "staged-markdown",
              message,
            })),
            messages: [
              "Found embedded entity violations in staged markdown files:",
              ...markdownErrors,
            ],
          });
          if (options.dryRun) {
            return { exitCode: 0 };
          }
          return { exitCode: 1 };
        }
        const snapshotEntities = readHeadKnowledge();
        const mergeDropped = droppedByMerge(() => snapshotEntities);
        const { coverageIds: mergeCoverageIds, warnings: droppedLinkWarnings } =
          judgeMergeDroppedRecords(mergeDropped, snapshotEntities);
        commitWarnings.push(...droppedLinkWarnings);
        baselineNotes.push(
          ...droppedLinkWarnings.map(
            (warning) => `Warning: ${warning.message} ${warning.suggestion}`,
          ),
        );
        // The gate's swipl processes (consistency, evidence floor, symbol
        // rules) are independent, so they start together; each result is
        // awaited where the sequential gate used it, and `early.settle()`
        // disposes whatever an earlier exit left untaken.
        const readStagedBase = (filePath: string): string | null => {
          try {
            return snapshot
              .readGit(["show", `${snapshot.baseTree}:${filePath}`])
              .toString("utf8");
          } catch {
            return null;
          }
        };
        const projectionStoreDir = projectionCacheDirectory(
          process.cwd(),
          store,
        );
        const stagesKb = stagesKnowledge(
          stagedInventory.map((file) => file.path),
        );
        const takeConsistency = stagesKb
          ? early.start(
              () =>
                collectIntroducedConsistencyViolations(
                  snapshot,
                  snapshotEntities,
                  stagedRequirementRules(snapshot, {
                    stagedPaths: markdownFiles.map((file) => file.path),
                    knowledge: snapshotEntities,
                    level,
                  }) ?? undefined,
                  projectionStoreDir,
                ),
              async () => undefined,
            )
          : undefined;
        const takeFloor =
          "branch" in store
            ? early.start(
                () =>
                  collectStagedEvidenceFloorViolations({
                    workspaceRoot: process.cwd(),
                    branch: store.branch,
                    requirementIds: floorChangedRequirementIds(
                      markdownFiles,
                      readStagedBase,
                    ),
                    schemaVersion: readTreeManifest(snapshot)?.schemaVersion,
                    stagedEntities: snapshotEntities,
                    rules: stagedRequirementProofRules(level),
                    documentsRemoved: stagedInventory.some(
                      (file) =>
                        file.path.endsWith(".md") &&
                        (file.status === "D" || file.oldPath !== undefined),
                    ),
                  }),
                async () => undefined,
              )
            : undefined;
        // A requirement that names the members of a code-read domain must
        // cover every member, and a commit that adds one to the code changes
        // what it covers without touching the requirement.
        const takeDomains =
          "branch" in store
            ? early.start(
                () =>
                  collectStagedDomainCoverageViolations({
                    workspaceRoot: process.cwd(),
                    branch: store.branch,
                    requirementIds: stagedRequirementIds(markdownFiles),
                    stagedPaths: stagedInventory.flatMap((file) =>
                      file.oldPath === undefined
                        ? [file.path]
                        : [file.path, file.oldPath],
                    ),
                    schemaVersion: readTreeManifest(snapshot)?.schemaVersion,
                    stagedEntities: snapshotEntities,
                    level,
                    codeTree: {
                      tree: snapshot.headTree,
                      readGit: snapshot.readGit,
                    },
                  }),
                async () => undefined,
              )
            : undefined;
        // Only changed source files can bring symbols to validate, and the
        // rules open only those symbols: the store starts with everything
        // else and takes the changed symbols once they are known.
        const symbolRules = symbolProjection(snapshotEntities);
        const takeSymbolsKb =
          sourceFiles.length > 0
            ? early.start(
                () => projectedTempKb(symbolRules.base, projectionStoreDir),
                (ctx) => cleanupTempKb(ctx.tempDir),
              )
            : undefined;
        // A test that lost checks while the code it covers changed: a
        // warning that never blocks and never writes (see
        // replay-base-commit.ts). The swipl processes above keep running
        // while it replays.
        const weakeningWarnings = await collectWeakeningWarnings(
          snapshot,
          snapshotEntities,
          stagedInventory,
        );
        commitWarnings.push(...weakeningWarnings);
        baselineNotes.push(...renderCommitWarnings(weakeningWarnings));
        // A commit must not introduce a contradiction or an infeasible
        // scenario that full `kibi check` would report on the same tree, nor
        // a requirement-scoped blocking finding on an entity it stages.
        if (takeConsistency !== undefined) {
          const consistency = await takeConsistency();
          if (consistency.length > 0) {
            printSnapshotResult({
              format: options.format,
              coverage: stagedCoverage,
              violations: consistency,
              messages: formatConsistencyViolations(consistency, "blocking"),
            });
            return { exitCode: options.dryRun ? 0 : 1 };
          }
        }
        // An entity document the commit adds or edits must carry the body
        // context full `kibi check` requires; debt already at the base, or
        // acknowledged by the migration, does not block.
        const contextViolations = [
          ...collectIntroducedEntityContextViolations(
            snapshot,
            markdownFiles.map((file) => file.path),
            snapshotEntities,
          ),
          // A requirement that supersedes another explains why, as `kibi
          // check` requires of the same tree.
          ...collectStagedSupersedesReasonViolations(
            snapshot,
            markdownFiles.map((file) => file.path),
            snapshotEntities,
          ),
        ];
        const inventoryDrift = stagedInventoryDriftViolations({
          stagedPaths: new Set(markdownFiles.map((file) => file.path)),
          snapshotEntities,
          judgeNewRequirements:
            snapshot.headCommit !== null &&
            !amendsRootCommit(process.cwd(), snapshot.headCommit),
          readBase: readStagedBase,
        });
        if (inventoryDrift.length > 0) {
          printSnapshotResult({
            format: options.format,
            coverage: stagedCoverage,
            violations: inventoryDrift,
            messages: [
              `${inventoryDrift.length} staged requirement(s) have a semantic inventory that is missing or no longer matches their prose:`,
              ...inventoryDrift.map((violation) => `  ${violation.message}`),
            ],
          });
          return { exitCode: options.dryRun ? 0 : 1 };
        }
        // A body edit to a requirement that pins semantic_text must restate
        // it; otherwise its claims and proofs keep the old wording.
        const statementDrift = stagedStatementDriftViolations({
          stagedFiles: markdownFiles,
          readBase: readStagedBase,
        });
        if (statementDrift.length > 0) {
          printSnapshotResult({
            format: options.format,
            coverage: stagedCoverage,
            violations: statementDrift,
            messages: [
              `${statementDrift.length} staged requirement(s) changed their body statement without restating their pinned semantic_text:`,
              ...statementDrift.map((violation) => `  ${violation.message}`),
            ],
          });
          return { exitCode: options.dryRun ? 0 : 1 };
        }
        // A new or changed title must say something, and a firm decision's
        // title changes only on the person's words.
        const titleFindings = stagedTitleViolations({
          stagedFiles: markdownFiles,
          readBase: readStagedBase,
          superseded: new Set(
            snapshotEntities.flatMap((result) =>
              result.relationships
                .filter((link) => link.type === "supersedes")
                .map((link) => link.to),
            ),
          ),
        });
        if (titleFindings.length > 0) {
          printSnapshotResult({
            format: options.format,
            coverage: stagedCoverage,
            violations: titleFindings,
            messages: [
              `${titleFindings.length} staged title(s) cannot be committed:`,
              ...titleFindings.map((violation) => `  ${violation.message}`),
            ],
          });
          return { exitCode: options.dryRun ? 0 : 1 };
        }
        // A requirement whose floor the commit moves must reach that floor,
        // judged on its staged front matter and the evidence the synced
        // store holds. The floor is a verification rule: it runs at level
        // test only, and a requirement the commit adds is reported there,
        // not refused.
        const floorFindings = (await takeFloor?.()) ?? [];
        const { blocking: floor, reported: reportedFloor } =
          partitionStagedFloorFindings(
            floorFindings,
            addedRequirementIds(markdownFiles, readStagedBase),
          );
        baselineNotes.push(...nonBlockingFloorLines(reportedFloor));
        if (floor.length > 0) {
          printSnapshotResult({
            format: options.format,
            coverage: stagedCoverage,
            violations: floor,
            messages: formatConsistencyViolations(floor, "blocking"),
          });
          return { exitCode: options.dryRun ? 0 : 1 };
        }
        const domainFindings = (await takeDomains?.()) ?? [];
        if (domainFindings.length > 0) {
          printSnapshotResult({
            format: options.format,
            coverage: stagedCoverage,
            violations: domainFindings,
            messages: formatConsistencyViolations(domainFindings, "blocking"),
          });
          return { exitCode: options.dryRun ? 0 : 1 };
        }
        const snapshotRequirementIds = new Set(
          snapshotEntities
            .filter((row) => row.entity.type === "req")
            .map((row) => row.entity.id),
        );
        const {
          manifestLookup,
          manifestResults,
          authoredSymbolResults,
          stagedAuthoredSymbolResults,
          ambiguousManifestEntries,
        } = buildManifestLookup(stagedFiles, snapshotEntities);
        const symbolsManifestPath = KIBI_SYMBOLS_MANIFEST_PATH;

        const allSymbols: Awaited<
          ReturnType<typeof extractSymbolsFromStagedFileAsync>
        > = [];
        const symbolsByFile = new Map<
          string,
          Awaited<ReturnType<typeof extractSymbolsFromStagedFileAsync>>
        >();
        const sourceContentByFile = new Map<string, string>();
        // Symbols of a generated file the KB does not reference need no
        // requirement link: the generator owns them. Linked ones stay checked.
        const manifestSourceFiles = new Set(
          authoredSymbolResults.map(
            (result) => result.sourceFile || result.entity.source,
          ),
        );
        const generatedSkipped: string[] = [];
        // The base version of a staged source file: the analysis of its
        // content in the base tree (at its old path for a rename). A copy is
        // new code at its path, so like an added file it has no base.
        const baseSource = (file: StagedFile): DeclarationSource | null => {
          const before = sourceAnalysis.get(file.path)?.before;
          const entry = stagedInventory.find(
            (candidate) => candidate.path === file.path,
          );
          return before &&
            entry?.previousContent !== undefined &&
            entry.copyFromPath === undefined
            ? { analysis: before, content: entry.previousContent }
            : null;
        };
        for (const f of sourceFiles) {
          try {
            if (f.content !== undefined) {
              sourceContentByFile.set(f.path, f.content);
            }
            // Maintenance uses only host-approved source analyzers over captured bytes.
            const symbols = await extractSymbolsFromStagedFileAsync(
              f,
              manifestLookup,
              {
                analyzeText: async () =>
                  sourceAnalysis.get(f.path)?.after ?? null,
              },
            );
            for (const symbol of symbols) {
              for (const requirement of symbol.reqLinks) {
                if (!snapshotRequirementIds.has(requirement))
                  throw new Error(
                    `Symbol ${symbol.name} references a requirement absent from the captured knowledge snapshot: ${requirement}`,
                  );
              }
            }
            const exempt =
              generatedStaged.has(f.path) && !manifestSourceFiles.has(f.path);
            // A declaration without a record is judged only when this commit
            // adds or changes it; recorded ones keep the hunk rule.
            const after = sourceAnalysis.get(f.path)?.after;
            const changedSpanKeys = after
              ? new Set(
                  [
                    ...declarationsInChange(baseSource(f), {
                      analysis: after,
                      content: f.content ?? "",
                    }),
                  ].map(declarationSpanKey),
                )
              : null;
            const judged = symbols.filter((symbol) =>
              judgedByCommit(
                symbol,
                symbol.relationships !== undefined ||
                  symbol.reqLinks.length > 0,
                changedSpanKeys,
              ),
            );
            const checked = exempt
              ? judged.filter((symbol) => symbol.reqLinks.length > 0)
              : judged;
            if (exempt && checked.length < symbols.length)
              generatedSkipped.push(f.path);
            symbolsByFile.set(f.path, checked);
            allSymbols.push(...checked);
          } catch (e) {
            const message = `Error extracting symbols from staged file ${f.path}: ${e instanceof Error ? e.message : String(e)}`;
            throw new Error(message);
          }
        }

        if (generatedSkipped.length > 0)
          baselineNotes.push(
            `Generated files: symbols without a requirement link in ${generatedSkipped.join(", ")} are not checked for one, because kibi.generatedPaths, .gitattributes (linguist-generated) or the committed file's generator header marks the file generated and no .kb/symbols.yaml entry names it. Review the generator change itself; a "!" pattern in kibi.generatedPaths or linguist-generated=false checks the file again.`,
          );
        const markdownResultsByPath = new Map<string, ExtractionResult>();
        for (const file of markdownFiles) {
          const content = file.content;
          if (content !== undefined && hasYamlFrontmatter(content)) {
            markdownResultsByPath.set(
              file.path,
              extractFromMarkdownString(content, file.path),
            );
          }
        }

        const stagedSourcePaths = new Set<string | undefined>(
          sourceFiles.map((file) => file.path),
        );
        const scopedManifestResults = manifestResults.filter((result) =>
          stagedSourcePaths.has(result.sourceFile),
        );
        const stagedEntityResults: ExtractionResult[] = [
          ...scopedManifestResults,
          ...markdownResultsByPath.values(),
        ];

        const readTreeFile =
          (tree: string) =>
          (filePath: string): string | null => {
            try {
              return snapshot
                .readGit(["show", `${tree}:${filePath}`])
                .toString("utf8");
            } catch {
              return null;
            }
          };
        // A commit that carries a kibi migrate run is not charged with the
        // fields the migration rewrote mechanically in existing records.
        const carriesMigration = stagedCommitCarriesMigration(
          readTreeFile(snapshot.baseTree),
          readTreeFile(snapshot.headTree),
        );
        const stagedKibiEvidence = buildStagedKibiImpactEvidence({
          ignoreMigrationOwnedEdits: carriesMigration,
          onMigrationOnlySymbols: (entityIds) => {
            baselineNotes.push(migrationOnlyNote(entityIds));
          },
          analyzeSource: (filePath) => {
            const result = sourceAnalysis.get(filePath)?.after;
            if (!result)
              throw new Error(`Missing captured source analysis: ${filePath}`);
            return result;
          },
          readBaseFile: (filePath) => {
            try {
              return snapshot
                .readGit(["show", `${snapshot.baseTree}:${filePath}`])
                .toString("utf8");
            } catch {
              return null;
            }
          },
          stagedFiles,
          sourceFiles,
          markdownFiles,
          markdownResultsByPath,
          symbolsByFile,
          symbolsManifestPath,
          baseSource,
        });
        const fileDetails = stagedKibiEvidence.symbolsManifest.fileDetails;
        // rationale: a placeholder detail has no inherited gaps, so it is
        // skipped like an empty list.
        // Stryker disable next-line ArrayDeclaration
        for (const detail of fileDetails ?? []) {
          const gaps = inheritedSymbolGapsOf(detail);
          if (gaps === undefined) continue;
          baselineNotes.push(inheritedSymbolGapsNote(gaps));
          inheritedSymbolGaps.push(gaps);
        }
        const stagedKibiDiagnostics = [
          ...collectStagedKibiDiagnostics(
            stagedKibiEvidence,
            symbolsManifestPath,
          ),
          ...createPendingSymbolDiagnostics(
            authoredSymbolResults,
            symbolsManifestPath,
            await pendingSymbolBlockers(
              process.cwd(),
              authoredSymbolResults,
              readTreeFile(snapshot.headTree),
            ),
          ),
        ];
        const activeStagedSymbolEntityIds = new Set(
          stagedKibiEvidence.mode.kind === "kb_changes"
            ? stagedKibiEvidence.mode.kbArtifacts
                .filter((artifact) => artifact.kind === "symbols_manifest")
                .flatMap((artifact) => artifact.entityIds)
            : [],
        );
        const activeGranularityResults = authoredSymbolResults.filter(
          (result) =>
            activeStagedSymbolEntityIds.has(result.entity.id) ||
            stagedSourcePaths.has(result.sourceFile),
        );
        const snapshotSymbolsByFile = new Map<
          string,
          Awaited<ReturnType<typeof extractSymbolsFromStagedFileAsync>>
        >();
        for (const result of activeGranularityResults) {
          const file = result.sourceFile;
          if (!file || snapshotSymbolsByFile.has(file)) continue;
          const existing = sourceAnalysis.get(file)?.after;
          if (existing) {
            snapshotSymbolsByFile.set(
              file,
              await extractSymbolsFromStagedFileAsync(
                {
                  path: file,
                  status: "M",
                  content: "",
                  hunkRanges: [{ start: 1, end: Number.MAX_SAFE_INTEGER }],
                },
                manifestLookup,
                { analyzeText: async () => existing, includeInternal: true },
              ),
            );
            continue;
          }
          const entry = snapshot
            .readGit(["ls-tree", snapshot.headTree, "--", `:(literal)${file}`])
            .toString("utf8");
          if (!entry) {
            snapshotSymbolsByFile.set(file, []);
            continue;
          }
          if (!/^100(?:644|755) blob /.test(entry))
            throw new Error(
              `Snapshot symbol source is not a regular file: ${file}`,
            );
          const content = snapshot
            .readGit(["show", `${snapshot.headTree}:${file}`])
            .toString("utf8");
          sourceContentByFile.set(file, content);
          snapshotSymbolsByFile.set(
            file,
            await extractSymbolsFromStagedFileAsync(
              {
                path: file,
                status: "M",
                content,
                hunkRanges: [{ start: 1, end: Number.MAX_SAFE_INTEGER }],
              },
              manifestLookup,
              {
                analyzeText: (name, text) =>
                  sourceService.analyzeTextV2(name, text),
                includeInternal: true,
              },
            ),
          );
        }
        // The decisions only the person makes (a moved Kibi level, a lowered
        // required_evidence) block the commit until an approval is recorded.
        stagedKibiDiagnostics.push(
          ...createDecisionGateDiagnostics(
            collectDecisions(process.cwd(), "staged", {
              relocated: (snapshot.renameResolved ?? []).map(
                (rename) => rename.to,
              ),
              git: (args) =>
                snapshot
                  .readGit(
                    // The snapshot reads the two trees itself.
                    args[0] === "diff"
                      ? args.filter((arg) => arg !== "HEAD")
                      : args,
                  )
                  .toString("utf8"),
            }),
            readApprovals(
              snapshot
                .readGit([
                  "ls-tree",
                  "-r",
                  "--name-only",
                  snapshot.headTree,
                  "--",
                  DECISION_APPROVALS_DIR,
                ])
                .toString("utf8")
                .split("\n"),
              (name) => readTreeFile(snapshot.headTree)(name) ?? undefined,
            ),
            treeAssumptions(snapshot.readGit, snapshot.headTree),
          ),
        );
        stagedKibiDiagnostics.push(
          ...createSymbolGranularityDiagnostics({
            sourceSymbolsByFile: snapshotSymbolsByFile,
            manifestResults: activeGranularityResults,
            ...(activeStagedSymbolEntityIds.size > 0
              ? { activeEntityIds: activeStagedSymbolEntityIds }
              : {}),
            symbolsByFile,
            sourceContentByFile,
          }),
          ...createSymbolQualityDiagnostics({
            manifestResults: activeGranularityResults,
            ...(activeStagedSymbolEntityIds.size > 0
              ? { activeEntityIds: activeStagedSymbolEntityIds }
              : {}),
            symbolsByFile,
          }),
          ...createSemanticReviewDiagnostics({ symbolsByFile }),
          ...createAmbiguousManifestEntryDiagnostics(
            allSymbols,
            ambiguousManifestEntries,
            symbolsManifestPath,
          ),
          ...createStagedEntityIdStyleDiagnostics(markdownFiles),
          ...createFirmEditGateDiagnostics(
            await stagedFirmEditGateOptions({
              sourceFiles,
              // A deleted file, one renamed to a path that is not source, and
              // one Kibi skips (binary, unreadable encoding) hold no
              // declaration the gate can read, so every one a record pointed
              // at before is judged as removed.
              unreadFiles: stagedInventory.map((file) => ({
                path: file.path,
                ...(file.oldPath === undefined
                  ? {}
                  : { oldPath: file.oldPath }),
                status: file.status,
                hunkRanges: [],
              })),
              // Every declaration, each with the hunks it owns, so a symbol
              // the change only removes lines from is still seen.
              extractAll: (file) =>
                extractSymbolsFromStagedFileAsync(
                  { ...file, status: "A" },
                  manifestLookup,
                  {
                    analyzeText: async () =>
                      sourceAnalysis.get(file.path)?.after ?? null,
                  },
                ),
              extractBase: async (file) => {
                const basePath = file.oldPath ?? file.path;
                const content = readTreeFile(snapshot.baseTree)(basePath);
                if (content === null) return [];
                return extractSymbolsFromStagedFileAsync(
                  { ...file, path: basePath, content, status: "A" },
                  manifestLookup,
                  {
                    // A file the change skips (binary, unreadable encoding)
                    // or renames to a path that is not source was not
                    // analyzed, so its base text is analyzed here.
                    analyzeText: async (name, text) =>
                      sourceAnalysis.has(file.path)
                        ? (
                            sourceAnalysis.get(
                              file.path,
                            ) as SourceChangeAnalysis
                          ).before
                        : sourceService.analyzeTextV2(name, text),
                  },
                );
              },
              changedPaths: new Set(
                snapshot.inventory.flatMap((file) =>
                  file.oldPath === undefined
                    ? [file.path]
                    : [file.path, file.oldPath],
                ),
              ),
              knowledge: snapshotEntities,
              mergedRecords: mergeDropped,
              readBaseKnowledge: () => {
                try {
                  return readBaseSnapshotKnowledge(
                    snapshot.readGit,
                    snapshot.baseTree,
                    snapshot.readBlobs,
                  );
                } catch {
                  // Knowledge the base cannot compile names no removal.
                  return [];
                }
              },
              readChanged: (file) =>
                readTreeFile(snapshot.headTree)(file) ?? undefined,
              readBase: (file) =>
                readTreeFile(snapshot.baseTree)(file) ?? undefined,
              readContent: (file) => sourceContentByFile.get(file),
              readReceipt: (receiptPath) =>
                readTreeFile(snapshot.headTree)(receiptPath) ?? undefined,
              readContradictions: () =>
                treeCodeContradictions(snapshot.readGit, snapshot.headTree),
              contradictedCodeNote: (record) =>
                contradictedCodeNote(process.cwd(), record),
              readAssumptions: () =>
                treeAssumptions(snapshot.readGit, snapshot.headTree),
              assumptionWithRollback: (record) =>
                withRollback(process.cwd(), record),
              hasUnstagedChanges: (file) => {
                try {
                  return (
                    snapshot
                      .readGit([
                        "diff",
                        "--name-only",
                        "--",
                        `:(literal)${file}`,
                      ])
                      .toString("utf8")
                      .trim() !== ""
                  );
                } catch {
                  return false;
                }
              },
            }),
          ),
        );

        stagedKibiDiagnostics.push(
          ...(await createSiblingRuleDiagnostics({
            knowledge: snapshotEntities,
            readBaseKnowledge: () => readBaseKnowledgeForSnapshot(snapshot),
            changedPaths: new Set(
              snapshot.inventory.flatMap((file) =>
                file.oldPath === undefined
                  ? [file.path]
                  : [file.path, file.oldPath],
              ),
            ),
            renames: renamedFilesOf(snapshot.inventory),
            codeHash: siblingCodeReader({
              readFile: (file) =>
                readTreeFile(snapshot.headTree)(file) ?? undefined,
              declarationsOf: (file, content) =>
                extractSymbolsFromStagedFileAsync(
                  { path: file, status: "A", content, hunkRanges: [] },
                  manifestLookup,
                  {
                    analyzeText: async () =>
                      sourceAnalysis.has(file)
                        ? (sourceAnalysis.get(file) as SourceChangeAnalysis)
                            .after
                        : sourceService.analyzeTextV2(file, content),
                  },
                ),
            }),
            readRequirementText: (requirement) =>
              readTreeFile(snapshot.headTree)(requirement.source) ?? undefined,
            readReview: (reviewPath) =>
              readTreeFile(snapshot.headTree)(reviewPath) ?? undefined,
            ...siblingReviewListing(snapshot),
            hasUnstagedChanges: (file) => {
              try {
                return (
                  snapshot
                    .readGit(["diff", "--name-only", "--", `:(literal)${file}`])
                    .toString("utf8")
                    .trim() !== ""
                );
              } catch {
                return false;
              }
            },
          })),
        );

        stagedKibiDiagnostics.push(
          ...(await createDeadReceiptDiagnostics(
            snapshot,
            snapshotEntities,
            () => readBaseKnowledgeForSnapshot(snapshot),
          )),
        );

        // Run the Prolog rules over the staged knowledge: the minLinks
        // ownership gate for changed source symbols, and, at level test,
        // full-check symbol-coverage for every changed symbol (changed source
        // symbols plus symbols whose staged manifest entry changed).
        let violationsRaw: Awaited<ReturnType<typeof validateStagedSymbols>> =
          [];
        let coverageViolations: Awaited<
          ReturnType<typeof validateStagedSymbolCoverage>
        > = [];
        const coverageIds = [
          ...new Set([...activeStagedSymbolEntityIds, ...mergeCoverageIds]),
        ];
        if (allSymbols.length > 0 || coverageIds.length > 0) {
          tempCtx = await (
            takeSymbolsKb ??
            (() => projectedTempKb(symbolRules.base, projectionStoreDir))
          )();
          await projectStagedEntities(
            tempCtx.prolog,
            symbolRules.select([
              ...allSymbols.map((symbol) => symbol.id),
              ...coverageIds,
            ]),
            true,
          );

          const overlayFacts = createOverlayFacts(allSymbols);
          const fs = await import("node:fs/promises");
          await fs.writeFile(tempCtx.overlayPath, overlayFacts);
          await fs.cp(
            tempCtx.overlayPath,
            path.join(tempCtx.kbPath, "changed_symbols.pl"),
          );
          await consultOverlay(tempCtx);

          violationsRaw = await validateStagedSymbols({
            minLinks,
            prolog: tempCtx.prolog,
          });
          // symbol-coverage asks for linked tests: a verification rule.
          // rationale: layerRunsAtLevel answers true for "knowledge" and,
          // for every other layer name, only at level test, so a different
          // non-knowledge string gives the same answer.
          // Stryker disable next-line StringLiteral
          if (layerRunsAtLevel("verification", level))
            coverageViolations = withoutPendingSymbols(
              await validateStagedSymbolCoverage({
                prolog: tempCtx.prolog,
                extraSymbolIds: coverageIds,
              }),
              authoredSymbolResults,
            );
          await cleanupTempKb(tempCtx.tempDir);
        }

        // Without changed source symbols the result was historically printed
        // without re-asserting the snapshot; keep that behavior.
        const print =
          allSymbols.length === 0 ? printNotedResult : printSnapshotResult;
        const passMessage =
          allSymbols.length === 0
            ? "✓ No violations found in staged files."
            : "✓ No violations found in staged symbols.";

        // One block per declaration nothing owns stands for every finding
        // it caused; the JSON keeps those findings with their ids.
        const workingTree = workingTreeSymbolRecords(process.cwd());
        // A declaration whose manifest entries collide has a record: the
        // collision diagnostic names the fix, and an offer to write a record
        // would only add a third entry.
        const ownerFindings = collectOwnerFindings({
          traceability: violationsRaw,
          diagnostics: stagedKibiDiagnostics,
          symbols: allSymbols,
          candidatesByFile: new Map(
            stagedCoverage.files.map((file) => [
              file.path,
              file.requirementIds,
            ]),
          ),
          readRequirement: (id) =>
            snapshotEntities.find((result) => result.entity.id === id)?.entity,
          testsFor: (file, requirementId) =>
            coveringTests(snapshotEntities, file, requirementId),
          // kb_upsert writes the working tree, so a record not staged yet
          // holds its id too.
          takenIds: [
            ...snapshotEntities.map((result) => result.entity.id),
            ...workingTree.map((record) => record.id),
          ],
          writtenRecords: workingTree,
        }).filter(
          (finding) =>
            !ambiguousManifestEntries.has(`${finding.file}:${finding.symbol}`),
        );
        const shown = withoutOwnedCauses(
          ownerFindings,
          stagedKibiDiagnostics,
          violationsRaw,
        );
        const ownerText = formatOwnerFindings(ownerFindings);

        if (
          violationsRaw.length > 0 ||
          coverageViolations.length > 0 ||
          contextViolations.length > 0 ||
          layoutViolations.length > 0
        ) {
          print({
            format: options.format,
            coverage: stagedCoverage,
            violations: [
              ...violationsRaw,
              ...coverageViolations,
              ...contextViolations,
              ...layoutViolations,
            ],
            qualityDiagnostics: stagedKibiDiagnostics,
            ownerFindings,
            messages: [
              ...(levelChangeNotice ? [levelChangeNotice] : []),
              ...(ownerText.length > 0 ? [ownerText] : []),
              ...(shown.diagnostics.length > 0
                ? [formatStagedKibiDiagnostics(shown.diagnostics)]
                : []),
              ...(contextViolations.length > 0
                ? formatConsistencyViolations(
                    contextViolations,
                    "entity context",
                  )
                : []),
              ...(coverageViolations.length > 0
                ? [formatCoverageViolations(coverageViolations)]
                : []),
              ...(shown.traceability.length > 0
                ? [formatStagedViolations(shown.traceability)]
                : []),
              ...layoutViolations.map(
                (finding) => `[${finding.rule}] ${finding.description}`,
              ),
            ],
          });
          return { exitCode: options.dryRun ? 0 : 1 };
        }

        if (stagedKibiDiagnostics.length > 0) {
          const blocking = hasBlockingImpactDiagnostics(stagedKibiDiagnostics);
          print({
            format: options.format,
            coverage: stagedCoverage,
            qualityDiagnostics: stagedKibiDiagnostics,
            ownerFindings,
            messages: [
              ...(levelChangeNotice ? [levelChangeNotice] : []),
              ...(ownerText.length > 0 ? [ownerText] : []),
              ...(shown.diagnostics.length > 0
                ? [formatStagedKibiDiagnostics(shown.diagnostics)]
                : []),
              // Advisory-only findings still pass; say so explicitly.
              ...(!blocking ? [passMessage] : []),
            ],
          });
          if (options.dryRun) {
            return { exitCode: 0 };
          }
          return { exitCode: blocking ? 1 : 0 };
        }

        printSnapshotResult({
          format: options.format,
          coverage: stagedCoverage,
          messages: [
            ...(levelChangeNotice ? [levelChangeNotice] : []),
            allSymbols.length === 0 && stagedEntityResults.length === 0
              ? noValidatedSymbolsMessage(sourceAnalysis)
              : passMessage,
          ],
        });
        return { exitCode: 0 };
      } catch (err) {
        if (err instanceof SnapshotDanglingRelationshipError) {
          const findings = danglingViolations(err.relationships);
          printStagedResult({
            format: options.format,
            coverage: stagedCoverage,
            violations: findings,
            messages: findings.map(
              (finding) => `[${finding.rule}] ${finding.description}`,
            ),
          });
          return { exitCode: options.dryRun ? 0 : 1 };
        }
        const message = `Error running staged validation: ${err instanceof Error ? err.message : String(err)}`;
        if (tempCtx) {
          const { tempDir } = tempCtx;
          try {
            await cleanupTempKb(tempDir);
          } catch {
            // best-effort: temp directory may already be cleaned up
          }
        }
        printStagedResult({
          format: options.format,
          coverage: stagedCoverage,
          operationalError: message,
        });
        return { exitCode: 1 };
      } finally {
        await early.settle();
      }
    }

    // The active branch is hosted by the journaled engine. Keep the explicit
    // --kb-path escape hatch on the one-shot path for alternate/staged stores,
    // but never compete with the branch daemon for its RDF lock.
    if ("branch" in store) {
      engine = new EngineClient({
        workspaceRoot: process.cwd(),
        branch: store.branch,
        timeout: getPrologTimeoutMs(),
      });
      await engine.start();
    } else {
      prolog = new PrologProcess({ timeout: getPrologTimeoutMs() });
      await prolog.start();

      const kbPathEscaped = escapeAtom(store.kbPath);
      const attachResult = await prolog.query(`kb_attach('${kbPathEscaped}')`);

      if (!attachResult.success) {
        await prolog.terminate();
        console.error(`Error: Failed to attach KB: ${attachResult.error}`);
        return { exitCode: 1 };
      }
    }

    const activeProlog = requireActiveProlog<EngineClient, PrologProcess>(
      engine,
      prolog,
    );
    const rules = options.rules
      ?.split(",")
      .map((rule) => rule.trim())
      .filter((rule) => rule.length > 0);
    const result = await executeCheck(
      {
        ...(rules === undefined ? {} : { rules }),
        ...(options.freshEvidence === true ? { freshEvidence: true } : {}),
        ...(options.symbolDebt === true ? { includeSymbolDebt: true } : {}),
      },
      {
        workspaceRoot: process.cwd(),
        signal: new AbortController().signal,
        clock: () => new Date(),
        // The workspace snapshot lets quality diagnostics and evidence-floor
        // read the same proof receipt evidence as kibi coverage, with the
        // same per-contract receipt binding.
        git: nodeGit,
        fs: nodeFilesystem,
        prolog: {
          query: (goal) => activeProlog.query(goal),
          ...(activeProlog instanceof EngineClient
            ? { queryEntities: activeProlog.queryEntities.bind(activeProlog) }
            : {}),
          nextSolution: async () => null,
          invalidateCache: () => activeProlog.invalidateCache(),
          save: () => activeProlog.query("kb_save"),
        },
      },
      {
        collectFullQualityDiagnosticsForExplicitRules: true,
        // The engine reads the branch store; an explicit --kb-path does not.
        branchStoreAttached: "branch" in store,
        // The command prints every finding; kb_check keeps to its budget.
        fullListing: true,
      },
    );
    const violations = result.structuredContent?.violations ?? [];
    const qualityDiagnostics =
      result.structuredContent?.qualityDiagnostics ?? [];
    const diagnostics = result.structuredContent?.diagnostics ?? [];
    reportOpenAssumptionsToCi(violations);
    if (options.format === "json") {
      printStructuredCheckResult({
        violations,
        qualityDiagnostics,
        diagnostics,
        migrationPlan: result.structuredContent?.migrationPlan,
        symbolDebt: result.structuredContent?.symbolDebt,
      });
      return { exitCode: violations.length === 0 ? 0 : 1 };
    }
    const symbolDebt = result.structuredContent?.symbolDebt;
    const debtList = formatSymbolDebt(symbolDebt);
    const schemaNote = schemaUpgradeNote(process.cwd());
    if (schemaNote !== null) {
      console.log(schemaNote);
      console.log();
    }
    for (const warning of diagnostics.filter((d) => d.severity === "warning")) {
      console.log(`Warning: ${warning.message}`);
      if (warning.suggestion)
        console.log(`  Suggestion: ${warning.suggestion}`);
      console.log();
    }
    const qualityOutput = formatQualityDiagnostics(qualityDiagnostics);
    if (violations.length === 0) {
      console.log(
        formatCheckPassLine(
          result.structuredContent?.evaluated?.ruleCount ?? 0,
          symbolDebt,
        ),
      );
      if (qualityOutput.length > 0) {
        console.log();
        console.log(qualityOutput);
      }
      if (debtList.length > 0) {
        console.log();
        console.log(debtList);
      }
      return { exitCode: 0 };
    }

    console.log(`Found ${violations.length} violation(s):`);
    console.log();

    for (const v of violations) {
      const filename = v.source ? path.basename(v.source, ".md") : v.entityId;
      console.log(`[${v.rule}] ${filename}`);
      if (filename !== v.entityId) {
        console.log(`  Entity: ${v.entityId}`);
      }
      if (v.source) {
        console.log(`  Source: ${v.source}`);
      }
      console.log(`  ${v.description}`);
      // An evidence-floor finding names no fix in its description; its
      // suggestion carries the proof gaps and the tests and symbols behind
      // them, so it is always shown whole. Other suggestions show their
      // first sentence unless --fix asks for all of it.
      if (v.suggestion) {
        console.log(
          `  Suggestion: ${options.fix || v.rule === EVIDENCE_FLOOR_RULE ? v.suggestion : conciseSuggestion(v.suggestion)}`,
        );
      }
      console.log();
    }

    if (qualityOutput.length > 0) {
      console.log(qualityOutput);
      console.log();
    }
    const debtOutput =
      debtList.length > 0 ? debtList : formatSymbolDebtCount(symbolDebt);
    if (debtOutput.length > 0) {
      console.log(debtOutput);
      console.log();
    }

    return { exitCode: 1 };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(withoutKeys(`Error: ${message}`));
    return { exitCode: 1 };
  } finally {
    await engine?.terminate();
    await safeCleanupProlog(prolog);
  }
}

/**
 * The text check's pointer to `kibi migrate` on a KB whose manifest records
 * an older schema: rules a later schema introduced wait for the upgrade, so a
 * clean result does not yet cover them. Null on a current, newer or
 * unreadable manifest.
 */
export function schemaUpgradeNote(workspaceRoot: string): string | null {
  const status = getSchemaVersionStatus(readKbManifest(workspaceRoot));
  return status.status === "older"
    ? `Note: ${status.warning} Rules a later schema adds are not checked until the upgrade runs.`
    : null;
}

export async function checkMustPriorityCoverage(
  prolog: PrologProcess,
): Promise<Violation[]> {
  const violations: Violation[] = [];

  const mustReqs = await findMustPriorityReqs(prolog);

  for (const reqId of mustReqs) {
    const source = entitySource(
      await prolog.query(`kb_entity('${reqId}', req, Props)`),
    );

    const scenarioResult = await prolog.query(
      `kb_relationship(specified_by, '${reqId}', ScenarioId)`,
    );

    const hasScenario = scenarioResult.success;

    const testResult = await prolog.query(
      `kb_relationship(validates, TestId, '${reqId}')`,
    );

    const hasTest = testResult.success;

    if (!hasScenario || !hasTest) {
      let desc = "Must-priority requirement lacks ";
      const missing: string[] = [];
      if (!hasScenario) missing.push("scenario");
      if (!hasTest) missing.push("test");
      desc = `${desc}${missing.join(" and ")} coverage`;

      violations.push({
        rule: "must-priority-coverage",
        entityId: reqId,
        description: desc,
        source,
        suggestion: missing
          .map((m) => `Create ${m} that covers this requirement`)
          .join("; "),
      });
    }
  }

  return violations;
}

type PrologAnswer = Awaited<ReturnType<PrologProcess["query"]>>;

const SOURCE_PROPERTY = /source\s*=\s*\^\^?\("([^"]+)"/;

/** The source path in an answer's Props binding, or "" when it has none. */
function entitySource(answer: PrologAnswer): string {
  if (!answer.success) return "";
  return (
    getMatchGroup(answer.bindings.Props?.match(SOURCE_PROPERTY) ?? null) ?? ""
  );
}

/** The Prolog list an answer bound to `name`, if it bound one. */
function boundList(answer: PrologAnswer, name: string): string | undefined {
  const value = answer.success ? answer.bindings[name] : undefined;
  return value?.startsWith("[") ? value : undefined;
}

/** The atoms an answer bound to `name`. */
function boundAtoms(answer: PrologAnswer, name: string): string[] {
  const list = boundList(answer, name);
  return list ? parseAtomList(list) : [];
}

const PAIR_ROW = /\[[^,[\]]+,[^\]]+\]/g;

/** The two-atom rows an answer bound to `name`, skipping other rows. */
function boundPairs(
  answer: PrologAnswer,
  name: string,
): Array<[string, string]> {
  const list = boundList(answer, name);
  if (!list) return [];
  return Array.from(
    list.matchAll(PAIR_ROW),
    ([row]) => parseAtomList(row) as [string, string],
  );
}

// covered_by TEST-004
export async function findMustPriorityReqs(
  prolog: PrologProcess,
): Promise<string[]> {
  const query = `findall(Id, (kb_entity(Id, req, Props), memberchk(priority=P, Props), (P = ^^("must", _) ; P = "must" ; P = 'must' ; (atom(P), atom_string(P, PS), sub_string(PS, _, 4, 0, "must")))), Ids)`;
  return boundAtoms(await prolog.query(query), "Ids");
}

export async function getAllEntityIds(
  prolog: PrologProcess,
  type?: string,
): Promise<string[]> {
  const typeFilter = type ? `, Type = ${type}` : "";
  const query = `findall(Id, (kb_entity(Id, Type, _)${typeFilter}), Ids)`;
  return boundAtoms(await prolog.query(query), "Ids");
}
export async function checkNoDanglingRefs(
  prolog: PrologProcess,
): Promise<Violation[]> {
  const violations: Violation[] = [];

  const allEntityIds = new Set(await getAllEntityIds(prolog));

  const relTypes = [
    "depends_on",
    "verified_by",
    "validates",
    "specified_by",
    "constrains",
    "requires_property",
    "supersedes",
    "restates",
    "assumes",
    "exempts",
    "relates_to",
  ];

  const allRels: Array<[string, string]> = [];

  for (const relType of relTypes) {
    const relsResult = await prolog.query(
      `findall([From,To], kb_relationship(${relType}, From, To), Rels)`,
    );
    allRels.push(...boundPairs(relsResult, "Rels"));
  }

  // Check all collected relationships for dangling refs
  for (const rel of allRels) {
    for (const entityId of rel) {
      if (!allEntityIds.has(entityId)) {
        violations.push({
          rule: "no-dangling-refs",
          entityId,
          description: `Relationship references non-existent entity: ${entityId}`,
          suggestion: "Remove relationship or create missing entity",
        });
      }
    }
  }

  return violations;
}

// covered_by TEST-cli-check-integrity
export async function checkNoCycles(
  prolog: PrologProcess,
): Promise<Violation[]> {
  const violations: Violation[] = [];

  const depsResult = await prolog.query(
    "findall([From,To], kb_relationship(depends_on, From, To), Deps)",
  );

  const graph = new Map<string, string[]>();
  for (const [from, to] of boundPairs(depsResult, "Deps")) {
    const neighbors = graph.get(from);
    if (neighbors) neighbors.push(to);
    else graph.set(from, [to]);
  }

  const visited = new Set<string>();
  const recStack = new Set<string>();

  function hasCycleDFS(node: string, path: string[]): string[] | null {
    visited.add(node);
    recStack.add(node);
    path.push(node);

    const neighbors = graph.get(node) || [];
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        const cyclePath = hasCycleDFS(neighbor, [...path]);
        if (cyclePath) return cyclePath;
      } else if (recStack.has(neighbor)) {
        // Cycle detected
        return [...path, neighbor];
      }
    }

    recStack.delete(node);
    return null;
  }

  // A search from a node an earlier search finished finds no new cycle.
  for (const node of graph.keys()) {
    const cyclePath = hasCycleDFS(node, []);
    if (cyclePath) {
      const cycleWithSources: string[] = [];
      for (const entityId of cyclePath) {
        const sourceValue = entitySource(
          await prolog.query(`kb_entity('${entityId}', _, Props)`),
        );
        cycleWithSources.push(
          sourceValue ? path.basename(sourceValue, ".md") : entityId,
        );
      }

      violations.push({
        rule: "no-cycles",
        entityId: node,
        description: `Circular dependency detected: ${cycleWithSources.join(" → ")}`,
        suggestion:
          "Break cycle by removing one of the depends_on relationships",
      });
      break; // Report only first cycle found
    }
  }

  return violations;
}

export async function checkRequiredFields(
  prolog: PrologProcess,
  allEntityIds: string[],
): Promise<Violation[]> {
  const violations: Violation[] = [];

  const required = [
    "id",
    "title",
    "status",
    "created_at",
    "updated_at",
    "source",
  ];

  for (const entityId of allEntityIds) {
    const result = await prolog.query(`kb_entity('${entityId}', Type, Props)`);

    if (result.success && result.bindings.Props) {
      const propKeys = new Set(
        Array.from(result.bindings.Props.matchAll(/(\w+)\s*=/g), (m) => m[1]),
      );

      for (const field of required) {
        if (!propKeys.has(field)) {
          violations.push({
            rule: "required-fields",
            entityId: entityId,
            description: `Missing required field: ${field}`,
            suggestion: `Add ${field} to entity definition`,
          });
        }
      }
    }
  }

  return violations;
}

export async function checkDeprecatedAdrs(
  prolog: PrologProcess,
): Promise<Violation[]> {
  const violations: Violation[] = [];

  // Use Prolog predicate to find deprecated ADRs without successors
  const adrIds = boundAtoms(
    await prolog.query("setof(Id, deprecated_no_successor(Id), Ids)"),
    "Ids",
  );

  for (const adrId of adrIds) {
    const source = entitySource(
      await prolog.query(`kb_entity('${adrId}', adr, Props)`),
    );

    violations.push({
      rule: "deprecated-adr-no-successor",
      entityId: adrId,
      description:
        "Superseded/deprecated ADR has no successor — add a supersedes link from the replacement ADR",
      suggestion: `Create a new ADR and add: links: [{type: supersedes, target: ${adrId}}]`,
      source,
    });
  }

  return violations;
}

export async function checkDomainContradictions(
  prolog: PrologProcess,
): Promise<Violation[]> {
  const violations: Violation[] = [];

  const result = await prolog.query(
    "setof([A,B,Reason], contradicting_reqs(A, B, Reason), Rows)",
  );

  if (!result.success || !result.bindings.Rows) {
    return violations;
  }

  const rows = parseTriples(result.bindings.Rows);

  for (const [rawReqA, rawReqB, reason] of rows) {
    const reqA = normalizeEntityId(rawReqA);
    const reqB = normalizeEntityId(rawReqB);
    violations.push({
      rule: "domain-contradictions",
      entityId: `${reqA}/${reqB}`,
      description: `${reason} [strict-readiness: contradiction-ready]`,
      suggestion:
        "Supersede one requirement or align both to the same required property",
    });
  }

  return violations;
}

/** The violation/5 rows a `checks:` predicate yields. */
async function strictViolations(
  prolog: PrologProcess,
  predicate: string,
): Promise<Violation[]> {
  const result = await prolog.query(
    `findall(violation(Rule, EntityId, Desc, Sugg, Src),
      checks:${predicate}(violation(Rule, EntityId, Desc, Sugg, Src)),
      Violations)`,
  );
  return result.success
    ? parseViolationRows(`${result.bindings.Violations}`)
    : [];
}

export async function checkStrictFactShape(
  prolog: PrologProcess,
): Promise<Violation[]> {
  return strictViolations(prolog, "strict_fact_shape_violation");
}

export async function checkStrictReqFactPairing(
  prolog: PrologProcess,
): Promise<Violation[]> {
  return strictViolations(prolog, "strict_req_fact_pairing_violation");
}

export async function checkStrictReadiness(
  prolog: PrologProcess,
): Promise<Violation[]> {
  return strictViolations(prolog, "strict_readiness_violation");
}

/** The working tree's symbol records; none when unreadable. */
function workingTreeSymbolRecords(
  workspaceRoot: string,
): { id: string; file: string; name: string }[] {
  try {
    return readImpactManifestResults(workspaceRoot).map((result) => ({
      id: result.entity.id,
      file: result.sourceFile ?? "",
      name: result.entity.title,
    }));
  } catch {
    return [];
  }
}
