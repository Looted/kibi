import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  ASSUME_AND_CARRY_ON,
  ASSUMPTION_VERSION,
  type Assumption,
  type AssumptionSide,
  CODE_CONTRADICTION_KIND,
  RULE_CHANGE_KIND,
  assumptionFile,
  assumptionFileHash,
  assumptionPath,
  openAssumptions,
  readAssumptions,
  serializeAssumption,
} from "@getkibi/agent-core/assumptions";
import {
  CODE_CONTRADICTION_VERSION,
  type CodeContradiction,
  codeContradictionPath,
  contradictionQuestionText,
  openCodeContradictions,
  parseCodeContradiction,
  readCodeContradictions,
  serializeCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import {
  type CodeHistory,
  behaviourBeforeRecord,
  codeChangedAfterRecord,
  codeHistoryBeforeRecord,
  contradictedCodeNote,
  contradictionOrigin,
  describeLastTouch,
  editTouchesStatement,
  readRequirementDocument,
} from "@getkibi/agent-core/code-drift";
import {
  FIRM_EDIT_RECEIPT_VERSION,
  FIRM_EDIT_REMOVED_CODE_HASH,
  type FirmEditCode,
  type FirmEditReceipt,
  type FirmEditVerdict,
  firmEditLegacyReceiptPath,
  firmEditReceiptPath,
  firmEditStatementHash,
  firmEditStatementVersion,
  parseFirmEditReceipt,
  serializeFirmEditReceipt,
} from "@getkibi/agent-core/firm-edit-review";
import {
  type IndexedSymbol,
  linkedCodeOf,
  loadKnowledgeIndex,
  readEntitySummary,
  supersedingRequirement,
} from "@getkibi/agent-core/knowledge-index";
import {
  RECORD_REASON_PLACEHOLDER,
  RECORD_REASON_QUOTE_PLACEHOLDER,
  recordReasonStep,
} from "@getkibi/agent-core/reason-text";
import { KbRejection } from "../../cli-errors.js";
import type { ExtractionResult } from "../../extractors/markdown.js";
import { createMaintenanceSourceAnalysisService } from "../../plugins/maintenance-source-analysis.js";
import { readBlobsInBatches } from "../../traceability/git-change-snapshot.js";
import { readBaseSnapshotKnowledge } from "../../traceability/snapshot-knowledge.js";
import {
  type ExtractedSymbol,
  extractSymbolsFromStagedFileAsync,
} from "../../traceability/symbol-extract.js";
import {
  normalizeRepoRelativePath,
  resolveWorkspaceSourceAbsolute,
} from "../../utils/repo-relative-path.js";
import { withWorkspaceRelativePaths } from "../../workspace-path.js";
import {
  fileCode,
  mergeValueTypePairs,
  symbolCode,
} from "../impact/firm-edit-code.js";
import {
  implementedRequirementIds,
  isCurrentFirmRequirement,
  removedSymbolRecords,
  requirementStatement,
} from "../impact/firm-edit-gate.js";
import { symbolImportsHash } from "../impact/import-bindings.js";
import {
  createImpactManifestLookup,
  readImpactManifestResults,
} from "../impact/manifest.js";
import {
  readWorkspaceRequirement,
  requirementDocumentPath,
} from "../impact/requirement-statements.js";
import {
  type ChangedGateRunner,
  executeChangedCheck,
  runChangedGate,
} from "./changed-check.js";
import { leftOutOfRetry, settledInput, withReadings } from "./input-forms.js";
import {
  LOSSY_RETRY_REASON,
  NOT_READY_PREFIX,
  RETRY_MAX_CHARS,
  type RetryAction,
  assertCallHoldsNoSecret,
  placeholder,
  redactedInput,
  retryAction,
} from "./input-recovery.js";
import { otherRulesOf } from "./other-rules.js";
import { normalizeReviewInput } from "./review-input.js";
import { quotable } from "./secret-echo.js";
import {
  type PlannedSiblingReview,
  SIBLING_PLACEHOLDERS,
  SIBLING_REVIEW_ISSUE,
  type SiblingFix,
  SiblingRefusal,
  type SiblingReviewDeps,
  type SiblingReviewEntry,
  isSiblingReviewEntry,
  planSiblingReview,
  readReviewKnowledge,
  readReviewRenames,
  writeSiblingReview,
} from "./sibling-review.js";
import type { OperationContext, OperationResult } from "./types.js";

/**
 * `kb_review_firm_edit` (CLI `kibi review-firm-edit`): record the agent's verdict that its change to a
 * symbol implementing a current firm requirement keeps that rule or changes
 * it, or that the code already contradicted the rule before the change
 * (`contradicted`), or the person's words that a contradicted rule holds as
 * stated (`holds`). Each receipt is one file under `.kb/firm-edit-reviews/`, bound to the
 * requirement's statement and the symbol's code as they are now, so it stops
 * matching when either changes. `kibi check --staged` reads the receipts.
 *
 * The symbol is found the way the gate and the hooks find it: a declaration
 * the source analysis places, else a `.kb/symbols.yaml` record with source
 * coordinates (a module-level or coarse symbol, as the hooks' index reads
 * it), else a record HEAD has and the workspace removed. With `staged`, the
 * code and the requirement are read from the Git index, as the commit gate
 * reads them.
 */

/**
 * `keeps` and `changes` judge the agent's change; `contradicted` records that
 * the code before the change already says otherwise than the statement (see
 * `CodeContradiction`); `holds` records the person's words, in
 * `requestQuote`, that a contradicted requirement holds as stated;
 * `assumption` records the side the agent took where only the person can
 * decide (see `Assumption`). A `changes` verdict that carries
 * `conflictQuestion` also records the change as such an assumption.
 */
export type FirmEditReviewVerdict =
  | FirmEditVerdict
  | "contradicted"
  | "holds"
  | "assumption";

export type FirmEditReviewEntry = {
  requirementId: string;
  sourceFile: string;
  symbol: string;
  verdict: FirmEditReviewVerdict;
  note: string;
  requestQuote?: string;
  /**
   * For `holds` where the code's history predates the requirement (see
   * `conflictHistories`): the exact question the agent asked the person, which
   * names the commit; `requestQuote` is then their reply to it.
   */
  conflictQuestion?: string;
  /**
   * For `keeps` and `contradicted`: the version of the requirement's current
   * statement (see `firmEditStatementVersion`), which Kibi shows beside the
   * full statement.
   */
  statementVersion?: string;
  /**
   * For `assumption`: what the agent did about the code; `make_change` for a
   * `changes` verdict recorded as an assumption.
   */
  side?: AssumptionSide;
  /**
   * For an assumption: the commits that carry the work, when there are any
   * yet.
   */
  rollback?: readonly string[];
};

/** The reviews of a firm requirement's code, which this route always recorded. */
export type FirmEditReviewInput = {
  reviews: readonly FirmEditReviewEntry[];
  dryRun?: boolean;
  staged?: boolean;
};

/**
 * What the route takes: reviews of firm code, and sibling-rule verdicts for
 * new code (see `SiblingReviewEntry`), in one list.
 */
export type ReviewFirmEditInput = {
  reviews: readonly (FirmEditReviewEntry | SiblingReviewEntry)[];
  dryRun?: boolean;
  staged?: boolean;
};

export type ReviewFirmEditDeps = {
  /** The symbols of a workspace file, with their implements links. */
  symbolsOf: (
    workspaceRoot: string,
    sourceFile: string,
    content: string,
  ) => Promise<readonly ExtractedSymbol[]>;
  /** A file's text in the Git index; undefined when it is not there. */
  readStaged: (
    workspaceRoot: string,
    relativePath: string,
  ) => string | undefined;
  /** The symbols the hooks' knowledge index holds for a file. */
  indexedSymbols: (
    workspaceRoot: string,
    sourceFile: string,
  ) => readonly IndexedSymbol[];
  /** The authored knowledge at HEAD; empty without a HEAD commit. */
  headKnowledge: (workspaceRoot: string) => readonly ExtractionResult[];
  /** A file's text at HEAD; undefined when it is not there. */
  readHead: (workspaceRoot: string, relativePath: string) => string | undefined;
  /** The commit gate's verdict on files, as kb_check {changed:true} runs it. */
  changedGate: ChangedGateRunner;
  /**
   * The authored knowledge a sibling-rule verdict is judged against; the
   * Git index's or the working tree's (see `readReviewKnowledge`).
   */
  siblingKnowledge?: SiblingReviewDeps["knowledge"];
  /** The files the change renames (see `readReviewRenames`). */
  siblingRenames?: NonNullable<SiblingReviewDeps["renames"]>;
  now: () => Date;
};

async function workspaceSymbols(
  workspaceRoot: string,
  sourceFile: string,
  content: string,
): Promise<readonly ExtractedSymbol[]> {
  const service = createMaintenanceSourceAnalysisService(workspaceRoot);
  const analysis = await service.analyzeTextV2(sourceFile, content);
  return extractSymbolsFromStagedFileAsync(
    // rationale: with no hunks the extractor keeps every symbol whatever the
    // status, and a placeholder hunk without line numbers is owned by every
    // symbol, so either way it keeps them all.
    // Stryker disable next-line StringLiteral, ArrayDeclaration
    { path: sourceFile, status: "M", content, hunkRanges: [] },
    createImpactManifestLookup(readImpactManifestResults(workspaceRoot)),
    { analyzeText: async () => analysis },
  );
}

function gitIn(workspaceRoot: string) {
  return (args: readonly string[]): Buffer =>
    execFileSync("git", args, {
      cwd: workspaceRoot,
      maxBuffer: 64 * 1024 * 1024,
      // rationale: an empty stdio list means three pipes: git show reads no
      // stdin, and a piped stderr is captured (a given stdio never echoes it),
      // so the answer and the error are the same as with ignored streams.
      // Stryker disable next-line ArrayDeclaration
      stdio: ["ignore", "pipe", "ignore"],
    });
}

function readStagedFile(
  workspaceRoot: string,
  relativePath: string,
): string | undefined {
  try {
    return gitIn(workspaceRoot)(["show", `:${relativePath}`]).toString("utf8");
  } catch {
    // Not in the index, or not a repository.
  }
  return undefined;
}

function readHeadFile(
  workspaceRoot: string,
  relativePath: string,
): string | undefined {
  try {
    return gitIn(workspaceRoot)(["show", `HEAD:${relativePath}`]).toString(
      "utf8",
    );
  } catch {
    // Not at HEAD, or no HEAD commit.
  }
  return undefined;
}

function readHeadKnowledge(workspaceRoot: string): readonly ExtractionResult[] {
  try {
    return readBaseSnapshotKnowledge(gitIn(workspaceRoot), "HEAD", (oids) =>
      readBlobsInBatches(workspaceRoot, oids),
    );
  } catch {
    // No HEAD commit, or knowledge HEAD cannot compile: nothing was removed.
  }
  return [];
}

function indexedWorkspaceSymbols(
  workspaceRoot: string,
  sourceFile: string,
): readonly IndexedSymbol[] {
  const fromIndex = loadKnowledgeIndex(workspaceRoot).files[sourceFile] ?? [];
  const byId = new Map<string, IndexedSymbol>(
    fromIndex.map((symbol) => [
      symbol.id,
      {
        ...symbol,
        implements: [...symbol.implements],
        coveredBy: [...symbol.coveredBy],
        executableFor: [...symbol.executableFor],
      },
    ]),
  );
  for (const result of readImpactManifestResults(workspaceRoot)) {
    if ((result.sourceFile ?? result.entity.source) !== sourceFile) continue;
    const implementsIds = result.relationships
      .filter((rel) => rel.type === "implements" && rel.to.startsWith("REQ-"))
      .map((rel) => rel.to);
    if (implementsIds.length === 0) continue;
    const existing = byId.get(result.entity.id);
    if (existing !== undefined) {
      for (const reqId of implementsIds)
        if (!existing.implements.includes(reqId))
          existing.implements.push(reqId);
    } else {
      byId.set(result.entity.id, {
        id: result.entity.id,
        title: result.entity.title,
        implements: [...new Set(implementsIds)],
        coveredBy: [],
        executableFor: [],
      });
    }
  }
  return [...byId.values()];
}

export const REVIEW_FIRM_EDIT_DEPS: ReviewFirmEditDeps = {
  symbolsOf: workspaceSymbols,
  readStaged: readStagedFile,
  indexedSymbols: indexedWorkspaceSymbols,
  headKnowledge: readHeadKnowledge,
  readHead: readHeadFile,
  changedGate: runChangedGate,
  siblingKnowledge: readReviewKnowledge,
  siblingRenames: readReviewRenames,
  now: () => new Date(),
};

const REVIEW_ISSUE = { rule: "firm_edit_review_invalid", field: "reviews" };

/** What a retry puts in a review field only the caller can supply. */
export const REVIEW_PLACEHOLDERS = {
  note: "why the change keeps or changes the rule, or what contradicts it",
  requirementId: "the REQ id the review is about",
  requestQuote: "the person's own words that the requirement holds as stated",
  conflictQuestion: "the question the person has to answer",
  side: "keep_code or make_change",
  sourceFile: "the edited file",
  symbol: "the declaration that was edited",
} as const;

type ReviewField = keyof typeof REVIEW_PLACEHOLDERS;

/**
 * A refused review rewritten as one to send instead; undefined leaves it out
 * of the call, where no review of it would be recorded.
 */
type ReviewFix = (
  entry: FirmEditReviewEntry,
) => FirmEditReviewEntry | undefined;

const REVIEW_FIXES = new WeakMap<KbRejection, ReviewFix | undefined>();

function rejectionWith(message: string, fix?: ReviewFix): KbRejection {
  const rejection = new KbRejection("VALIDATION_FAILED", message, [
    REVIEW_ISSUE,
  ]);
  REVIEW_FIXES.set(rejection, fix);
  return rejection;
}

function refuseWith(message: string, fix?: ReviewFix): never {
  throw rejectionWith(message, fix);
}

/**
 * Refusals whose words depend on the verdicts Kibi would take instead, which
 * only the whole call can tell: each is worded once those are known.
 */
const WORDED_LATER = new WeakMap<KbRejection, Wording>();

type Wording = Readonly<{
  /** The verdicts the words turn on; only these are judged. */
  among: readonly string[];
  word: (offered: readonly string[]) => KbRejection;
}>;

function refuseLater(
  /** Why, where no verdict is to be offered in its place. */
  reason: string,
  among: Wording["among"],
  word: Wording["word"],
): never {
  const rejection = rejectionWith(reason);
  WORDED_LATER.set(rejection, { among, word });
  throw rejection;
}

/** Refuse a review one field of which fails; `fix` is its value when Kibi knows it. */
function refuse(message: string, field?: ReviewField, fix?: string): never {
  return refuseWith(
    message,
    field === undefined
      ? undefined
      : (entry) => ({
          ...entry,
          [field]: fix ?? placeholder(REVIEW_PLACEHOLDERS[field]),
        }),
  );
}

/** What a retry asks for where only the caller can choose. */
const SIDE_PLACEHOLDER = placeholder(
  "keep_code if you left the behaviour as it was, make_change if you made the requested change",
) as AssumptionSide;
// rationale: the placeholder names no commit, so it never passes for the
// question that has to name one.
const QUESTION_PLACEHOLDER = placeholder(
  "the question the person has to answer, naming the commit the refusal shows",
);
const ASKED_PLACEHOLDER = placeholder(
  "the exact question you asked the person, naming the commit the refusal shows",
);

const CONTRADICTION_NOTE_PLACEHOLDER = placeholder(
  "what in the code contradicts it",
);
const HOLDS_NOTE_PLACEHOLDER = placeholder("why it holds, in your words");
/** Where the caller chooses the requirement, its version is read with it. */
const CHOSEN_VERSION_PLACEHOLDER = placeholder(
  "the version shown beside the statement of the requirement you choose",
);
/** The verdict of a retried sibling review Kibi takes none for. */
const NO_VERDICT_PLACEHOLDER = placeholder(
  "no verdict is taken for this review now: do what the refusal says first",
);
/** Every placeholder Kibi puts in a review it offers, however long. */
const OFFERED_PLACEHOLDERS: readonly string[] = [
  ...[
    ...Object.values(REVIEW_PLACEHOLDERS),
    ...Object.values(SIBLING_PLACEHOLDERS),
  ].map(placeholder),
  SIDE_PLACEHOLDER,
  QUESTION_PLACEHOLDER,
  ASKED_PLACEHOLDER,
  CONTRADICTION_NOTE_PLACEHOLDER,
  HOLDS_NOTE_PLACEHOLDER,
  // What a sibling-rule refusal offers beside its named fields.
  placeholder("a file inside the workspace"),
  placeholder("a file of UTF-8 text"),
  placeholder("a declaration of the file that implements a requirement"),
  // What a pre-edit hook's note puts in the input it hands the agent.
  placeholder("keeps, changes or contradicted"),
  placeholder("the verdict kb_check or the refusal names for this symbol"),
  NO_VERDICT_PLACEHOLDER,
  CHOSEN_VERSION_PLACEHOLDER,
  placeholder(
    "why the edit keeps or changes the rule, or what in the code contradicts it",
  ),
];

/** The placeholders that list their choices or name what they are about. */
const CHOICE_PLACEHOLDER =
  /<(?:(?:one of|the one|the REQ id of|for keeps or contradicted:|why the rule does not apply,) [^<>]*|(?:keeps|changes|contradicted|assumption)(?: \| (?:keeps|changes|contradicted|assumption))+)>/u;

/**
 * The placeholder a field of a review still holds: one Kibi offered, inside
 * any text, or the field's own name as the whole value.
 */
function unfilledPlaceholder(
  field: string,
  value: unknown,
): string | undefined {
  const texts = [value].flat().filter((text) => typeof text === "string");
  for (const text of texts) {
    const found =
      OFFERED_PLACEHOLDERS.find((offered) => text.includes(offered)) ??
      CHOICE_PLACEHOLDER.exec(text)?.[0] ??
      (text.trim() === placeholder(field) ? placeholder(field) : undefined);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** A line for each field of `review` that still holds a placeholder. */
export function unfilledFields(
  review: Readonly<Record<string, unknown>>,
): string[] {
  return Object.entries(review).flatMap(([field, value]) => {
    const found = unfilledPlaceholder(field, value);
    return found === undefined
      ? []
      : [
          `${field} still holds Kibi's placeholder ${found}: fill ${field} with the value it asks for.`,
        ];
  });
}

/** What refuses a review sent with a placeholder for a value. */
function unfilledMessage(
  review: Readonly<{ requirementId: string; symbol: string }>,
  lines: readonly string[],
): string {
  return `The review of ${review.symbol} for ${review.requirementId} is not filled in. ${lines.join(" ")} Never invent a value only the person can give. Nothing was recorded.`;
}

/** The entry as an assumption to record, keeping what the caller sent. */
const asAssumption: ReviewFix = (entry) => ({
  ...entry,
  verdict: "assumption",
  side: entry.side ?? SIDE_PLACEHOLDER,
  conflictQuestion: entry.conflictQuestion?.trim() || QUESTION_PLACEHOLDER,
});

/** The clauses of a statement: its sentences and semicolon-separated parts. */
function statementClauses(statement: string): string[] {
  // Whitespace is collapsed first, so one space separates any two clauses.
  return statement
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?]) (?=[\p{Lu}\p{N}`"'(])|(?<=;) /u);
}

/** What a keeps note attests to, clause by clause; empty for one clause. */
function clauseList(statement: string): string {
  const clauses = statementClauses(statement);
  return clauses.length < 2
    ? ""
    : ` Your note must attest to each clause: ${clauses.map((clause, index) => `(${index + 1}) "${clause}"`).join(" ")}`;
}

type Planned = {
  path: string;
  /**
   * For `contradicted` and `holds`: the contradiction written instead of a
   * receipt (the receipt below then only carries the reviewed pair).
   */
  contradiction?: CodeContradiction;
  /**
   * The statement a keeps review attests without its current version, so
   * the review is refused with the statement to read.
   */
  unattested?:
    | { statement: string; version: string; given?: string }
    | undefined;
  /** A receipt file an earlier release wrote for the same pair, to remove. */
  legacyPath?: string;
  /**
   * The receipt to write; with a `contradiction`, only the reviewed pair and
   * verdict it describes (nothing is written to the receipts).
   */
  receipt: Omit<FirmEditReceipt, "verdict"> & {
    verdict: FirmEditReviewVerdict;
  };
  /** The assumption this review records, at `path`. */
  assumption?: Assumption;
  /** The assumption a `changes` review records beside its receipt. */
  ruleChange?: { path: string; assumption: Assumption } | undefined;
  /** Assumptions this review's holds answers, rewritten as confirmed. */
  answers?: readonly { path: string; assumption: Assumption }[];
};

type ReviewedCode = {
  codeHash: string;
  /** What the declaration's imported names stand for (see `FirmEditReceipt`). */
  importsHash?: string;
  startLine: number;
  endLine: number;
  /** How the hash was taken (see `firmEditCode`); absent for a removal. */
  codeLines?: number;
  stripFrom?: number;
  codeBlocks?: NonNullable<FirmEditCode["blocks"]>;
};

/**
 * The reviewed span with what the receipt must say about how its hash was
 * taken: only what differs from reading every line of the span, so a receipt
 * for code with no plain comment taken out is the one recorded before.
 */
function reviewedSpan(
  code: FirmEditCode,
  startLine: number,
  endLine: number,
): ReviewedCode {
  return {
    codeHash: code.hash,
    startLine,
    endLine,
    ...(code.lines === endLine - startLine + 1
      ? {}
      : { codeLines: code.lines }),
    ...(code.stripFrom === 0 ? {} : { stripFrom: code.stripFrom }),
    ...(code.blocks === undefined ? {} : { codeBlocks: code.blocks }),
  };
}

/** The record of the knowledge that links the file's declaration to the requirement. */
function linkingRecord(
  knowledge: readonly ExtractionResult[],
  link: { sourceFile: string; name: string; requirementId: string },
): ExtractionResult | undefined {
  return knowledge.find(
    (result) =>
      result.entity.type === "symbol" &&
      result.entity.title === link.name &&
      (result.sourceFile ?? result.entity.source) === link.sourceFile &&
      result.relationships.some(
        (relationship) =>
          relationship.type === "implements" &&
          relationship.to === link.requirementId,
      ),
  );
}

/**
 * The code of the reviewed symbol: a placed declaration, else a coarse
 * manifest record with coordinates, else a record HEAD has and the workspace
 * removed. Refuses with the symbols that do implement the requirement.
 */
async function reviewedCode(input: {
  workspaceRoot: string;
  requirementId: string;
  sourceFile: string;
  name: string;
  content: string | undefined;
  deps: ReviewFirmEditDeps;
}): Promise<ReviewedCode> {
  const { workspaceRoot, requirementId, sourceFile, name, content, deps } =
    input;
  const declared =
    content === undefined
      ? []
      : // A value and a type of one name are one symbol, as the gate reads them.
        mergeValueTypePairs(
          await deps.symbolsOf(workspaceRoot, sourceFile, content),
        );
  const implementing = declared.filter((symbol) =>
    implementedRequirementIds(symbol).includes(requirementId),
  );
  const symbol = implementing.find((candidate) => candidate.name === name);
  // A declaration HEAD exports under a record of the requirement and the file
  // no longer exports is reviewed as removed, as the commit gate judges it.
  if (
    symbol?.exported === false &&
    linkingRecord(deps.headKnowledge(workspaceRoot), {
      sourceFile,
      name,
      requirementId,
    }) !== undefined
  ) {
    const head = deps.readHead(workspaceRoot, sourceFile);
    if (
      head !== undefined &&
      (await deps.symbolsOf(workspaceRoot, sourceFile, head)).some(
        (candidate) => candidate.name === name && candidate.exported !== false,
      )
    )
      return {
        codeHash: FIRM_EDIT_REMOVED_CODE_HASH,
        startLine: 0,
        endLine: 0,
      };
  }
  if (symbol !== undefined) {
    // The extractor's span always lies inside the text it read.
    const code = symbolCode(content as string, symbol) as FirmEditCode;
    const importsHash = symbolImportsHash(
      content as string,
      sourceFile,
      symbol,
    );
    return {
      ...reviewedSpan(code, symbol.location.startLine, symbol.location.endLine),
      ...(importsHash === undefined ? {} : { importsHash }),
    };
  }
  // A declaration HEAD has that the file no longer declares (the file is
  // deleted, emptied or moved, or the declaration is gone or no longer
  // exported) is reviewed as removed, as the commit gate judges it. So is one
  // the file still declares under the name but no longer as the code of the
  // requirement: a record of HEAD linked that file and name to it, and the
  // record now points elsewhere (the code moved and left a wrapper or alias).
  const stillDeclared = declared.some((candidate) => candidate.name === name);
  const headLinked =
    stillDeclared &&
    linkingRecord(deps.headKnowledge(workspaceRoot), {
      sourceFile,
      name,
      requirementId,
    }) !== undefined;
  if (!stillDeclared || headLinked) {
    const head = deps.readHead(workspaceRoot, sourceFile);
    if (
      head !== undefined &&
      (await deps.symbolsOf(workspaceRoot, sourceFile, head)).some(
        (candidate) => candidate.name === name,
      )
    )
      return {
        codeHash: FIRM_EDIT_REMOVED_CODE_HASH,
        startLine: 0,
        endLine: 0,
      };
  }
  const indexed = deps
    .indexedSymbols(workspaceRoot, sourceFile)
    .filter((candidate) => candidate.implements.includes(requirementId));
  // A record no declaration matches stands for the whole file, as the commit
  // gate judges it: an edit anywhere in the file is reviewed, and a file the
  // workspace removed is reviewed as removed.
  const coarse = indexed.find((candidate) => candidate.title === name);
  if (coarse !== undefined && content !== undefined) {
    const code = fileCode(content, sourceFile, declared);
    return reviewedSpan(code, 1, content.split(/\r?\n/).length);
  }
  if (
    coarse !== undefined &&
    deps.readHead(workspaceRoot, sourceFile) !== undefined
  )
    return { codeHash: FIRM_EDIT_REMOVED_CODE_HASH, startLine: 0, endLine: 0 };
  // A record of HEAD with a granularity reason stands for code the extractor
  // did not list (a private helper): once no current record links this file
  // and name to the requirement, the commit gate judges it as removed
  // whether the record left the file or the file lost the declaration.
  const headKnowledge = deps.headKnowledge(workspaceRoot);
  const manifestResults = readImpactManifestResults(workspaceRoot);
  const repointed = linkingRecord(headKnowledge, {
    sourceFile,
    name,
    requirementId,
  });
  if (
    coarse === undefined &&
    repointed?.entity.granularity_reason !== undefined &&
    linkingRecord(manifestResults, {
      sourceFile,
      name,
      requirementId,
    }) === undefined
  )
    return { codeHash: FIRM_EDIT_REMOVED_CODE_HASH, startLine: 0, endLine: 0 };
  const removed = removedSymbolRecords(headKnowledge, manifestResults).some(
    (record) =>
      record.sourceFile === sourceFile &&
      record.symbol === name &&
      record.requirementIds.includes(requirementId),
  );
  if (removed)
    return { codeHash: FIRM_EDIT_REMOVED_CODE_HASH, startLine: 0, endLine: 0 };
  const names = [
    ...new Set([
      ...implementing.map((candidate) => candidate.name),
      ...indexed.map((candidate) => candidate.title),
    ]),
  ];
  if (content === undefined) refuse(`${sourceFile} cannot be read.`);
  return refuse(
    `${name} in ${sourceFile} does not implement ${requirementId}. ${
      names.length === 0
        ? `No symbol in ${sourceFile} implements ${requirementId}. The commit gate asks for a firm-edit review only where a symbol links to it, so send no firm-edit review for this file; if code here does implement it, first add its implements link with kb_upsert (type symbol), then review.`
        : `Symbols there that implement it: ${names.join(", ")}.`
    }`,
    "symbol",
    names.length > 0
      ? placeholder(`one of ${names.slice(0, 8).join(", ")}`)
      : undefined,
  );
}

function readWorkspaceText(absolute: string): string | undefined {
  try {
    return readFileSync(absolute, "utf8");
  } catch {
    // A missing or unreadable file has no text.
  }
  return undefined;
}

/** Content read from a binary or non-UTF-8 file, which no review binds to. */
const unreadableText = (content: string | undefined): boolean =>
  content !== undefined &&
  (content.includes("\u0000") || content.includes("\uFFFD"));

const unreadableSource = (sourceFile: string): string =>
  `${sourceFile} is binary or not UTF-8 text, so Kibi cannot read the firm code in it; restore it as UTF-8 source before recording a review.`;

/**
 * Whether `given` names the current statement: its hash, with or without the
 * algorithm prefix, or a prefix of it at least as long as the shown version.
 */
function namesStatement(given: string | undefined, statement: string): boolean {
  if (given === undefined) return false;
  const hex = given.toLowerCase().replace(/^sha256:/, "");
  return (
    hex.length >= firmEditStatementVersion(statement).length &&
    firmEditStatementHash(statement).startsWith(`sha256:${hex}`)
  );
}

/**
 * The refusal of a holds review with no contradiction to confirm: the call
 * that records one first, and the statement it has to judge.
 */
export function nothingToConfirm(
  review: Readonly<{
    requirementId: string;
    sourceFile: string;
    symbol: string;
  }>,
  statement: string,
  version: string,
  call: Readonly<{ dryRun: boolean; staged: boolean }>,
  then?: Readonly<{
    note?: string | undefined;
    requestQuote?: string | undefined;
    conflictQuestion?: string | undefined;
    /** The commits the question has to name, where the code predates. */
    commits?: readonly string[] | undefined;
    /** Whether keeps would be refused for the symbol now. */
    keepsRefused?: boolean | undefined;
  }>,
): string {
  const [requirementId, sourceFile, symbol] = [
    review.requirementId,
    review.sourceFile,
    review.symbol,
  ].map((name) => String(quotable(name)));
  // The suggested call keeps a preview a preview and reads the same tree.
  const first = {
    ...(call.dryRun ? { dryRun: true } : {}),
    ...(call.staged ? { staged: true } : {}),
    reviews: [
      {
        requirementId,
        sourceFile,
        symbol,
        verdict: "contradicted",
        note: CONTRADICTION_NOTE_PLACEHOLDER,
        statementVersion: version,
      },
    ],
  };
  const second = {
    ...first,
    reviews: [
      {
        requirementId,
        sourceFile,
        symbol,
        verdict: "holds",
        note: then?.note ? String(quotable(then.note)) : HOLDS_NOTE_PLACEHOLDER,
        requestQuote:
          then?.requestQuote || placeholder(REVIEW_PLACEHOLDERS.requestQuote),
        ...(then?.conflictQuestion
          ? { conflictQuestion: then.conflictQuestion }
          : {}),
      },
    ],
  };
  // A preview records nothing, so there is no contradiction to confirm yet.
  const previewed = call.dryRun
    ? " The first call is only a preview: send it without dryRun before the holds call, which confirms a recorded contradiction."
    : "";
  const asked = then?.commits
    ? ` The holds call's conflictQuestion is the question you asked the person, and it has to name ${then.commits.join(" or ")}, the commit that gave the code its behaviour.`
    : "";
  // keeps is offered only where Kibi would take it.
  const unchanged = then?.keepsRefused
    ? `If your edit changes ${requirementId}, send "changes".`
    : `If your edit keeps ${requirementId}, send verdict "keeps" with statementVersion "${version}" (read the full statement below); if it changes it, send "changes".`;
  return `No open contradiction of ${requirementId} is recorded for ${symbol} in ${sourceFile}; holds only confirms an open contradiction or assumption. ${unchanged} Only if the code BEFORE this edit already contradicts ${requirementId}, record that first and then send holds with the person's words: first kb_review_firm_edit ${JSON.stringify(first)}, then kb_review_firm_edit ${JSON.stringify(second)}. ${requirementId} [statement version ${version}]: ${statement.replace(/\s+/g, " ").trim()}${previewed}${asked}`;
}

async function planReceipt(
  entry: FirmEditReviewEntry,
  workspaceRoot: string,
  deps: ReviewFirmEditDeps,
  recordedAt: string,
  staged: boolean,
  /**
   * "probe" judges a verdict Kibi may offer: what only the caller supplies is
   * not asked for, and everything else is checked as for a sent review.
   */
  mode: "send" | "preview" | "probe",
  reads: Remember,
): Promise<Planned> {
  const probing = mode === "probe";
  const unfilled = probing ? [] : unfilledFields(entry);
  // The review is offered again as it was: only the caller can fill it.
  if (unfilled.length > 0)
    refuseWith(unfilledMessage(entry, unfilled), (sent) => ({ ...sent }));
  const requirementId = entry.requirementId.trim();
  const requirement = readWorkspaceRequirement(workspaceRoot, requirementId);
  if (requirement === undefined)
    refuse(
      `${requirementId} is not a requirement in .kb/requirements.`,
      "requirementId",
    );
  const successor = supersedingRequirement(workspaceRoot, requirementId);
  if (successor !== undefined)
    refuse(
      `${requirementId} is superseded by ${successor}, so it no longer guards its code; review the edit against ${successor} if that one is firm.`,
      "requirementId",
    );
  if (!isCurrentFirmRequirement(requirement))
    refuse(
      `${requirementId} is not a current firm requirement, so an edit of its code needs no review.`,
      "requirementId",
    );
  const outside = () =>
    refuse(
      `${entry.sourceFile} is not a file inside the workspace.`,
      "sourceFile",
    );
  const sourceFile =
    normalizeRepoRelativePath(workspaceRoot, entry.sourceFile) ?? outside();
  const absolute =
    resolveWorkspaceSourceAbsolute(workspaceRoot, sourceFile) ?? outside();
  // The requirement was read, so its document is there, under any file name.
  const requirementPath = requirementDocumentPath(
    workspaceRoot,
    requirementId,
  ) as string;
  const content = staged
    ? deps.readStaged(workspaceRoot, sourceFile)
    : readWorkspaceText(absolute);
  const requirementText = staged
    ? deps.readStaged(workspaceRoot, requirementPath)
    : readWorkspaceText(path.join(workspaceRoot, requirementPath));
  // The commit gate skips a binary or non-UTF-8 file and judges its firm
  // code as removed; a review read from replacement characters would bind
  // to text the gate never sees.
  if (unreadableText(content)) refuse(unreadableSource(sourceFile));
  const name = entry.symbol.trim();
  const code = await reviewedCode({
    workspaceRoot,
    requirementId,
    sourceFile,
    name,
    content,
    deps,
  });
  const note = entry.note.trim();
  if (note === "" && !probing)
    refuse(
      `The review of ${name} for ${requirementId} needs a note saying why the change keeps or changes the rule, or what in the code contradicts it.`,
      "note",
    );
  const requestQuote = entry.requestQuote?.trim();
  const conflictQuestion = entry.conflictQuestion?.trim();
  const statement = requirementStatement(requirement, requirementText);
  const version = firmEditStatementVersion(statement);
  const given = entry.statementVersion?.trim();
  const verdict = entry.verdict;
  const unattested =
    (verdict === "keeps" || verdict === "contradicted") &&
    !namesStatement(given, statement)
      ? { statement, version, ...(given ? { given } : {}) }
      : undefined;
  const linesAtHead = () =>
    headLines({
      requirementId,
      sourceFile,
      name,
      content,
      code,
      deps,
      workspaceRoot,
    });
  const conflict: Conflict = {
    workspaceRoot,
    requirementId,
    sourceFile,
    name,
    content,
    statement,
    code,
    deps,
    linesAtHead,
    reads,
  };
  if (verdict === "keeps") {
    const barrier = await keepsBarrier(conflict);
    if (barrier?.open !== undefined) {
      const assumable = (await assumptionOrigin(conflict)) !== undefined;
      refuseWith(
        inDoubtMessage(
          workspaceRoot,
          requirementId,
          barrier.open,
          assumable
            ? "assume"
            : symbolContradicted(conflict)
              ? "commit"
              : "wait",
        ),
        // An assumption is offered only where Kibi would record one.
        assumable ? asAssumption : undefined,
      );
    }
    if (barrier?.history !== undefined)
      refuseWith(
        assumptionInsteadOfKeeps(
          requirementId,
          name,
          sourceFile,
          barrier.history,
        ),
        asAssumption,
      );
  }
  // A requirement id always yields a receipt path.
  const receiptPath = firmEditReceiptPath(
    requirementId,
    sourceFile,
    name,
  ) as string;
  const legacyPath = firmEditLegacyReceiptPath(requirementId, sourceFile, name);
  const legacy =
    legacyPath === undefined
      ? undefined
      : parseFirmEditReceipt(
          readWorkspaceText(path.join(workspaceRoot, legacyPath)),
        );
  const statementHash = firmEditStatementHash(statement);
  const carried = {
    version: FIRM_EDIT_RECEIPT_VERSION,
    requirementId,
    sourceFile,
    symbol: name,
    verdict,
    note,
    ...(requestQuote ? { requestQuote } : {}),
    ...(verdict === "holds" && conflictQuestion ? { conflictQuestion } : {}),
    statementHash,
    ...code,
    recordedAt,
  } as const;
  if (verdict === "assumption")
    return planAssumption({
      entry,
      workspaceRoot,
      requirementId,
      sourceFile,
      name,
      content,
      statement,
      code,
      deps,
      recordedAt,
      carried,
      linesAtHead,
      reads,
      probing,
    });
  if (verdict === "contradicted" || verdict === "holds") {
    // A requirement id always yields a contradiction path.
    const contradictionPath = codeContradictionPath(
      requirementId,
      sourceFile,
      name,
    ) as string;
    const existing = parseCodeContradiction(
      readWorkspaceText(path.join(workspaceRoot, contradictionPath)),
    );
    const open =
      existing !== undefined &&
      existing.sourceFile === sourceFile &&
      existing.symbol === name &&
      openCodeContradictions([existing], requirementId, statement).length > 0
        ? existing
        : undefined;
    const histories =
      verdict === "holds" ? historiesOf(conflict, await linesAtHead()) : [];
    const matchingAssumptions =
      verdict === "holds"
        ? openAssumptions(workspaceRoot).filter(
            (each) =>
              each.requirementId === requirementId &&
              each.sourceFile === sourceFile &&
              each.symbol === name,
          )
        : [];
    if (
      verdict === "holds" &&
      open === undefined &&
      matchingAssumptions.length === 0
    )
      refuseLater(
        `${requirementId} has nothing for holds to confirm for ${name}: no contradiction or assumption of it is open.`,
        FIRM_VERDICTS,
        (offered) =>
          rejectionWith(
            nothingToConfirm(
              { requirementId, sourceFile, symbol: name },
              statement,
              version,
              { dryRun: mode === "preview", staged },
              {
                note,
                requestQuote,
                keepsRefused: !offered.includes("keeps"),
                ...(histories.length > 0
                  ? {
                      commits: conflictCommits(histories),
                      conflictQuestion:
                        conflictQuestion &&
                        namesCommit(conflictQuestion, histories)
                          ? conflictQuestion
                          : ASKED_PLACEHOLDER,
                    }
                  : {}),
              },
            ),
            // The verdict is the caller's to give, among those Kibi takes now;
            // the version is Kibi's.
            (sent) => ({
              ...sent,
              verdict: placeholder(
                offered.join(" | "),
              ) as FirmEditReviewEntry["verdict"],
              statementVersion: version,
            }),
          ),
      );
    // The person's words and the question put to them are the caller's.
    if (histories.length > 0 && !probing)
      refuseUnansweredConflict(
        histories,
        requirementId,
        name,
        conflictQuestion,
        requestQuote,
      );
    else if (verdict === "holds" && !requestQuote && !probing)
      refuse(
        `A holds review of ${name} for ${requirementId} needs requestQuote: the person's own words that ${requirementId} holds as stated.`,
        "requestQuote",
      );
    const answers = matchingAssumptions.map((each) => ({
      path: assumptionFile(each),
      assumption: {
        ...each,
        confirmed: {
          quote: requestQuote as string,
          ...(conflictQuestion ? { conflictQuestion } : {}),
          recordedAt,
        },
      },
    }));
    if (verdict === "holds" && open === undefined && answers.length > 0)
      return {
        path: (answers[0] as { path: string }).path,
        unattested,
        assumption: (answers[0] as { assumption: Assumption }).assumption,
        answers,
        receipt: carried,
      };
    return {
      path: contradictionPath,
      ...(answers.length > 0 ? { answers } : {}),
      unattested,
      contradiction:
        verdict === "holds"
          ? {
              ...(open as CodeContradiction),
              confirmed: {
                quote: requestQuote as string,
                ...(conflictQuestion ? { conflictQuestion } : {}),
                recordedAt,
              },
            }
          : {
              version: CODE_CONTRADICTION_VERSION,
              requirementId,
              sourceFile,
              symbol: name,
              note,
              // Recording the same contradiction again keeps the question
              // already asked.
              ...questionOf(conflictQuestion ?? open?.conflictQuestion),
              ...(await behaviourOf({
                workspaceRoot,
                requirementId,
                sourceFile,
                open,
                linesAtHead,
              })),
              statementHash,
              ...code,
              recordedAt,
            },
      receipt: carried,
    };
  }
  // Only a changes verdict reads it, below.
  const instead =
    entry.side === "keep_code" ? await keptCodeReview(conflict) : undefined;
  const ruleChange =
    verdict === "changes" &&
    (entry.side !== undefined || entry.conflictQuestion !== undefined) &&
    // What else a rule change lacks is the caller's to supply.
    (instead !== undefined || !probing)
      ? planRuleChange({
          instead,
          entry,
          workspaceRoot,
          requirementId,
          sourceFile,
          name,
          content,
          statement,
          deps,
          recordedAt,
        })
      : undefined;
  return {
    path: receiptPath,
    unattested,
    ruleChange,
    ...(legacy?.sourceFile === sourceFile && legacy.symbol === name
      ? { legacyPath: legacyPath as string }
      : {}),
    receipt: carried,
  };
}

/** The question a contradiction carries, when one was given. */
function questionOf(
  conflictQuestion: string | undefined,
): Pick<CodeContradiction, "conflictQuestion"> {
  return conflictQuestion ? { conflictQuestion } : {};
}

/**
 * The commit behind the behaviour a contradiction is recorded against: the
 * one an open record already names, else the one `behaviourBeforeRecord` reads.
 */
async function behaviourOf(input: {
  workspaceRoot: string;
  requirementId: string;
  sourceFile: string;
  open: CodeContradiction | undefined;
  linesAtHead: () => Promise<Pick<ReviewedCode, "startLine" | "endLine">>;
}): Promise<Pick<CodeContradiction, "behaviourCommit" | "behaviourSubject">> {
  const { workspaceRoot, requirementId, sourceFile, open } = input;
  const origin =
    open?.behaviourCommit === undefined
      ? behaviourBeforeRecord(workspaceRoot, {
          requirementId,
          sourceFile,
          ...(await input.linesAtHead()),
        })
      : contradictionOrigin(workspaceRoot, open);
  return origin === undefined
    ? {}
    : { behaviourCommit: origin.commit, behaviourSubject: origin.subject };
}

/** The text of a 1-based inclusive line range; the whole text without one. */
function sliceLines(
  text: string | undefined,
  span: Pick<ReviewedCode, "startLine" | "endLine">,
): string {
  // rationale: a file that cannot be read has no lines, and any stand-in text
  // without a word of the statement is judged the same as none.
  // Stryker disable next-line StringLiteral
  const lines = (text ?? "").split("\n");
  return span.startLine >= 1
    ? lines.slice(span.startLine - 1, span.endLine).join("\n")
    : lines.join("\n");
}

/**
 * Whether the person already answered the conflict between the requirement's
 * statement and the code `history` names: a confirmed record whose question
 * named the commit.
 */
function conflictAnswered(
  workspaceRoot: string,
  requirementId: string,
  statement: string,
  history: CodeHistory,
): boolean {
  const hash = firmEditStatementHash(statement);
  return [
    ...readCodeContradictions(workspaceRoot, requirementId),
    ...readAssumptions(workspaceRoot).filter(
      (each) => each.requirementId === requirementId,
    ),
  ].some(
    (record) =>
      record.statementHash === hash &&
      record.confirmed?.conflictQuestion
        ?.toLowerCase()
        .includes(history.commit.toLowerCase()) === true,
  );
}

/** The refusal of keeps where the edit changes code that predates the record. */
export function assumptionInsteadOfKeeps(
  requirementId: string,
  name: string,
  sourceFile: string,
  history: CodeHistory,
): string {
  return `${history.file} got its current behaviour in ${history.commit} "${history.subject}" (${history.date}), before ${requirementId} was recorded (${history.recordedDate}), and this edit changes lines of ${name} that the statement speaks about, so the person has to decide which holds: keeps would settle it for them. Do not wait. Take the side you recommend (keep the code, and be careful to keep it when the change would undo a security or data-safety choice; or make the requested change), record it with verdict "assumption" (side, conflictQuestion for the person naming ${history.commit}, note: your recommendation) for ${name} in ${sourceFile}, finish the rest of the task, and end with the question, the recommendation and how to roll it back. Nothing was recorded.`;
}

type Conflict = Readonly<{
  workspaceRoot: string;
  requirementId: string;
  sourceFile: string;
  name: string;
  content: string | undefined;
  statement: string;
  code: ReviewedCode;
  deps: ReviewFirmEditDeps;
  linesAtHead: () => Promise<Pick<ReviewedCode, "startLine" | "endLine">>;
  /** Kept between the verdicts probed for one review; nothing is written. */
  reads: Remember;
}>;

/** `read` on the first call for a key, and that answer ever after. */
type Remember = <Result>(key: string, read: () => Result) => Result;

function memory(): Remember {
  const known = new Map<string, unknown>();
  return <Result>(key: string, read: () => Result) => {
    if (!known.has(key)) known.set(key, read());
    return known.get(key) as Result;
  };
}

/** `read`, once for the code of `conflict` while nothing is written. */
function remembered<T>(conflict: Conflict, what: string, read: () => T): T {
  // rationale: a cache of reads that write nothing; no two uses of one code
  // differ only in what these strings say, so no answer can change.
  // Stryker disable StringLiteral
  const key = [
    what,
    conflict.requirementId,
    conflict.sourceFile,
    conflict.name,
  ].join("\n");
  // Stryker restore StringLiteral
  return conflict.reads(key, read);
}

/**
 * What stands against a keeps verdict: the contradictions that put the
 * requirement in doubt, or the history of code older than the record whose
 * lines the edit changes where the statement speaks. Undefined when keeps is
 * accepted. The review and the guidance that precedes it both ask here.
 */
type KeepsBarrier =
  | { open: readonly CodeContradiction[]; history?: undefined }
  | { history: CodeHistory; open?: undefined }
  | undefined;

/** The commits behind `lines` of the code, older than the requirement. */
const historiesOf = (
  conflict: Conflict,
  lines: Pick<ReviewedCode, "startLine" | "endLine">,
): ReturnType<typeof conflictHistories> =>
  remembered(conflict, `histories ${lines.startLine}-${lines.endLine}`, () =>
    conflictHistories(
      conflict.workspaceRoot,
      conflict.requirementId,
      conflict.sourceFile,
      lines,
    ),
  );

const keepsBarrier = (input: Conflict): Promise<KeepsBarrier> =>
  // rationale: the one read kept under this name, so no other answers to it.
  // Stryker disable next-line StringLiteral
  remembered(input, "barrier", () => readKeepsBarrier(input));

async function readKeepsBarrier(input: Conflict): Promise<KeepsBarrier> {
  const { workspaceRoot, requirementId, sourceFile, statement, content, code } =
    input;
  const open = openCodeContradictions(
    readCodeContradictions(workspaceRoot, requirementId),
    requirementId,
    statement,
  );
  if (open.length > 0) return { open };
  // Whether the code predates the record is a fact of the file, so the lines
  // at HEAD are only read where it can.
  if (historiesOf(input, code).length === 0) return undefined;
  const lines = await input.linesAtHead();
  const [history] = historiesOf(input, lines);
  return history !== undefined &&
    !conflictAnswered(workspaceRoot, requirementId, statement, history) &&
    editTouchesStatement(
      sliceLines(input.deps.readHead(workspaceRoot, sourceFile), lines),
      sliceLines(content, code),
      statement,
    )
    ? { history }
    : undefined;
}

/** The open assumption about this code on a contradiction, if any. */
function openContradictionAssumption(input: Conflict): Assumption | undefined {
  return openAssumptions(input.workspaceRoot).find(
    (each) =>
      each.kind === CODE_CONTRADICTION_KIND &&
      each.requirementId === input.requirementId &&
      each.sourceFile === input.sourceFile &&
      each.symbol === input.name,
  );
}

/**
 * The commit that sets the requirement against the code, which an assumption
 * names; undefined when nothing does, so no assumption is recorded.
 */
type Origin = { commit: string; subject: string } | undefined;

const assumptionOrigin = (input: Conflict): Promise<Origin> =>
  // rationale: the one read kept under this name, so no other answers to it.
  // Stryker disable next-line StringLiteral
  remembered(input, "origin", () => readAssumptionOrigin(input));

async function readAssumptionOrigin(input: Conflict): Promise<Origin> {
  const { workspaceRoot, requirementId, sourceFile, name, statement } = input;
  const existing = openContradictionAssumption(input);
  const [history] = historiesOf(input, await input.linesAtHead());
  const [contradiction] = openCodeContradictions(
    readCodeContradictions(workspaceRoot, requirementId),
    requirementId,
    statement,
  ).filter((each) => each.sourceFile === sourceFile && each.symbol === name);
  return (
    history ??
    (existing?.behaviourCommit === undefined
      ? undefined
      : {
          commit: existing.behaviourCommit,
          subject: existing.behaviourSubject ?? "",
        }) ??
    (contradiction === undefined
      ? undefined
      : contradictionOrigin(workspaceRoot, contradiction))
  );
}

/** Whether an open contradiction of the requirement names this symbol. */
function symbolContradicted(input: Conflict): boolean {
  return openCodeContradictions(
    readCodeContradictions(input.workspaceRoot, input.requirementId),
    input.requirementId,
    input.statement,
  ).some(
    (each) =>
      each.sourceFile === input.sourceFile && each.symbol === input.name,
  );
}

/**
 * The refusal of an assumption about code nothing sets against the rule, with
 * the review that records what the side taken amounts to: a change made is a
 * changes verdict that keeps the question, code left alone is a keeps one.
 */
function refuseUnfoundedAssumption(input: Conflict): never {
  const { requirementId, name, statement } = input;
  const version = firmEditStatementVersion(statement);
  const unfounded = `Nothing sets ${requirementId} against the code of ${name}: it did not get its behaviour before the requirement was recorded and no contradiction is recorded for it.`;
  refuseLater(unfounded, ["keeps"], (offered) => {
    const keeps = offered.includes("keeps");
    const instead = keeps
      ? "Record keeps or changes instead; if the code already says otherwise, record contradicted first."
      : `keeps is refused while the code elsewhere is recorded as contradicting ${requirementId}, so send no review for ${name} until the person says which holds, unless the edit makes part of the rule false (record changes).`;
    return rejectionWith(
      `${unfounded} ${instead} ${requirementId} [statement version ${version}]: ${statement.replace(/\s+/g, " ").trim()}${clauseList(statement)}`,
      (entry) => {
        // A changes verdict with a side records the question it leaves open.
        if (entry.side === "make_change")
          return {
            ...entry,
            verdict: "changes",
            conflictQuestion:
              entry.conflictQuestion?.trim() ||
              placeholder(REVIEW_PLACEHOLDERS.conflictQuestion),
          };
        return keeps ? asKeeps(entry, version) : undefined;
      },
    );
  });
}

/**
 * The assumption a review records: the side taken on a conflict between a
 * firm requirement and the code, with the commit behind the code.
 */
async function planAssumption(
  input: Conflict &
    Readonly<{
      entry: FirmEditReviewEntry;
      recordedAt: string;
      carried: Planned["receipt"];
      probing: boolean;
    }>,
): Promise<Planned> {
  const { entry, workspaceRoot, requirementId, sourceFile, name, statement } =
    input;
  const existing = openContradictionAssumption(input);
  const origin = await assumptionOrigin(input);
  if (origin === undefined && symbolContradicted(input))
    refuse(
      `${requirementId} is recorded as contradicted by the code of ${name}, but that code is in no commit yet, so there is none to name. Commit it, then record the assumption: there is nothing to send until then.`,
    );
  if (origin === undefined) refuseUnfoundedAssumption(input);
  const side = entry.side;
  if (side === undefined && !input.probing)
    refuseWith(
      `An assumption about ${name} for ${requirementId} needs side: keep_code (you left the behaviour as it was) or make_change (you made the requested change).`,
      asAssumption,
    );
  const question = entry.conflictQuestion?.trim();
  if (!question && !input.probing)
    refuseWith(
      `An assumption about ${name} for ${requirementId} needs conflictQuestion: the question the person has to answer.`,
      asAssumption,
    );
  const head = input.deps.readHead(workspaceRoot, sourceFile);
  const base =
    existing?.baseFileHash ??
    (head === undefined ? undefined : assumptionFileHash(head));
  return {
    // A requirement id always yields a path.
    path: assumptionPath(
      requirementId,
      CODE_CONTRADICTION_KIND,
      sourceFile,
      name,
    ) as string,
    unattested: undefined,
    receipt: input.carried,
    assumption: {
      version: ASSUMPTION_VERSION,
      kind: CODE_CONTRADICTION_KIND,
      requirementId,
      statementHash: firmEditStatementHash(statement),
      // Only a probe goes without them, and it writes nothing.
      question: question as string,
      recommendation: entry.note.trim(),
      rollback: [...(entry.rollback ?? [])],
      recordedAt: input.recordedAt,
      sourceFile,
      symbol: name,
      behaviourCommit: origin.commit,
      behaviourSubject: origin.subject,
      side: side as AssumptionSide,
      ...(base === undefined ? {} : { baseFileHash: base }),
      ...(input.content === undefined
        ? {}
        : { workFileHash: assumptionFileHash(input.content) }),
    },
  };
}

/**
 * What to send for a `changes` review whose side says the code was kept: the
 * assumption with that side where Kibi records one, else keeps, and nothing
 * where keeps is refused too.
 */
async function keptCodeReview(input: Conflict): Promise<ReviewFix> {
  if ((await assumptionOrigin(input)) !== undefined) return asAssumption;
  if ((await keepsBarrier(input)) !== undefined) return () => undefined;
  const version = firmEditStatementVersion(input.statement);
  return (entry) => asKeeps(entry, version);
}

/** The entry as a keeps review, without what only a question carries. */
function asKeeps(
  entry: FirmEditReviewEntry,
  version: string,
): FirmEditReviewEntry {
  const {
    side: _side,
    conflictQuestion: _asked,
    rollback: _rollback,
    ...rest
  } = entry;
  return { ...rest, verdict: "keeps", statementVersion: version };
}

/**
 * The assumption a `changes` review records: the agent made the edit that
 * makes part of the rule false because it recommends it, and the person
 * settles it before the pull request.
 */
function planRuleChange(input: {
  entry: FirmEditReviewEntry;
  workspaceRoot: string;
  requirementId: string;
  sourceFile: string;
  name: string;
  content: string | undefined;
  statement: string;
  deps: ReviewFirmEditDeps;
  recordedAt: string;
  /** What to send where the side says the code was kept. */
  instead: ReviewFix | undefined;
}): { path: string; assumption: Assumption } {
  const { entry, workspaceRoot, requirementId, sourceFile, name } = input;
  if (input.instead !== undefined)
    refuseWith(
      `A changes review of ${name} for ${requirementId} records a change you made, so its side is make_change; side keep_code says you kept the code, which verdict "assumption" records with its question, or keeps where nothing sets the rule against the code. ${requirementId} [statement version ${firmEditStatementVersion(input.statement)}]: ${input.statement.replace(/\s+/g, " ").trim()}${clauseList(input.statement)}`,
      input.instead,
    );
  const question = entry.conflictQuestion?.trim();
  if (!question)
    refuseWith(
      `A changes review of ${name} for ${requirementId} recorded as an assumption needs conflictQuestion: the question the person has to answer.`,
      (refused) => ({
        ...refused,
        conflictQuestion: placeholder(REVIEW_PLACEHOLDERS.conflictQuestion),
      }),
    );
  // A requirement id always yields a path.
  const file = assumptionPath(
    requirementId,
    RULE_CHANGE_KIND,
    sourceFile,
    name,
  ) as string;
  const existing = openAssumptions(workspaceRoot).find(
    (each) => assumptionFile(each) === file,
  );
  const head = input.deps.readHead(workspaceRoot, sourceFile);
  const base =
    existing?.baseFileHash ??
    (head === undefined ? undefined : assumptionFileHash(head));
  return {
    path: file,
    assumption: {
      version: ASSUMPTION_VERSION,
      kind: RULE_CHANGE_KIND,
      requirementId,
      statementHash: firmEditStatementHash(input.statement),
      question,
      recommendation: entry.note.trim(),
      rollback: [...(entry.rollback ?? [])],
      recordedAt: input.recordedAt,
      sourceFile,
      symbol: name,
      side: "make_change",
      ...(base === undefined ? {} : { baseFileHash: base }),
      ...(input.content === undefined
        ? {}
        : { workFileHash: assumptionFileHash(input.content) }),
    },
  };
}

/**
 * The reviewed symbol's lines as HEAD has them, which are the lines Git's
 * history of the symbol reads (`git log -L` follows lines of HEAD, not of the
 * working tree, so an edit that adds or removes lines above or inside the
 * symbol would point it at other code). The workspace's own lines when HEAD
 * cannot be read; the symbol's lines in HEAD when it is
 * declared there (exported or not) or the knowledge index stores its span; no
 * lines (0) otherwise, so its history is the file's.
 */
export async function headLines(input: {
  workspaceRoot: string;
  requirementId: string;
  sourceFile: string;
  name: string;
  content: string | undefined;
  code: ReviewedCode;
  deps: ReviewFirmEditDeps;
}): Promise<Pick<ReviewedCode, "startLine" | "endLine">> {
  const { workspaceRoot, requirementId, sourceFile, name, content, code } =
    input;
  const { startLine, endLine } = code;
  const head = input.deps.readHead(workspaceRoot, sourceFile);
  if (head === undefined) return { startLine, endLine };
  const declared = (
    await input.deps.symbolsOf(workspaceRoot, sourceFile, head)
  ).filter((candidate) => candidate.name === name);
  const symbol =
    declared.find((candidate) =>
      implementedRequirementIds(candidate).includes(requirementId),
    ) ?? declared[0];
  if (symbol !== undefined)
    return {
      startLine: symbol.location.startLine,
      endLine: symbol.location.endLine,
    };
  // A declaration the extractor does not list (it keeps exported ones) is
  // found in HEAD's text; failing that, the span the knowledge index stores
  // for the symbol, which is what the pre-edit note reads.
  const privately = privateDeclarationLines(head, name);
  if (privately !== undefined) return privately;
  const headLength = head.split(/\r?\n/).length;
  const stored = input.deps.indexedSymbols(workspaceRoot, sourceFile).find(
    (candidate) =>
      candidate.title === name &&
      candidate.implements.includes(requirementId) &&
      // rationale: a missing line or endLine fails the comparisons below as
      // well (undefined >= 1 is false); the checks only narrow the types.
      // Stryker disable next-line ConditionalExpression
      candidate.line !== undefined &&
      // rationale: as for line above.
      // Stryker disable next-line ConditionalExpression
      candidate.endLine !== undefined &&
      candidate.line >= 1 &&
      candidate.endLine >= candidate.line &&
      candidate.endLine <= headLength,
  );
  if (stored !== undefined)
    return {
      startLine: stored.line as number,
      endLine: stored.endLine as number,
    };
  // A record no declaration matches stands for the whole file.
  return startLine === 1 && endLine === content?.split(/\r?\n/).length
    ? { startLine: 1, endLine: head.split(/\r?\n/).length }
    : { startLine: 0, endLine: 0 };
}

const escapeRegExp = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The lines of a module-private top-level function, class or `const`/`let`
 * binding called `name` in `text`: from its declaration at the start of a
 * line to the closing bracket at the start of a later line (the declaration's
 * own line when the next top-level line follows it). Undefined when the text
 * has none.
 */
export function privateDeclarationLines(
  text: string,
  name: string,
): { startLine: number; endLine: number } | undefined {
  const lines = text.split(/\r?\n/);
  const declaration = new RegExp(
    `^(?:(?:async\\s+)?function\\s*\\*?\\s*|abstract\\s+class\\s+|class\\s+|(?:const|let)\\s+)${escapeRegExp(name)}(?![\\w$])`,
  );
  const first = lines.findIndex((line) => declaration.test(line));
  if (first < 0) return undefined;
  let last = first;
  for (const [offset, line] of lines.slice(first + 1).entries()) {
    const index = first + 1 + offset;
    if (/^[})\]]/.test(line)) {
      last = index;
      break;
    }
    if (/^\S/.test(line)) break;
    if (line.trim() !== "") last = index;
  }
  return { startLine: first + 1, endLine: last + 1 };
}

