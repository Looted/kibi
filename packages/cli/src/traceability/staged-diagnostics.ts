import {
  meaningOf,
  pluginDeclarations,
  readContent,
} from "../operations/mutation/declarations.js";
import type { QualityDiagnostic } from "../public/impact/types.js";
import { SYMBOL_ROLES } from "../public/symbol-granularity.js";
import {
  KIBI_STAGED_IMPACT_EVIDENCE_DOC,
  KIBI_SYMBOLS_MANIFEST_PATH,
  type KibiImpactEvidence,
  type KibiImpactSymbolsManifestFileDetail,
  getMissingBehaviorSourcePaths,
} from "./evidence-model.js";

export type KibiImpactDiagnosticId =
  | "kibi_impact_evidence_missing"
  | "symbols_manifest_stale"
  | "pending_symbol_unresolved"
  | "symbol_granularity_violation"
  | "symbol_semantic_review_needed"
  | "source_file_unowned"
  | "requirement_statement_unverified"
  | "firm_edit_unreviewed"
  | "firm_edit_breaks_rule"
  | "firm_edit_comment_only_skipped"
  | "firm_edit_import_only_skipped"
  | "sibling_rule_unreviewed"
  | "review_receipt_dead"
  | "firm_edit_assumed"
  | "firm_requirement_contradicted"
  | "firm_reason_missing"
  | "schema_plugin_missing"
  | "schema_snapshot_failed"
  | "schema_entry_missing"
  | "decision_unapproved"
  | "multi_requirement_symbol_review"
  | "duplicate_symbol_coordinate_review"
  | "duplicate_symbol_manifest_entries"
  | "component_mixed_purpose_review"
  | "broad_requirement_review"
  | "requirement_status_review"
  | "strict_fact_modeling_review"
  | "logical_coverage_review"
  | "entity_id_style_review";

/** Manifest symbol entries that share one source file and title. */
export interface AmbiguousManifestEntry {
  sourceFile: string;
  title: string;
  /** Every colliding entity id, sorted. */
  ids: readonly string[];
}

export interface KibiImpactDiagnostic extends QualityDiagnostic {
  /** Stable staged-enforcement diagnostic identifier. */
  id: KibiImpactDiagnosticId;
  category: QualityDiagnostic["category"];
  /** Repo-relative files that explain why the diagnostic fired. */
  files: readonly string[];
  /** User-facing docs that explain the policy. */
  docs: readonly string[];
  /** Exact CLI-facing diagnostic message. */
  message: string;
  /** Deterministic remediation guidance. */
  suggestion: string;
  /**
   * Cause-level lines (per file: extraction vs evidence symbol counts, the
   * uncovered symbol names) rendered between the Files and Docs lines so the
   * error names what to fix instead of only the verdict.
   */
  details?: readonly string[];
}

function formatFileList(paths: string[]): string {
  return paths.join(", ");
}

/**
 * Every name, in order: the gate output is the list a person works through,
 * so it is never cut short.
 */
function formatNameList(names: readonly string[]): string {
  return names.join(", ");
}

function symbolsManifestFileDetails(
  evidence: KibiImpactEvidence,
  paths: readonly string[],
): KibiImpactSymbolsManifestFileDetail[] {
  const pathSet = new Set(paths);
  return (
    evidence.symbolsManifest.fileDetails?.filter((detail) =>
      pathSet.has(detail.path),
    ) ?? []
  );
}

function manifestDetailLines(
  detail: KibiImpactSymbolsManifestFileDetail,
  symbolsManifestPath: string,
): string[] {
  const lines = [
    detail.changedCount === undefined
      ? `${detail.path} — extraction finds ${detail.expectedCount} symbol(s), evidence covers ${detail.coveredCount}.`
      : `${detail.path} — this commit adds or changes ${detail.changedCount} of ${detail.expectedCount} declaration(s); the gaps below are the ones it is judged on.`,
  ];
  if (detail.missing.length > 0) {
    const names = detail.missing.map(
      (entry) => `${entry.title} (line ${entry.line})`,
    );
    lines.push(`    Not in ${symbolsManifestPath}: ${formatNameList(names)}`);
  }
  if (detail.extra.length > 0) {
    lines.push(
      `    Evidence without a matching symbol: ${formatNameList(detail.extra)}`,
    );
  }
  return lines;
}

