import { readFileSync } from "node:fs";
import * as path from "node:path";
import { readAssumptions, withRollback } from "@getkibi/agent-core/assumptions";
import { workspaceCodeContradictions } from "@getkibi/agent-core/code-contradictions";
import { contradictedCodeNote } from "@getkibi/agent-core/code-drift";
import { supersedingRequirement } from "@getkibi/agent-core/knowledge-index";
import {
  createMaintenanceSourceAnalysisService,
  readSnapshotSourceConfig,
} from "../../plugins/maintenance-source-analysis.js";
import {
  type SourceChangeAnalysis,
  analyzeSourceChanges,
  assertSourceAnalysisGate,
} from "../../plugins/source-change-analysis.js";
import { captureStagedSnapshot } from "../../traceability/git-change-snapshot.js";
import {
  readBaseSnapshotKnowledge,
  readSnapshotKnowledge,
} from "../../traceability/snapshot-knowledge.js";
import type { ExtractedSymbol } from "../../traceability/symbol-extract.js";
import { extractSymbolsFromStagedFileAsync } from "../../traceability/symbol-extract.js";
import { assertGitExecutable } from "../../vcs/git-boundary.js";
import { isTraceabilityRelationshipType } from "../symbol-granularity.js";
import { createDeadReceiptDiagnostics } from "./dead-receipts.js";
import {
  createSemanticReviewDiagnostics,
  createSymbolGranularityDiagnostics,
} from "./diagnostics.js";
import {
  createFirmEditGateDiagnostics,
  treeAssumptions,
  treeCodeContradictions,
} from "./firm-edit-gate.js";
import {
  currentSuccessor,
  stagedFirmEditGateOptions,
} from "./firm-edit-staged.js";
import {
  createImpactManifestLookup,
  readImpactManifestResults,
} from "./manifest.js";
import {
  createRequirementStatementDiagnostics,
  readWorkspaceRequirement,
  workspaceFileChanged,
} from "./requirement-statements.js";
import { siblingReviewListing } from "./sibling-rules-range.js";
import {
  createSiblingRuleDiagnostics,
  renamedFilesOf,
  siblingCodeReader,
} from "./sibling-rules.js";
import { normalizeSourceFile } from "./source-changes.js";
import { collectSourceChanges, uniqueSorted } from "./source-changes.js";
import {
  buildNextActions,
  collectLinkedEntities,
  formatExtractedSymbols,
} from "./summaries.js";
import { createSymbolQualityDiagnostics } from "./symbol-quality.js";
import type {
  ChangedFileImpactOptions,
  ChangedFileImpactResult,
} from "./types.js";
import { createUnownedFileDiagnostics } from "./unowned-files.js";