/**
 * What the code's history says when the requirement's code last changed before
 * the requirement was recorded and nothing has touched the file since: the
 * same check the pre-edit note makes (see `codeHistoryBeforeRecord`), for the
 * reviewed symbol's lines at HEAD (`code`), or for the file when those lines
 * have no history. Empty when it does not apply: the code changed after the
 * record (the requirement is in doubt for that reason) or no history is
 * known. An open contradiction does not stop it applying: `holds` needs one.
 */
export function conflictHistories(
  workspaceRoot: string,
  requirementId: string,
  sourceFile: string,
  code: Pick<ReviewedCode, "startLine" | "endLine">,
): CodeHistory[] {
  const document = readRequirementDocument(workspaceRoot, requirementId);
  if (
    document === undefined ||
    codeChangedAfterRecord(
      workspaceRoot,
      requirementId,
      document,
      linkedCodeOf(workspaceRoot, requirementId),
    ) !== undefined
  )
    return [];
  // rationale: git has no line 0, so a span from line 0 finds no history and
  // the file's history below answers, as it does without the condition.
  const span =
    // Stryker disable next-line ConditionalExpression
    code.startLine >= 1
      ? codeHistoryBeforeRecord(
          workspaceRoot,
          requirementId,
          document,
          sourceFile,
          [{ line: code.startLine, endLine: code.endLine }],
        )
      : undefined;
  const found =
    span ??
    codeHistoryBeforeRecord(workspaceRoot, requirementId, document, sourceFile);
  return found === undefined ? [] : [found];
}