function createMissingEvidenceDiagnostic(
  paths: string[],
  symbolsManifestPath: string,
  fileDetails: readonly KibiImpactSymbolsManifestFileDetail[],
): KibiImpactDiagnostic {
  const uncoveredByPath = new Map(
    fileDetails
      .filter((detail) => detail.missing.length > 0)
      .map((detail) => [detail.path, detail]),
  );
  const details = paths.flatMap((filePath) => {
    const detail = uncoveredByPath.get(filePath);
    if (!detail) return [];
    return [
      `${filePath} — symbols without authored evidence: ${formatNameList(
        detail.missing.map((entry) => entry.title),
      )}`,
    ];
  });
  const suggestionSuffix =
    details.length > 0
      ? ` For symbol-level evidence, author ${symbolsManifestPath} entries (kibi upsert) for the listed uncovered symbols.`
      : "";
  return {
    id: "kibi_impact_evidence_missing",
    severity: "error",
    blocking: true,
    category: "fact",
    files: [...paths],
    docs: [KIBI_STAGED_IMPACT_EVIDENCE_DOC],
    message: `Behavior-changing staged files are missing staged Kibi impact evidence (see ${KIBI_STAGED_IMPACT_EVIDENCE_DOC}): ${formatFileList(paths)}`,
    suggestion: `Query Kibi via MCP before deciding. MCP writes update KB state but do not stage tracked evidence; also stage requirement/scenario/test/fact/symbol markdown or authored ${symbolsManifestPath} metadata. Re-run kibi check --staged after staging tracked evidence.${suggestionSuffix}`,
    ...(details.length > 0
      ? {
          details,
          evidence: {
            uncoveredSymbols: fileDetails.map((detail) => ({
              path: detail.path,
              titles: detail.missing.map((entry) => entry.title),
            })),
          },
        }
      : {}),
  };
}

function createSymbolsManifestStaleDiagnostic(
  paths: string[],
  symbolsManifestPath: string,
  fileDetails: readonly KibiImpactSymbolsManifestFileDetail[],
): KibiImpactDiagnostic {
  const hasMissingSymbols = fileDetails.some(
    (detail) => detail.missing.length > 0,
  );
  const hasExtraSymbols = fileDetails.some((detail) => detail.extra.length > 0);
  const details = fileDetails.flatMap((detail) =>
    manifestDetailLines(detail, symbolsManifestPath),
  );
  const steps = [
    ...(hasMissingSymbols
      ? [
          `author ${symbolsManifestPath} entries for the listed declarations (kibi upsert), each with a symbol_role (${SYMBOL_ROLES.join(", ")}); behavioral code also needs implements and covered_by links, and a function, class, method, property, accessor or variable holding a function always does; never invent a requirement link to pass the gate`,
        ]
      : []),
    ...(hasExtraSymbols
      ? [
          `re-point or remove (kibi delete) the ${symbolsManifestPath} entries whose declaration is gone`,
        ]
      : []),
  ];
  const stepText = steps.join(", and ");
  const suggestion = `${
    steps.length > 0
      ? `${stepText.charAt(0).toUpperCase()}${stepText.slice(1)}. `
      : ""
  }Stage ${symbolsManifestPath} with the behavior edit, then re-run kibi check --staged.`;
  return {
    id: "symbols_manifest_stale",
    severity: "error",
    blocking: true,
    category: "symbol",
    files: [symbolsManifestPath, ...paths],
    docs: [KIBI_STAGED_IMPACT_EVIDENCE_DOC],
    message: `${symbolsManifestPath} does not cover the declarations of staged source files: ${formatFileList(paths)}`,
    suggestion,
    ...(fileDetails.length > 0
      ? {
          details,
          evidence: {
            symbolsManifest: fileDetails.map((detail) => ({
              path: detail.path,
              expectedCount: detail.expectedCount,
              coveredCount: detail.coveredCount,
              missing: detail.missing,
              extra: detail.extra,
            })),
          },
        }
      : {}),
  };
}

/**
 * Collects deterministic staged diagnostics for Kibi impact enforcement.
 *
 * This function assumes upstream staged analysis has already classified source
 * files and manifest freshness. It only evaluates explicit predicates recorded in
 * `KibiImpactEvidence`.
 */
export function collectStagedKibiDiagnostics(
  evidence: KibiImpactEvidence,
  symbolsManifestPath: string = KIBI_SYMBOLS_MANIFEST_PATH,
): KibiImpactDiagnostic[] {
  const diagnostics: KibiImpactDiagnostic[] = [];

  if (
    evidence.symbolsManifest.state === "stale" &&
    evidence.symbolsManifest.sourcePaths.length > 0
  ) {
    const stalePaths = [...evidence.symbolsManifest.sourcePaths].sort();
    diagnostics.push(
      createSymbolsManifestStaleDiagnostic(
        stalePaths,
        symbolsManifestPath,
        symbolsManifestFileDetails(evidence, stalePaths),
      ),
    );
  }

  const missingBehaviorPaths = getMissingBehaviorSourcePaths(evidence);
  if (missingBehaviorPaths.length > 0) {
    diagnostics.push(
      createMissingEvidenceDiagnostic(
        missingBehaviorPaths,
        symbolsManifestPath,
        symbolsManifestFileDetails(evidence, missingBehaviorPaths),
      ),
    );
  }

  return diagnostics;
}

/**
 * Blocking diagnostics for changed symbols whose source file and title match
 * several manifest entries: the entries cannot be told apart, so none of their
 * links reach the symbol.
 */
