import {
  ASSUMPTIONS_DIR,
  ASSUMPTION_ANSWER_STEPS,
  type Assumption,
  CODE_CONTRADICTION_KIND,
  assumptionUnanswered,
  describeAssumption,
  parseAssumption,
} from "@getkibi/agent-core/assumptions";
import {
  CODE_CONTRADICTIONS_DIR,
  type CodeContradiction,
  contradictionQuestionText,
  openCodeContradictions,
  parseCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import {
  FIRM_EDIT_REMOVED_CODE_HASH,
  type FirmEditReceipt,
  firmEditReceiptMismatch,
  firmEditStatementVersion,
  readFirmEditReceipt,
  requirementStatementFromDocument,
} from "@getkibi/agent-core/firm-edit-review";
import { requirementReasonState } from "@getkibi/agent-core/knowledge-index";
import {
  RECORD_REASON_PLACEHOLDER,
  RECORD_REASON_QUOTE_PLACEHOLDER,
  recordReasonStep,
} from "@getkibi/agent-core/reason-text";
import { isRetiredStatus } from "@getkibi/agent-core/snippets";
import { effectiveFirmness } from "../../decision-firmness.js";
import type {
  ExtractedEntity,
  ExtractionResult,
} from "../../extractors/markdown.js";
import {
  type LineOwnership,
  lineOwnership,
} from "../../traceability/line-ownership.js";
import type { KibiImpactDiagnostic } from "../../traceability/staged-diagnostics.js";
import type { ExtractedSymbol } from "../../traceability/symbol-extract.js";
import {
  type PairedSymbol,
  pairedLines,
  symbolCode,
  symbolSpans,
} from "./firm-edit-code.js";
import { symbolImportsHash } from "./import-bindings.js";

/**
 * A change to code that implements a firm requirement, a rule the person
 * set, is blocked until the agent records its verdict on that code with
 * `kibi review-firm-edit`: a `keeps` receipt bound to the requirement's
 * current statement and the symbol's current code clears it, a `changes`
 * receipt keeps it blocked until the requirement is superseded. This runs in
 * `kibi check --staged`, so it holds on every host and without one.
 */

/** The requirement ids a symbol carries an `implements` link to. */
export function implementedRequirementIds(symbol: ExtractedSymbol): string[] {
  const ids = [...symbol.reqLinks];
  // biome-ignore lint/complexity/noForEach: optional chaining needs no fallback list
  symbol.relationships?.forEach((relationship) => {
    if (relationship.type === "implements") ids.push(relationship.to);
  });
  return [...new Set(ids.filter((id) => id.startsWith("REQ-")))];
}

/**
 * The prose a receipt is bound to. From the requirement document's text it is
 * what the hosts' hooks read too (`requirementStatementFromDocument`), so a
 * receipt matches on both sides; without the text, `semantic_text`, else the
 * title.
 */
export function requirementStatement(
  requirement: ExtractedEntity,
  documentText?: string,
): string {
  return (
    (documentText === undefined
      ? undefined
      : requirementStatementFromDocument(documentText)) ??
    requirement.semantic_text ??
    requirement.title
  );
}

/**
 * Whether a change restates a requirement, so the firmness and supersede
 * checks judge it instead of the firm-edit gate: the requirement is new, its
 * statement changed, or a requirement the change adds or edits supersedes
 * it. Any other edit of its document (a note, a tag, a link, its status)
 * does not: a status that keeps it current leaves it guarding its code.
 */
export function firmRequirementRestated(input: {
  requirement: ExtractedEntity;
  /** The requirement document's text in the change. */
  documentText: string | undefined;
  /** The document's text before the change; undefined when it is new. */
  baseText: string | undefined;
  /** The requirements the change adds or edits that supersede this one. */
  supersededInChange: boolean;
}): boolean {
  if (input.supersededInChange || input.baseText === undefined) return true;
  return (
    requirementStatement(input.requirement, input.documentText) !==
    requirementStatementFromDocument(input.baseText)
  );
}

/**
 * Whether a requirement is current and firm, so edits of its code are gated.
 * `supersededBy` names the current requirement that replaces it, if any.
 */
export function isCurrentFirmRequirement(
  requirement: ExtractedEntity,
  supersededBy?: (id: string) => string | undefined,
): boolean {
  if (requirement.type !== "req") return false;
  // A missing status reads as "undefined", which no retired word matches; a
  // closed requirement is done and still governs, as in the hooks, unless a
  // current requirement supersedes it.
  if (isRetiredStatus(requirement.status as string | undefined)) return false;
  if (supersededBy?.(requirement.id) !== undefined) return false;
  return (
    effectiveFirmness("req", requirement.firmness, requirement.origin) ===
    "firm"
  );
}

export type FirmEditReview =
  | { state: "kept"; receipt: FirmEditReceipt }
  | { state: "changes"; receipt: FirmEditReceipt }
  | { state: "missing" }
  | {
      state: "statement-changed" | "code-changed";
      receipt: FirmEditReceipt;
      /** The code is as reviewed; an import it uses is not. */
      imports?: true;
    };

/** The review states that let a staged change of firm code through. */
export const STAGED_PASSING_REVIEW_STATES: readonly FirmEditReview["state"][] =
  ["kept"];

/** How the stored receipt for one requirement and symbol stands now. */
export function reviewState(input: {
  requirementId: string;
  statement: string;
  sourceFile: string;
  symbol: string;
  /** The symbol's code hash now; undefined when it cannot be read. */
  codeHash: string | undefined;
  /**
   * The symbol's imports hash now, where the change swaps an import it uses:
   * a receipt that does not carry it is stale.
   */
  importsHash?: string | undefined;
  readReceipt: (relativePath: string) => string | undefined;
}): FirmEditReview {
  const receipt = readFirmEditReceipt(
    input.requirementId,
    input.sourceFile,
    input.symbol,
    input.readReceipt,
  );
  if (receipt === undefined) return { state: "missing" };
  const mismatch = firmEditReceiptMismatch(receipt, {
    statement: input.statement,
    // A code hash that cannot be read matches no receipt.
    codeHash: input.codeHash,
  });
  if (mismatch !== undefined) return { state: mismatch, receipt };
  if (
    input.importsHash !== undefined &&
    receipt.importsHash !== input.importsHash
  )
    return { state: "code-changed", receipt, imports: true };
  return receipt.verdict === "keeps"
    ? { state: "kept", receipt }
    : { state: "changes", receipt };
}

/** The current code hash of an extracted symbol in `content`. */
function symbolCodeHash(
  symbol: ExtractedSymbol,
  content: string | undefined,
): string | undefined {
  return content === undefined ? undefined : symbolCode(content, symbol)?.hash;
}

/**
 * Whether a change edits a symbol: a changed line it owns, or lines removed
 * between two of its own lines or inside a linked or unexported declaration
 * nested in it (see `ExtractedSymbol.partOfEnclosing`).
 * `deletedAfter` lists the new-file lines after which lines were removed. For
 * a symbol made of clauses those are not asked: the lines it owned before the
 * change decide (`deletionsFromBase`).
 *
 * Built for the symbols of one file, so that who owns its lines is worked out
 * at most once; ask it only about members of `fileSymbols`.
 */
export function firmSymbolEdited(
  fileSymbols: readonly PairedSymbol[],
  deletedAfter: readonly number[] | undefined,
): (symbol: PairedSymbol) => boolean {
  let ownership: LineOwnership | undefined;
  return (symbol) => {
    if (symbol.hunkRanges.length > 0) return true;
    if (symbol.deletionsFromBase || !deletedAfter?.length) return false;
    ownership ??= lineOwnership(fileSymbols.map(pairedLines));
    const index = fileSymbols.indexOf(symbol);
    const holder = pairedLines(symbol);
    const { startLine, endLine } = symbol.location;
    // A declaration on the same lines is not nested in it.
    const nested = fileSymbols.filter(
      ({ partOfEnclosing, location }) =>
        partOfEnclosing &&
        (location.startLine !== startLine || location.endLine !== endLine) &&
        (holder.clauses ?? holder.spans).some(
          (held) =>
            held.startLine <= location.startLine &&
            location.endLine <= held.endLine,
        ),
    );
    return deletedAfter.some(
      (line) =>
        (ownership as LineOwnership).ownsGapAfter(index, line) ||
        nested.some((other) =>
          symbolSpans(other).some(
            (span) => span.startLine <= line && line < span.endLine,
          ),
        ),
    );
  };
}

/** A symbol record the change removes, with what it implemented before. */
export type RemovedFirmSymbol = {
  readonly sourceFile: string;
  readonly symbol: string;
  readonly requirementIds: readonly string[];
  /**
   * The whole file's code hash when the change edits the file of a
   * file-level record rather than removing it; absent for a removal.
   */
  readonly codeHash?: string;
};

/**
 * The symbol records of `base` that `current` no longer has (by id), or
 * has pointed at another symbol, with the requirements each
 * implemented in `base`; for a record that stays, the requirements it no
 * longer implements. Records that implemented nothing are left out.
 */
export function removedSymbolRecords(
  base: readonly ExtractionResult[],
  current: readonly ExtractionResult[],
): RemovedFirmSymbol[] {
  const kept = new Map(
    current
      .filter((result) => result.entity.type === "symbol")
      .map((result) => [result.entity.id, result]),
  );
  const implemented = (result: ExtractionResult) => [
    ...new Set(
      result.relationships
        .filter(
          (relationship) =>
            relationship.type === "implements" &&
            relationship.to.startsWith("REQ-"),
        )
        .map((relationship) => relationship.to),
    ),
  ];
  const fileOf = (result: ExtractionResult) =>
    result.sourceFile ?? result.entity.source;
  return base.flatMap((result) => {
    if (result.entity.type !== "symbol") return [];
    const before = implemented(result);
    const after = kept.get(result.entity.id);
    // A record that stays but names another symbol, or drops a requirement,
    // releases that code from the rule as surely as removing it. A record
    // moved with its file is left to the vanished-declaration check.
    const requirementIds =
      after === undefined || after.entity.title !== result.entity.title
        ? before
        : before.filter((id) => !implemented(after).includes(id));
    return requirementIds.length === 0
      ? []
      : [
          {
            sourceFile: fileOf(result),
            symbol: result.entity.title,
            requirementIds,
          },
        ];
  });
}

export type FirmEditGateOptions = {
  /**
   * Symbols per changed file, with the hunks each owns. Only edited symbols
   * are judged (see `firmSymbolEdited`); passing every symbol of a file lets
   * removed lines count too.
   */
  readonly symbolsByFile: ReadonlyMap<string, readonly ExtractedSymbol[]>;
  /** Per file, the new-file lines after which the change removed lines. */
  readonly deletedAfterByFile?: ReadonlyMap<string, readonly number[]>;
  /** Symbol records the change removes. */
  readonly removedSymbols?: readonly RemovedFirmSymbol[];
  /**
   * Symbols of `symbolsByFile` whose edit only adds, removes or rewords
   * plain prose comments (see `plainCommentOnlyChange`): not an edit
   * of the code, so no review is asked for, and the check notes each.
   */
  readonly plainCommentOnly?: ReadonlySet<ExtractedSymbol>;
  /**
   * File-level records whose edit only touches plain comments (see
   * `plainCommentOnlyFileChange`), with what they implemented.
   */
  readonly plainCommentOnlyRecords?: readonly RemovedFirmSymbol[];
  /**
   * Symbols of `symbolsByFile` that use a name the change imports from
   * somewhere else, with those names (see `changedImportUses`): each is judged
   * even where no hunk is its own.
   */
  readonly importChanged?: ReadonlyMap<ExtractedSymbol, readonly string[]>;
  /**
   * File-level records whose file changed only in imports nothing uses (see
   * `unusedImportOnlyChange`), with what they implemented.
   */
  readonly importOnlyRecords?: readonly RemovedFirmSymbol[];
  /** The changed text of a source file. */
  readonly readContent: (file: string) => string | undefined;
  /** The requirement entity for an id, or undefined when it is unknown. */
  readonly readRequirement: (id: string) => ExtractedEntity | undefined;
  /** The requirement's document text in the change, when it can be read. */
  readonly readRequirementText?: (
    requirement: ExtractedEntity,
  ) => string | undefined;
  /**
   * The requirement's document text for the missing-reason warning when
   * `readRequirementText` is not given (the statement is read from
   * `semantic_text` then).
   */
  readonly readReasonDocument?: (
    requirement: ExtractedEntity,
  ) => string | undefined;
  /**
   * Whether the change restates the requirement (see
   * `firmRequirementRestated`), which leaves it to the firmness and
   * supersede checks.
   */
  readonly requirementChanged: (requirement: ExtractedEntity) => boolean;
  /**
   * The current requirement that supersedes a requirement, if any: a
   * replaced requirement no longer guards its code.
   */
  readonly supersededBy?: (id: string) => string | undefined;
  /** A receipt file's text, by workspace-relative path; undefined when absent. */
  readonly readReceipt: (relativePath: string) => string | undefined;
  /**
   * Whether the working tree holds edits of the file that the change does
   * not include, so a receipt must be recorded from the staged code.
   */
  readonly hasUnstagedChanges?: (file: string) => boolean;
  /**
   * Every code contradiction the change holds (see `CodeContradiction`),
   * whatever code it edits: an open one blocks the commit.
   */
  readonly readContradictions?: () => readonly CodeContradiction[];
  /** The commit behind a contradicted record's code, as words to add after naming it. */
  readonly contradictedCodeNote?: (record: CodeContradiction) => string;
  /**
   * The assumptions the change carries. An open one turns the finding about
   * its requirement and symbol into a warning: the person decides before the
   * pull request.
   */
  readonly readAssumptions?: () => readonly Assumption[];
  /**
   * The verdicts kb_review_firm_edit accepts now for a symbol (see
   * `firmVerdictGuidance`), which a finding names; undefined when unknown.
   */
  readonly verdictFor?: (
    requirementId: string,
    sourceFile: string,
    symbol: string,
  ) => FirmEditVerdictAdvice | undefined;
};

/** Which verdicts the review takes now for a symbol, and why. */
export type FirmEditVerdictAdvice = Readonly<{
  allowedVerdicts: readonly string[];
  why: string;
}>;

/**
 * The records under a directory of a Git tree, parsed. A tree without the
 * directory, or a file that is not a record, holds none.
 */
function treeRecords<Parsed>(
  readGit: (args: readonly string[]) => Buffer,
  tree: string,
  dir: string,
  parse: (text: string | undefined) => Parsed | undefined,
): Parsed[] {
  let listing: string;
  try {
    listing = readGit([
      "ls-tree",
      "-r",
      "--name-only",
      tree,
      "--",
      dir,
    ]).toString("utf8");
  } catch {
    // A tree Git cannot list holds nothing Kibi can read.
    return [];
  }
  return listing
    .split("\n")
    .filter((file) => file.endsWith(".json"))
    .sort()
    .flatMap((file) => {
      let text: string | undefined;
      try {
        text = readGit(["show", `${tree}:${file}`]).toString("utf8");
      } catch {
        // An unreadable entry holds no record.
      }
      const record = parse(text);
      return record === undefined ? [] : [record];
    });
}

/** The assumption records a Git tree holds under `.kb/assumptions/`. */
export function treeAssumptions(
  readGit: (args: readonly string[]) => Buffer,
  tree: string,
): Assumption[] {
  return treeRecords(readGit, tree, ASSUMPTIONS_DIR, parseAssumption);
}

/**
 * The code contradictions a Git tree holds under `.kb/code-contradictions/`.
 * A tree without that directory, or a file that is not one, holds none.
 */
export function treeCodeContradictions(
  readGit: (args: readonly string[]) => Buffer,
  tree: string,
): CodeContradiction[] {
  return treeRecords(
    readGit,
    tree,
    CODE_CONTRADICTIONS_DIR,
    parseCodeContradiction,
  );
}

/**
 * One blocking diagnostic per current firm requirement with an open code
 * contradiction: the agent recorded that the code already says otherwise,
 * so the requirement is in doubt until the person says which holds. No
 * receipt or pair review clears it; superseding or restating the
 * requirement with the person's words, or their words that it holds, does.
 */
export function createCodeContradictionDiagnostics(
  options: Pick<
    FirmEditGateOptions,
    | "readContradictions"
    | "contradictedCodeNote"
    | "readAssumptions"
    | "readRequirement"
    | "readRequirementText"
    | "supersededBy"
  >,
): KibiImpactDiagnostic[] {
  const records = options.readContradictions?.() ?? [];
  const ids = [
    ...new Set(records.map((record) => record.requirementId)),
  ].sort();
  return ids.flatMap((id) => {
    const requirement = options.readRequirement(id);
    if (
      requirement === undefined ||
      !isCurrentFirmRequirement(requirement, options.supersededBy)
    )
      return [];
    const statement = requirementStatement(
      requirement,
      options.readRequirementText?.(requirement),
    );
    const open = openCodeContradictions(records, id, statement);
    if (open.length === 0) return [];
    const assumed = unansweredAssumptions(options, id, statement).filter(
      (record) => record.kind === CODE_CONTRADICTION_KIND,
    );
    const covered = open.every((record) =>
      assumed.some((each) => sameCode(each, record.sourceFile, record.symbol)),
    );
    const listed = open
      .map(
        (record) =>
          `${record.symbol} in ${record.sourceFile} (${record.recordedAt.slice(0, 10)})${options.contradictedCodeNote?.(record) ?? ""}: ${record.note
            .replace(/\s+/g, " ")
            .trim()
            .replace(/[.!?]+$/, "")}${contradictionQuestionText(record)}`,
      )
      .join("; ");
    return [
      {
        id: "firm_requirement_contradicted",
        severity: covered ? "warning" : "error",
        blocking: !covered,
        category: "requirement",
        entityId: id,
        files: [...new Set(open.map((record) => record.sourceFile))].sort(),
        docs: ["docs/entity-schema.md"],
        message: `${id} is a firm requirement the code was recorded as contradicting, so it is in doubt until the person says which holds: ${listed}. ${firmEditStatementLabel(statement)}${assumed.map((each) => ` Assumed until they answer: ${describeAssumption(each)}`).join("")}`,
        suggestion: `Tell the person which part of ${id} the code contradicts and what says otherwise (a changeset, changelog entry, test or commit), and ask which holds. Do not change the code to match the record or cite it as support meanwhile; no keeps receipt or pair review settles it. If the code holds, supersede ${id} with kb_upsert citing their words; if the requirement holds, record verdict "holds" with kb_review_firm_edit and their words in requestQuote, then make the code do what it says. To go on before they answer, record the side you recommend with verdict "assumption": the commit goes through and the merge waits for them.`,
        evidence: {
          requirement: id,
          statement: statement.replace(/\s+/g, " ").trim(),
          statementVersion: firmEditStatementVersion(statement),
          contradictions: open.map((record) => ({
            sourceFile: record.sourceFile,
            symbol: record.symbol,
            note: record.note,
            ...(record.conflictQuestion
              ? { conflictQuestion: record.conflictQuestion }
              : {}),
            recordedAt: record.recordedAt,
          })),
        },
      },
    ];
  });
}

type GatedSymbol = {
  sourceFile: string;
  name: string;
  /** The symbol's code hash in the change; the removed hash when it is gone. */
  codeHash: () => string | undefined;
  /** Set for a symbol that uses an import the change swaps. */
  imports?: {
    readonly hash: () => string | undefined;
    readonly names: readonly string[];
    /** No line of the symbol's own code is edited. */
    readonly only: boolean;
  };
};

/** A symbol whose edit touches only plain comments: named, never reviewed. */
type SkippedSymbol = Pick<GatedSymbol, "sourceFile" | "name">;

const REASON: Record<Exclude<FirmEditReview["state"], "kept">, string> = {
  missing: "no review recorded",
  "statement-changed": "the requirement changed after the review",
  "code-changed": "the code changed after the review",
  changes: "reviewed as changing the rule",
};

/** Why a listed symbol still needs a review, naming the imports it is for. */
function importsReason(symbol: GatedSymbol, review: FirmEditReview): string {
  const reason = (review as { imports?: true }).imports
    ? "an import it uses changed after the review"
    : REASON[review.state as Exclude<FirmEditReview["state"], "kept">];
  return symbol.imports?.only
    ? `uses an import the change swapped: ${symbol.imports.names.join(", ")}; ${reason}`
    : reason;
}

/**
 * How a firm-edit finding shows a requirement's statement: whole, with the
 * version a keeps review must carry (see `firmEditStatementVersion`).
 */
export function firmEditStatementLabel(statement: string): string {
  return `Statement [version ${firmEditStatementVersion(statement)}]: "${statement.replace(/\s+/g, " ").trim()}"`;
}

/** The assumptions about `id` that nothing has answered. */
function unansweredAssumptions(
  options: Pick<FirmEditGateOptions, "readAssumptions" | "supersededBy">,
  id: string,
  statement: string,
): Assumption[] {
  // rationale: any stand-in entry has no requirement id, so the filter drops it
  // as it does an empty list.
  // Stryker disable next-line ArrayDeclaration
  return (options.readAssumptions?.() ?? []).filter(
    (record) =>
      record.requirementId === id &&
      assumptionUnanswered(record, statement, options.supersededBy?.(id)),
  );
}

function sameCode(
  assumption: Assumption,
  sourceFile: string,
  symbol: string,
): boolean {
  return assumption.sourceFile === sourceFile && assumption.symbol === symbol;
}

/**
 * One blocking diagnostic per current firm requirement whose implementing
 * code this change edits or removes without a matching `keeps` receipt for
 * every such symbol, whatever kind of declaration the symbol is. A
 * requirement the same change restates is left to the firmness and supersede
 * checks.
 */
export function createFirmEditGateDiagnostics(
  options: FirmEditGateOptions,
): KibiImpactDiagnostic[] {
  const symbolsByRequirement = new Map<string, GatedSymbol[]>();
  const gate = (id: string, symbol: GatedSymbol) => {
    const list = symbolsByRequirement.get(id) ?? [];
    list.push(symbol);
    symbolsByRequirement.set(id, list);
  };
  // Edits of firm code that only touch plain comments, which are noted, not
  // gated.
  const skippedByRequirement = new Map<string, SkippedSymbol[]>();
  const skip = (id: string, symbol: SkippedSymbol) => {
    const list = skippedByRequirement.get(id) ?? [];
    list.push(symbol);
    skippedByRequirement.set(id, list);
  };
  for (const [file, symbols] of options.symbolsByFile) {
    const deletedAfter = options.deletedAfterByFile?.get(file);
    const edited = firmSymbolEdited(symbols, deletedAfter);
    for (const symbol of symbols) {
      const names = options.importChanged?.get(symbol);
      const textEdited = edited(symbol);
      if (!textEdited && names === undefined) continue;
      const plain = options.plainCommentOnly?.has(symbol) === true;
      const commentOnly = names === undefined && plain;
      for (const id of implementedRequirementIds(symbol)) {
        const named = { sourceFile: symbol.location.file, name: symbol.name };
        if (commentOnly) skip(id, named);
        else
          gate(id, {
            ...named,
            codeHash: () =>
              symbolCodeHash(symbol, options.readContent(symbol.location.file)),
            ...(names === undefined
              ? {}
              : {
                  imports: {
                    names,
                    only: !textEdited || plain,
                    // The names come from reading this very text.
                    hash: () =>
                      symbolImportsHash(
                        options.readContent(symbol.location.file) as string,
                        symbol.location.file,
                        symbol,
                      ),
                  },
                }),
          });
      }
    }
  }
  for (const removed of options.removedSymbols ?? [])
    for (const id of removed.requirementIds)
      gate(id, {
        sourceFile: removed.sourceFile,
        name: removed.symbol,
        codeHash: () => removed.codeHash ?? FIRM_EDIT_REMOVED_CODE_HASH,
      });
  for (const record of options.plainCommentOnlyRecords ?? [])
    for (const id of record.requirementIds)
      skip(id, { sourceFile: record.sourceFile, name: record.symbol });
  const diagnostics: KibiImpactDiagnostic[] = [];
  const withoutReason: { id: string; files: string[] }[] = [];
  const skippedFirm: { id: string; symbol: SkippedSymbol }[] = [];
  for (const [id, skipped] of skippedByRequirement) {
    const requirement = options.readRequirement(id);
    if (
      requirement !== undefined &&
      isCurrentFirmRequirement(requirement, options.supersededBy) &&
      !options.requirementChanged(requirement)
    )
      for (const symbol of skipped) skippedFirm.push({ id, symbol });
  }
  for (const id of [...symbolsByRequirement.keys()].sort()) {
    const requirement = options.readRequirement(id);
    if (
      requirement === undefined ||
      !isCurrentFirmRequirement(requirement, options.supersededBy)
    )
      continue;
    const document = (
      options.readReasonDocument ?? options.readRequirementText
    )?.(requirement);
    if (
      document !== undefined &&
      requirementReasonState(id, document) === "missing"
    )
      withoutReason.push({
        id,
        files: [
          ...new Set(
            (symbolsByRequirement.get(id) as GatedSymbol[]).map(
              (symbol) => symbol.sourceFile,
            ),
          ),
        ].sort(),
      });
    if (options.requirementChanged(requirement)) continue;
    const statement = requirementStatement(
      requirement,
      options.readRequirementText?.(requirement),
    );
    const open: { symbol: GatedSymbol; review: FirmEditReview }[] = [];
    const assumed = unansweredAssumptions(options, id, statement);
    const waiting = new Set<Assumption>();
    const seen = new Set<string>();
    // id is one of the map's own keys.
    for (const symbol of symbolsByRequirement.get(id) as GatedSymbol[]) {
      const key = `${symbol.sourceFile}\0${symbol.name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const review = reviewState({
        requirementId: id,
        statement,
        sourceFile: symbol.sourceFile,
        symbol: symbol.name,
        codeHash: symbol.codeHash(),
        importsHash: symbol.imports?.hash(),
        readReceipt: options.readReceipt,
      });
      if (STAGED_PASSING_REVIEW_STATES.includes(review.state)) continue;
      // An open assumption lets the symbol through, whatever its review
      // says: the person decides before the pull request.
      const assumption = assumed.find((each) =>
        sameCode(each, symbol.sourceFile, symbol.name),
      );
      if (assumption !== undefined) waiting.add(assumption);
      else open.push({ symbol, review });
    }
    if (waiting.size > 0)
      diagnostics.push({
        id: "firm_edit_assumed",
        severity: "warning",
        blocking: false,
        category: "requirement",
        entityId: id,
        files: [
          ...new Set([...waiting].map((each) => each.sourceFile as string)),
        ].sort(),
        docs: ["docs/entity-schema.md"],
        message: `The change edits code of ${id} on an assumption the person has not answered: ${[...waiting].map(describeAssumption).join(" ")}`,
        suggestion: `Commit goes through. End your final message with the question, the recommendation and how to roll it back; no pull request opens until the person answers. ${ASSUMPTION_ANSWER_STEPS}`,
      });
    if (open.length === 0) continue;
    open.sort((left, right) =>
      `${left.symbol.sourceFile}\0${left.symbol.name}`.localeCompare(
        `${right.symbol.sourceFile}\0${right.symbol.name}`,
      ),
    );
    const breaks = open.some(({ review }) => review.state === "changes");
    const unstaged = [
      ...new Set(
        open
          .map(({ symbol }) => symbol.sourceFile)
          .filter((file) => options.hasUnstagedChanges?.(file) === true),
      ),
    ];
    const listed = open
      .map(
        ({ symbol, review }) =>
          `${symbol.name} in ${symbol.sourceFile} (${symbol.codeHash() === FIRM_EDIT_REMOVED_CODE_HASH ? "removed, " : ""}${importsReason(symbol, review)})`,
      )
      .join("; ");
    const advised = open.map(({ symbol }) => ({
      symbol,
      advice: options.verdictFor?.(id, symbol.sourceFile, symbol.name),
    }));
    const reviews: Record<string, string>[] = advised.map(
      ({ symbol, advice }) => ({
        requirementId: id,
        sourceFile: symbol.sourceFile,
        symbol: symbol.name,
        ...blankReview(advice),
      }),
    );
    const keepsRefused = advised.filter(
      ({ advice }) => advice?.allowedVerdicts.includes("keeps") === false,
    );
    const accepted = advised
      .flatMap(({ symbol, advice }) =>
        advice === undefined
          ? []
          : [
              ` Verdicts Kibi accepts now for ${symbol.name} in ${symbol.sourceFile}: ${advice.allowedVerdicts.join(", ") || "none"}. ${advice.why}`,
            ],
      )
      .join("");
    // A blank verdict fails the input's schema, and with it the whole call.
    const sendable = reviews.filter((review) => review.verdict !== "");
    const leftOut = reviews
      .filter((review) => review.verdict === "")
      .map((review) => `${review.symbol} in ${review.sourceFile}`);
    const reviewInput =
      unstaged.length > 0
        ? { reviews: sendable, staged: true }
        : { reviews: sendable };
    const leftOutNote =
      leftOut.length === 0
        ? ""
        : ` The input leaves out ${leftOut.join(", ")}: the verdicts below offer neither keeps nor an assumption there, and say why.`;
    const unstagedNote =
      unstaged.length > 0
        ? ` ${unstaged.join(", ")} also ${unstaged.length === 1 ? "has" : "have"} unstaged edits, so the input records the staged code ("staged": true).`
        : "";
    const flat = statement.replace(/\s+/g, " ").trim();
    const version = firmEditStatementVersion(statement);
    const shown = firmEditStatementLabel(statement);
    diagnostics.push({
      id: breaks ? "firm_edit_breaks_rule" : "firm_edit_unreviewed",
      severity: "error",
      blocking: true,
      category: "requirement",
      entityId: id,
      // open is sorted by file, so the files come out sorted.
      files: [...new Set(open.map(({ symbol }) => symbol.sourceFile))],
      docs: ["docs/entity-schema.md"],
      message: breaks
        ? `The change edits code that implements ${id}, a firm rule the person set, and the recorded review says the change breaks it: ${listed}. ${shown}`
        : `The change edits code that implements ${id}, a firm rule the person set, without a current review of that code: ${listed}. ${shown}`,
      suggestion: `${
        !breaks && keepsRefused.length > 0
          ? sendable.length === 0
            ? `There is no input to send back: for ${leftOut.join(", ")} the verdicts below offer neither keeps nor an assumption, and say why.`
            : `Kibi will not take keeps for every one of these symbols, so do not send it where the verdicts below leave it out. Judge the code against the whole statement of ${id}, fill the blank fields of this input (a keeps review also needs the statement version ${version} and says the code does everything the statement says; an assumption needs side keep_code or make_change, conflictQuestion for the person and your recommendation as note; changes and contradicted need a note) and send it to kb_review_firm_edit (without MCP: pipe it to kibi review-firm-edit --input -), then stage what it writes: ${JSON.stringify(reviewInput)}.${unstagedNote}${leftOutNote}`
          : breaks
            ? `Do not stop to wait. If you recommend the change, record it as an assumption: send kb_review_firm_edit (without MCP: kibi review-firm-edit --input -) each review with verdict "changes", side "make_change", conflictQuestion (your question to the person) and your recommendation as note, then stage what it writes: the commit goes through and the person decides before the pull request. Otherwise undo the edit. With their words, supersede ${id} with kb_upsert (a new requirement with a supersedes link and their words in origin.ref) instead.`
            : `Read the changed code against the whole statement of ${id}. Only if it does everything the statement says, write a one-line note on why and the statement version ${version} into this input and send it to kb_review_firm_edit (without MCP: pipe it to kibi review-firm-edit --input -), then stage the receipt it writes: ${JSON.stringify(reviewInput)}.${unstagedNote} The receipt is your judgment, not the person's approval. If this change makes any part of it false, set verdict "changes"; if you recommend keeping the change, add side "make_change" and conflictQuestion naming that part, which records it as an assumption for the person to settle before the pull request. If the code before this change already said otherwise, the record may be stale: set verdict "contradicted" with the version and a note on what the code does, record the side you recommend with verdict "assumption", and put the question to the person at the end.`
      }${accepted}`,
      evidence: {
        requirement: id,
        statement: flat,
        statementVersion: version,
        reviews: open.map(({ symbol, review }) => ({
          sourceFile: symbol.sourceFile,
          symbol: symbol.name,
          state: review.state,
          ...options.verdictFor?.(id, symbol.sourceFile, symbol.name),
        })),
        ...(sendable.length === 0 ? {} : { reviewInput }),
      },
    });
  }
  return [
    ...diagnostics,
    ...commentOnlyNote(skippedFirm),
    ...importOnlyNote(options),
    ...createCodeContradictionDiagnostics(options),
    ...missingReasonDiagnostics(withoutReason),
  ];
}

/** Requirements the missing-reason warning lists; the rest are counted. */
const MAX_MISSING_REASON_WARNINGS = 5;

/**
 * The kb_upsert that records the reason of a firm requirement, with
 * placeholders for the person's words (a firm requirement's write cites
 * them as `approval_ref`).
 */
export function recordReasonInput(id: string): Record<string, unknown> {
  return {
    type: "req",
    id,
    properties: { approval_ref: RECORD_REASON_QUOTE_PLACEHOLDER },
    why: RECORD_REASON_PLACEHOLDER,
  };
}

/**
 * One non-blocking warning per current firm requirement, at most
 * {@link MAX_MISSING_REASON_WARNINGS}, whose code the change covers and that
 * records no reason, then one that counts the rest. The reason is lost when
 * the person gave it in the request and nobody records it; a requirement
 * that says "Reason not stated" has the person's answer on record and adds
 * no warning, unless an import wrote that placeholder without citing the
 * person's words (`approval_ref`): nobody was asked, so it warns. It never blocks the commit.
 */
export function missingReasonDiagnostics(
  rows: readonly { id: string; files: readonly string[] }[],
): KibiImpactDiagnostic[] {
  const listed = rows.slice(0, MAX_MISSING_REASON_WARNINGS);
  const diagnostics: KibiImpactDiagnostic[] = listed.map(({ id, files }) => {
    const input = recordReasonInput(id);
    return {
      id: "firm_reason_missing",
      severity: "warning",
      blocking: false,
      category: "requirement",
      entityId: id,
      files,
      docs: ["docs/entity-schema.md"],
      message: recordReasonStep([id]) as string,
      suggestion: `If the person has given the reason, call kb_upsert (without MCP: pipe the input to kibi upsert --input -) with ${JSON.stringify(input)}, replacing the placeholders with their words and the words that gave the reason. Otherwise do not stop to ask: list the question why among the questions at the end of your work. Only if they say they have none, send why "Reason not stated" with their words (that they gave none) as approval_ref instead; that is their answer on record, and this warning stops. Never write a reason of your own, and never send "Reason not stated" without asking: a write that cites no words of theirs is refused. This warning does not block the commit.`,
      evidence: { requirement: id, reasonInput: input },
    };
  });
  const more = rows.length - listed.length;
  if (more > 0)
    diagnostics.push({
      id: "firm_reason_missing",
      severity: "warning",
      blocking: false,
      category: "requirement",
      files: [
        ...new Set(rows.slice(listed.length).flatMap((row) => row.files)),
      ].sort(),
      docs: ["docs/entity-schema.md"],
      message: `${more} more ${more === 1 ? "firm requirement records" : "firm requirements record"} no reason.`,
      suggestion:
        "Record the reasons listed above, then run kb_check again to see the next ones. This warning does not block the commit.",
    });
  return diagnostics;
}

/**
 * The non-blocking note that names the edits of firm code the gate did not
 * ask a review for because they only touch plain comments, so nothing is
 * skipped silently.
 */
function commentOnlyNote(
  skipped: readonly { id: string; symbol: SkippedSymbol }[],
): KibiImpactDiagnostic[] {
  if (skipped.length === 0) return [];
  const sorted = [...skipped].sort((left, right) =>
    `${left.symbol.sourceFile}\0${left.symbol.name}\0${left.id}`.localeCompare(
      `${right.symbol.sourceFile}\0${right.symbol.name}\0${right.id}`,
    ),
  );
  const files = [...new Set(sorted.map(({ symbol }) => symbol.sourceFile))];
  return [
    {
      id: "firm_edit_comment_only_skipped",
      severity: "info",
      blocking: false,
      category: "requirement",
      files,
      docs: ["docs/entity-schema.md"],
      message: `The change edits only plain comments of code that implements a firm requirement, so no review was asked for: ${sorted
        .map(
          ({ id, symbol }) => `${symbol.name} in ${symbol.sourceFile} (${id})`,
        )
        .join("; ")}.`,
      suggestion:
        "Nothing to do if these really are prose comments: plain line comments and one-line block comments, in any language Kibi reads. A documentation or multi-line block comment, a decorator, a comment with a tool directive (`@`, `#`, `:`, eslint, ignore and the like) or a comment above the file's first declaration is code, and its edit still needs a review.",
      evidence: {
        skipped: sorted.map(({ id, symbol }) => ({
          requirement: id,
          sourceFile: symbol.sourceFile,
          symbol: symbol.name,
        })),
      },
    },
  ];
}

/** The blank fields of a review to fill, led by a verdict Kibi takes. */
function blankReview(
  advice: FirmEditVerdictAdvice | undefined,
): Record<string, string> {
  if (advice === undefined || advice.allowedVerdicts.includes("keeps"))
    return { verdict: "keeps", note: "", statementVersion: "" };
  if (advice.allowedVerdicts.includes("assumption"))
    return {
      verdict: "assumption",
      side: "",
      conflictQuestion: "",
      note: "",
    };
  // Left out of the input, so it has no other blank to fill.
  return { verdict: "" };
}

/**
 * The non-blocking note that names the file-level records the gate did not ask
 * a review for because their file changed only in imports nothing uses.
 */
function importOnlyNote(
  options: Pick<
    FirmEditGateOptions,
    | "importOnlyRecords"
    | "readRequirement"
    | "requirementChanged"
    | "supersededBy"
  >,
): KibiImpactDiagnostic[] {
  const skipped = (options.importOnlyRecords ?? [])
    .flatMap((record) =>
      record.requirementIds.map((requirement) => ({
        requirement,
        sourceFile: record.sourceFile,
        symbol: record.symbol,
      })),
    )
    .filter(({ requirement: id }) => {
      const requirement = options.readRequirement(id);
      return (
        requirement !== undefined &&
        isCurrentFirmRequirement(requirement, options.supersededBy) &&
        !options.requirementChanged(requirement)
      );
    })
    .sort((left, right) =>
      `${left.sourceFile}\0${left.symbol}\0${left.requirement}`.localeCompare(
        `${right.sourceFile}\0${right.symbol}\0${right.requirement}`,
      ),
    );
  if (skipped.length === 0) return [];
  return [
    {
      id: "firm_edit_import_only_skipped",
      severity: "info",
      blocking: false,
      category: "requirement",
      files: [...new Set(skipped.map((each) => each.sourceFile))],
      docs: ["docs/entity-schema.md"],
      message: `The change only reorders imports or adds or removes imports nothing uses in code that implements a firm requirement, so no review was asked for: ${skipped
        .map(
          (each) =>
            `${each.symbol} in ${each.sourceFile} (${each.requirement})`,
        )
        .join("; ")}.`,
      suggestion:
        "Nothing to do. An import that other code in the file uses, a side-effect import or any line outside the imports would still need a review.",
      evidence: { skipped },
    },
  ];
}

/** One review to record: the verdict, note and statement version are the agent's to fill. */
export type FirmEditReviewPlanEntry = Readonly<{
  requirementId: string;
  sourceFile: string;
  symbol: string;
  verdict: string;
  note: string;
  statementVersion?: string;
  side?: string;
  conflictQuestion?: string;
}>;

/** The kb_review_firm_edit input that settles every unreviewed firm edit at once. */
export type FirmEditReviewPlan = Readonly<{
  reviews: readonly FirmEditReviewPlanEntry[];
  staged?: true;
}>;

/**
 * One review-firm-edit input built from every `firm_edit_unreviewed`
 * finding, so an agent that edited code under several firm requirements
 * sends one call instead of one per requirement. A `firm_edit_breaks_rule`
 * finding (a review that recorded "changes") never contributes: sending
 * "keeps" for it would overwrite the recorded verdict, and the person has
 * to decide it. The note and the statement version stay blank: they are the
 * agent's judgment, not something Kibi can supply. Undefined when no finding
 * is unreviewed.
 */
export function firmEditReviewPlan(
  diagnostics: readonly object[],
): FirmEditReviewPlan | undefined {
  const reviews = new Map<string, FirmEditReviewPlanEntry>();
  let staged = false;
  for (const diagnostic of diagnostics) {
    const { id, evidence } = diagnostic as {
      id?: unknown;
      evidence?: { reviewInput?: { reviews?: unknown; staged?: unknown } };
    };
    if (id !== "firm_edit_unreviewed") continue;
    const input = evidence?.reviewInput;
    if (!Array.isArray(input?.reviews)) continue;
    if (input.staged === true) staged = true;
    for (const review of input.reviews as Record<string, unknown>[]) {
      if (
        typeof review.requirementId !== "string" ||
        typeof review.sourceFile !== "string" ||
        typeof review.symbol !== "string" ||
        review.verdict === ""
      )
        continue;
      reviews.set(
        `${review.requirementId}\0${review.sourceFile}\0${review.symbol}`,
        {
          requirementId: review.requirementId,
          sourceFile: review.sourceFile,
          symbol: review.symbol,
          ...(review.verdict === "assumption"
            ? {
                verdict: "assumption",
                side: "",
                conflictQuestion: "",
                note: "",
              }
            : {
                verdict: "keeps",
                note: "",
                statementVersion: "",
              }),
        },
      );
    }
  }
  if (reviews.size === 0) return undefined;
  const sorted = [...reviews.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, review]) => review);
  return staged ? { reviews: sorted, staged: true } : { reviews: sorted };
}

/** The verdicts the firm-edit findings name, one row for each symbol. */
export function firmEditReviewVerdicts(
  diagnostics: readonly object[],
): Record<string, unknown>[] | undefined {
  const rows = diagnostics.flatMap((diagnostic) => {
    const { id, evidence = {} } = diagnostic as {
      id?: unknown;
      evidence?: {
        requirement?: unknown;
        reviews?: readonly Record<string, unknown>[];
      };
    };
    if (id !== "firm_edit_unreviewed" && id !== "firm_edit_breaks_rule")
      return [];
    const { requirement, reviews } = evidence;
    if (reviews === undefined) return [];
    return reviews.flatMap(
      ({ state: _state, allowedVerdicts, why, sourceFile, symbol }) =>
        allowedVerdicts === undefined
          ? []
          : [
              {
                requirementId: requirement,
                sourceFile,
                symbol,
                allowedVerdicts,
                why,
              },
            ],
    );
  });
  return rows.length === 0 ? undefined : rows;
}