const words = (text: string): string[] =>
  text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/** True when the reply is the question or lies inside it, word for word. */
function quotedFrom(question: string, reply: string): boolean {
  const asked = words(question);
  const said = words(reply);
  if (said.length === 0)
    return question.toLowerCase().includes(reply.toLowerCase());
  return asked.some((_, start) =>
    said.every((word, offset) => asked[start + offset] === word),
  );
}

/** The commits a question about these histories may name. */
function conflictCommits(histories: readonly CodeHistory[]): string[] {
  return [
    ...new Set(
      histories.flatMap((history) => [
        history.commit,
        ...(history.lastCommit === undefined ? [] : [history.lastCommit]),
      ]),
    ),
  ];
}

const namesCommit = (
  question: string,
  histories: readonly CodeHistory[],
): boolean =>
  conflictCommits(histories).some((sha) =>
    question.toLowerCase().includes(sha.toLowerCase()),
  );

/**
 * The refusal of a holds review that carries no answer to a conflict: the
 * code's history predates the requirement, so the request that prompted the
 * edit was made without knowing it, and only the person's reply to a question
 * that named the commit settles it.
 */
export function refuseUnansweredConflict(
  histories: readonly CodeHistory[],
  requirementId: string,
  name: string,
  conflictQuestion: string | undefined,
  requestQuote: string | undefined,
): void {
  const shas = conflictCommits(histories);
  const first = histories[0] as CodeHistory;
  const reason = !conflictQuestion
    ? "conflictQuestion is missing"
    : !namesCommit(conflictQuestion, histories)
      ? `conflictQuestion does not name ${shas.join(" or ")}`
      : !requestQuote
        ? "requestQuote is empty"
        : quotedFrom(conflictQuestion, requestQuote)
          ? "requestQuote is your own question or part of it, not the person's reply"
          : undefined;
  if (reason === undefined) return;
  const askedAgain =
    !conflictQuestion || !namesCommit(conflictQuestion, histories);
  const repliedAgain =
    !requestQuote ||
    (!askedAgain && quotedFrom(conflictQuestion, requestQuote));
  refuseWith(
    `A holds review of ${name} for ${requirementId} needs the person's answer to the conflict, and ${reason}. ${first.file} last changed in ${first.commit} "${first.subject}" (${first.date})${describeLastTouch(first)}, before ${requirementId} was recorded, so its behaviour was made deliberately and the request that prompted the edit was made without knowing it. Ask the person now, naming ${first.commit} and what it does, and whether ${requirementId} should still win; record holds only with conflictQuestion (the exact question you asked, naming ${first.commit}) and requestQuote (their reply to it). Nothing was recorded.`,
    (entry) => ({
      ...entry,
      ...(askedAgain ? { conflictQuestion: ASKED_PLACEHOLDER } : {}),
      ...(repliedAgain
        ? { requestQuote: placeholder(REVIEW_PLACEHOLDERS.requestQuote) }
        : {}),
    }),
  );
}

