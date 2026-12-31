import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import {
  ASSUME_AND_CARRY_ON,
  type Assumption,
  CODE_CONTRADICTION_KIND,
  describeAssumption,
  openAssumptions,
} from "./assumptions.js";
import {
  type CodeContradiction,
  contradictionQuestionText,
  openWorkspaceContradictions,
  workspaceCodeContradictions,
} from "./code-contradictions.js";
import {
  codeChangedAfterRecord,
  codeHistoryBeforeRecord,
  codeOriginOf,
  contradictedCodeNote,
  describeCodeChange,
  describeCodeOrigin,
  describeLastTouch,
  isUncommittedRecord,
  readRequirementDocument,
} from "./code-drift.js";
import {
  firmEditStatementVersion,
  readRequirementStatement,
} from "./firm-edit-review.js";
import {
  isAppliedSupersede,
  kibiCliEffect,
  kibiCliOperation,
} from "./kb-mcp-tools.js";
import {
  type EntitySummary,
  type IndexedSymbol,
  linkedCodeOf,
  readEntitySummary,
  supersedingRequirement,
} from "./knowledge-index.js";
import type { GuardedChange } from "./level-guard.js";
import {
  type PatchSection,
  extractPatchTexts,
  parsePatchSections,
} from "./path-policy.js";
import { missingReasonAsk } from "./reason-text.js";
import {
  requestTopicWords,
  restatedRequirement,
} from "./requirement-candidates.js";
import {
  type LineRange,
  type Summarize,
  focusedSymbols,
  implementedRequirementIds,
  isCurrentFirmSummary,
} from "./snippets.js";

/**
 * Host-neutral pieces of the hooks that act on recorded decisions while the
 * work happens: which firm requirements an edit changes, the confirmation and
 * agent texts for it, and the prompt-time and stop-time capture notes. Each
 * host adapter decides how to put the confirmation to the person.
 */

/** Set to `0`, `false` or `off` to stop asking before edits of firm requirements. */
export const CONFIRM_FIRM_EDITS_ENV = "KIBI_CONFIRM_FIRM_EDITS";

/** False when the operator turned the firm-edit confirmation off. */
export function confirmFirmEdits(env: NodeJS.ProcessEnv): boolean {
  const value = env[CONFIRM_FIRM_EDITS_ENV]?.trim().toLowerCase();
  return !(value === "0" || value === "false" || value === "off");
}

/** Files larger than this are not read to check symbol coordinates. */
const MAX_LOCATE_BYTES = 2 * 1024 * 1024;

