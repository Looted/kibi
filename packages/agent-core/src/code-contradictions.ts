import fs from "node:fs";
import path from "node:path";
import {
  FIRM_EDIT_REVIEWS_DIR,
  firmEditReceiptPath,
  firmEditStatementHash,
  readRequirementStatement,
} from "./firm-edit-review.js";

const REQUIREMENT_ID = /^REQ-[A-Za-z0-9._-]+$/;

function isText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** A commit's object id, full or abbreviated. */
const OBJECT_ID = /^[0-9a-f]{4,64}$/i;

/** A file's text, or undefined when it cannot be read. */
function readText(file: string): string | undefined {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    // An unreadable file is read as no record.
    return undefined;
  }
}

/**
 * Code contradictions: the agent's record that the code, as it stood before
 * its change, already says something other than a firm requirement's
 * statement. Kibi cannot compare prose with code itself, so this is the
 * agent's observation, kept apart from the firm-edit receipts so a later
 * receipt never overwrites it. While a contradiction is open the requirement
 * is in doubt: the record may be stale (a later change may have replaced it
 * on purpose) or the code may have drifted, and only the person can say
 * which. An open contradiction is bound to the statement it was recorded
 * against; it closes when the statement changes, when the requirement is
 * superseded or retired, or when the person confirms the requirement holds
 * (`confirmed`, with their words).
 */

/** Workspace-relative directory holding one contradiction file per requirement and symbol. */
export const CODE_CONTRADICTIONS_DIR = ".kb/code-contradictions";

export const CODE_CONTRADICTION_VERSION = 1;

export type CodeContradiction = {
  version: typeof CODE_CONTRADICTION_VERSION;
  requirementId: string;
  sourceFile: string;
  symbol: string;
  /** What in the code contradicts which part of the statement. */
  note: string;
  /** What the agent asks the person, when it recorded a question. */
  conflictQuestion?: string;
  /**
   * The commit that introduced the contradicted behaviour, as Git said when
   * the contradiction was recorded, so that a later commit of the agent's own
   * edit is never named for it.
   */
  behaviourCommit?: string;
  behaviourSubject?: string;
  statementHash: string;
  /** The symbol's code when the contradiction was recorded. */
  codeHash: string;
  startLine: number;
  endLine: number;
  recordedAt: string;
  /**
   * The person's words that the requirement holds as stated, and when; with
   * the question they answered when the code's history predates the
   * requirement.
   */
  confirmed?: { quote: string; conflictQuestion?: string; recordedAt: string };
};

/** Where the contradiction for one requirement and symbol lives, relative to the workspace. */
export function codeContradictionPath(
  requirementId: string,
  sourceFile: string,
  symbol: string,
): string | undefined {
  // The receipt's file name under the contradictions directory, so the two
  // stores name a requirement and symbol the same way.
  const receipt = firmEditReceiptPath(requirementId, sourceFile, symbol);
  return receipt === undefined
    ? undefined
    : `${CODE_CONTRADICTIONS_DIR}${receipt.slice(FIRM_EDIT_REVIEWS_DIR.length)}`;
}

/** A contradiction read from its file's text; undefined when it is not one. */
export function parseCodeContradiction(
  text: string | undefined,
): CodeContradiction | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text as string);
  } catch {
    // No text, or not JSON: nothing to read.
  }
  const record = (value ?? {}) as Record<string, unknown>;
  const confirmed = record.confirmed as Record<string, unknown> | undefined;
  if (
    record.version !== CODE_CONTRADICTION_VERSION ||
    !isText(record.requirementId) ||
    !REQUIREMENT_ID.test(record.requirementId) ||
    !isText(record.sourceFile) ||
    !isText(record.symbol) ||
    !isText(record.note) ||
    ![record.conflictQuestion, record.behaviourSubject].every(
      (field) => field === undefined || typeof field === "string",
    ) ||
    !isText(record.statementHash) ||
    !isText(record.codeHash) ||
    !Number.isInteger(record.startLine) ||
    !Number.isInteger(record.endLine) ||
    typeof record.recordedAt !== "string" ||
    (confirmed !== undefined &&
      (typeof confirmed !== "object" ||
        confirmed === null ||
        !isText(confirmed.quote) ||
        (confirmed.conflictQuestion !== undefined &&
          typeof confirmed.conflictQuestion !== "string") ||
        typeof confirmed.recordedAt !== "string"))
  )
    return undefined;
  const { behaviourCommit, behaviourSubject, ...rest } =
    record as CodeContradiction;
  // The commit is handed to Git, so anything but an object id is not read.
  return typeof behaviourCommit === "string" && OBJECT_ID.test(behaviourCommit)
    ? (record as CodeContradiction)
    : rest;
}