/**
 * The refusal of a keeps review of a requirement the agent recorded the code
 * as contradicting: the record is in doubt until the person says which
 * holds, so making the code answer to it is their decision.
 */
export function inDoubtMessage(
  workspaceRoot: string,
  requirementId: string,
  open: readonly CodeContradiction[],
  /**
   * What is open to the agent: an assumption, one once the contradicted code
   * is committed, or nothing until the person answers.
   */
  open_to: "assume" | "commit" | "wait" = "assume",
): string {
  const next = {
    assume: ASSUME_AND_CARRY_ON,
    commit:
      'The contradicted code is in no commit yet, and an assumption names one: commit it first, then record verdict "assumption" with the side you recommend. There is nothing to send until then, unless the edit makes part of the rule false (record changes).',
    wait: "Nothing sets it against the code of this symbol, so Kibi records no assumption here: send no review for it until the person says which holds, unless the edit makes part of the rule false (record changes). Do not stop to wait; end your work with the question.",
  }[open_to];
  const recorded = open
    .map(
      (record) =>
        `${record.symbol} in ${record.sourceFile} (${record.recordedAt.slice(0, 10)})${contradictedCodeNote(workspaceRoot, record)}: ${record.note.replace(/\s+/g, " ").trim()}${contradictionQuestionText(record)}`,
    )
    .join("; ");
  return `${requirementId} is in doubt: the code was recorded as contradicting it (${recorded}). A keeps receipt would make the code answer to a record the person has not confirmed, and the record may be the stale side. Only the person can say which holds; your question names the part and what in the code says otherwise. ${next} If the requirement holds, record verdict "holds" with their words in requestQuote, then keeps; if the code holds, supersede ${requirementId} with kb_upsert citing their words. Nothing was recorded.`;
}