/** A declaration name, optionally qualified (`Class.member`, `mod:pred`). */
const CODE_NAME = /^[A-Za-z_$][\w$]*(?:[.#:][A-Za-z_$][\w$]*)*$/;

/** Lines after a symbol's first line where its name may still appear. */
const NAME_LOOKAHEAD_LINES = 5;

function readSmallText(absolutePath: string): string | undefined {
  try {
    if (fs.statSync(absolutePath).size > MAX_LOCATE_BYTES) return undefined;
    return fs.readFileSync(absolutePath, "utf8");
  } catch {
    return undefined;
  }
}

/**
 * The symbols whose recorded coordinates do not locate them in the file:
 * no line at all (`.kb/symbol-coordinates.yaml` is a local cache, missing in
 * a fresh clone, and a file-level record has none), or, with the file's
 * `content`, a line range past its end or a first line whose next few lines
 * do not name the symbol (the file changed since the coordinates were
 * written).
 */
export function unlocatedSymbols(
  symbols: readonly IndexedSymbol[],
  content: string | undefined,
): IndexedSymbol[] {
  const lines = content?.split("\n");
  return symbols.filter((symbol) => {
    if (symbol.line === undefined) return true;
    if (lines === undefined) return false;
    const end = symbol.endLine ?? symbol.line;
    if (end > lines.length) return true;
    // A title that is no code name (a test suite's description, a module's
    // summary), or a record spanning the whole file, is checked by its
    // range only.
    if (!CODE_NAME.test(symbol.title)) return false;
    if (symbol.line === 1 && end >= lines.length - 1) return false;
    const name = symbol.title.split(/[.#:]/).pop() as string;
    const window = lines
      .slice(symbol.line - 1, Math.min(end, symbol.line + NAME_LOOKAHEAD_LINES))
      .join("\n");
    return !window.includes(name);
  });
}

/**
 * The current firm requirements an edit changes that are not in `confirmed`:
 * those implemented by the symbols the edit lands in, or by every symbol of
 * the file for a whole-file write. A symbol the coordinates do not locate in
 * the file at `absolutePath` (see `unlocatedSymbols`) counts as touched by
 * any edit of the file, since where the edit lands in it is unknown. An edit
 * outside every located symbol changes none of them.
 */
export function firmRequirementsTouched(input: {
  symbols: readonly IndexedSymbol[];
  focus: readonly LineRange[] | undefined;
  wholeFile: boolean;
  /** The edited file, read to check the coordinates against it. */
  absolutePath?: string | undefined;
  summarize: Summarize;
  confirmed?: ReadonlySet<string>;
  /** The edit only removes dead `implements` comments, so it changes none. */
  commentOnly?: boolean;
  /**
   * Whether a `keeps` receipt recorded for this edit covers this requirement
   * for this symbol (see `firmEditReviewed`); a requirement every touched
   * symbol has one for is not counted.
   */
  reviewed?: (requirementId: string, symbol: IndexedSymbol) => boolean;
}): {
  ids: string[];
  symbol: IndexedSymbol | undefined;
  targets: FirmReviewTarget[];
} {
  if (input.commentOnly === true)
    return { ids: [], symbol: undefined, targets: [] };
  const unlocated = input.wholeFile
    ? []
    : unlocatedSymbols(
        input.symbols,
        input.absolutePath === undefined
          ? undefined
          : readSmallText(input.absolutePath),
      );
  const touched = input.wholeFile
    ? input.symbols
    : [
        ...focusedSymbols(
          input.symbols.filter((symbol) => !unlocated.includes(symbol)),
          input.focus,
        ),
        ...unlocated,
      ];
  const ids = implementedRequirementIds(touched).filter((id) => {
    if (input.confirmed?.has(id)) return false;
    const summary = input.summarize(id);
    if (!isCurrentFirmSummary(summary)) return false;
    const reviewed = input.reviewed;
    if (reviewed === undefined) return true;
    return !touched
      .filter((symbol) => symbol.implements.includes(id))
      .every((symbol) => reviewed(id, symbol));
  });
  const targets = ids.flatMap((requirementId) =>
    [
      ...new Set(
        touched
          .filter((symbol) => symbol.implements.includes(requirementId))
          .map((symbol) => symbol.title),
      ),
    ].map((symbol) => {
      const found = touched.find(
        (candidate) =>
          candidate.title === symbol &&
          candidate.implements.includes(requirementId),
      );
      return {
        requirementId,
        symbol,
        ...(found?.line !== undefined && found.endLine !== undefined
          ? { line: found.line, endLine: found.endLine }
          : {}),
      };
    }),
  );
  return { ids, symbol: input.wholeFile ? undefined : touched[0], targets };
}

/** One symbol an edit touches that implements a firm requirement it changes. */
export type FirmReviewTarget = {
  requirementId: string;
  symbol: string;
  /** The symbol's lines, from its coordinates, when known. */
  line?: number;
  endLine?: number;
};

/** The most review entries a firm-edit note spells out. */
const MAX_REVIEW_TARGETS = 4;

/** The most requirement statements a firm-edit note quotes in full. */
const MAX_REVIEW_STATEMENTS = 4;

/**
 * For a requirement no commit holds yet: code that does not yet do what it
 * says is the change to make, not a contradiction of it.
 */
export function unheldRuleNote(id: string): string {
  return ` Where the code does not yet do what ${id} says because writing it is the change the person asked for, that is this change's work, not a contradiction: make the change and record keeps.`;
}

/**
 * The full current statement of each firm requirement a firm edit touches,
 * with its version (see `firmEditStatementVersion`), and what a `keeps`
 * verdict attests: that the code after the edit does everything the
 * statement says, not only that the edit left the rule's code alone. A
 * requirement whose document cannot be read is left out; a review of it is
 * refused with its statement instead. With `sourceFile`, a requirement that
 * is not in doubt is followed by one line stating the history of the edited lines (the
 * file when their lines are unknown) when Git shows they last changed before
 * the requirement was recorded and the file has not changed since.
 */
export function firmStatementLines(
  workspaceRoot: string,
  requirementIds: readonly string[],
  sourceFile?: string,
  targets: readonly FirmReviewTarget[] = [],
): string[] {
  const doubted: string[] = [];
  const shown = requirementIds.slice(0, MAX_REVIEW_STATEMENTS).flatMap((id) => {
    const statement = readRequirementStatement(workspaceRoot, id);
    if (statement === undefined) return [];
    const flat = statement.replace(/\s+/g, " ").trim();
    const open = openWorkspaceContradictions(workspaceRoot, id)[0];
    let doubt = "";
    let history = "";
    if (open !== undefined)
      doubt = ` (in doubt: recorded as contradicted by ${open.symbol} in ${open.sourceFile}${contradictedCodeNote(workspaceRoot, open)}: ${open.note.replace(/\s+/g, " ").trim()}${contradictionQuestionText(open)})`;
    else {
      const document = readRequirementDocument(workspaceRoot, id);
      const changed =
        document === undefined
          ? undefined
          : codeChangedAfterRecord(
              workspaceRoot,
              id,
              document,
              linkedCodeOf(workspaceRoot, id),
            );
      if (changed !== undefined)
        doubt = ` (in doubt: ${describeCodeChange(changed)})`;
      else if (document !== undefined && sourceFile !== undefined) {
        // A target with no span gives line 0, which is no span.
        const spans = targets
          .filter((target) => target.requirementId === id)
          .map((target) => ({
            line: target.line ?? 0,
            endLine: target.endLine ?? 0,
          }));
        const past = codeHistoryBeforeRecord(
          workspaceRoot,
          id,
          document,
          sourceFile,
          spans,
        );
        // A record written in this work tree has no commit to compare with,
        // so the note names the commit behind the code and leaves it there.
        const origin = isUncommittedRecord(workspaceRoot, id, document)
          ? codeOriginOf(workspaceRoot, sourceFile, spans, statement)
          : undefined;
        if (origin !== undefined)
          history = `  Code history: ${id} is not committed yet, and the current behaviour of ${sourceFile} is from ${describeCodeOrigin(origin)} (${origin.date}). If ${id} changes what that commit did, name ${origin.commit} when you tell the person about it.${unheldRuleNote(id)}`;
        if (past !== undefined)
          history = `  Code history: ${past.file}${past.span ? " (the edited lines)" : ""} last changed in ${past.commit} "${past.subject}" (${past.date})${describeLastTouch(past)}, before ${id} was recorded (${past.recordedDate}); no commit has changed the file since. So the code has not drifted from ${id}: its current behaviour predates the record and was made by ${past.commit}. Only the person can say which holds, and the request that prompted this edit does not settle it: it was made without knowing about this conflict. Your question names ${past.commit} and what it does. ${ASSUME_AND_CARRY_ON} A holds verdict here needs conflictQuestion (your question, naming ${past.commit}) and requestQuote (their reply to it).`;
      }
    }
    if (doubt) doubted.push(id);
    return [
      `- ${id} [statement version ${firmEditStatementVersion(statement)}]${doubt}: ${flat}`,
      ...(history ? [history] : []),
    ];
  });
  if (shown.length === 0) return [];
  const one = shown.filter((line) => line.startsWith("- ")).length === 1;
  // A requirement in doubt leads: an edit that agrees with a stale record "keeps" its words, so the question of
  // whether the record still holds comes before the question of whether the edit keeps it.
  const lead =
    doubted.length === 0
      ? []
      : [
          `First: ${doubted.join(", ")} ${doubted.length === 1 ? "is" : "are"} in doubt (see below). Read the code as it is now and the change named there before deciding. If the code before this edit already says otherwise, the verdict is "contradicted", not "keeps", even when this edit agrees with the record: the person decides which holds.`,
        ];
  return [
    ...lead,
    `What ${one ? "the firm requirement says" : "the firm requirements say"} now. "keeps" means the code after this edit does all of it, every part, not only that the edit left the rule's code alone:`,
    ...shown,
    `If the code before this edit already says otherwise, the record may be stale (a later change may have replaced it on purpose: look for a changeset, changelog entry or test that says why) or the code may have drifted, and only the person can say which: calling it "drift" is the person's call, never yours. "keeps" is wrong whenever the code before this edit did not already do what the statement says, even if this edit makes it agree. Do not change the code to match the record or cite the record as support: record verdict "contradicted" for that symbol, then tell the person which part the code contradicts and what says otherwise, and ask which holds. ${ASSUME_AND_CARRY_ON} If this edit makes part of it false, the verdict is "changes": add side "make_change" and conflictQuestion to record it as an assumption the person settles before the pull request.`,
  ];
}

/**
 * The kb_review_firm_edit input for the symbols a firm edit touches, ready to
 * send once the agent has judged the edit: every field but the verdict, the
 * note and the statement version is filled in, so the call names the exact
 * requirement and symbol the receipt is bound to. With `workspaceRoot`, the
 * input follows the full current statement of each requirement with its
 * version, which a `keeps` entry must carry. Undefined when there is nothing
 * to review.
 */
export function firmReviewInput(
  sourceFile: string,
  targets: readonly FirmReviewTarget[],
  workspaceRoot?: string,
): string | undefined {
  if (targets.length === 0) return undefined;
  const reviews = targets.slice(0, MAX_REVIEW_TARGETS).map((target) => ({
    requirementId: target.requirementId,
    sourceFile,
    symbol: target.symbol,
    verdict: "<keeps, changes or contradicted>",
    note: "<why the edit keeps or changes the rule, or what in the code contradicts it>",
    statementVersion: `<for keeps or contradicted: the version shown beside ${target.requirementId}'s statement>`,
  }));
  const more =
    targets.length > reviews.length
      ? ` (+${targets.length - reviews.length} more symbols: add an entry for each)`
      : "";
  const statements =
    workspaceRoot === undefined
      ? []
      : firmStatementLines(
          workspaceRoot,
          [...new Set(targets.map((target) => target.requirementId))],
          sourceFile,
          targets,
        );
  return [
    ...statements,
    `kb_review_firm_edit input for this edit, after it is made (choose the verdict and write the note yourself; a keeps or contradicted entry carries the statementVersion of its requirement's statement)${more}: ${JSON.stringify({ reviews })}`,
  ].join("\n");
}

/** Files larger than this are not compared for a whole-file write. */
const MAX_COMMENT_ONLY_BYTES = 2 * 1024 * 1024;

/**
 * A line that holds nothing but an `implements` comment naming entity ids
 * (`// implements REQ-a, REQ-b`, `# implements: REQ-a`, ` * implements REQ-a`).
 * Kibi stopped reading these comments as links, so removing one changes no
 * behavior and no recorded link.
 */
const DEAD_IMPLEMENTS_LINE =
  /^\s*(?:\/\/+|#+|%+|\/\*+|\*|--)\s*(?:implements|Implements|IMPLEMENTS)(?:\s*:\s*|\s+)[A-Z][A-Z0-9_]*-[A-Za-z0-9_-]+(?:\s*,\s*[A-Z][A-Z0-9_]*-[A-Za-z0-9_-]+)*\s*(?:\*\/)?\s*$/;

/** True for a line that is only a dead `implements` comment. */
export function isDeadImplementsComment(line: string): boolean {
  return DEAD_IMPLEMENTS_LINE.test(line);
}

/**
 * A dead `implements` comment that trails code, from the whitespace (or the
 * code's own `;`) before its comment marker to the end of the line.
 */
const TRAILING_DEAD_IMPLEMENTS =
  /^\s*(?:\/\/+|#+|%+|\/\*+|--)\s*(?:implements|Implements|IMPLEMENTS)(?:\s*:\s*|\s+)[A-Z][A-Z0-9_]*-[A-Za-z0-9_-]+(?:\s*,\s*[A-Z][A-Z0-9_]*-[A-Za-z0-9_-]+)*\s*(?:\*\/)?\s*$/;

/**
 * Whether every quote character in `code` is closed: an even count of each
 * unescaped `'`, `"` and backquote. Text that fails may end inside a string,
 * where the "comment" after it would be part of the string.
 */
function quotesClosed(code: string): boolean {
  // rationale: any quote-free text in place of an escape leaves every quote
  // count as it is.
  // Stryker disable next-line StringLiteral
  const unescaped = code.replace(/\\./g, "");
  return ["'", '"', "`"].every(
    (quote) => unescaped.split(quote).length % 2 === 1,
  );
}

/**
 * True when `after` is the line `before` with only a trailing dead
 * `implements` comment cut off: the code before it is kept exactly (trailing
 * whitespace aside), and it closes every quote it opens, so the cut text
 * cannot be part of a string.
 */
export function removesTrailingDeadImplementsComment(
  before: string,
  after: string,
): boolean {
  const code = after.trimEnd();
  if (code === "" || !before.startsWith(code)) return false;
  const cut = before.slice(code.length);
  if (!TRAILING_DEAD_IMPLEMENTS.test(cut)) return false;
  // The marker needs whitespace or the code's own `;` before it, as for
  // `x(); // implements REQ-a` or `x();// implements REQ-a`.
  if (!/^\s/.test(cut) && !code.endsWith(";")) return false;
  return quotesClosed(code);
}

/**
 * True when `after` is `before` with one or more dead comments removed:
 * whole comment lines, or comments cut off the end of a code line.
 */
function removesOnlyDeadComments(before: string, after: string): boolean {
  const kept = before.split("\n");
  const wanted = after.split("\n");
  let removed = 0;
  let next = 0;
  for (const line of kept) {
    const target = wanted[next];
    if (target === line) {
      next += 1;
    } else if (isDeadImplementsComment(line)) {
      removed += 1;
    } else if (
      target !== undefined &&
      removesTrailingDeadImplementsComment(line, target)
    ) {
      removed += 1;
      next += 1;
    } else {
      return false;
    }
  }
  return removed > 0 && next === wanted.length;
}

/**
 * True for an `Update File` section that stays in place, removes at least
 * one dead comment, and changes nothing else: each removed line is a dead
 * comment line, or a code line directly replaced by itself without its
 * trailing dead comment.
 */
function patchSectionRemovesOnlyDeadComments(section: PatchSection): boolean {
  if (section.kind !== "Update") return false;
  let removed = 0;
  const lines = section.lines;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] as string;
    if (line.startsWith("-")) {
      const replacement = lines[index + 1];
      if (isDeadImplementsComment(line.slice(1))) {
        removed += 1;
      } else if (
        replacement?.startsWith("+") &&
        removesTrailingDeadImplementsComment(
          line.slice(1),
          replacement.slice(1),
        )
      ) {
        removed += 1;
        index += 1;
      } else {
        return false;
      }
    } else if (
      !(
        line.startsWith(" ") ||
        line.startsWith("@@") ||
        line === "" ||
        line === "*** End of File"
      )
    ) {
      // An added line, or anything the envelope format does not hold.
      return false;
    }
  }
  return removed > 0;
}

/**
 * Whether the patch envelopes only delete dead comments from `absolutePath`.
 * With `base`, the sections whose path resolves to the file against it are
 * judged; without it every section in the patch must qualify.
 */
function patchesRemoveOnlyDeadComments(
  absolutePath: string,
  patches: readonly string[],
  base: string | undefined,
): boolean {
  const target = path.resolve(absolutePath);
  const relevant: PatchSection[] = [];
  for (const patch of patches) {
    const sections = parsePatchSections(patch);
    if (sections === undefined) return false;
    relevant.push(
      ...(base === undefined
        ? sections
        : sections.filter(
            (section) => path.resolve(base, section.path) === target,
          )),
    );
  }
  return (
    relevant.length > 0 && relevant.every(patchSectionRemovesOnlyDeadComments)
  );
}

/**
 * Whether an edit only deletes `implements` comments Kibi no longer reads:
 * every replacement of an Edit or MultiEdit (`old_string`/`new_string`, or
 * the camel-case spelling), a whole-file write (`content`) compared with the
 * file on disk, or an `apply_patch` envelope whose section for the file only
 * removes such lines. `base` is the directory relative patch paths resolve
 * against (the event cwd); without it every section of the patch must only
 * remove such lines. Such an edit keeps every requirement the code
 * implements, so it is not put to the person. Any other shape of edit,
 * including one made by a shell command or a patch that adds, deletes or
 * moves the file, answers false.
 */
export function removesOnlyDeadImplementsComments(
  absolutePath: string,
  toolInput: unknown,
  base?: string,
): boolean {
  type Fields = Record<string, unknown>;
  const input = (toolInput ?? {}) as Fields;
  const records = Array.isArray(input.edits)
    ? [input, ...input.edits.map((edit: unknown) => (edit ?? {}) as Fields)]
    : [input];
  const pairs: [string, string][] = [];
  for (const entry of records) {
    const before = entry.old_string ?? entry.oldString;
    const after = entry.new_string ?? entry.newString;
    if (before === undefined && after === undefined) continue;
    if (typeof before !== "string" || typeof after !== "string") return false;
    pairs.push([before, after]);
  }
  const patches = extractPatchTexts(toolInput);
  if (patches.length > 0) {
    // A patch beside replacements or content is a shape no host sends.
    return (
      pairs.length === 0 &&
      input.content === undefined &&
      patchesRemoveOnlyDeadComments(absolutePath, patches, base)
    );
  }
  if (pairs.length === 0) {
    if (typeof input.content !== "string") return false;
    try {
      if (fs.statSync(absolutePath).size > MAX_COMMENT_ONLY_BYTES) return false;
      pairs.push([fs.readFileSync(absolutePath, "utf8"), input.content]);
    } catch {
      return false;
    }
  }
  return pairs.every(([before, after]) =>
    removesOnlyDeadComments(before, after),
  );
}

/**
 * Phrases that make a sentence read as a rule or decision wherever they
 * stand: a deontic modal ("must", "is not allowed", "has to") or a marker
 * that the request sets a rule ("from now on", "only admins").
 */
const RULE_PHRASES =
  /\b(?:from now on|going forward|must(?:n['’]t| not)?|should (?:always|never)(?!\s+have\b)|is not allowed|are not allowed|not be allowed|only (?:allow|admins?|owners?)|is required|are required|has to|have to)\b/gi;

/**
 * Text before a rule phrase, in the same clause, that makes it describe
 * rather than set a rule: a bug report's frame ("the bug where users have to
 * click twice") or an indirect question ("tell me which ones are required").
 */
const DESCRIBING_FRAME =
  /\b(?:bug|issue|problem|regression|error|crash)\s+(?:where|when|that|in which)\b|\b(?:which|whether|what)\s+(?:of\s+)?[\w'’-]+\s+$/i;

/**
 * "I have to" states the speaker's own situation ("I have to leave soon");
 * "I must approve each release" still sets a rule.
 */
const SPEAKER_FRAME = /\bI\s+$/;
const SPEAKER_PHRASE = /^ha(?:s|ve) to$/i;

/**
 * Where a clause starts: a semicolon or colon, or a comma or "and"/"but"
 * that joins another clause. A frame before it belongs to another clause
 * ("Fix the bug where guests can post; from now on only admins ...").
 */
const CLAUSE_BREAK = /[;:]|,\s*(?:(?:and|but|so)\s+)?|\b(?:and|but)\s+/gi;

/** The text of the clause `prefix` ends in. */
function currentClause(prefix: string): string {
  let start = 0;
  for (const match of prefix.matchAll(CLAUSE_BREAK))
    start = (match.index as number) + match[0].length;
  return prefix.slice(start);
}

/**
 * "never" and "always" set a rule only as an instruction: at the start of a
 * clause ("Never log keys", "and always require 2FA", "also never ..."), or
 * after a phrase that asks for the behavior ("make sure we never", "ensure
 * keys always", "remember to always", "users may never"). In a description
 * of how the code behaves today ("keys currently never expire") they state a
 * fact, not a rule.
 */
const IMPERATIVE_ADVERB =
  /(?:^|[;:,(]\s*|\b(?:and|but|so|then|please|also|let['’]?s|let us)\s+)(never|always)\b(?!-)(?!\s+mind\b)/i;

/** A phrase that asks for the behavior, so the adverb after it instructs. */
const ASKING_ADVERB =
  /(?:\b(?:make sure|ensure)(?:\s+that)?(?:\s+[\w'’-]+){0,3}?\s+|\b(?:remember|need|want|be sure|try) to\s+|\b(?:may|shall|can)\s+(?=never)|\b(?:we|you)\s+(?=(?:never|always)\s+(?:want|need) to\b))(never|always)\b(?!-)/i;

/**
 * At a clause start the adverb instructs only when a verb in its base form
 * follows: "and always have been stored", "never invalidated", "always
 * crashes" and "Always a pleasure" describe.
 */
const DESCRIBING_NEXT_WORD =
  /^\s+(?:a|an|the|have been|has|had|been|was|were|is|are|am|did|does|\w+ed|\w*[^s\W]s)\b/i;

/** A question that asks for a change ("Can you make sure ...?") is a request. */
const REQUEST_QUESTION =
  /^(?:please\s+)?(?:can|could|would|will)\s+(?:you|we)\b/i;

/** A request question that asks to be told something ("Could you tell me why ...?"). */
const ASKS_TO_BE_TOLD =
  /^(?:please\s+)?(?:can|could|would|will)\s+(?:you|we)\s+(?:tell|explain|show)\b/i;

/** Fenced and inline code, whose words are not the person's phrasing. */
const CODE_SPANS = /```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`/g;

/** List, heading and number markers before a line's words. */
const LINE_MARKERS = /^(?:[-*+#]+\s+|\d+[.)]\s+)+/;

/**
 * A line of pasted tool output: an error or exception with its message
 * (`TypeError: ...`, `Error: ...`, `java.lang.IllegalStateException: ...`),
 * a log level (`error: ...`, `WARNING [x] ...`) or a stack frame
 * (`at fn (file.ts:3:7)`). A sentence about errors ("Error messages must
 * ...", "ValidationError must ...", "At login (and signup) ...") is the
 * person's.
 */
const PASTED_OUTPUT_LINE =
  /^\s*(?:[\w.$]*Error:|[\w.$]+Exception:|(?:[Ee]rror|ERROR|[Ww]arning|WARNING|[Ff]atal|FATAL|[Pp]anic|PANIC)\s*[:[]|at\s+\S+\s+\(\S*:\d+)/;

/**
 * Words in single quotation marks, which the person names rather than says
 * ("what does 'is not allowed' mean"). A rule quoted in double quotes is
 * often the person's or a stakeholder's own rule, so it is kept, and so is a
 * single-quoted clause that states one ("Our policy is 'API keys must never
 * be logged'"; see quotedRule).
 */
const QUOTED_WORDS = /(?<!\w)'[^'\n]+'(?!\w)|‘[^’\n]*’/g;

/** Fewest words of a quoted span that states a rule rather than names a phrase. */
const MIN_QUOTED_RULE_WORDS = 4;

/** Whether a quoted span states a rule (kept) rather than names words (dropped). */
function quotedRule(span: string): boolean {
  const words = span.split(/\s+/).filter((word) => /\w/.test(word));
  return (
    words.length >= MIN_QUOTED_RULE_WORDS &&
    new RegExp(RULE_PHRASES.source, "i").test(span)
  );
}

/** Emphasis markers around words ("**Never**", "_always_"). */
const EMPHASIS = /\*+|(?<!\w)_+|_+(?!\w)/g;

/**
 * Lines that are not the person's own request text: an indented code block
 * (four spaces or a tab, after a blank line or at the start) and quoted
 * text (`>`), such as a reviewer's words pasted in.
 */
function requestLines(text: string): string[] {
  const lines: string[] = [];
  let previous: "blank" | "code" | "text" = "blank";
  for (const line of text.split("\n")) {
    if (/^(?: {4}|\t)/.test(line) && previous !== "text") {
      previous = "code";
      continue;
    }
    previous = line.trim() === "" ? "blank" : "text";
    if (/^\s*>/.test(line) || PASTED_OUTPUT_LINE.test(line)) continue;
    lines.push(line.trim().replace(LINE_MARKERS, "").replace(EMPHASIS, ""));
  }
  return lines;
}

/** The request's sentences, with code removed; a question keeps its `?`. */
function requestSentences(prompt: string): string[] {
  // An empty piece matches no rule phrase, so pieces are not filtered.
  return requestLines(prompt.replace(CODE_SPANS, " "))
    .map((line) =>
      line.replace(QUOTED_WORDS, (span) => (quotedRule(span) ? span : " ")),
    )
    .flatMap((line) => line.split(/(?<=[.!?])\s/))
    .map((sentence) => sentence.trim());
}

/** The adverb ("never" or "always") that instructs in `sentence`, or undefined. */
function instructingAdverb(sentence: string): string | undefined {
  const asked = ASKING_ADVERB.exec(sentence);
  if (asked) return (asked[1] as string).toLowerCase();
  const pattern = new RegExp(IMPERATIVE_ADVERB.source, "gi");
  for (const match of sentence.matchAll(pattern)) {
    const rest = sentence.slice((match.index as number) + match[0].length);
    if (!DESCRIBING_NEXT_WORD.test(rest))
      return (match[1] as string).toLowerCase();
  }
  return undefined;
}

/**
 * The rule phrase of `prompt`, the request's sentences, and which one holds
 * it. With `workspaceRoot`, a sentence that only restates a current
 * requirement of that workspace holds none.
 */
export function ruleMatch(
  prompt: string,
  workspaceRoot?: string,
): { phrase: string; sentences: string[]; index: number } | undefined {
  const sentences = requestSentences(prompt);
  for (const [index, sentence] of sentences.entries()) {
    if (
      sentence.endsWith("?") &&
      (!REQUEST_QUESTION.test(sentence) || ASKS_TO_BE_TOLD.test(sentence))
    )
      continue;
    // A sentence that only restates a current requirement is already
    // recorded: nothing in it needs capturing, so it is no rule prompt.
    if (
      workspaceRoot !== undefined &&
      restatedRequirement(workspaceRoot, sentence) !== undefined
    )
      continue;
    for (const match of sentence.matchAll(RULE_PHRASES)) {
      const clause = currentClause(sentence.slice(0, match.index));
      if (DESCRIBING_FRAME.test(clause)) continue;
      if (SPEAKER_PHRASE.test(match[0]) && SPEAKER_FRAME.test(clause)) continue;
      return { phrase: match[0].toLowerCase(), sentences, index };
    }
    const adverb = instructingAdverb(sentence);
    if (adverb) return { phrase: adverb, sentences, index };
  }
  return undefined;
}

/**
 * The phrase that makes `prompt` read as a rule, or undefined. A sentence
 * that asks a question (other than a request such as "Can you make sure
 * ...?") states no rule, and with `workspaceRoot` neither does one that only
 * restates a current requirement of that workspace (restatedRequirement).
 */
export function statedRule(
  prompt: string,
  workspaceRoot?: string,
): string | undefined {
  return ruleMatch(prompt, workspaceRoot)?.phrase;
}

/** Words that give the reason for a rule. */
const REASON_MARKER = /\b(?:because|so that)\b/i;

/** The longest reason a note quotes. */
const MAX_REASON_CHARS = 200;

/**
 * The reason a rule prompt gives for its rule: the "because ..." or "so that
 * ..." clause of the sentence that states the rule, or of the sentence after
 * it. Undefined when the prompt states no rule or gives no such reason.
 */
export function statedReason(
  prompt: string | undefined,
  workspaceRoot?: string,
): string | undefined {
  const match =
    prompt === undefined ? undefined : ruleMatch(prompt, workspaceRoot);
  if (match === undefined) return undefined;
  for (const sentence of match.sentences.slice(match.index, match.index + 2)) {
    const marker = REASON_MARKER.exec(sentence);
    if (marker === null) continue;
    const reason = sentence.slice(marker.index).replace(/[.!]+$/, "");
    return reason.length > MAX_REASON_CHARS
      ? `${reason.slice(0, MAX_REASON_CHARS - 1).trimEnd()}…`
      : reason;
  }
  return undefined;
}

/** The line that asks for the person's stated reason in `why`. */
function reasonLine(reason: string): string {
  return `The request gives its reason ("${reason}"): put that reason in the why field, in the person's words.`;
}

/** Prompt-time note for a request that reads as a rule or decision. */
export function rulePromptNote(phrase: string, reason?: string): string {
  return [
    `Kibi: this request reads as a rule or decision (it says "${phrase}").`,
    "A rule the person states is project knowledge: kb_search shows whether a recorded requirement already says something about it (changing a firm one is a question for the person first), and a new rule is recorded with kb_record (the statement, the person's reason, saidBy user and the code that enforces it; a changed one with kb_upsert) as part of this change, not after it.",
    ...(reason === undefined ? [] : [reasonLine(reason)]),
  ].join("\n");
}

/**
 * How an agent works through a recording's result: every step at once, and
 * the person asked once, so the checks do not become a question each.
 */
export const RECORD_FOLLOW_UP_LINE =
  "kb_record returns every step left before kb_check passes (nextActions) and every approval only the person can give (approvalsNeeded) at once: do the steps in this change, and put all the approvals to the person in one question, not one per check result.";

/**
 * Stop-time note for a session that changed source files and wrote nothing
 * to the knowledge base. When a prompt stated a rule, the note quotes its
 * phrase and asks for the rule or a reason it is not one; only a session
 * without one may report that no decision was made.
 */
export function captureReminder(rulePhrase: string | undefined): string {
  return rulePhrase === undefined
    ? [
        "Kibi: this session changed source files and recorded nothing in the knowledge base.",
        `A decision the person stated or this change made (a rule, a limit, a default, who may do what) is recorded with kb_record (statement, why, who said it and the code that implements it) before the work is reported done; when there was none, the final report says so in one line. ${RECORD_FOLLOW_UP_LINE}`,
      ].join("\n")
    : [
        `Kibi: the person's request said "${rulePhrase}", this session changed source files, and nothing was recorded in the knowledge base.`,
        `Record the rule behind "${rulePhrase}" with kb_record (statement, why, who said it and the code that implements it) before the work is reported done, or say in the final report why "${rulePhrase}" is not a rule. ${RECORD_FOLLOW_UP_LINE}`,
      ].join("\n");
}

/**
 * Post-edit note for the first source edit of a session whose prompt stated
 * a rule: a kb_record input to fill in, so recording the rule, its reason
 * and its code is one call in the agent's words. kb_record writes it as one
 * kb_upsert payload and returns the commit gate's verdict and what is left
 * (subjects, a scenario, a test) as nextActions with ready payloads.
 */
export function ruleCaptureTemplate(
  rulePhrase: string,
  reason?: string,
): string {
  const template = {
    statement: "<the rule as one shall or must sentence>",
    why:
      reason === undefined
        ? "<why the person wants it, in their words; 'Reason not stated' if they gave none>"
        : "<the person's reason, in their words>",
    saidBy: "user",
    quote: "<the person's words, quoted>",
    code: [
      { file: "<file you changed>", symbol: "<function that enforces it>" },
    ],
  };
  return [
    `Kibi: the request said "${rulePhrase}" and this session now changes source files. Record that rule in this change with one kb_record call (without MCP: kibi record --input -); fill in this template:`,
    JSON.stringify(template),
    ...(reason === undefined ? [] : [reasonLine(reason)]),
    RECORD_FOLLOW_UP_LINE,
    "Facts, decisions and other modeling go through kb_upsert.",
  ].join("\n");
}

/**
/**
 * Pre-edit context for hosts whose pre-tool hook cannot put a call to the
 * person: the edit is named as a change to the person's rule, and the agent
 * is told to ask before making it unless it keeps the rule. With `held`, for
 * a host whose hook has stopped the edit (Codex denies it once), the agent is
 * also told the edit was not applied and that the same edit made again goes
 * through when it keeps the rule.
 */
export function firmEditNotice(
  where: string,
  requirements: readonly EntitySummary[],
  reviewInput?: string,
  held = false,
): string {
  const shown = requirements
    .slice(0, 2)
    .map((summary) =>
      summary.title ? `${summary.id}: ${summary.title}` : summary.id,
    );
  const more =
    requirements.length > shown.length
      ? ` (+${requirements.length - shown.length} more)`
      : "";
  const one = requirements.length === 1;
  const unrecorded = missingReasonAsk(
    requirements
      .filter((summary) => summary.why?.recorded === false)
      .map((summary) => summary.id),
  );
  return [
    `Kibi: this edit changes ${where}, which implements ${one ? "a firm requirement" : "firm requirements"}, a rule the person set: ${shown.join("; ")}${more}.`,
    `${held ? "This edit was held and has not been applied. " : ""}Unless the edit keeps the rule, make the change you recommend and record it as an assumption (kb_review_firm_edit): the person settles it before the pull request, and it is rolled back if they decline.${held ? " Make the same edit again and it goes through." : ""} Change the requirement with kb_upsert in this change only when they say so. After the edit, record your verdict for each edited symbol with kb_review_firm_edit ("keeps" or "changes"; CLI: kibi review-firm-edit). kibi check --staged blocks the commit until each has a current keeps receipt, unless an open assumption covers that requirement and symbol. A receipt is your own judgment: record it without asking the person to approve it.`,
    ...(unrecorded === undefined ? [] : [unrecorded]),
    ...(reviewInput === undefined ? [] : [reviewInput]),
  ].join("\n");
}

/**
 * The firm-requirement notice for an edit the host has already applied, for a
 * host whose hook cannot add context before a tool call: the agent is told to
 * check the edit against the rule and undo it, unless the person agrees, when
 * it does not keep the rule.
 */
export function firmEditAfterNotice(
  where: string,
  requirements: readonly EntitySummary[],
  reviewInput?: string,
): string {
  const shown = requirements
    .slice(0, 2)
    .map((summary) =>
      summary.title ? `${summary.id}: ${summary.title}` : summary.id,
    );
  const more =
    requirements.length > shown.length
      ? ` (+${requirements.length - shown.length} more)`
      : "";
  const one = requirements.length === 1;
  return [
    `Kibi: this edit changed ${where}, which implements ${one ? "a firm requirement" : "firm requirements"}, a rule the person set: ${shown.join("; ")}${more}.`,
    `If the edit does not keep ${one ? "that rule" : "those rules"}, keep it only if you recommend the change and record it as an assumption (kb_review_firm_edit), else undo it: the person settles it before the pull request. Change the requirement with kb_upsert in this change only when they say so. Record your verdict for each edited symbol with kb_review_firm_edit ("keeps" or "changes"; CLI: kibi review-firm-edit). kibi check --staged blocks the commit until each has a current keeps receipt, unless an open assumption covers that requirement and symbol. A receipt is your own judgment: record it without asking the person to approve it.`,
    ...(reviewInput === undefined ? [] : [reviewInput]),
  ].join("\n");
}

/** Where one host session's decision-guard markers live. */
export type DecisionSession = {
  stateDir: string | undefined;
  sessionId: string | undefined;
};

/** Session markers the decision guard keeps. */
export type DecisionFlag =
  | "source-edited"
  | "kb-recorded"
  | "rule-prompt"
  | "capture-asked"
  | "capture-template"
  | "requirement-recorded"
  | "signoff-asked";

/** The key of markers for events that carry no session id. */
const UNATTRIBUTED = "unattributed";

/**
 * A session without an id idle this long has ended: the next prompt starts it
 * afresh, so a later session does not inherit its markers.
 */
const UNATTRIBUTED_IDLE_MS = 2 * 60 * 60 * 1000;

/** Markers of any session left untouched this long are removed. */
const STALE_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

function sessionKey(session: DecisionSession): string {
  return createHash("sha256")
    .update(session.sessionId?.trim() || UNATTRIBUTED)
    .digest("hex")
    .slice(0, 32);
}

/** Where the decision guard keeps every session's markers. */
function guardRoot(session: DecisionSession): string {
  if (!session.stateDir) throw new Error();
  return path.join(session.stateDir, "decision-guard");
}

/**
 * The marker file `name` of the session. Throws without a state directory,
 * so every caller's best-effort `catch` also covers "nothing to remember".
 */
function sessionPath(session: DecisionSession, name: string): string {
  return path.join(guardRoot(session), sessionKey(session), name);
}

/** Newest modification time of `files`; NaN when none can be read. */
function newestOf(files: readonly string[]): number {
  let newest = Number.NaN;
  for (const file of files) {
    try {
      const time = fs.statSync(file).mtimeMs;
      if (!(time <= newest)) newest = time;
    } catch {
      // Missing: it adds no activity.
    }
  }
  return newest;
}

/** The marker files in `dir`, none when it cannot be read. */
function markerFiles(dir: string): string[] {
  try {
    return fs.readdirSync(dir).map((name) => path.join(dir, name));
  } catch {
    return [];
  }
}

/** Remove `target`, best effort: a file or directory that stays is harmless. */
function removeQuietly(target: string): void {
  try {
    fs.rmSync(target, { recursive: true, force: true });
  } catch {
    // Left in place.
  }
}

/**
 * Start or continue a host session's markers, and say whether an earlier
 * session's state was dropped. Events without a session id share one key, so
 * a session start that does not resume drops what an earlier session without
 * one left, and so does a prompt after UNATTRIBUTED_IDLE_MS without activity.
 * `hostFiles` are the host's own state files of the session: they count as
 * activity and are dropped with the markers. A session start also removes
 * the markers of any session untouched for STALE_SESSION_MS.
 */
export function startDecisionSession(
  session: DecisionSession,
  cause: "startup" | "resume" | "prompt",
  options: { now?: number; hostFiles?: readonly string[] } = {},
): boolean {
  const now = options.now ?? Date.now();
  const hostFiles = options.hostFiles ?? [];
  let root: string;
  try {
    root = guardRoot(session);
  } catch {
    return false;
  }
  const own = sessionKey(session);
  let dropped = false;
  if (!session.sessionId?.trim() && cause !== "resume") {
    const files = [...markerFiles(path.join(root, own)), ...hostFiles];
    dropped =
      cause === "startup" || newestOf(files) < now - UNATTRIBUTED_IDLE_MS;
    if (dropped) {
      for (const file of files) removeQuietly(file);
    }
  }
  if (cause === "prompt") return dropped;
  let keys: string[] = [];
  try {
    keys = fs.readdirSync(root);
  } catch {
    // No markers yet.
  }
  for (const key of keys) {
    if (key === own) continue;
    const dir = path.join(root, key);
    // A directory without markers is left over too.
    if (!(newestOf(markerFiles(dir)) >= now - STALE_SESSION_MS)) {
      removeQuietly(dir);
    }
  }
  return dropped;
}

function writeMarker(file: string, content: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

/** Create an empty marker; `wx` fails when it already exists. */
function touchMarker(file: string, flag: "w" | "wx") {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.closeSync(fs.openSync(file, flag));
}

function readMarker(session: DecisionSession, name: string): unknown {
  return JSON.parse(String(fs.readFileSync(sessionPath(session, name))));
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

/** Set a session marker; best effort. */
export function markDecisionFlag(
  session: DecisionSession,
  flag: DecisionFlag,
): void {
  try {
    touchMarker(sessionPath(session, flag), "w");
  } catch {
    // Markers are best effort; a lost one means a note may repeat or skip.
  }
}

export function hasDecisionFlag(
  session: DecisionSession,
  flag: DecisionFlag,
): boolean {
  try {
    return fs.existsSync(sessionPath(session, flag));
  } catch {
    return false;
  }
}

/**
 * True the first time `flag` is claimed in the session. Without a state
 * directory nothing can be remembered, so nothing is claimed.
 */
export function claimDecisionFlag(
  session: DecisionSession,
  flag: DecisionFlag,
): boolean {
  try {
    touchMarker(sessionPath(session, flag), "wx");
    return true;
  } catch {
    return false;
  }
}

/**
 * True the first time the session claims the notice about `change`, a
 * change the person decides, so a host whose hook runs after each tool says
 * it once.
 */
export function claimGuardedChangeNotice(
  session: DecisionSession,
  change: GuardedChange,
): boolean {
  const key =
    change.kind === "level"
      ? `level:${change.path}:${change.from}:${change.to}`
      : `evidence:${change.requirementId}:${change.from}:${change.to}`;
  const name = `guarded-${createHash("sha256").update(key).digest("hex").slice(0, 32)}`;
  try {
    touchMarker(sessionPath(session, name), "wx");
    return true;
  } catch {
    return false;
  }
}

/**
 * Remember a submitted prompt's topic words (for unlinked-file candidates)
 * and whether it read as a rule. Returns the rule phrase, if any.
 */
export function recordRequest(
  session: DecisionSession,
  prompt: string,
  options: number | { now?: number; workspaceRoot?: string } = {},
): string | undefined {
  const { now = Date.now(), workspaceRoot } =
    typeof options === "number" ? { now: options } : options;
  startDecisionSession(session, "prompt", { now });
  const rule = statedRule(prompt, workspaceRoot);
  try {
    writeMarker(
      sessionPath(session, "request-words.json"),
      JSON.stringify(requestTopicWords(prompt)),
    );
  } catch {
    // Best effort.
  }
  if (rule !== undefined) {
    markDecisionFlag(session, "rule-prompt");
    try {
      writeMarker(sessionPath(session, "rule-phrase"), rule);
      // The latest rule prompt's reason, or none: an empty marker.
      writeMarker(
        sessionPath(session, "rule-reason"),
        statedReason(prompt, workspaceRoot) ?? "",
      );
    } catch {
      // Best effort: without it the reminders read as for no rule.
    }
  }
  return rule;
}

/** The reason the session's latest rule prompt gave, or undefined. */
export function sessionRuleReason(
  session: DecisionSession,
): string | undefined {
  let reason = "";
  try {
    reason = String(fs.readFileSync(sessionPath(session, "rule-reason")));
  } catch {
    // No rule prompt this session, or no state directory.
  }
  return reason || undefined;
}

/** The phrase of the session's latest prompt that read as a rule, or undefined. */
export function sessionRulePhrase(
  session: DecisionSession,
): string | undefined {
  let phrase = "";
  try {
    phrase = String(fs.readFileSync(sessionPath(session, "rule-phrase")));
  } catch {
    // No rule prompt this session, or no state directory.
  }
  return phrase || undefined;
}

/**
 * The rule capture template, the first time a session whose prompt read as a
 * rule changes source files before anything is recorded; otherwise undefined.
 * A host that delivers it before the edit passes `editingSource` for an edit
 * of a source file, which counts as the change.
 */
export function claimRuleCaptureTemplate(
  session: DecisionSession,
  editingSource = false,
): string | undefined {
  const phrase = sessionRulePhrase(session);
  if (
    phrase === undefined ||
    !(editingSource || hasDecisionFlag(session, "source-edited")) ||
    hasDecisionFlag(session, "kb-recorded") ||
    !claimDecisionFlag(session, "capture-template")
  )
    return undefined;
  return ruleCaptureTemplate(phrase, sessionRuleReason(session));
}

/** Topic words of the session's latest prompt, or none. */
export function requestWords(session: DecisionSession): string[] {
  try {
    return stringList(readMarker(session, "request-words.json"));
  } catch {
    return [];
  }
}

/**
 * Whether the stop should ask for the session's decision to be recorded:
 * source changed, nothing was written with kb_upsert, and the session has
 * not been asked yet (claiming the ask).
 */
export function claimCaptureReminder(session: DecisionSession): boolean {
  return (
    hasDecisionFlag(session, "source-edited") &&
    !hasDecisionFlag(session, "kb-recorded") &&
    claimDecisionFlag(session, "capture-asked")
  );
}

/** Where `kibi signoff` keeps the latest view, relative to the workspace. */
export const SIGNOFF_LATEST_JSON = path.join(
  ".kb",
  "briefs",
  "signoff",
  "latest.json",
);

/** `value` as an object of named fields; `null` stays `null`, so `??` skips it. */
function record(value: unknown): Record<string, unknown> | null | undefined {
  return typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown> | null)
    : undefined;
}

/** The entity fields a symbol-link call may name the requirement with. */
const LINK_ENTITY_FIELDS = ["title", "status"];

/**
 * The fields of a kb_upsert call that only attaches symbols. kb_upsert reads
 * an entity field beside `properties` as inside them, so the same ones are
 * allowed in both places; anything else writes content.
 */
const LINK_CALL_FIELDS = [
  "type",
  "id",
  "implementedBy",
  "code",
  "properties",
  "dryRun",
  "workspaceRoot",
  ...LINK_ENTITY_FIELDS,
];

function isSymbolLinkOnlyReqUpsert(args: Record<string, unknown>): boolean {
  // kb_upsert reads kb_record's `code` as implementedBy.
  const links = args.implementedBy ?? args.code;
  if (!Array.isArray(links) || links.length === 0) {
    return false;
  }
  return (
    Object.keys(args).every((key) => LINK_CALL_FIELDS.includes(key)) &&
    Object.keys(record(args.properties) ?? {}).every((key) =>
      LINK_ENTITY_FIELDS.includes(key),
    )
  );
}

/**
 * Whether a kb_upsert call's input writes a requirement (not a dry run, and
 * not a symbol-link-only `implementedBy` attachment to an existing requirement).
 * A kb_record input (a statement and who said it) always writes one, and so
 * does an applied kb_supersede (a plan hash with `from` and `to`). Hosts
 * pass the MCP arguments, sometimes wrapped in `arguments`.
 */
export function isRequirementUpsert(toolInput: unknown): boolean {
  const input = record(toolInput);
  // A shell tool running the project-local CLI: `kibi record` and an
  // applied `kibi supersede` always write a requirement, `kibi upsert` when
  // its inline JSON is one.
  if (typeof input?.command === "string") {
    const command = input.command;
    if (kibiCliEffect(command) !== "writes-requirement") return false;
    const operation = kibiCliOperation(command);
    // Which requirement a plan applies is not visible in the command.
    if (operation === "kb_apply_plan") return false;
    if (operation !== "kb_upsert") return true;
    // Input read from a file or a pipe is not visible here and counts.
    if (!/"type"\s*:\s*"req"/.test(command)) return false;
    const inline = /'(\{.*\})'/s.exec(command) ?? /"(\{.*\})"/s.exec(command);
    if (inline?.[1]) {
      try {
        const parsed = record(JSON.parse(inline[1]));
        if (parsed && isSymbolLinkOnlyReqUpsert(parsed)) return false;
      } catch {
        // Unparseable inline JSON: treat as requirement write conservatively.
      }
    }
    return true;
  }
  const args = record(input?.arguments) ?? record(input?.args) ?? input;
  if (!args) return false;
  // kb_record takes origin.kind for saidBy and semantic_text for statement,
  // and kb_supersede the latter; a from names a replacement.
  const statement = args.statement ?? args.semantic_text;
  const recorded =
    typeof statement === "string" &&
    args.from === undefined &&
    typeof (args.saidBy ?? record(args.origin)?.kind) === "string";
  const superseded =
    typeof args.from === "string" &&
    typeof args.to === "string" &&
    typeof statement === "string" &&
    isAppliedSupersede(args);
  if (args.type !== "req" && !recorded && !superseded) return false;
  if (!recorded && !superseded && isSymbolLinkOnlyReqUpsert(args)) return false;
  return args.dryRun !== true;
}

/** Modification time of `file`, or NaN when it cannot be read. */
function mtimeMs(file: () => string): number {
  let time = Number.NaN;
  try {
    time = fs.statSync(file()).mtimeMs;
  } catch {
    // Missing: NaN compares false with everything.
  }
  return time;
}

/**
 * The open contradictions of current firm requirements that no assumption
 * covers: the ones the person still has no question about.
 */
export function waitingContradictions(
  workspaceRoot: string,
  assumed: readonly Assumption[],
): CodeContradiction[] {
  // Only an assumption about the contradiction of that code answers it; one
  // about an edit, a level or an evidence floor does not.
  const covered = (record: CodeContradiction) =>
    assumed.some(
      (each) =>
        each.kind === CODE_CONTRADICTION_KIND &&
        each.requirementId === record.requirementId &&
        each.sourceFile === record.sourceFile &&
        each.symbol === record.symbol,
    );
  return [
    ...new Set(
      workspaceCodeContradictions(workspaceRoot).map(
        (record) => record.requirementId,
      ),
    ),
  ]
    .filter(
      (id) =>
        supersedingRequirement(workspaceRoot, id) === undefined &&
        isCurrentFirmSummary(
          // rationale: skipping the doubt only saves reading the history; firmness and status are the same either way.
          // Stryker disable next-line ObjectLiteral,BooleanLiteral
          readEntitySummary(workspaceRoot, id, { doubt: false }),
        ),
    )
    .flatMap((id) => openWorkspaceContradictions(workspaceRoot, id))
    .filter((record) => !covered(record));
}

/** One contradiction as the person is told about it. */
export function describeContradiction(
  workspaceRoot: string,
  record: CodeContradiction,
): string {
  return `${record.requirementId}: ${record.symbol} in ${record.sourceFile}${contradictedCodeNote(workspaceRoot, record)}: ${record.note.replace(/\s+/g, " ").trim()}${contradictionQuestionText(record)}`;
}

/** Stop-time note while a choice only the person can make is still open. */
function assumptionReminder(
  workspaceRoot: string,
  assumed: readonly Assumption[],
  unassumed: readonly CodeContradiction[],
): string {
  const ids = [...new Set(unassumed.map((record) => record.requirementId))];
  return [
    "Kibi: the person has not decided something this work depends on. Ask for no signoff and offer no one-line approval yet.",
    ...(assumed.length > 0
      ? [
          "End your final message with each assumption: the question, what you recommend and did, and how to roll it back. No pull request opens until they answer.",
          ...assumed.map((each) => `- ${describeAssumption(each)}`),
        ]
      : []),
    ...(unassumed.length > 0
      ? [
          `${ids.join(", ")}: the code is recorded as contradicting ${ids.length === 1 ? "it" : "them"}. Record the side you recommend with kb_review_firm_edit verdict "assumption", or end your final message with the question.`,
          ...unassumed.map(
            (record) => `- ${describeContradiction(workspaceRoot, record)}`,
          ),
        ]
      : []),
  ].join("\n");
}

/** What waits for the person: which choices, and the question of each. */
function waitingDigest(
  assumed: readonly Assumption[],
  unassumed: readonly CodeContradiction[],
): string {
  const choices = [
    ...assumed.map((each) => [
      each.kind,
      each.requirementId,
      each.sourceFile,
      each.symbol,
      each.change,
      each.question,
    ]),
    ...unassumed.map((each) => [
      each.requirementId,
      each.sourceFile,
      each.symbol,
      each.conflictQuestion,
    ]),
  ];
  return choices.length === 0
    ? ""
    : createHash("sha256").update(JSON.stringify(choices)).digest("hex");
}

/**
 * The open assumptions and contradictions as a stop says them: whenever the
 * stop says something else, `speaking`, and when it says nothing else only if
 * they or their questions changed since the session last heard them. Undefined
 * when none is open or there is no reason to say them. A stop puts it before
 * anything else it says.
 */
export function claimWaitingNote(
  session: DecisionSession,
  workspaceRoot: string,
  speaking = false,
): string | undefined {
  const assumed = openAssumptions(workspaceRoot);
  const unassumed = waitingContradictions(workspaceRoot, assumed);
  const waiting = waitingDigest(assumed, unassumed);
  // Without a state directory nothing can be remembered, so nothing is said.
  if (!session.stateDir) return undefined;
  const file = sessionPath(session, "waiting-said");
  let said = "";
  try {
    said = String(fs.readFileSync(file));
  } catch {
    // Nothing was said yet.
  }
  if (waiting === said) {
    if (!speaking) return undefined;
  } else {
    try {
      // An emptied list is kept too, so a choice that opens again is said again.
      writeMarker(file, waiting);
    } catch {
      return undefined;
    }
  }
  return waiting === ""
    ? undefined
    : assumptionReminder(workspaceRoot, assumed, unassumed);
}

/** Whether a choice only the person can make is still open. */
export function awaitsPerson(workspaceRoot: string): boolean {
  const assumed = openAssumptions(workspaceRoot);
  return (
    assumed.length > 0 ||
    waitingContradictions(workspaceRoot, assumed).length > 0
  );
}

/**
 * The request to show a signoff view, once per session. Undefined while a
 * choice waits for the person, which `claimWaitingNote` says instead, and when
 * there is nothing to show.
 */
export function claimStopDecisionNote(
  session: DecisionSession,
  workspaceRoot: string,
): string | undefined {
  if (awaitsPerson(workspaceRoot)) return undefined;
  return claimSignoffReminder(session, workspaceRoot)
    ? signoffReminder()
    : undefined;
}

/**
 * Whether the stop should ask for a signoff view: the session wrote a
 * requirement, `kibi signoff` has not written a view since, and the session
 * has not been asked yet (claiming the ask).
 */
export function claimSignoffReminder(
  session: DecisionSession,
  workspaceRoot: string,
): boolean {
  const recorded = mtimeMs(() => sessionPath(session, "requirement-recorded"));
  if (Number.isNaN(recorded)) return false;
  const shown = mtimeMs(() => path.join(workspaceRoot, SIGNOFF_LATEST_JSON));
  if (shown >= recorded) return false;
  return claimDecisionFlag(session, "signoff-asked");
}

/** Stop-time note for a session that recorded requirements without a signoff view. */
export function signoffReminder(): string {
  return [
    "Kibi: this session recorded or changed requirements, and the person has not seen them as a signoff view.",
    "A rule the person stated, recorded in their own words (their quote as origin.ref), is approved by those words: when that is all this session recorded, say so in one line and skip the view. Otherwise, before reporting the work done, asking to commit, or opening or merging the pull request, run `kibi signoff` and put its output in the reply unchanged; a requirement the agent wrote waits for the person's approval, so ask for it with this view, never in your own words. When they answer, record their answer on the same branch and push it to the same pull request, never to a separate one. When replies go through a messaging tool, pass the output there as the message text, and share `.kb/briefs/signoff/latest.html` only as a rendered page (the Artifact tool in Claude apps), never as an attached file, which chat apps show as raw source (kibi-decisions, resources/signoff-views.md).",
  ].join("\n");
}

function readSettled(session: DecisionSession): string[] {
  try {
    return stringList(readMarker(session, "firm-settled.json"));
  } catch {
    return [];
  }
}

/** Firm requirements the agent was already told about this session. */
export function settledFirmRequirements(session: DecisionSession): Set<string> {
  return new Set(readSettled(session));
}

/**
 * Remember that the agent was told about these firm requirements. Best
 * effort: a lost write means the notice may repeat. Returns whether the mark
 * was written, so a host that holds an edit once can tell that it will not
 * hold the same edit again.
 */
export function settleFirmRequirements(
  session: DecisionSession,
  ids: readonly string[],
): boolean {
  try {
    writeMarker(
      sessionPath(session, "firm-settled.json"),
      JSON.stringify([...new Set([...readSettled(session), ...ids])]),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Keep a prompt's rule note for a host whose prompt hook cannot add context,
 * so the next hook that can speak to the agent delivers it.
 */
export function holdRuleNote(
  session: DecisionSession,
  phrase: string,
  reason?: string,
): void {
  try {
    writeMarker(
      sessionPath(session, "rule-note"),
      rulePromptNote(phrase, reason),
    );
  } catch {
    // Best effort.
  }
}

/** The held rule note, removed so it is delivered once; or undefined. */
export function takeRuleNote(session: DecisionSession): string | undefined {
  let note = "";
  try {
    const file = sessionPath(session, "rule-note");
    note = String(fs.readFileSync(file));
    fs.rmSync(file);
  } catch {
    // No note held, or no state directory.
  }
  return note || undefined;
}
