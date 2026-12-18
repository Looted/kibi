import {
  FIRM_EDIT_REMOVED_CODE_HASH,
  FIRM_EDIT_REVIEWS_DIR,
  firmEditReceiptPath,
  firmEditStatementHash,
} from "@getkibi/agent-core/firm-edit-review";
import { isRetiredStatus } from "@getkibi/agent-core/snippets";
import type {
  ExtractedEntity,
  ExtractionResult,
} from "../../extractors/markdown.js";
import type { KibiImpactDiagnostic } from "../../traceability/staged-diagnostics.js";
import type { ExtractedSymbol } from "../../traceability/symbol-extract.js";
import { fileCode, symbolCode } from "./firm-edit-code.js";
import { requirementStatement } from "./firm-edit-gate.js";

/**
 * Sibling rules of new code. When a commit links code to a requirement it
 * did not implement before, the other current requirements on the same
 * subject are rules the new code may have to honour too (a new write route
 * that skips a check every other write route makes). The commit gate lists
 * them and refuses the commit until the agent has recorded, for each, that it
 * holds for the new code (with a test that covers the code) or does not apply
 * (with a reason). The verdict is one file under `.kb/sibling-reviews/`,
 * bound to the sibling's statement and the symbol's code, so it stops
 * matching when either changes. `kibi review-firm-edit` records it.
 */

/** Workspace-relative directory holding one verdict file per sibling and symbol. */
export const SIBLING_REVIEWS_DIR = ".kb/sibling-reviews";

export const SIBLING_REVIEW_VERSION = 1;

/** The verdicts a sibling review records. */
export type SiblingVerdict = "holds" | "not_applicable";

/**
 * The fewest words a `not_applicable` reason may have: a bare "n/a" or "not
 * relevant" says nothing a reviewer can check.
 */
export const SIBLING_REASON_MIN_WORDS = 6;

/**
 * A subject shared by this many current implemented requirements or fewer is
 * narrow: its rules govern every symbol that implements one of them. A
 * broader subject lists a sibling only when code that implements the sibling
 * sits in the new symbol's directory (see `siblingRulesOf`).
 */
export const SIBLING_NARROW_SUBJECT = 3;

export type SiblingReview = {
  version: typeof SIBLING_REVIEW_VERSION;
  /** The sibling requirement the verdict is about. */
  requirementId: string;
  sourceFile: string;
  symbol: string;
  verdict: SiblingVerdict;
  /** For `holds`: the test that covers the symbol. */
  testId?: string;
  /** Why the rule holds, or why it does not apply. */
  note: string;
  statementHash: string;
  codeHash: string;
  recordedAt: string;
};

const REQUIREMENT_ID = /^REQ-[A-Za-z0-9._-]+$/;

/** Where the verdict for one sibling requirement and symbol lives. */
export function siblingReviewPath(
  requirementId: string,
  sourceFile: string,
  symbol: string,
): string | undefined {
  // The same file name the firm-edit receipts use, under this directory.
  const receipt = firmEditReceiptPath(requirementId, sourceFile, symbol);
  return receipt === undefined
    ? undefined
    : `${SIBLING_REVIEWS_DIR}${receipt.slice(FIRM_EDIT_REVIEWS_DIR.length)}`;
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** A verdict read from its file's text; undefined when it is not one. */
export function parseSiblingReview(
  text: string | undefined,
): SiblingReview | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text as string);
  } catch {
    // No text, or not JSON: nothing to read.
  }
  const review = (value ?? {}) as Record<string, unknown>;
  if (
    review.version !== SIBLING_REVIEW_VERSION ||
    !isText(review.requirementId) ||
    !REQUIREMENT_ID.test(review.requirementId) ||
    !isText(review.sourceFile) ||
    !isText(review.symbol) ||
    (review.verdict !== "holds" && review.verdict !== "not_applicable") ||
    (review.testId !== undefined && !isText(review.testId)) ||
    !isText(review.note) ||
    !isText(review.statementHash) ||
    !isText(review.codeHash) ||
    typeof review.recordedAt !== "string"
  )
    return undefined;
  return review as SiblingReview;
}