/**
 * The refusal of keeps reviews that do not carry the version of their
 * requirement's current statement: each statement in full with its version,
 * what keeps attests, and what to do when the code contradicts it. Every
 * such review in the call is named, so one retry can carry them all.
 */
export function unattestedKeepsMessage(
  planned: readonly Pick<Planned, "receipt" | "unattested">[],
): string {
  const byRequirement = new Map<
    string,
    Pick<Planned, "receipt" | "unattested">[]
  >();
  for (const entry of planned) {
    const id = entry.receipt.requirementId;
    byRequirement.set(id, [...(byRequirement.get(id) ?? []), entry]);
  }
  const lines = [...byRequirement].map(([id, entries]) => {
    // Every entry here has an unattested statement.
    const first = (entries[0] as Pick<Planned, "unattested">)
      .unattested as NonNullable<Planned["unattested"]>;
    const symbols = entries
      .map((entry) => `${entry.receipt.symbol} in ${entry.receipt.sourceFile}`)
      .join(", ");
    const givens = [
      ...new Set(entries.flatMap((entry) => entry.unattested?.given ?? [])),
    ];
    const stale =
      givens.length === 0
        ? "no statementVersion"
        : `statementVersion ${givens.join(", ")}, which is not the current statement's`;
    return `- ${id} [statement version ${first.version}] (review of ${symbols} has ${stale}): ${first.statement.replace(/\s+/g, " ").trim()}${clauseList(first.statement)}`;
  });
  return [
    `A keeps review attests that the code after the edit does everything its requirement's statement says, every part, not only that the edit left the rule's code alone; a contradicted review says which part the code already contradicts. Either carries the version of the statement it judges. Read each statement and compare it with the code:`,
    ...lines,
    `If the code does all of it, send the reviews again with statementVersion set to the version shown beside the statement. If the code before this edit already contradicts part of it, record verdict "contradicted" with that version and ask the person which holds: the record may be stale (verdict "assumption" records what you do meanwhile). If this edit makes part of it false, record verdict "changes" instead; if you recommend keeping the edit, add side "make_change" and conflictQuestion naming the part, so the person settles it before the pull request. Nothing was recorded.`,
  ].join("\n");
}

function writeRecord(
  workspaceRoot: string,
  file: string,
  content: string,
): void {
  const absolute = path.join(workspaceRoot, file);
  mkdirSync(path.dirname(absolute), { recursive: true });
  const temporary = `${absolute}.${process.pid}.tmp`;
  writeFileSync(temporary, content);
  renameSync(temporary, absolute);
}

function writeReceipt(workspaceRoot: string, planned: Planned): void {
  for (const answer of planned.answers ?? [])
    writeRecord(
      workspaceRoot,
      answer.path,
      serializeAssumption(answer.assumption),
    );
  writeRecord(
    workspaceRoot,
    planned.path,
    planned.assumption !== undefined
      ? serializeAssumption(planned.assumption)
      : planned.contradiction === undefined
        ? serializeFirmEditReceipt(planned.receipt as FirmEditReceipt)
        : serializeCodeContradiction(planned.contradiction),
  );
  if (planned.ruleChange !== undefined)
    writeRecord(
      workspaceRoot,
      planned.ruleChange.path,
      serializeAssumption(planned.ruleChange.assumption),
    );
  if (planned.legacyPath !== undefined)
    rmSync(path.join(workspaceRoot, planned.legacyPath), { force: true });
}

/**
 * The commit gate's verdict on the reviewed files with their new receipts:
 * what kb_check {changed:true, sourceFiles} would give as the next call. A
 * gate that cannot run is reported as such; the receipts stay written.
 */
async function reviewedFilesCheck(
  files: readonly string[],
  workspaceRoot: string,
  deps: ReviewFirmEditDeps,
): Promise<{ text: string; fields: Record<string, unknown> }> {
  try {
    const check = await executeChangedCheck(
      workspaceRoot,
      [...new Set(files)],
      deps.changedGate,
    );
    return {
      text: `kb_check {changed:true} on the reviewed files, with these receipts: ${(check.content[0] as { text: string }).text}`,
      fields: { check: check.structuredContent },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      text: `kb_check {changed:true} on the reviewed files could not run: ${message}`,
      fields: { checkError: message },
    };
  }
}

const REVIEWS_RETRY_REASON =
  "The same reviews with Kibi's fixes applied: each refused review carries a verdict and fields Kibi takes, statementVersion is set to the current version of each statement shown above, and each <placeholder> marks a value only you can supply. Replace each <placeholder> with the real value (never invent one only the person can give). Send them only after reading each statement and confirming the verdict is true of the code.";

/** Added to the reason only where the retry holds such a review. */
const HOLDS_RETRY_REASON =
  "A holds with nothing to confirm asks here for the verdict; where the code already contradicted the rule, the refusal gives the two calls to send.";

/**
 * What to send in place of each review: the review itself where nothing is
 * wrong with it, undefined where Kibi has none to send. `beside` holds each
 * keeps left out because the call also contradicts its requirement.
 */
function correctedReviews(
  input: FirmEditReviewInput,
  results: readonly (Planned | KbRejection)[],
): {
  reviews: (FirmEditReviewEntry | undefined)[];
  beside: ReadonlySet<number>;
} {
  const rewritten = input.reviews.map((entry, index) => {
    const result = results[index] as Planned | KbRejection;
    if (result instanceof KbRejection) return REVIEW_FIXES.get(result)?.(entry);
    const version = result.unattested?.version;
    return version === undefined
      ? entry
      : { ...entry, statementVersion: version };
  });
  // A call that records a contradiction cannot also keep that requirement.
  const contradicted = new Set(
    rewritten.map((entry) =>
      entry?.verdict === "contradicted" ? entry.requirementId : undefined,
    ),
  );
  const beside = new Set(
    rewritten.flatMap((entry, index) =>
      entry?.verdict === "keeps" && contradicted.has(entry.requirementId)
        ? [index]
        : [],
    ),
  );
  return {
    reviews: rewritten.map((entry, index) =>
      beside.has(index) ? undefined : entry,
    ),
    beside,
  };
}

/**
 * The call with its firm-edit reviews replaced by `corrected`, as one to send:
 * undefined leaves a review out. A sibling-rule verdict stays where it was.
 */
export function reviewsRetry(
  whole: ReviewFirmEditInput,
  corrected: readonly (FirmEditReviewEntry | undefined)[],
): RetryAction | undefined {
  let next = 0;
  const all = whole.reviews.flatMap<FirmEditReviewEntry | SiblingReviewEntry>(
    (entry) => {
      if (isSiblingReviewEntry(entry)) return [entry];
      const review = corrected[next++];
      return review === undefined ? [] : [review];
    },
  );
  // Only a holds with nothing to confirm is offered under a verdict that is
  // still the caller's to choose.
  const asksVerdict = corrected.some((entry) => entry?.verdict.startsWith("<"));
  return all.length > 0
    ? retryAction(
        "kb_review_firm_edit",
        { ...whole, reviews: all },
        asksVerdict
          ? `${REVIEWS_RETRY_REASON} ${HOLDS_RETRY_REASON}`
          : REVIEWS_RETRY_REASON,
      )
    : undefined;
}

/** What a refusal says of the firm-edit reviews of a call, and what to send. */
type FirmFindings = Readonly<{
  results: readonly (Planned | KbRejection)[];
  corrected: readonly (FirmEditReviewEntry | undefined)[];
  /** The reviews whose statement and version the caller reads. */
  unattested: readonly Planned[];
  /** One line a finding, each naming its review where there are several. */
  parts: readonly string[];
  /** Why a review is left out or rewritten. */
  reasons: readonly string[];
}>;

function firmFindings(
  input: FirmEditReviewInput,
  { results: planned, batch, settled }: FirmPlan,
  whole: ReviewFirmEditInput,
  workspaceRoot: string,
): FirmFindings {
  const listed = (index: number) =>
    whole.reviews.indexOf(input.reviews[index] as FirmEditReviewEntry) + 1;
  // A refusal that waited for the verdicts Kibi takes is worded now.
  const results = planned.map((result, index) => {
    const wording =
      result instanceof KbRejection ? WORDED_LATER.get(result) : undefined;
    return wording === undefined
      ? result
      : wording.word(
          besideTheRest(
            index,
            (batch[index] as Candidate).offered as readonly string[],
            batch,
            settled,
            workspaceRoot,
          ),
        );
  });
  const refused = results.flatMap((result, index) =>
    result instanceof KbRejection ? [{ index, rejection: result }] : [],
  );
  const corrected = batch.map((candidate, index) =>
    chosen(candidate, (settled[index] as Settled).verdicts),
  );
  // Every statement whose version the retry carries is shown beside it.
  const unattested = [
    ...results.flatMap((result) =>
      !(result instanceof KbRejection) && result.unattested !== undefined
        ? [result]
        : [],
    ),
    ...batch.flatMap((candidate, index) =>
      corrected[index] !== undefined && candidate.attests !== undefined
        ? [candidate.attests]
        : [],
    ),
  ];
  // Several findings, or several reviews, need telling apart.
  const alone =
    whole.reviews.length === input.reviews.length &&
    refused.length + (unattested.length > 0 ? 1 : 0) === 1;
  const parts = refused.map(({ index, rejection }) =>
    alone ? rejection.message : `Review ${listed(index)}: ${rejection.message}`,
  );
  // Why a review is left out or rewritten, where its own refusal did not say.
  const untold = batch.flatMap((candidate, index) => {
    const why = (settled[index] as Settled).why ?? candidate.why;
    const own = results[index] as Planned | KbRejection;
    return why === undefined ||
      (own instanceof KbRejection && own.message.startsWith(why))
      ? []
      : [{ index, why }];
  });
  // The one thing wrong with a call names its review by itself.
  const only =
    untold.length === 1 && refused.length === 0 && unattested.length === 0;
  const reasons = untold.map(({ index, why }) =>
    only ? why : `Review ${listed(index)}: ${why}`,
  );
  return { results, corrected, unattested, parts, reasons };
}

/**
 * One refusal for every review that fails, each line naming its review, so
 * the caller fixes them all in one call instead of one per call. Where the
 * retry of the whole call is too large to be offered, each failing review
 * carries its own review to send.
 */
function reviewsRefusal(
  input: FirmEditReviewInput,
  plan: FirmPlan,
  whole: ReviewFirmEditInput,
  workspaceRoot: string,
): KbRejection {
  // Reviews are numbered as the caller listed them, sibling verdicts included.
  const listed = (index: number) =>
    whole.reviews.indexOf(input.reviews[index] as FirmEditReviewEntry) + 1;
  const { results, corrected, unattested, reasons, ...found } = firmFindings(
    input,
    plan,
    whole,
    workspaceRoot,
  );
  const parts = [
    ...found.parts,
    ...(unattested.length > 0 ? [unattestedKeepsMessage(unattested)] : []),
    ...reasons,
  ];
  const action = reviewsRetry(whole, corrected);
  const failing = results.flatMap((result, index) =>
    result instanceof KbRejection || result.unattested !== undefined
      ? [index]
      : [],
  );
  const without = failing.filter((index) => corrected[index] === undefined);
  const offered = failing.filter((index) => corrected[index] !== undefined);
  // Something is left to send, so what is not in it has to be said.
  const sendable =
    corrected.some((entry) => entry !== undefined) ||
    whole.reviews.some(isSiblingReviewEntry);
  if (without.length > 0 && sendable)
    parts.push(
      `Kibi has no review to send in place of review ${without.map(listed).join(", ")}, so none is offered for ${without.length === 1 ? "it" : "them"}; the reason is above.`,
    );
  // A refusal that already says what is wrong needs no second line; one whose
  // every retry was dropped does.
  if (!sendable && reasons.length > 0) parts.push(NOTHING_TO_SEND);
  if (action === undefined && offered.length > 0)
    parts.push(
      `One retry of this call would be over ${RETRY_MAX_CHARS} characters, so each review to send instead is listed by itself; send them with the reviews not refused.`,
      ...offered.flatMap((index) => {
        // A call offered back names its files relative to the workspace.
        const [sent, next] = withWorkspaceRelativePaths(workspaceRoot, [
          input.reviews[index],
          corrected[index],
        ]) as [FirmEditReviewEntry, FirmEditReviewEntry];
        // rationale: the text is only searched for the names of what was left
        // out, which the separator between two parts cannot change.
        // Stryker disable next-line StringLiteral
        const lost = notCarried(sent, next, parts.join("\n"));
        return [
          `Review ${listed(index)}, send instead: ${sendInstead(next, whole)}`,
          ...(lost === undefined ? [] : [`Review ${listed(index)}: ${lost}`]),
        ];
      }),
    );
  const said = parts.join("\n");
  const { retry, line } = leftOutOfRetry(
    whole as unknown as Record<string, unknown>,
    action,
    said,
  );
  return new KbRejection(
    "VALIDATION_FAILED",
    line === undefined ? said : `${said}\n${line}`,
    [REVIEW_ISSUE],
    retry,
  );
}