export function createAmbiguousManifestEntryDiagnostics(
  changedSymbols: readonly {
    name: string;
    location: { file: string };
  }[],
  ambiguous: ReadonlyMap<string, AmbiguousManifestEntry>,
  symbolsManifestPath: string,
): KibiImpactDiagnostic[] {
  const reported = new Set<string>();
  const diagnostics: KibiImpactDiagnostic[] = [];
  for (const symbol of changedSymbols) {
    const key = `${symbol.location.file}:${symbol.name}`;
    const entry = ambiguous.get(key);
    if (!entry || reported.has(key)) continue;
    reported.add(key);
    diagnostics.push({
      id: "duplicate_symbol_manifest_entries",
      severity: "error",
      blocking: true,
      category: "symbol",
      entityId: entry.ids[0] as string,
      source: symbolsManifestPath,
      files: [symbolsManifestPath, entry.sourceFile],
      docs: ["docs/symbol-traceability-taxonomy.md"],
      message: `Manifest entries ${entry.ids.join(", ")} share title ${entry.title} and source ${entry.sourceFile}, so none of their links can be attached to the changed symbol.`,
      suggestion: `Merge the entries into one (keep every link on it) or give each a distinct title in ${symbolsManifestPath}, then stage the manifest with the code.`,
      evidence: {
        candidateIds: [...entry.ids],
        title: entry.title,
        sourceFile: entry.sourceFile,
      },
    });
  }
  return diagnostics;
}

/** Why a pending symbol's declaration cannot be linked, though it is there. */
export type PendingBlocker = Readonly<{
  /** What the staged file holds under the symbol's title. */
  found: string;
  /** The names the file offers instead. */
  names: readonly string[];
}>;

/**
 * For each pending symbol whose staged file has its title but no extractor
 * resolves it to one declaration: what is there, so the diagnostic does not
 * ask for code that is already written.
 */
export async function pendingSymbolBlockers(
  workspaceRoot: string,
  authoredSymbols: Parameters<typeof createPendingSymbolDiagnostics>[0],
  readStaged: (file: string) => string | null,
  deps: Readonly<{ pluginDeclarations: typeof pluginDeclarations }> = {
    pluginDeclarations,
  },
): Promise<Map<string, PendingBlocker>> {
  const blockers = new Map<string, PendingBlocker>();
  for (const { entity, sourceFile } of authoredSymbols) {
    if (entity.status !== "pending" || sourceFile === undefined) continue;
    const content = readStaged(sourceFile);
    if (content === null) continue;
    const read = await readContent(workspaceRoot, sourceFile, content, deps);
    const meaning = meaningOf(read, entity.title);
    if (meaning.kind === "coarse" || meaning.kind === "several")
      blockers.set(entity.id, {
        found:
          meaning.kind === "coarse"
            ? `declares ${entity.title} only as a coarse declaration, which a link cannot name`
            : `declares several things named ${entity.title}`,
        names: meaning.candidates,
      });
  }
  return blockers;
}

/**
 * Blocking diagnostics for durable planned symbols (`status: "pending"`) that
 * have not yet been implemented and resolved by `kibi sync`.
 */
export function createPendingSymbolDiagnostics(
  authoredSymbols: readonly {
    entity: { id: string; title: string; status?: string };
    sourceFile?: string;
  }[],
  symbolsManifestPath: string,
  blockers: ReadonlyMap<string, PendingBlocker> = new Map(),
): KibiImpactDiagnostic[] {
  const diagnostics: KibiImpactDiagnostic[] = [];
  for (const record of authoredSymbols) {
    if (record.entity.status !== "pending") continue;
    const sourceFile = record.sourceFile ?? "(unknown file)";
    const blocker = blockers.get(record.entity.id);
    const names = blocker?.names.join(", ");
    diagnostics.push({
      id: "pending_symbol_unresolved",
      severity: "error",
      blocking: true,
      category: "symbol",
      entityId: record.entity.id,
      source: symbolsManifestPath,
      files: record.sourceFile
        ? [record.sourceFile, symbolsManifestPath]
        : [symbolsManifestPath],
      docs: ["docs/symbol-traceability-taxonomy.md"],
      message:
        blocker === undefined
          ? `Planned symbol ${record.entity.id} (${record.entity.title} in ${sourceFile}) is still pending and cannot be committed until its declaration exists and is resolved.`
          : `Planned symbol ${record.entity.id} (${record.entity.title} in ${sourceFile}) is still pending: ${sourceFile} ${blocker.found}. Names it can link: ${names}.`,
      suggestion:
        blocker === undefined
          ? `Implement ${record.entity.title} in ${sourceFile} and run 'kibi sync --refresh-symbol-coordinates' (which promotes ${record.entity.id} to active with exact coordinates), or delete/re-point ${record.entity.id} before committing.`
          : `Re-point ${record.entity.id} to the one that implements the requirement (upsert the symbol with that name as its title) and run 'kibi sync --refresh-symbol-coordinates', or delete ${record.entity.id} before committing.`,
      evidence: {
        symbolId: record.entity.id,
        title: record.entity.title,
        sourceFile,
        ...(blocker === undefined ? {} : { linkableNames: blocker.names }),
      },
    });
  }
  return diagnostics;
}