/** The verdict as written to its file: stable key order and a final newline. */
export function serializeSiblingReview(review: SiblingReview): string {
  const ordered: SiblingReview = {
    version: review.version,
    requirementId: review.requirementId,
    sourceFile: review.sourceFile,
    symbol: review.symbol,
    verdict: review.verdict,
    // JSON.stringify leaves out a test that is undefined.
    testId: review.testId as string,
    note: review.note,
    statementHash: review.statementHash,
    codeHash: review.codeHash,
    recordedAt: review.recordedAt,
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

/**
 * The code hash a sibling verdict binds to: the declaration `title` names in
 * `content`, else, for a record no declaration matches (a private helper, a
 * config artifact), the whole file. A file that is not there hashes as
 * removed. The gate and the review route both call it, so a verdict the
 * route writes is one the gate matches.
 */
export function siblingCodeHash(
  content: string | undefined,
  sourceFile: string,
  title: string,
  declared: readonly ExtractedSymbol[],
): string {
  if (content === undefined) return FIRM_EDIT_REMOVED_CODE_HASH;
  const symbol = declared.find((candidate) => candidate.name === title);
  const code =
    (symbol === undefined ? undefined : symbolCode(content, symbol)) ??
    fileCode(content, sourceFile, declared);
  return code.hash;
}

/** A symbol the commit links to a requirement it did not implement before. */
export type NewSymbolLink = {
  symbolId: string;
  sourceFile: string;
  symbol: string;
  requirementId: string;
};

const sourceFileOf = (result: ExtractionResult): string =>
  result.sourceFile ?? result.entity.source;

/** The requirements a symbol record implements. */
function implementedBy(result: ExtractionResult): string[] {
  return [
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
}

/**
 * The (symbol, requirement) links `head` has that `base` does not, for
 * symbols that are new or whose file the change edits: a link the base
 * already had is not new, and neither is one on code the change leaves
 * alone. A symbol keeps its id when it is renamed or its file moves, so
 * neither makes it new.
 */
export function newImplementsLinks(
  base: readonly ExtractionResult[],
  head: readonly ExtractionResult[],
  changedPaths: ReadonlySet<string>,
): NewSymbolLink[] {
  const before = new Map(
    base
      .filter((result) => result.entity.type === "symbol")
      .map((result) => [result.entity.id, new Set(implementedBy(result))]),
  );
  return head.flatMap((result) => {
    if (
      result.entity.type !== "symbol" ||
      isRetiredStatus(result.entity.status as string | undefined)
    )
      return [];
    const known = before.get(result.entity.id);
    const sourceFile = sourceFileOf(result);
    if (known !== undefined && !changedPaths.has(sourceFile)) return [];
    return implementedBy(result)
      .filter((requirementId) => known?.has(requirementId) !== true)
      .map((requirementId) => ({
        symbolId: result.entity.id,
        sourceFile,
        symbol: result.entity.title,
        requirementId,
      }));
  });
}

/** Another current requirement on a subject the new code's requirement is about. */
export type SiblingRule = {
  id: string;
  title: string;
  /** The subjects it shares with a requirement the new symbol implements. */
  subjects: readonly string[];
  entity: ExtractedEntity;
};

/** What the sibling search reads of the knowledge, built once per change. */
export type SiblingIndex = {
  /** The current requirements with code, by id. */
  current: ReadonlyMap<string, ExtractedEntity>;
  subjects: ReadonlyMap<string, readonly string[]>;
  /** Requirement id to the directories of the symbols that implement it. */
  directories: ReadonlyMap<string, ReadonlySet<string>>;
  /** Requirement id to the number of requirements sharing each subject. */
  groupSize: ReadonlyMap<string, number>;
  /** Subject key to the current requirements that name it. */
  bySubject: ReadonlyMap<string, readonly string[]>;
};

const directoryOf = (file: string): string => {
  const slash = file.lastIndexOf("/");
  return slash === -1 ? "" : file.slice(0, slash);
};

/** The subjects a requirement is about: its claims' and its constrained facts'. */
function subjectsOf(
  result: ExtractionResult,
  factSubjects: ReadonlyMap<string, string>,
): string[] {
  const claimed = (result.entity.semantic_inventory ?? []).flatMap((claim) =>
    Array.isArray(claim.subjects)
      ? (claim.subjects as unknown[]).filter(
          (subject): subject is string => typeof subject === "string",
        )
      : [],
  );
  const constrained = result.relationships
    .filter((relationship) => relationship.type === "constrains")
    .flatMap((relationship) => factSubjects.get(relationship.to) ?? []);
  return [...new Set([...claimed, ...constrained])];
}

/**
 * The current requirements with code, and the subjects each is about. Not
 * current: one that is retired, or that a current requirement supersedes. A
 * closed requirement is done, not gone: it still governs. Without code: no symbol implements it, so nothing could hold
 * for new code in the way it describes.
 */
export function siblingIndex(head: readonly ExtractionResult[]): SiblingIndex {
  const factSubjects = new Map(
    head.flatMap((result) =>
      result.entity.type === "fact" &&
      result.entity.fact_kind === "subject" &&
      result.entity.subject_key !== undefined
        ? [[result.entity.id, result.entity.subject_key] as const]
        : [],
    ),
  );
  const retired = (entity: ExtractedEntity) => isRetiredStatus(entity.status);
  const superseded = new Set(
    head.flatMap((result) =>
      result.entity.type === "req" && !retired(result.entity)
        ? result.relationships
            .filter((relationship) => relationship.type === "supersedes")
            .map((relationship) => relationship.to)
        : [],
    ),
  );
  const directories = new Map<string, Set<string>>();
  for (const result of head) {
    if (result.entity.type !== "symbol") continue;
    for (const id of implementedBy(result)) {
      const set = directories.get(id) ?? new Set<string>();
      set.add(directoryOf(sourceFileOf(result)));
      directories.set(id, set);
    }
  }
  const current = new Map<string, ExtractedEntity>();
  const subjects = new Map<string, readonly string[]>();
  const bySubject = new Map<string, string[]>();
  for (const result of head) {
    const { entity } = result;
    if (
      entity.type !== "req" ||
      retired(entity) ||
      superseded.has(entity.id) ||
      !directories.has(entity.id)
    )
      continue;
    current.set(entity.id, entity);
    const own = subjectsOf(result, factSubjects);
    subjects.set(entity.id, own);
    for (const subject of own)
      bySubject.set(subject, [...(bySubject.get(subject) ?? []), entity.id]);
  }
  const groupSize = new Map(
    [...bySubject].map(([subject, ids]) => [subject, ids.length]),
  );
  return { current, subjects, directories, groupSize, bySubject };
}

/**
 * The sibling rules of a new symbol: the current requirements with code that
 * share a subject with a requirement the symbol implements, other than the
 * ones it implements. A subject that few requirements share
 * (`SIBLING_NARROW_SUBJECT`) lists all of them; a broader one lists those
 * implemented in the symbol's own directory, so a symbol is not asked about
 * every rule of a subject its neighbours never touch.
 */
export function siblingRulesOf(
  index: SiblingIndex,
  input: { sourceFile: string; implemented: readonly string[] },
): SiblingRule[] {
  const own = new Set(input.implemented);
  const directory = directoryOf(input.sourceFile);
  const found = new Map<string, Set<string>>();
  for (const id of input.implemented)
    for (const subject of index.subjects.get(id) ?? []) {
      const narrow =
        (index.groupSize.get(subject) ?? 0) <= SIBLING_NARROW_SUBJECT;
      for (const sibling of index.bySubject.get(subject) ?? []) {
        if (
          own.has(sibling) ||
          !(narrow || index.directories.get(sibling)?.has(directory))
        )
          continue;
        found.set(sibling, (found.get(sibling) ?? new Set()).add(subject));
      }
    }
  return [...found]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([id, subjects]) => {
      const entity = index.current.get(id) as ExtractedEntity;
      return {
        id,
        title: entity.title,
        subjects: [...subjects].sort(),
        entity,
      };
    });
}

export type SiblingReviewState =
  | "missing"
  | "statement-changed"
  | "code-changed"
  | "test-not-covering"
  | "reviewed";

/** How the stored verdict for one sibling and symbol stands now. */
export function siblingReviewState(input: {
  review: SiblingReview | undefined;
  statement: string;
  /** The code now; undefined judges the statement and the test only. */
  codeHash: string | undefined;
  /** Whether the symbol is covered by the test the verdict names. */
  covers: (testId: string) => boolean;
}): SiblingReviewState {
  const { review } = input;
  if (review === undefined) return "missing";
  if (review.statementHash !== firmEditStatementHash(input.statement))
    return "statement-changed";
  if (input.codeHash !== undefined && review.codeHash !== input.codeHash)
    return "code-changed";
  if (review.verdict === "holds" && !input.covers(review.testId as string))
    return "test-not-covering";
  return "reviewed";
}

/**
 * A reader of the symbols' code hashes in one tree: each file is read and its
 * declarations extracted once, whatever the number of symbols asked for.
 */
export function siblingCodeReader(input: {
  /** A file's text in the change; undefined when absent. */
  readFile: (file: string) => string | undefined;
  /** The declarations of a file's text. */
  declarationsOf: (
    file: string,
    content: string,
  ) => Promise<readonly ExtractedSymbol[]>;
}): (sourceFile: string, symbol: string) => Promise<string> {
  const files = new Map<
    string,
    Promise<{
      content: string | undefined;
      declared: readonly ExtractedSymbol[];
    }>
  >();
  return async (sourceFile, symbol) => {
    let entry = files.get(sourceFile);
    if (entry === undefined) {
      entry = (async () => {
        const content = input.readFile(sourceFile);
        return {
          content,
          declared:
            content === undefined
              ? []
              : await input.declarationsOf(sourceFile, content),
        };
      })();
      files.set(sourceFile, entry);
    }
    const { content, declared } = await entry;
    return siblingCodeHash(content, sourceFile, symbol, declared);
  };
}

export type SiblingRuleGateOptions = {
  /** The knowledge after the change. */
  knowledge: readonly ExtractionResult[];
  /** The knowledge before the change. */
  readBaseKnowledge: () => readonly ExtractionResult[];
  /** Paths the change adds, edits or removes. */
  changedPaths: ReadonlySet<string>;
  /**
   * The symbol's code hash in the change (see `siblingCodeHash`). Without it
   * a verdict is judged on the requirement and the test only: a range of
   * commits (a pull request) may edit the code after the commit that linked
   * it, which the commit gate already judged.
   */
  codeHash?: (sourceFile: string, symbol: string) => Promise<string>;
  /** A requirement document's text in the change; undefined when absent. */
  readRequirementText: (requirement: ExtractedEntity) => string | undefined;
  /** A verdict file's text, by workspace-relative path; undefined when absent. */
  readReview: (relativePath: string) => string | undefined;
  /** Whether the working tree holds edits of the file the change does not. */
  hasUnstagedChanges?: (file: string) => boolean;
};

const REASON: Record<Exclude<SiblingReviewState, "reviewed">, string> = {
  missing: "no verdict recorded",
  "statement-changed": "the requirement changed after the verdict",
  "code-changed": "the code changed after the verdict",
  "test-not-covering": "the test the verdict names no longer covers the symbol",
};

const flat = (text: string): string => text.replace(/\s+/g, " ").trim();

/** How much of a sibling's statement a finding quotes. */
const STATEMENT_CHARS = 300;

const shorten = (text: string): string =>
  text.length > STATEMENT_CHARS
    ? `${text.slice(0, STATEMENT_CHARS - 1)}…`
    : text;

/**
 * One blocking diagnostic per symbol the change links to a requirement and
 * that has a sibling rule without a current verdict: the siblings are listed
 * with what each says, and the finding carries the exact
 * `kb_review_firm_edit` call that records them.
 */
export async function createSiblingRuleDiagnostics(
  options: SiblingRuleGateOptions,
): Promise<KibiImpactDiagnostic[]> {
  const head = options.knowledge;
  const links = newImplementsLinks(
    options.readBaseKnowledge(),
    head,
    options.changedPaths,
  );
  if (links.length === 0) return [];
  const index = siblingIndex(head);
  const symbols = new Map(
    head
      .filter((result) => result.entity.type === "symbol")
      .map((result) => [result.entity.id, result]),
  );
  const tests = new Set(
    head
      .filter((result) => result.entity.type === "test")
      .map((result) => result.entity.id),
  );
  const linked = new Map<string, NewSymbolLink[]>();
  for (const link of links)
    linked.set(link.symbolId, [...(linked.get(link.symbolId) ?? []), link]);
  const diagnostics: KibiImpactDiagnostic[] = [];
  for (const [symbolId, symbolLinks] of [...linked].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const record = symbols.get(symbolId) as ExtractionResult;
    const first = symbolLinks[0] as NewSymbolLink;
    const siblings = siblingRulesOf(index, {
      sourceFile: first.sourceFile,
      implemented: implementedBy(record),
    });
    if (siblings.length === 0) continue;
    const covered = new Set(
      record.relationships
        .filter((relationship) => relationship.type === "covered_by")
        .map((relationship) => relationship.to),
    );
    const codeHash = await options.codeHash?.(first.sourceFile, first.symbol);
    const open = siblings.flatMap((sibling) => {
      const statement = requirementStatement(
        sibling.entity,
        options.readRequirementText(sibling.entity),
      );
      const path = siblingReviewPath(
        sibling.id,
        first.sourceFile,
        first.symbol,
      );
      const state = siblingReviewState({
        review: parseSiblingReview(
          path === undefined ? undefined : options.readReview(path),
        ),
        statement,
        codeHash,
        covers: (testId) => tests.has(testId) && covered.has(testId),
      });
      return state === "reviewed" ? [] : [{ sibling, statement, state }];
    });
    if (open.length === 0) continue;
    const unstaged = options.hasUnstagedChanges?.(first.sourceFile) === true;
    const reviews = open.map(({ sibling }) => ({
      requirementId: sibling.id,
      sourceFile: first.sourceFile,
      symbol: first.symbol,
      verdict: "",
      note: "",
    }));
    const reviewInput = unstaged ? { reviews, staged: true } : { reviews };
    const implemented = symbolLinks.map((link) => link.requirementId);
    const listed = open
      .map(
        ({ sibling, statement, state }) =>
          `${sibling.id} on ${sibling.subjects.join(", ")} (${REASON[state as Exclude<SiblingReviewState, "reviewed">]}): ${shorten(flat(statement)).replace(/[.!?]+$/, "")}`,
      )
      .join("; ");
    diagnostics.push({
      id: "sibling_rule_unreviewed",
      severity: "error",
      blocking: true,
      category: "requirement",
      entityId: symbolId,
      files: [first.sourceFile],
      docs: ["docs/entity-schema.md"],
      message: `The change links ${first.symbol} in ${first.sourceFile} to ${implemented.join(", ")}, and ${open.length === 1 ? "another current requirement is" : `${open.length} other current requirements are`} on the same subject without a verdict for this code: ${listed}.`,
      suggestion: `For each requirement listed, decide whether ${first.symbol} has to honour it. If it does, set verdict "sibling_holds" and testId to a test that covers ${first.symbol} (a covered_by link from the symbol to the test), and a note on how the code keeps the rule. If it does not, set verdict "sibling_not_applicable" and a note of at least ${SIBLING_REASON_MIN_WORDS} words saying why. Send it to kb_review_firm_edit (without MCP: pipe it to kibi review-firm-edit --input -), then stage the files it writes under ${SIBLING_REVIEWS_DIR}: ${JSON.stringify(reviewInput)}. If the code breaks a rule, fix the code or ask the person; do not record "sibling_holds" for it. A verdict is the agent's judgment, not the person's approval, and it stops matching when the requirement or the code changes.`,
      evidence: {
        symbol: first.symbol,
        implements: implemented,
        siblings: open.map(({ sibling, statement, state }) => ({
          requirement: sibling.id,
          subjects: sibling.subjects,
          statement: flat(statement),
          state,
        })),
        reviewInput,
        nextActions: [
          {
            operation: "kb_review_firm_edit",
            input: reviewInput,
            reason: `Record a verdict for ${first.symbol} against each sibling rule: sibling_holds with testId and a note, or sibling_not_applicable with a note of at least ${SIBLING_REASON_MIN_WORDS} words.`,
            required: true,
          },
        ],
      },
    });
  }
  return diagnostics;
}