/** Names each value of `sent` that `next`, listed by itself, leaves out. */
function notCarried(
  sent: FirmEditReviewEntry,
  next: FirmEditReviewEntry,
  said: string,
): string | undefined {
  // Only what differs is compared, so a long note does not hide the rest.
  const differing = (entry: FirmEditReviewEntry) =>
    Object.fromEntries(
      Object.entries(entry).filter(
        ([field]) =>
          JSON.stringify((sent as Record<string, unknown>)[field]) !==
          JSON.stringify((next as Record<string, unknown>)[field]),
      ),
    );
  return leftOutOfRetry(
    { reviews: [differing(sent)] },
    { reviews: [differing(next)] },
    said,
  ).line;
}

/** One review as a call of its own, read and written as the whole call was. */
export function sendInstead(
  review: unknown,
  call: Readonly<{ dryRun?: unknown; staged?: unknown }>,
): string {
  return `kb_review_firm_edit ${JSON.stringify(
    redactedInput({
      ...(call.dryRun === true ? { dryRun: true } : {}),
      ...(call.staged === true ? { staged: true } : {}),
      reviews: [review],
    }),
  )}`;
}

/**
 * The ask a review puts first for the reviewed firm requirements that record
 * no reason: the person may have given one while asking for the change, and
 * the agent is the one placed to record it. `text` names them all; `actions`
 * holds one ready kb_upsert each, to be filled with the person's words (a
 * firm requirement's write cites them as `approval_ref`). Undefined when
 * every reviewed requirement records a reason.
 */
export function missingReasonSteps(
  workspaceRoot: string,
  requirementIds: readonly string[],
): { text: string; actions: readonly Record<string, unknown>[] } | undefined {
  const ids = [...new Set(requirementIds)].filter(
    (id) =>
      // rationale: only Git reads that decide a requirement's doubt differ
      // between the options; the reason's `recorded` flag is the same, so no
      // result can tell them apart, only the cost of the reads.
      // Stryker disable next-line ObjectLiteral, BooleanLiteral
      readEntitySummary(workspaceRoot, id, { doubt: false }).why?.recorded ===
      false,
  );
  const text = recordReasonStep(ids);
  if (text === undefined) return undefined;
  return {
    text,
    actions: ids.map((id) => ({
      operation: "kb_upsert",
      input: {
        type: "req",
        id,
        properties: { approval_ref: RECORD_REASON_QUOTE_PLACEHOLDER },
        why: RECORD_REASON_PLACEHOLDER,
      },
      reason: recordReasonStep([id]) as string,
      required: true,
    })),
  };
}

/** Why a keeps beside a contradiction of its requirement is not taken. */
function keptInDoubtMessage(
  review: Readonly<{ requirementId: string; symbol: string }>,
): string {
  return `One call cannot record both "contradicted" and "keeps" for ${review.requirementId}: a requirement the code contradicts is in doubt, and keeps is refused until the person says which holds. Record the contradiction alone and ask them; send the keeps of ${review.symbol} by itself once that is settled.`;
}

/** The firm-edit reviews of a call as planned, before anything is written. */
type FirmPlan = Readonly<{
  results: readonly (Planned | KbRejection)[];
  /** The call as it could be recorded, one candidate a review. */
  batch: readonly Candidate[];
  settled: readonly Settled[];
  refused: boolean;
}>;

async function planFirmReviews(
  input: FirmEditReviewInput,
  workspaceRoot: string,
  deps: CallDeps,
): Promise<FirmPlan> {
  const recordedAt = deps.now().toISOString();
  const staged = input.staged === true;
  const mode = input.dryRun === true ? "preview" : "send";
  const results: (Planned | KbRejection)[] = [];
  for (const entry of input.reviews)
    results.push(
      await planReceipt(
        entry,
        workspaceRoot,
        deps,
        recordedAt,
        staged,
        mode,
        deps.remember,
      ).catch((error: unknown) => {
        if (error instanceof KbRejection) return error;
        throw error;
      }),
    );
  // Each review as sent where it passed, and with Kibi's fix, checked as a
  // sent one, where it did not.
  const probe = { workspaceRoot, deps, staged };
  const batch: Candidate[] = [];
  for (const [index, entry] of input.reviews.entries())
    batch.push(
      await candidateOf(entry, results[index] as Planned | KbRejection, probe),
    );
  const settled = settle(batch, workspaceRoot);
  const refused =
    results.some(
      (result) =>
        result instanceof KbRejection || result.unattested !== undefined,
    ) || settled.some(({ verdicts }) => verdicts.length === 0);
  return { results, batch, settled, refused };
}

async function executeFirmEditReviews(
  input: FirmEditReviewInput,
  whole: ReviewFirmEditInput,
  context: OperationContext,
  deps: CallDeps,
): Promise<OperationResult<Record<string, unknown>>> {
  const workspaceRoot = context.workspaceRoot;
  const plan = await planFirmReviews(input, workspaceRoot, deps);
  if (plan.refused) throw reviewsRefusal(input, plan, whole, workspaceRoot);
  const planned = plan.results as readonly Planned[];
  const contradicted = new Set(
    planned
      .filter((entry) => entry.receipt.verdict === "contradicted")
      .map((entry) => entry.receipt.requirementId),
  );
  const dryRun = input.dryRun === true;
  if (!dryRun) for (const entry of planned) writeReceipt(workspaceRoot, entry);
  const changes = planned.filter(
    (entry) =>
      entry.receipt.verdict === "changes" && entry.ruleChange === undefined,
  );
  // Every assumption the call records, whatever verdict records it.
  const assumptions = planned.flatMap((entry) =>
    entry.ruleChange !== undefined
      ? [{ path: entry.ruleChange.path, ...entry.ruleChange.assumption }]
      : entry.assumption === undefined
        ? []
        : [{ path: entry.path, ...entry.assumption }],
  );
  const inDoubt = [...contradicted];
  const contradictedCode = planned.flatMap((entry) => {
    if (entry.receipt.verdict !== "contradicted") return [];
    const note = contradictedCodeNote(
      workspaceRoot,
      entry.contradiction as CodeContradiction,
    );
    return note === ""
      ? []
      : [`${entry.receipt.symbol} in ${entry.receipt.sourceFile}${note}`];
  });
  const confirmed = [
    ...new Set(
      planned
        .filter((entry) => entry.receipt.verdict === "holds")
        .map((entry) => entry.receipt.requirementId),
    ),
  ];
  const lines = planned.map(
    (entry) =>
      `${entry.receipt.requirementId} ${entry.receipt.verdict} (${entry.receipt.symbol} in ${entry.receipt.sourceFile})`,
  );
  const check = dryRun
    ? undefined
    : await reviewedFilesCheck(
        planned.map((entry) => entry.receipt.sourceFile),
        workspaceRoot,
        deps,
      );
  // The other current requirements on the reviewed code path, so the question
  // to the person can name every one the change touches.
  const others = otherRulesOf(workspaceRoot, [
    ...new Set(planned.map((entry) => entry.receipt.requirementId)),
  ]);
  const reasonAsk = missingReasonSteps(
    workspaceRoot,
    planned.map((entry) => entry.receipt.requirementId),
  );
  return {
    content: [
      {
        type: "text",
        text: [
          ...(reasonAsk === undefined ? [] : [reasonAsk.text]),
          `${dryRun ? "Would record" : "Recorded"} ${planned.length} firm-edit review${planned.length === 1 ? "" : "s"}: ${lines.join("; ")}.`,
          "A receipt is the agent's judgment, not the person's approval; it stops matching when the requirement or the code changes.",
          ...(inDoubt.length > 0
            ? [
                `${inDoubt.join(", ")} ${inDoubt.length === 1 ? "is" : "are"} now in doubt: kb_search and the hooks say the code contradicts ${inDoubt.length === 1 ? "it" : "them"}, and kb_check blocks the commit (firm-requirement-contradicted) until the person decides. Do not change the code to match the record or cite it as support meanwhile; no pair review settles it. Tell the person which part the code contradicts and what says otherwise (a changeset, changelog entry, test or commit), and ask which holds. ${ASSUME_AND_CARRY_ON} If the requirement holds, record verdict "holds" with their words in requestQuote; if the code holds, supersede the requirement with kb_upsert citing their words.${planned.some((entry) => entry.receipt.verdict === "contradicted" && contradictionOrigin(workspaceRoot, entry.contradiction as CodeContradiction) === undefined) ? ' Code recorded here is in no commit yet: commit it before recording verdict "assumption", which names the commit.' : ""}`,
                ...(contradictedCode.length > 0
                  ? [`The contradicted code: ${contradictedCode.join("; ")}.`]
                  : []),
                ...planned.flatMap((entry) => {
                  const question = contradictionQuestionText(
                    entry.receipt.verdict === "contradicted"
                      ? (entry.contradiction as CodeContradiction)
                      : {},
                  );
                  return question === ""
                    ? []
                    : [
                        `${entry.receipt.requirementId} recorded.${question} Stops and kibi signoff put it to them.`,
                      ];
                }),
              ]
            : []),
          ...(confirmed.length > 0
            ? [
                `The person's words confirm ${confirmed.join(", ")} as stated; ${confirmed.length === 1 ? "it is" : "they are"} no longer in doubt, and code that contradicts ${confirmed.length === 1 ? "it" : "them"} is now what changes.`,
              ]
            : []),
          ...(assumptions.length > 0
            ? [
                `An assumption is yours, not the person's approval: carry on with the task and stage its file with the change. End your final message with the question, your recommendation and how to roll it back. No pull request opens and nothing merges to the default branch until the person answers.`,
              ]
            : []),
          ...(changes.length > 0
            ? [
                `A "changes" verdict keeps kibi check --staged blocked. If you recommend keeping the change to ${[...new Set(changes.map((entry) => entry.receipt.requirementId))].join(", ")}, send the review again with side "make_change" and conflictQuestion (your question to the person), which records it as an assumption they settle before the pull request; otherwise undo the edit. Do not stop to wait.`,
              ]
            : []),
          ...(others === undefined ? [] : [others.text]),
          ...(check === undefined ? [] : [check.text]),
        ].join("\n"),
      },
    ],
    structuredContent: {
      dryRun,
      receipts: planned
        .filter(
          (entry) =>
            entry.contradiction === undefined && entry.assumption === undefined,
        )
        .map((entry) => ({
          path: entry.path,
          ...entry.receipt,
        })),
      ...(assumptions.length > 0 ? { assumptions } : {}),
      ...(planned.some((entry) => entry.contradiction !== undefined)
        ? {
            contradictions: planned.flatMap((entry) =>
              entry.contradiction === undefined
                ? []
                : [
                    {
                      path: entry.path,
                      ...entry.contradiction,
                      // The same words the text gives, for hosts that read only this.
                      codeNote: contradictedCodeNote(
                        workspaceRoot,
                        entry.contradiction,
                      ).trim(),
                    },
                  ],
            ),
          }
        : {}),
      ...(check === undefined ? {} : check.fields),
      ...(others === undefined ? {} : { otherRules: others.rules }),
      ...(reasonAsk === undefined && others === undefined
        ? {}
        : {
            nextActions: [
              ...(reasonAsk?.actions ?? []),
              ...(others === undefined ? [] : [others.nextAction]),
            ],
          }),
    },
  };
}

/**
 * The refusal of sibling reviews, one line per refused review, with the whole
 * call to send again: every review and `dryRun` as sent, and in each refused
 * review a placeholder for what only the caller can supply. `closing` ends
 * the refusal, after any line naming a sent value the retry replaces.
 */
function siblingRefusal(
  whole: ReviewFirmEditInput,
  fixes: ReadonlyMap<SiblingReviewEntry, SiblingFix>,
  said: string,
  /** The firm-edit reviews of the call as checked, where one was refused. */
  firm: readonly (FirmEditReviewEntry | undefined)[] = [],
): KbRejection {
  // Every review stays in the retry: a sibling one as sent but for its
  // placeholders, a firm-edit one with Kibi's fixes.
  let next = 0;
  const reviews = whole.reviews.map((entry) => {
    if (isSiblingReviewEntry(entry)) return { ...entry, ...fixes.get(entry) };
    const checked = firm.length === 0 ? entry : firm[next++];
    return checked ?? { ...entry, verdict: NO_VERDICT_PLACEHOLDER };
  });
  const action = retryAction(
    "kb_review_firm_edit",
    { ...whole, reviews },
    "Fill in each <placeholder> as its refusal line says, then send every review again.",
  );
  const { line, lossy } = leftOutOfRetry(
    whole as unknown as Record<string, unknown>,
    action,
    said,
  );
  return new KbRejection(
    "VALIDATION_FAILED",
    [said, line, "Nothing was recorded."]
      .filter((part) => part !== undefined)
      .join("\n"),
    [SIBLING_REVIEW_ISSUE],
    action && {
      ...action,
      reason: `${lossy ? LOSSY_RETRY_REASON : NOT_READY_PREFIX} ${action.reason}`,
    },
  );
}

/**
 * The sibling-rule verdicts of a call: each planned, and one refusal naming
 * every one that fails so the caller fixes them all at once.
 */
async function planSiblingReviews(
  whole: ReviewFirmEditInput,
  entries: readonly SiblingReviewEntry[],
  workspaceRoot: string,
  deps: CallDeps,
  recordedAt: string,
  staged: boolean,
): Promise<PlannedSiblingReview[]> {
  const results: (PlannedSiblingReview | SiblingRefusal)[] = [];
  for (const entry of entries) {
    const unfilled = unfilledFields(entry);
    if (unfilled.length > 0) {
      // The entry is retried as sent: only the caller can fill it.
      results.push(new SiblingRefusal(unfilledMessage(entry, unfilled), {}));
      continue;
    }
    results.push(
      await planSiblingReview(
        entry,
        workspaceRoot,
        siblingDeps(deps),
        recordedAt,
        staged,
      ).catch((error: unknown) => {
        if (error instanceof SiblingRefusal) return error;
        throw error;
      }),
    );
  }
  // Two verdicts for one requirement and symbol would write one file.
  const paths = results.map((result) =>
    result instanceof SiblingRefusal ? undefined : result.path,
  );
  for (const [index, path] of paths.entries())
    if (path !== undefined && paths.indexOf(path) !== index)
      results[index] = new SiblingRefusal(
        `Two sibling-rule verdicts name the same requirement and symbol (${path}).`,
        {
          requirementId: placeholder(
            "the REQ id of another sibling rule: one review per requirement and symbol",
          ),
        },
      );
  const refused = results.flatMap((result, index) =>
    result instanceof SiblingRefusal ? [{ index, rejection: result }] : [],
  );
  if (refused.length === 0) return results as PlannedSiblingReview[];
  // The firm-edit reviews are checked too, so one retry answers for both.
  const firmInput: FirmEditReviewInput = {
    ...whole,
    reviews: whole.reviews.filter(
      (entry): entry is FirmEditReviewEntry => !isSiblingReviewEntry(entry),
    ),
  };
  const plan = await planFirmReviews(firmInput, workspaceRoot, deps);
  const found = plan.refused
    ? firmFindings(firmInput, plan, whole, workspaceRoot)
    : undefined;
  const fixed = await acceptedSiblingFixes(
    refused.map(({ index, rejection }) => ({
      entry: entries[index] as SiblingReviewEntry,
      fix: rejection.fix,
    })),
    plan.batch.map(({ review }, index) => ({
      review,
      verdicts: (plan.settled[index] as Settled).verdicts,
    })),
    { workspaceRoot, deps, staged },
  );
  const fixes = new Map<SiblingReviewEntry, SiblingFix>();
  const said: string[] = [];
  const shown: Planned[] = [...(found?.unattested ?? [])];
  for (const [at, { index, rejection }] of refused.entries()) {
    const { fix, why, ...read } = fixed[at] as AcceptedFix;
    shown.push(...(read.shown ?? []));
    fixes.set(entries[index] as SiblingReviewEntry, fix);
    const message =
      why === undefined ? rejection.message : `${rejection.message} ${why}`;
    said.push(
      refused.length === 1 && found === undefined
        ? message
        : `Sibling review ${index + 1}: ${message}`,
    );
  }
  said.push(
    ...(found?.parts ?? []),
    ...(shown.length > 0 ? [unattestedKeepsMessage(shown)] : []),
    ...(found?.reasons ?? []),
    ...(found?.corrected.flatMap((review, index) =>
      review === undefined
        ? [
            `Review ${whole.reviews.indexOf(firmInput.reviews[index] as FirmEditReviewEntry) + 1}: ${NO_VERDICT_NOW}`,
          ]
        : [],
    ) ?? []),
  );
  throw siblingRefusal(whole, fixes, said.join("\n"), found?.corrected);
}