export async function analyzeChangedFileImpact(
  options: ChangedFileImpactOptions,
): Promise<ChangedFileImpactResult> {
  const workspaceRoot = path.resolve(options.workspaceRoot);
  // A diff nobody can read is not an empty one.
  if (options.staged || options.includeWorkingTreeDiff)
    assertGitExecutable(workspaceRoot, "The impact of a Git change");
  const snapshot = options.staged
    ? captureStagedSnapshot(workspaceRoot)
    : undefined;
  const filter = new Set(
    (options.sourceFiles ?? []).map((file) =>
      normalizeSourceFile(workspaceRoot, file),
    ),
  );
  const service = createMaintenanceSourceAnalysisService(
    workspaceRoot,
    snapshot ? readSnapshotSourceConfig(snapshot) : undefined,
  );
  const snapshotInventory = snapshot?.inventory.filter(
    (file) => filter.size === 0 || filter.has(file.path),
  );
  const analyses = snapshotInventory
    ? await analyzeSourceChanges(snapshotInventory, service)
    : undefined;
  if (snapshotInventory)
    assertSourceAnalysisGate(
      snapshotInventory,
      analyses as Map<string, SourceChangeAnalysis>,
    );
  // Metadata (knowledge documents, manifests) is not source.
  const snapshotSources = snapshotInventory?.filter(
    (file) => file.analysisDepth !== "metadata",
  );
  const sourceChanges = snapshotSources
    ? snapshotSources.flatMap((file) =>
        // A skipped or deleted file has no text to read symbols from.
        file.content === undefined
          ? []
          : [
              {
                file: file.path,
                status: file.status,
                hunkRanges: file.hunkRanges,
                content: file.content,
              },
            ],
      )
    : collectSourceChanges({ ...options, workspaceRoot });
  const sourceFiles = uniqueSorted(
    (
      snapshotSources ?? sourceChanges.map((change) => ({ path: change.file }))
    ).map((file) => file.path),
  );
  const snapshotKnowledge = snapshot
    ? readSnapshotKnowledge(
        snapshot.readGit,
        snapshot.headTree,
        snapshot.readBlobs,
      )
    : undefined;
  // The snapshot's requirements and other documents come along: none has a
  // source file, so none is ever active, linked or matched to a symbol.
  const manifestResults =
    snapshotKnowledge ?? readImpactManifestResults(workspaceRoot);
  const manifestLookup = createImpactManifestLookup(manifestResults);
  const snapshotEntities = new Map(
    snapshotKnowledge?.map((result) => [result.entity.id, result.entity]),
  );
  const symbolsByFile = new Map<string, ExtractedSymbol[]>();
  const sourceSymbolsByFile = new Map<string, ExtractedSymbol[]>();

  for (const change of sourceChanges) {
    // Every staged source change was analyzed for the gate.
    // rationale: analyzing the same captured text again gives the same result
    // Stryker disable next-line ConditionalExpression
    const analysis = analyses
      ? (analyses.get(change.file) as SourceChangeAnalysis).after
      : await service.analyzeTextV2(change.file, change.content);
    // rationale: without analyzeText the built-in TypeScript reader is used,
    // which reads every language this service reads without a plugin alike
    // Stryker disable next-line ObjectLiteral
    const analyzer = { analyzeText: async () => analysis };
    const extracted = await extractSymbolsFromStagedFileAsync(
      {
        path: change.file,
        status: change.status,
        hunkRanges: [...change.hunkRanges],
        content: change.content,
      },
      manifestLookup,
      analyzer,
    );
    // With no hunks every declaration of the file is kept, those it does not
    // export too: a class is coarse through them.
    const allSymbols = await extractSymbolsFromStagedFileAsync(
      {
        path: change.file,
        status: change.status,
        content: change.content,
        // rationale: a placeholder hunk keeps every declaration too, and no
        // reader of sourceSymbolsByFile looks at a symbol's hunks
        // Stryker disable next-line ArrayDeclaration
        hunkRanges: [],
      },
      manifestLookup,
      { ...analyzer, includeInternal: true },
    );
    sourceSymbolsByFile.set(change.file, allSymbols);
    symbolsByFile.set(
      change.file,
      extracted.filter((symbol) => symbol.hunkRanges.length > 0),
    );
  }

  const activeSourceFiles = new Set(sourceFiles);
  // has(undefined) is false, so a result without a source file is inactive.
  const activeManifestResults = manifestResults.filter((result) =>
    activeSourceFiles.has(result.sourceFile as string),
  );
  const linkedSourceFiles = new Set(
    manifestResults
      .filter((result) =>
        result.relationships.some((relationship) =>
          isTraceabilityRelationshipType(relationship.type),
        ),
      )
      // A missing source file adds undefined, which names no file.
      .map((result) => result.sourceFile as string),
  );
  const contentByFile = new Map(
    sourceChanges.map((change) => [change.file, change.content]),
  );
  // A snapshot holds every endpoint its symbols link to.
  const readRequirement = (id: string) =>
    snapshotKnowledge
      ? snapshotEntities.get(id)
      : readWorkspaceRequirement(workspaceRoot, id);
  const readTree = (tree: string, file: string): string | undefined => {
    try {
      return (snapshot as NonNullable<typeof snapshot>)
        .readGit(["show", `${tree}:${file}`])
        .toString("utf8");
    } catch {
      // A file the tree does not hold has no text.
    }
    return undefined;
  };
  const requirementChanged = (requirement: { source: string }) =>
    snapshot
      ? snapshot.inventory.some((file) => file.path === requirement.source)
      : workspaceFileChanged(workspaceRoot, requirement.source);
  const impactDiagnostics =
    options.includeImpactDiagnostics === false
      ? []
      : [
          // Named files first: a file without links is the answer a scoped
          // check most easily misreads as "no rule applies".
          ...createUnownedFileDiagnostics({
            workspaceRoot,
            requestedFiles: [...filter],
            linkedSourceFiles,
          }),
          // What the changed code is meant to do, quoted, before the
          // structural findings: "no violations" never compared it.
          ...createRequirementStatementDiagnostics({
            workspaceRoot,
            symbolsByFile,
            readRequirement,
            requirementChanged,
            supersededBy: (id) =>
              snapshotKnowledge
                ? currentSuccessor(snapshotKnowledge, id)
                : supersedingRequirement(workspaceRoot, id),
          }),
          ...(snapshot
            ? await createSiblingRuleDiagnostics({
                knowledge: snapshotKnowledge as NonNullable<
                  typeof snapshotKnowledge
                >,
                readBaseKnowledge: () => {
                  try {
                    return readBaseSnapshotKnowledge(
                      snapshot.readGit,
                      snapshot.baseTree,
                      snapshot.readBlobs,
                    );
                  } catch {
                    // Knowledge the base cannot compile names no earlier link.
                    return [];
                  }
                },
                changedPaths: new Set(
                  snapshot.inventory.flatMap((file) =>
                    file.oldPath === undefined
                      ? [file.path]
                      : [file.path, file.oldPath],
                  ),
                ),
                renames: renamedFilesOf(snapshot.inventory),
                codeHash: siblingCodeReader({
                  readFile: (file) => readTree(snapshot.headTree, file),
                  declarationsOf: (file, content) =>
                    extractSymbolsFromStagedFileAsync(
                      // rationale: only a modified file is cut to its hunks,
                      // so any other status or placeholder hunk reads every declaration alike
                      // Stryker disable next-line StringLiteral,ArrayDeclaration
                      { path: file, status: "A", content, hunkRanges: [] },
                      manifestLookup,
                      // rationale: without analyzeText the built-in TypeScript reader is used,
                      // which reads every language this service reads without a plugin alike
                      // Stryker disable next-line ObjectLiteral,ArrowFunction
                      {
                        analyzeText: async () =>
                          (analyses as Map<string, SourceChangeAnalysis>).has(
                            file,
                          )
                            ? (
                                (
                                  analyses as Map<string, SourceChangeAnalysis>
                                ).get(file) as SourceChangeAnalysis
                              ).after
                            : service.analyzeTextV2(file, content),
                      },
                    ),
                }),
                readRequirementText: (requirement) =>
                  readTree(snapshot.headTree, requirement.source),
                readReview: (reviewPath) =>
                  readTree(snapshot.headTree, reviewPath),
                ...siblingReviewListing(snapshot),
              })
            : []),
          ...(snapshot
            ? await createDeadReceiptDiagnostics(
                snapshot,
                snapshotKnowledge as NonNullable<typeof snapshotKnowledge>,
                () =>
                  readBaseSnapshotKnowledge(
                    snapshot.readGit,
                    snapshot.baseTree,
                    snapshot.readBlobs,
                  ),
              )
            : []),
          ...createFirmEditGateDiagnostics(
            snapshot
              ? await stagedFirmEditGateOptions({
                  // A snapshot has its inventory, sources and knowledge.
                  sourceFiles: snapshotSources as NonNullable<
                    typeof snapshotSources
                  >,
                  // Knowledge documents and manifests too: firm code renamed
                  // to docs/x.md leaves its declarations behind.
                  unreadFiles: snapshotInventory as NonNullable<
                    typeof snapshotInventory
                  >,
                  // Every declaration, each with the hunks it owns, so a
                  // symbol the change only removes lines from is still seen.
                  extractAll: (file) =>
                    extractSymbolsFromStagedFileAsync(
                      // rationale: only a modified file is cut to its hunks,
                      // so any other status reads every declaration alike
                      // Stryker disable next-line StringLiteral
                      { ...file, status: "A" },
                      manifestLookup,
                      {
                        analyzeText: async () =>
                          (
                            (analyses as Map<string, SourceChangeAnalysis>).get(
                              file.path,
                            ) as SourceChangeAnalysis
                          ).after,
                      },
                    ),
                  extractBase: async (file) => {
                    const basePath = file.oldPath ?? file.path;
                    const content = readTree(snapshot.baseTree, basePath);
                    // rationale: the placeholder is matched only by name and
                    // has none, so it matches no declaration, as no entry does
                    // Stryker disable next-line ArrayDeclaration
                    if (content === undefined) return [];
                    return extractSymbolsFromStagedFileAsync(
                      // rationale: only a modified file is cut to its hunks,
                      // so any other status reads every declaration alike
                      // Stryker disable next-line StringLiteral
                      { ...file, path: basePath, content, status: "A" },
                      manifestLookup,
                      {
                        // An unread file (skipped, or renamed to a path
                        // that is not source) was not analyzed.
                        analyzeText: async (name, text) =>
                          (analyses as Map<string, SourceChangeAnalysis>).has(
                            file.path,
                          )
                            ? (
                                (
                                  analyses as Map<string, SourceChangeAnalysis>
                                ).get(file.path) as SourceChangeAnalysis
                              ).before
                            : service.analyzeTextV2(name, text),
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
                  knowledge: snapshotKnowledge as NonNullable<
                    typeof snapshotKnowledge
                  >,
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
                  readChanged: (file) => readTree(snapshot.headTree, file),
                  readBase: (file) => readTree(snapshot.baseTree, file),
                  readContent: (file) => contentByFile.get(file),
                  readReceipt: (receiptPath) =>
                    readTree(snapshot.headTree, receiptPath),
                  readContradictions: () =>
                    treeCodeContradictions(snapshot.readGit, snapshot.headTree),
                  readAssumptions: () =>
                    treeAssumptions(snapshot.readGit, snapshot.headTree),
                  assumptionWithRollback: (record) =>
                    withRollback(workspaceRoot, record),
                  contradictedCodeNote: (record) =>
                    contradictedCodeNote(workspaceRoot, record),
                  // rationale: the gate reads the answer only as `=== true`, so
                  // undefined is the same answer as false
                  // Stryker disable next-line ArrowFunction
                  hasUnstagedChanges: () => false,
                })
              : {
                  symbolsByFile,
                  readContent: (file) => contentByFile.get(file),
                  readRequirement,
                  readReasonDocument: (requirement) => {
                    try {
                      return readFileSync(
                        path.resolve(workspaceRoot, requirement.source),
                        "utf8",
                      );
                    } catch {
                      // A document that cannot be read says nothing about why.
                    }
                    return undefined;
                  },
                  requirementChanged,
                  supersededBy: (id) =>
                    supersedingRequirement(workspaceRoot, id),
                  readReceipt: (receiptPath) => {
                    try {
                      return readFileSync(
                        path.join(workspaceRoot, receiptPath),
                      ).toString("utf8");
                    } catch {
                      // A receipt that cannot be read counts as missing.
                    }
                    return undefined;
                  },
                  readContradictions: () =>
                    workspaceCodeContradictions(workspaceRoot),
                  readAssumptions: () => readAssumptions(workspaceRoot),
                  assumptionWithRollback: (record) =>
                    withRollback(workspaceRoot, record),
                  contradictedCodeNote: (record) =>
                    contradictedCodeNote(workspaceRoot, record),
                },
          ),
          ...createSymbolGranularityDiagnostics({
            manifestResults: activeManifestResults,
            symbolsByFile,
            sourceSymbolsByFile,
          }),
          ...createSymbolQualityDiagnostics({
            manifestResults: activeManifestResults,
            symbolsByFile,
          }),
          ...createSemanticReviewDiagnostics({
            symbolsByFile,
            // Every symbol here is in an active file.
            linkedSourceFiles,
          }),
        ];
  const maxDiagnostics = options.maxDiagnostics as number;
  // undefined >= 0 is false, so no cap leaves every diagnostic.
  const cappedDiagnostics =
    maxDiagnostics >= 0
      ? impactDiagnostics.slice(0, maxDiagnostics)
      : impactDiagnostics;

  snapshot?.assertUnchanged();
  return {
    impactDiagnostics: cappedDiagnostics,
    sourceFiles,
    extractedSymbols: formatExtractedSymbols(symbolsByFile),
    linkedEntities: collectLinkedEntities(
      symbolsByFile,
      manifestResults,
      activeSourceFiles,
    ),
    nextActions: buildNextActions(sourceFiles),
  };
}