/** The contradiction as written to its file: stable key order and a final newline. */
export function serializeCodeContradiction(record: CodeContradiction): string {
  const ordered = {
    version: record.version,
    requirementId: record.requirementId,
    sourceFile: record.sourceFile,
    symbol: record.symbol,
    note: record.note,
    conflictQuestion: record.conflictQuestion,
    behaviourCommit: record.behaviourCommit,
    behaviourSubject: record.behaviourSubject,
    statementHash: record.statementHash,
    codeHash: record.codeHash,
    startLine: record.startLine,
    endLine: record.endLine,
    recordedAt: record.recordedAt,
    // JSON.stringify leaves out the fields that are undefined.
    confirmed: record.confirmed,
  };
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

/**
 * The words a text showing a contradiction adds for its question to the
 * person; empty when none was recorded.
 */
export function contradictionQuestionText(
  record: Pick<CodeContradiction, "conflictQuestion">,
): string {
  return record.conflictQuestion
    ? ` (question for the person: ${record.conflictQuestion.replace(/\s+/g, " ").trim()})`
    : "";
}

/**
 * The contradictions of `requirementId` that are open against `statement`:
 * recorded against this statement and not confirmed by the person.
 */
export function openCodeContradictions(
  records: readonly CodeContradiction[],
  requirementId: string,
  statement: string,
): CodeContradiction[] {
  const hash = firmEditStatementHash(statement);
  return records.filter(
    (record) =>
      record.requirementId === requirementId &&
      record.statementHash === hash &&
      record.confirmed === undefined,
  );
}

/**
 * Every contradiction recorded for `requirementId` in the workspace, sorted
 * by file and symbol. Unreadable files are skipped.
 */
export function readCodeContradictions(
  workspaceRoot: string,
  requirementId: string,
): CodeContradiction[] {
  if (!REQUIREMENT_ID.test(requirementId)) return [];
  const dir = path.join(workspaceRoot, CODE_CONTRADICTIONS_DIR, requirementId);
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    // No contradiction was recorded for this requirement.
    return [];
  }
  return names
    .filter((name) => name.endsWith(".json"))
    .sort()
    .flatMap((name) => {
      const record = parseCodeContradiction(readText(path.join(dir, name)));
      return record?.requirementId === requirementId ? [record] : [];
    });
}

/**
 * The open contradictions of a requirement in the workspace, judged against
 * its current statement (see `readRequirementStatement`). Empty when its
 * document cannot be read.
 */
export function openWorkspaceContradictions(
  workspaceRoot: string,
  requirementId: string,
): CodeContradiction[] {
  const records = readCodeContradictions(workspaceRoot, requirementId);
  if (records.length === 0) return [];
  const statement = readRequirementStatement(workspaceRoot, requirementId);
  return statement === undefined
    ? []
    : openCodeContradictions(records, requirementId, statement);
}

/** Every contradiction recorded in the workspace, sorted by requirement, file and symbol. */
export function workspaceCodeContradictions(
  workspaceRoot: string,
): CodeContradiction[] {
  let ids: string[];
  try {
    ids = fs.readdirSync(path.join(workspaceRoot, CODE_CONTRADICTIONS_DIR));
  } catch {
    // No contradiction was ever recorded.
    return [];
  }
  return ids.sort().flatMap((id) => readCodeContradictions(workspaceRoot, id));
}