/** What the sibling planner reads, out of the call's deps. */
const siblingDeps = (deps: CallDeps): SiblingReviewDeps => ({
  symbolsOf: deps.symbolsOf,
  readStaged: deps.readStaged,
  knowledge: deps.siblingKnowledge,
  baseKnowledge: deps.headKnowledge,
  renames: deps.siblingRenames,
});

/** The read, made once for each distinct set of arguments. */
function once<Args extends unknown[], Result>(
  read: (...args: Args) => Result,
): (...args: Args) => Result {
  const remember = memory();
  return (...args) => remember(JSON.stringify(args), () => read(...args));
}

type CallDeps = ReviewFirmEditDeps & {
  siblingKnowledge: SiblingReviewDeps["knowledge"];
  /** What the call has already read or judged. */
  remember: Remember;
};

/**
 * The deps of one call: each knowledge source, file and Git answer is read
 * once however many reviews the call carries and however often Kibi judges
 * them. A later call reads it afresh.
 */
function callDeps(deps: ReviewFirmEditDeps): CallDeps {
  return {
    ...deps,
    remember: memory(),
    symbolsOf: once(deps.symbolsOf),
    readHead: once(deps.readHead),
    readStaged: once(deps.readStaged),
    headKnowledge: once(deps.headKnowledge),
    siblingKnowledge: once(deps.siblingKnowledge ?? readReviewKnowledge),
  };
}

/** The fields of a review that some verdict neither records nor checks. */
const VERDICT_FIELDS = [
  "note",
  "requestQuote",
  "conflictQuestion",
  "statementVersion",
  "testId",
  "side",
  "rollback",
] as const;

/** Which of those each verdict records or checks. */
const READ_BY_VERDICT: Readonly<Record<string, readonly string[]>> = {
  keeps: ["note", "requestQuote", "statementVersion"],
  changes: ["note", "requestQuote"],
  contradicted: ["note", "conflictQuestion", "statementVersion"],
  // Confirms the recorded contradiction, whose note stays.
  holds: ["requestQuote", "conflictQuestion"],
  assumption: [
    "note",
    "conflictQuestion",
    "statementVersion",
    "side",
    "rollback",
  ],
  sibling_holds: ["note", "testId"],
  sibling_not_applicable: ["note"],
};

/** A line for each value a recorded review does not keep. */
function ignoredFields(
  reviews: readonly Readonly<Record<string, unknown>>[],
): string[] {
  return reviews.flatMap((review, index) => {
    const verdict = review.verdict as string;
    const read = READ_BY_VERDICT[verdict] as readonly string[];
    return VERDICT_FIELDS.filter(
      (field) => review[field] !== undefined && !read.includes(field),
    ).map(
      (field) =>
        `reviews[${index}].${field} ignored: a ${verdict} review does not record it`,
    );
  });
}

export async function executeReviewFirmEdit(
  given: ReviewFirmEditInput,
  context: OperationContext,
  provided: ReviewFirmEditDeps = REVIEW_FIRM_EDIT_DEPS,
): Promise<OperationResult<Record<string, unknown>>> {
  // Judged as sent and first, so no later answer repeats a secret value.
  assertCallHoldsNoSecret(
    "kb_review_firm_edit",
    given as unknown as Record<string, unknown>,
  );
  const normalized = normalizeReviewInput(
    given as unknown as Record<string, unknown>,
  );
  const input = settledInput<ReviewFirmEditInput>(normalized);
  const result = await recordReviews(input, context, callDeps(provided));
  return withReadings(result, [
    ...normalized.applied,
    ...ignoredFields(input.reviews),
  ]);
}

/** The firm-edit reviews and the sibling-rule verdicts of one call. */
async function recordReviews(
  input: ReviewFirmEditInput,
  context: OperationContext,
  deps: CallDeps,
): Promise<OperationResult<Record<string, unknown>>> {
  const siblingEntries = input.reviews.filter(isSiblingReviewEntry);
  const firmEntries = input.reviews.filter(
    (entry): entry is FirmEditReviewEntry => !isSiblingReviewEntry(entry),
  );
  const firmInput: FirmEditReviewInput = { ...input, reviews: firmEntries };
  if (siblingEntries.length === 0)
    return executeFirmEditReviews(firmInput, input, context, deps);
  const workspaceRoot = context.workspaceRoot;
  const dryRun = input.dryRun === true;
  const siblings = await planSiblingReviews(
    input,
    siblingEntries,
    workspaceRoot,
    deps,
    deps.now().toISOString(),
    input.staged === true,
  );
  // A refused firm-edit review stops the call before any verdict is written.
  const firm =
    firmEntries.length === 0
      ? undefined
      : await executeFirmEditReviews(firmInput, input, context, deps);
  if (!dryRun)
    for (const entry of siblings) writeSiblingReview(workspaceRoot, entry);
  const lines = siblings.map(
    ({ review }) =>
      `${review.requirementId} ${review.verdict === "holds" ? "sibling_holds" : "sibling_not_applicable"} (${review.symbol} in ${review.sourceFile})`,
  );
  const check =
    dryRun || firm !== undefined
      ? undefined
      : await reviewedFilesCheck(
          siblings.map(({ review }) => review.sourceFile),
          workspaceRoot,
          deps,
        );
  const text = [
    `${dryRun ? "Would record" : "Recorded"} ${siblings.length} sibling-rule verdict${siblings.length === 1 ? "" : "s"}: ${lines.join("; ")}.`,
    "A verdict is the agent's judgment, not the person's approval; it stops matching when the requirement or the code changes. Stage the files it writes under .kb/sibling-reviews.",
    ...(check === undefined ? [] : [check.text]),
  ].join("\n");
  const written = siblings.map(({ path: file, review }) => ({
    path: file,
    ...review,
  }));
  const fields = check === undefined ? {} : check.fields;
  if (firm === undefined)
    return {
      content: [{ type: "text", text }],
      structuredContent: { dryRun, receipts: written, ...fields },
    };
  return {
    content: [
      {
        type: "text",
        text: [(firm.content[0] as { text: string }).text, text].join("\n"),
      },
    ],
    structuredContent: {
      ...firm.structuredContent,
      receipts: [
        ...(firm.structuredContent as { receipts: unknown[] }).receipts,
        ...written,
      ],
      ...fields,
    },
  };
}

/** What a verdict is judged against: the workspace the call reads. */
type Probe = Readonly<{
  workspaceRoot: string;
  deps: CallDeps;
  staged: boolean;
}>;

type SentReview = Readonly<Record<string, unknown>>;

const FIRM_VERDICTS = [
  "keeps",
  "changes",
  "contradicted",
  "assumption",
  "holds",
] as const;

/** The order verdicts are named in where keeping is not one of them. */
const UNKEPT_ORDER: readonly string[] = ["assumption", "contradicted"];

const SIBLING_VERDICTS = ["sibling_holds", "sibling_not_applicable"] as const;

/** Every verdict a review may carry. */
const VERDICTS: readonly string[] = [...FIRM_VERDICTS, ...SIBLING_VERDICTS];

/** The words of a refusal that leaves no review to send. */
const NOTHING_TO_SEND =
  "There is nothing to send now: do what the reason above says first.";

/** The same, of one review in a call that still holds it. */
const NO_VERDICT_NOW =
  "Kibi takes no verdict for this review now: do what the reason above says first.";

/** A note no check refuses, whatever the verdict asks of its length. */
const PROBE_NOTE =
  "a probe of what Kibi would take for this review of the code";

/** Whether the review names its requirement, file and symbol. */
function identified(review: SentReview): boolean {
  return [review.requirementId, review.sourceFile, review.symbol].every(
    (value) => typeof value === "string" && !/^<[^<>]*>$/u.test(value),
  );
}

/** What the check of a sent review says of one verdict. */
type Judged = Readonly<{
  /** Why it is refused; undefined where Kibi takes it. */
  refusal?: KbRejection | SiblingRefusal;
  /** The planned review, where it lacks the statement's current version. */
  unattested?: Planned;
}>;

/**
 * The check a sent review gets, run on `verdict` without writing. What it says
 * depends on nothing else in the call, so each is judged once; what two
 * reviews of one call do to each other is `clash`.
 */
function judge(
  review: SentReview,
  verdict: string,
  probe: Probe,
): Promise<Judged> {
  const { workspaceRoot, deps, staged } = probe;
  // What the review names and a check reads: a changes verdict that kept the
  // code is refused, and nothing else the caller wrote decides.
  const named = {
    requirementId: review.requirementId as string,
    sourceFile: review.sourceFile as string,
    symbol: review.symbol as string,
    note: PROBE_NOTE,
    side: review.side as AssumptionSide,
    ...(typeof review.statementVersion === "string"
      ? { statementVersion: review.statementVersion }
      : {}),
  };
  return deps.remember(JSON.stringify([verdict, named]), async () => {
    const recordedAt = deps.now().toISOString();
    try {
      if (verdict === "sibling_holds" || verdict === "sibling_not_applicable") {
        await planSiblingReview(
          { ...named, verdict },
          workspaceRoot,
          siblingDeps(deps),
          recordedAt,
          staged,
          true,
        );
        return {};
      }
      const planned = await planReceipt(
        { ...named, verdict: verdict as FirmEditReviewVerdict },
        workspaceRoot,
        deps,
        recordedAt,
        staged,
        "probe",
        deps.remember,
      );
      return planned.unattested === undefined ? {} : { unattested: planned };
    } catch (error) {
      if (error instanceof KbRejection || error instanceof SiblingRefusal)
        return { refusal: error };
      throw error;
    }
  });
}

/** The verdicts Kibi would take, and why where it would take none. */
type OfferedVerdicts = Readonly<{
  verdicts: readonly string[];
  refusal?: string;
}>;

/** Keeping what is taken comes first where it is. */
const ordered = (verdicts: readonly string[]): string[] =>
  verdicts.includes("keeps")
    ? [...verdicts]
    : [
        ...UNKEPT_ORDER.filter((verdict) => verdicts.includes(verdict)),
        ...verdicts.filter((verdict) => !UNKEPT_ORDER.includes(verdict)),
      ];

/** The verdicts among `candidates` that Kibi would take for `review`. */
async function takenVerdicts(
  review: SentReview,
  candidates: readonly string[],
  probe: Probe,
): Promise<OfferedVerdicts> {
  const verdicts: string[] = [];
  let refusal: string | undefined;
  for (const verdict of candidates) {
    const judged = await judge(review, verdict, probe);
    if (judged.refusal === undefined) verdicts.push(verdict);
    else refusal ??= judged.refusal.message;
  }
  return verdicts.length === 0
    ? { verdicts, refusal: refusal as string }
    : { verdicts: ordered(verdicts) };
}

/** The requirement a review names, as the planner reads it. */
const requirementOf = (review: SentReview): string =>
  (review.requirementId as string).trim();

const isSiblingVerdict = (verdict: string): boolean =>
  (SIBLING_VERDICTS as readonly string[]).includes(verdict);

/**
 * Why one call cannot hold both reviews with these verdicts: it names one
 * requirement and symbol twice, or it contradicts a requirement and keeps it.
 */
function clash(
  first: SentReview,
  verdict: string,
  second: SentReview,
  other: string,
  workspaceRoot: string,
): string | undefined {
  if (!identified(first) || !identified(second)) return undefined;
  if (requirementOf(first) !== requirementOf(second)) return undefined;
  if ([verdict, other].sort().join(" ") === "contradicted keeps")
    return keptInDoubtMessage(
      (verdict === "keeps" ? first : second) as FirmEditReviewEntry,
    );
  const file = (review: SentReview) =>
    normalizeRepoRelativePath(workspaceRoot, review.sourceFile as string) ??
    (review.sourceFile as string);
  const name = (review: SentReview) => (review.symbol as string).trim();
  return isSiblingVerdict(verdict) === isSiblingVerdict(other) &&
    file(first) === file(second) &&
    name(first) === name(second)
    ? `Two reviews name the same requirement and symbol (${firmEditReceiptPath(requirementOf(first), file(first), name(first))}).`
    : undefined;
}

/** A review of the call as it would be sent again. */
type Candidate = Readonly<{
  review: SentReview;
  /** The verdicts it may be sent with; none leaves it out. */
  verdicts: readonly string[];
  /** Why it is left out, or carries another verdict than its fix named. */
  why?: string | undefined;
  /** The planned review whose statement version the retry supplies. */
  attests?: Planned | undefined;
  /** The verdicts Kibi takes for a review whose refusal names them. */
  offered?: readonly string[] | undefined;
}>;

/** `review` with the verdict named, and the version keeping it attests. */
async function versioned(
  review: SentReview,
  verdicts: readonly string[],
  probe: Probe,
): Promise<Pick<Candidate, "review" | "attests">> {
  for (const verdict of verdicts) {
    const { unattested } = await judge(review, verdict, probe);
    if (unattested !== undefined)
      return {
        review: {
          ...review,
          statementVersion: unattested.unattested?.version,
        },
        attests: unattested,
      };
  }
  return { review };
}

/**
 * A review to send in place of a refused one, checked as a sent one is: where
 * its verdict is refused too and that refusal says what to send instead, that
 * is checked in turn.
 */
async function carried(review: SentReview, probe: Probe): Promise<Candidate> {
  const sent = review.verdict as string;
  // A review still to be identified cannot be judged.
  if (!identified(review)) return { review, verdicts: [sent] };
  if (sent.startsWith("<")) {
    const { verdicts, refusal } = await takenVerdicts(
      review,
      sent.slice(1, -1).split(" | "),
      probe,
    );
    return {
      ...(await versioned(review, verdicts, probe)),
      verdicts,
      why: refusal,
    };
  }
  const tried = new Set<string>();
  let current = review;
  let why: string | undefined;
  for (;;) {
    const verdict = current.verdict as string;
    tried.add(verdict);
    const { refusal } = await judge(current, verdict, probe);
    if (refusal === undefined)
      return {
        ...(await versioned(current, [verdict], probe)),
        verdicts: [verdict],
        why,
      };
    why ??= refusal.message;
    const next =
      refusal instanceof KbRejection
        ? REVIEW_FIXES.get(refusal)?.(current as FirmEditReviewEntry)
        : undefined;
    if (next === undefined || tried.has(next.verdict))
      return { review, verdicts: [], why };
    current = next;
  }
}

/** What the retry of a call holds for one review of it, before the others. */
async function candidateOf(
  entry: FirmEditReviewEntry,
  result: Planned | KbRejection,
  probe: Probe,
): Promise<Candidate> {
  if (!(result instanceof KbRejection)) {
    const version = result.unattested?.version;
    return {
      review:
        version === undefined ? entry : { ...entry, statementVersion: version },
      verdicts: [entry.verdict],
    };
  }
  const wording = WORDED_LATER.get(result);
  if (wording === undefined) {
    const fixed = REVIEW_FIXES.get(result)?.(entry);
    return fixed === undefined
      ? { review: entry, verdicts: [] }
      : carried(fixed, probe);
  }
  const { verdicts: offered, refusal } = await takenVerdicts(
    entry,
    wording.among,
    probe,
  );
  const fixed = REVIEW_FIXES.get(wording.word(offered))?.(entry);
  return fixed === undefined
    ? { review: entry, verdicts: [], why: refusal, offered }
    : { ...(await carried(fixed, probe)), offered };
}

/** What is left of a candidate's verdicts beside the rest of the call. */
type Settled = Readonly<{ verdicts: readonly string[]; why?: string }>;

/**
 * Each review's verdicts cut to those every other review leaves open, so that
 * whatever the caller picks among them, the call holds together. A review with
 * one verdict stands before one still to choose, a contradiction before a
 * keeps, and of two alike the earlier.
 */
function settle(
  batch: readonly Pick<Candidate, "review" | "verdicts">[],
  workspaceRoot: string,
): Settled[] {
  const settled: { verdicts: readonly string[]; why?: string }[] = batch.map(
    ({ verdicts }) => ({ verdicts }),
  );
  const open = new Set(batch.keys());
  const rank = (index: number) => {
    const { verdicts } = settled[index] as Settled;
    if (verdicts.length !== 1) return 2;
    return verdicts[0] === "contradicted" ? 0 : 1;
  };
  while (open.size > 0) {
    const [next] = [...open].sort(
      (left, right) => rank(left) - rank(right) || left - right,
    ) as [number];
    open.delete(next);
    const mine = settled[next] as { verdicts: readonly string[] };
    // Of two still to choose, keeping leaves contradicted to its own call.
    if (
      mine.verdicts.includes("keeps") &&
      [...open].some(
        (index) =>
          (settled[index] as Settled).verdicts.includes("keeps") &&
          requirementOf((batch[index] as Candidate).review) ===
            requirementOf((batch[next] as Candidate).review),
      )
    )
      mine.verdicts = mine.verdicts.filter(
        (verdict) => verdict !== "contradicted",
      );
    for (const index of open) {
      const other = settled[index] as {
        verdicts: readonly string[];
        why?: string;
      };
      other.verdicts = other.verdicts.filter((verdict) => {
        const why = mine.verdicts
          .map((taken) =>
            clash(
              (batch[next] as Candidate).review,
              taken,
              (batch[index] as Candidate).review,
              verdict,
              workspaceRoot,
            ),
          )
          .find((each) => each !== undefined);
        if (why === undefined) return true;
        other.why ??= why;
        return false;
      });
    }
  }
  // A review that is left a verdict has nothing to explain.
  return settled.map(({ verdicts, why }) =>
    verdicts.length === 0 && why !== undefined
      ? { verdicts, why }
      : { verdicts },
  );
}

/** Those of `offered` that hold together with every other review's verdicts. */
function besideTheRest(
  index: number,
  offered: readonly string[],
  batch: readonly Candidate[],
  settled: readonly Settled[],
  workspaceRoot: string,
): string[] {
  const { review } = batch[index] as Candidate;
  return offered.filter((verdict) =>
    batch.every(
      (other, at) =>
        at === index ||
        (settled[at] as Settled).verdicts.every(
          (taken) =>
            clash(review, verdict, other.review, taken, workspaceRoot) ===
            undefined,
        ),
    ),
  );
}

/** A candidate as the retry sends it, undefined where it is left out. */
function chosen(
  { review }: Candidate,
  verdicts: readonly string[],
): FirmEditReviewEntry | undefined {
  if (verdicts.length === 0) return undefined;
  return {
    ...review,
    verdict:
      verdicts.length === 1
        ? verdicts[0]
        : placeholder(ordered(verdicts).join(" | ")),
  } as unknown as FirmEditReviewEntry;
}

/**
 * A sibling refusal's fix, why where it offers no verdict, and the statements
 * whose version the caller reads before keeping or contradicting one.
 */
type AcceptedFix = Readonly<{
  fix: SiblingFix;
  why?: string;
  shown?: readonly Planned[];
}>;

/**
 * Each sibling refusal's fix with the firm verdict it asks for checked for
 * every requirement it lets the caller choose, beside the firm-edit reviews of
 * the call and the other fixes of the same kind.
 */
async function acceptedSiblingFixes(
  refused: readonly { entry: SiblingReviewEntry; fix: SiblingFix }[],
  firm: readonly Pick<Candidate, "review" | "verdicts">[],
  probe: Probe,
): Promise<AcceptedFix[]> {
  const { workspaceRoot } = probe;
  const asked: {
    at: number;
    choices: string[];
    verdicts: readonly string[];
    refusal?: string | undefined;
    shown: Planned[];
  }[] = [];
  for (const [at, { entry, fix }] of refused.entries()) {
    const { verdict, requirementId } = fix as Record<string, unknown>;
    if (typeof verdict !== "string") continue;
    // A fix that asks for a verdict lists its requirements as "<one of A, B>".
    const listed = (requirementId as string)
      .slice("<one of ".length, -">".length)
      .split(", ");
    const choices: string[] = [];
    let verdicts: readonly string[] = FIRM_VERDICTS;
    let refusal: string | undefined;
    let held: string | undefined;
    const shown: Planned[] = [];
    for (const choice of listed) {
      const review = { ...entry, requirementId: choice };
      const taken = await takenVerdicts(review, FIRM_VERDICTS, probe);
      // A review of this code the call already holds answers for it.
      const beside = taken.verdicts.filter((each) => {
        const why = firm
          .flatMap((other) =>
            other.verdicts.map((taken) =>
              clash(review, each, other.review, taken, workspaceRoot),
            ),
          )
          .find((found) => found !== undefined);
        held ??= why;
        return why === undefined;
      });
      refusal ??= taken.refusal;
      // The call holds this requirement's review of the code: choose another.
      if (beside.length === 0 && taken.verdicts.length > 0) continue;
      choices.push(choice);
      const { attests } = await versioned(review, beside, probe);
      if (attests !== undefined) shown.push(attests);
      // A verdict that holds for every requirement the caller may choose.
      verdicts = verdicts.filter((each) => beside.includes(each));
    }
    asked.push({
      at,
      choices,
      verdicts: choices.length === 0 ? [] : verdicts,
      // Said only where no verdict is left.
      refusal: refusal ?? held,
      shown,
    });
  }
  const accepted: AcceptedFix[] = refused.map(({ fix }) => ({ fix }));
  for (const [
    index,
    { at, choices, verdicts, refusal, shown },
  ] of asked.entries()) {
    const { entry, fix } = refused[at] as (typeof refused)[number];
    // The other fixes the caller may point at the same requirement.
    const beside = asked.filter(
      (other, place) =>
        place !== index &&
        other.choices.some((choice) => choices.includes(choice)),
    );
    const twice = beside.some((other) => {
      const first = (refused[other.at] as (typeof refused)[number]).entry;
      return (
        other.at < at &&
        first.symbol === entry.symbol &&
        first.sourceFile === entry.sourceFile
      );
    });
    const left = beside.some((other) => other.verdicts.includes("keeps"))
      ? verdicts.filter((each) => each !== "contradicted")
      : verdicts;
    if (twice || left.length === 0) {
      const reason = twice
        ? "Another review of this call is asked for the same symbol."
        : refusal;
      accepted[at] = {
        fix: {
          ...fix,
          verdict: NO_VERDICT_PLACEHOLDER,
        } as unknown as SiblingFix,
        why: `${reason} ${NO_VERDICT_NOW}`,
      };
      continue;
    }
    const attesting = left.some(
      (each) => each === "keeps" || each === "contradicted",
    );
    accepted[at] = {
      fix: {
        ...fix,
        requirementId: `<one of ${choices.join(", ")}>`,
        verdict: placeholder(ordered(left).join(" | ")),
        // Kibi's where one requirement can be meant; else the caller's pick.
        ...(attesting && shown.length > 0
          ? {
              statementVersion:
                choices.length === 1
                  ? shown[0]?.unattested?.version
                  : CHOSEN_VERSION_PLACEHOLDER,
            }
          : {}),
      } as unknown as SiblingFix,
      ...(attesting ? { shown } : {}),
    };
  }
  return accepted;
}

/**
 * The sibling-rule verdicts of a call that their own check would refuse, each
 * with the fix a sibling refusal would offer.
 */
async function refusedSiblings(
  reviews: readonly SentReview[],
  beside: readonly Pick<Candidate, "review" | "verdicts">[],
  probe: Probe,
): Promise<Map<number, AcceptedFix>> {
  const { workspaceRoot, deps, staged } = probe;
  const refused: {
    index: number;
    entry: SiblingReviewEntry;
    rejection: SiblingRefusal;
  }[] = [];
  for (const [index, review] of reviews.entries()) {
    if (!isSiblingVerdict(review.verdict as string) || !identified(review))
      continue;
    const entry = review as unknown as SiblingReviewEntry;
    try {
      await planSiblingReview(
        entry,
        workspaceRoot,
        siblingDeps(deps),
        deps.now().toISOString(),
        staged,
      );
    } catch (error) {
      // Where the sibling rules cannot be read, the review stands as sent.
      if (error instanceof SiblingRefusal)
        refused.push({ index, entry, rejection: error });
    }
  }
  const fixed = await acceptedSiblingFixes(
    refused.map(({ entry, rejection }) => ({ entry, fix: rejection.fix })),
    beside.filter(({ review }) => !isSiblingVerdict(review.verdict as string)),
    probe,
  );
  return new Map(
    refused.map(({ index, rejection }, at) => {
      const { why, ...rest } = fixed[at] as AcceptedFix;
      return [
        index,
        {
          ...rest,
          why: [rejection.message, why].filter(Boolean).join(" "),
        },
      ];
    }),
  );
}

/** What the schema refusal of a call says of one of its reviews. */
type AcceptedReview = Readonly<{
  /** Whether the review named no verdict Kibi knows. */
  asked: boolean;
  /** A sibling-rule verdict, which stays in the retry whatever is wrong. */
  sibling?: boolean;
  /** The review as it is to be sent, where that is not as it was sent. */
  review?: SentReview | undefined;
  verdicts: readonly string[];
  refusal?: string | undefined;
}>;

/**
 * The reviews of a call the schema refused, each judged as a sent one is and
 * beside the others: the verdicts taken for a review that names none Kibi
 * knows, and any other review the retry cannot carry as it was. `shown` holds
 * the statements whose version the retry supplies.
 */
export async function acceptedReviews(
  workspaceRoot: string,
  reviews: readonly SentReview[],
  staged: boolean,
  deps: ReviewFirmEditDeps = REVIEW_FIRM_EDIT_DEPS,
): Promise<{
  reviews: ReadonlyMap<number, AcceptedReview>;
  shown: string | undefined;
}> {
  const probe = { workspaceRoot, deps: callDeps(deps), staged };
  const batch: (Candidate & { asked: boolean })[] = [];
  for (const review of reviews) {
    const verdict = review.verdict as string;
    const known = VERDICTS.includes(verdict);
    if (!identified(review)) {
      batch.push({ review, asked: false, verdicts: [] });
      continue;
    }
    if (!known) {
      const { verdicts, refusal } = await takenVerdicts(
        review,
        VERDICTS,
        probe,
      );
      batch.push({
        ...(await versioned(review, verdicts, probe)),
        asked: true,
        verdicts,
        why: refusal,
      });
    } else if (isSiblingVerdict(verdict))
      // Checked once the firm-edit reviews beside it are settled.
      batch.push({ review, asked: false, verdicts: [verdict] });
    else batch.push({ ...(await carried(review, probe)), asked: false });
  }
  const settled = settle(batch, workspaceRoot);
  const accepted = new Map<number, AcceptedReview>();
  const shown: Planned[] = [];
  const siblings = await refusedSiblings(
    reviews,
    batch.map(({ review }, index) => ({
      review,
      verdicts: (settled[index] as Settled).verdicts,
    })),
    probe,
  );
  for (const [index, { fix, why, ...read }] of siblings) {
    const review = { ...(reviews[index] as SentReview), ...fix };
    shown.push(...(read.shown ?? []));
    accepted.set(index, {
      asked: false,
      sibling: true,
      review,
      verdicts: [(review as SentReview).verdict as string],
      refusal: why,
    });
  }
  for (const [index, candidate] of batch.entries()) {
    const sent = reviews[index] as SentReview;
    const { verdicts, why } = settled[index] as Settled;
    const { asked, review, attests } = candidate;
    if (!identified(sent) || isSiblingVerdict(sent.verdict as string)) continue;
    const kept = review === sent && verdicts[0] === sent.verdict;
    if (!asked && kept) continue;
    if (verdicts.length > 0 && attests !== undefined) shown.push(attests);
    accepted.set(index, {
      asked,
      review,
      verdicts: ordered(verdicts),
      refusal: why ?? candidate.why,
    });
  }
  return {
    reviews: accepted,
    shown: shown.length > 0 ? unattestedKeepsMessage(shown) : undefined,
  };
}

/** The verdicts Kibi accepts now for one firm symbol, and why. */
export type FirmVerdictGuidance = Readonly<{
  requirementId: string;
  sourceFile: string;
  symbol: string;
  allowedVerdicts: readonly FirmEditReviewVerdict[];
  why: string;
}>;

/**
 * The code-history check a review makes, made before the review: which
 * verdicts kb_review_firm_edit accepts now for this symbol, so the request
 * for a receipt can name them. Undefined when the code cannot be judged.
 */
export async function firmVerdictGuidance(
  workspaceRoot: string,
  review: Readonly<{
    requirementId: string;
    sourceFile: string;
    symbol: string;
  }>,
  staged: boolean,
  deps: ReviewFirmEditDeps = REVIEW_FIRM_EDIT_DEPS,
): Promise<FirmVerdictGuidance | undefined> {
  const { requirementId, sourceFile, symbol: name } = review;
  const requirement = readWorkspaceRequirement(workspaceRoot, requirementId);
  if (requirement === undefined) return undefined;
  const requirementPath = requirementDocumentPath(
    workspaceRoot,
    requirementId,
  ) as string;
  const read = (file: string) =>
    staged
      ? deps.readStaged(workspaceRoot, file)
      : readWorkspaceText(path.join(workspaceRoot, file));
  const content = read(sourceFile);
  if (unreadableText(content))
    return {
      requirementId,
      sourceFile,
      symbol: name,
      allowedVerdicts: [],
      why: unreadableSource(sourceFile),
    };
  const statement = requirementStatement(requirement, read(requirementPath));
  const code = await reviewedCode({
    workspaceRoot,
    requirementId,
    sourceFile,
    name,
    content,
    deps,
  });
  // The probes ask for the same code and records, each read once.
  const shared = callDeps(deps);
  const conflict: Conflict = {
    workspaceRoot,
    requirementId,
    sourceFile,
    name,
    content,
    statement,
    code,
    deps: shared,
    linesAtHead: () =>
      headLines({
        requirementId,
        sourceFile,
        name,
        content,
        code,
        deps: shared,
        workspaceRoot,
      }),
    reads: shared.remember,
  };
  const barrier = await keepsBarrier(conflict);
  const origin = await assumptionOrigin(conflict);
  const offer = await takenVerdicts(review, FIRM_VERDICTS, {
    workspaceRoot,
    deps: shared,
    staged,
  });
  const allowedVerdicts = offer.verdicts as FirmEditReviewVerdict[];
  const confirmable = allowedVerdicts.includes("holds");
  const why =
    offer.refusal ??
    (barrier?.history !== undefined
      ? `keeps is refused: the code got its behaviour in ${barrier.history.commit} "${barrier.history.subject}", before ${requirementId} was recorded, and this edit changes lines the statement speaks about, so only the person can say which holds.`
      : barrier !== undefined
        ? `keeps is refused: the code is recorded as contradicting ${requirementId}, so only the person can say which holds.${origin === undefined && symbolContradicted(conflict) ? " assumption is refused until the contradicted code is committed." : ""}`
        : origin === undefined
          ? `assumption is refused: nothing sets ${requirementId} against this code (it did not get its behaviour before the requirement was recorded and no contradiction is recorded for it).`
          : `The code's behaviour is from ${origin.commit}, which an assumption would name; keeps is accepted because this edit changes no line that raises the question, or the person has answered it.`);
  // Asked for only where holds is offered.
  const question = async () => {
    const histories = conflictHistories(
      workspaceRoot,
      requirementId,
      sourceFile,
      await conflict.linesAtHead(),
    );
    return histories.length > 0
      ? ` and, in conflictQuestion, the question you asked them, naming ${conflictCommits(histories).join(" or ")}`
      : "";
  };
  return {
    requirementId,
    sourceFile,
    symbol: name,
    allowedVerdicts,
    why: confirmable
      ? `${why} holds needs the person's words in requestQuote${await question()}.`
      : why,
  };
}
