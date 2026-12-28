import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { commandOpensPullRequest, shellToolCommand } from "./bash-command.js";
import {
  firmEditReceiptPath,
  firmEditStatementHash,
  readRequirementStatement,
} from "./firm-edit-review.js";
import {
  readEntitySummary,
  supersedingRequirement,
} from "./knowledge-index.js";

/**
 * Assumptions: a choice the agent made for itself where only the person can
 * decide, recorded so it can carry on and the person can decide at the end.
 * An assumption is the agent's own, never the person's approval. While it is
 * open the change cannot become a pull request or reach the default branch;
 * nothing else is refused. It closes when the person's words confirm it, when
 * the requirement is superseded or restated, or when the work it names is
 * reversed.
 *
 * One file per requirement, kind and symbol under `.kb/assumptions/`. A
 * reader keeps records of kinds it does not know, so later kinds show up in
 * the same places.
 */

/** Workspace-relative directory of the assumption records. */
export const ASSUMPTIONS_DIR = ".kb/assumptions";

export const ASSUMPTION_VERSION = 1;

/** The kind for a firm requirement the code disagrees with. */
export const CODE_CONTRADICTION_KIND = "code_contradiction";

export type AssumptionSide = "keep_code" | "make_change";

export type Assumption = {
  version: typeof ASSUMPTION_VERSION;
  /** `code_contradiction`, or a kind this build does not know. */
  kind: string;
  requirementId: string;
  /** The hash of the statement the choice was made against. */
  statementHash: string;
  question: string;
  recommendation: string;
  /** The commits that carry the work, so it can be rolled back. */
  rollback: string[];
  recordedAt: string;
  sourceFile?: string;
  symbol?: string;
  behaviourCommit?: string;
  behaviourSubject?: string;
  side?: AssumptionSide;
  /** For other kinds: what would change. Kept as given. */
  change?: Record<string, unknown>;
  /** The file's hash before the work, and when the assumption was recorded. */
  baseFileHash?: string;
  workFileHash?: string;
  /** The person's words that answered it, and when. */
  confirmed?: { quote: string; conflictQuestion?: string; recordedAt: string };
};

const REQUIREMENT_ID = /^REQ-[A-Za-z0-9._-]+$/;

function isText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** Where the assumption for one requirement, kind and symbol lives. */
export function assumptionPath(
  requirementId: string,
  kind: string,
  sourceFile = "",
  symbol = "",
): string | undefined {
  const receipt = firmEditReceiptPath(
    requirementId,
    sourceFile || kind,
    symbol || kind,
  );
  return receipt === undefined
    ? undefined
    : `${ASSUMPTIONS_DIR}/${requirementId}/${path.basename(receipt)}`;
}

/** A record read from its file's text; undefined when it is not one. */
export function parseAssumption(
  text: string | undefined,
): Assumption | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text as string);
  } catch {
    // No text, or not JSON: nothing to read.
  }
  const record = (value ?? {}) as Record<string, unknown>;
  if (
    record.version !== ASSUMPTION_VERSION ||
    !isText(record.kind) ||
    !isText(record.requirementId) ||
    !REQUIREMENT_ID.test(record.requirementId) ||
    !isText(record.statementHash) ||
    !isText(record.question) ||
    !isText(record.recommendation) ||
    typeof record.recordedAt !== "string" ||
    !Array.isArray(record.rollback) ||
    !record.rollback.every(isText)
  )
    return undefined;
  if (
    record.kind === CODE_CONTRADICTION_KIND &&
    (!isText(record.symbol) ||
      !isText(record.sourceFile) ||
      !isText(record.behaviourCommit) ||
      (record.side !== "keep_code" && record.side !== "make_change"))
  )
    return undefined;
  return record as Assumption;
}

/** The record as written to its file, with a final newline. */
export function serializeAssumption(record: Assumption): string {
  return `${JSON.stringify(record, null, 2)}\n`;
}

/** Every record under `.kb/assumptions/`, sorted by path. */
export function readAssumptions(workspaceRoot: string): Assumption[] {
  const root = path.join(workspaceRoot, ASSUMPTIONS_DIR);
  const list = (dir: string): string[] => {
    try {
      return fs.readdirSync(dir).sort();
    } catch {
      // No assumption was ever recorded.
      // rationale: a stand-in name is listed as a folder that does not exist,
      // which holds no records either.
      // Stryker disable next-line ArrayDeclaration
      return [];
    }
  };
  return list(root).flatMap((id) =>
    list(path.join(root, id))
      .filter((name) => name.endsWith(".json"))
      .flatMap((name) => {
        let text: string | undefined;
        try {
          // rationale: without the encoding the bytes parse as the same text.
          // Stryker disable next-line StringLiteral
          text = fs.readFileSync(path.join(root, id, name), "utf8");
        } catch {
          // An unreadable file is read as no record.
        }
        const record = parseAssumption(text);
        return record === undefined ? [] : [record];
      }),
  );
}

/** The hash of a file's text, for telling whether work was reversed. */
export function assumptionFileHash(text: string): string {
  return `sha256:${createHash("sha256").update(text).digest("hex")}`;
}

function git(workspaceRoot: string, args: string[]): string | undefined {
  try {
    return execFileSync("git", ["-C", workspaceRoot, ...args], {
      encoding: "utf8",
      // rationale: only where Git's own complaints are printed changes.
      // Stryker disable next-line ArrayDeclaration
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    // Not a repository, or a commit Git does not know.
  }
  return undefined;
}

/**
 * True when the work the record names was undone: its file is back to what it
 * was before the work, or every commit it names has been reverted.
 */
export function assumptionReversed(
  workspaceRoot: string,
  record: Assumption,
): boolean {
  if (
    // rationale: a record without a file matches nothing below: the read fails.
    // Stryker disable next-line ConditionalExpression,LogicalOperator
    record.sourceFile !== undefined &&
    // rationale: no file hash equals a missing baseFileHash.
    // Stryker disable next-line ConditionalExpression
    record.baseFileHash !== undefined &&
    record.baseFileHash !== record.workFileHash
  ) {
    try {
      const text = fs.readFileSync(
        path.join(workspaceRoot, record.sourceFile),
        // rationale: without the encoding the bytes hash as the same text.
        // Stryker disable next-line StringLiteral
        "utf8",
      );
      if (assumptionFileHash(text) === record.baseFileHash) return true;
    } catch {
      // A missing file is not the earlier one.
    }
  }
  if (record.rollback.length === 0) return false;
  const mergeHead = git(workspaceRoot, [
    "rev-parse",
    "--verify",
    "MERGE_HEAD",
  ])?.trim();
  const gitHeads = Object.keys(process.env)
    .map((key) => /^GITHEAD_([0-9a-f]{40})$/i.exec(key)?.[1])
    .filter((oid): oid is string => oid !== undefined);
  const refs = ["HEAD", ...(mergeHead ? [mergeHead] : []), ...gitHeads];
  return record.rollback.every((commit) => {
    const full = git(workspaceRoot, [
      "rev-parse",
      "--verify",
      "--quiet",
      `${commit}^{commit}`,
    ])?.trim();
    // rationale: without a commit the search names no commit and finds none.
    // Stryker disable next-line ConditionalExpression
    if (full === undefined) return false;
    const reverted = git(workspaceRoot, [
      "log",
      "-1",
      "--format=%H",
      `--grep=This reverts commit ${full}`,
      ...refs,
    ]);
    // rationale: the commit was just read from this repository, so the log
    // answers with empty text or one hash and a newline.
    // Stryker disable next-line OptionalChaining,MethodExpression
    return Boolean(reverted?.trim());
  });
}

/**
 * True when nothing answered the record: the person has not, and its
 * requirement still stands with the statement the choice was made against.
 */
export function assumptionUnanswered(
  record: Assumption,
  statement: string | undefined,
  supersededBy: string | undefined,
): boolean {
  return (
    record.confirmed === undefined &&
    supersededBy === undefined &&
    statement !== undefined &&
    record.statementHash === firmEditStatementHash(statement)
  );
}

/** The commits the record names, and the one that added the record. */
function carryingCommits(workspaceRoot: string, record: Assumption): string[] {
  const file = assumptionPath(
    record.requirementId,
    record.kind,
    record.sourceFile,
    record.symbol,
  ) as string;
  const added = (
    git(workspaceRoot, [
      "log",
      "--diff-filter=A",
      "--format=%h",
      "HEAD",
      "--",
      file,
    ]) ?? ""
  )
    .split("\n")
    .filter(Boolean);
  return [...new Set([...record.rollback, ...added])];
}

/**
 * Every open assumption of the workspace, of every kind, with the commits
 * that carry its work in `rollback`. The one reading the pull request gate,
 * the git hooks, `kibi check`, the stop hooks and signoff all share.
 */
export function openAssumptions(workspaceRoot: string): Assumption[] {
  return readAssumptions(workspaceRoot)
    .filter((record) => {
      const id = record.requirementId;
      // rationale: looking for doubt changes no status, it only costs time.
      // Stryker disable ObjectLiteral,BooleanLiteral
      const status = readEntitySummary(workspaceRoot, id, {
        doubt: false,
      }).status;
      // Stryker restore ObjectLiteral,BooleanLiteral
      return (
        status !== "rejected" &&
        status !== "deprecated" &&
        assumptionUnanswered(
          record,
          readRequirementStatement(workspaceRoot, id),
          supersedingRequirement(workspaceRoot, id),
        ) &&
        !assumptionReversed(workspaceRoot, record)
      );
    })
    .map((record) => ({
      ...record,
      rollback: carryingCommits(workspaceRoot, record),
    }));
}

/**
 * A `reviewed` callback for a host that holds an edit of firm code until it is
 * reviewed: true when an open assumption for the requirement and symbol was
 * recorded at or after `askedAt(requirementId)`, the time this session asked
 * about an edit of that requirement's code. The agent cannot record `keeps`
 * where the person has to decide, so its assumption answers the question the
 * hold put.
 */
export function firmEditAssumed(
  workspaceRoot: string,
  sourceFile: string,
  askedAt: (requirementId: string) => number | undefined,
): (requirementId: string, symbol: { title: string }) => boolean {
  return (requirementId, symbol) => {
    const asked = askedAt(requirementId);
    return (
      // rationale: comparing with undefined is false, so without this guard
      // only the records are read for nothing.
      // Stryker disable next-line ConditionalExpression
      asked !== undefined &&
      openAssumptions(workspaceRoot).some(
        (record) =>
          record.requirementId === requirementId &&
          record.sourceFile === sourceFile &&
          record.symbol === symbol.title &&
          // An unparsable time is NaN, which is never at or after the ask.
          Date.parse(record.recordedAt) >= asked,
      )
    );
  };
}

/** How to undo the work of an assumption. */
export function assumptionRollbackText(record: Assumption): string {
  return record.rollback.length === 0
    ? "undo the uncommitted edit"
    : `git revert ${record.rollback.join(" ")}`;
}

/** One open assumption in plain words, on one line. */
export function describeAssumption(record: Assumption): string {
  const where =
    record.symbol === undefined
      ? ""
      : `, ${record.symbol} in ${record.sourceFile}`;
  const behind =
    record.behaviourCommit === undefined
      ? ""
      : ` (code from ${record.behaviourCommit}${record.behaviourSubject === undefined ? "" : ` "${record.behaviourSubject}"`})`;
  return `${record.requirementId}${where}${behind}. Question: ${record.question} Recommendation: ${record.recommendation} Roll back: ${assumptionRollbackText(record)}.`;
}

/**
 * What an agent does about a conflict only the person can decide: it goes on
 * with the side it recommends and asks at the end.
 */
export const ASSUME_AND_CARRY_ON =
  'Do not stop to wait for the answer: pick the side you recommend (keep the code, or make the requested change), record it with kb_review_firm_edit verdict "assumption" (side keep_code or make_change, conflictQuestion: your question, note: your recommendation, rollback: the commits that carry your work), carry on, and end your final message with the question. Prefer keeping the code when the change would undo a security or data-safety choice.';

/** How the person answers an open assumption. */
export const ASSUMPTION_ANSWER_STEPS =
  'To confirm one, record verdict "holds" with kb_review_firm_edit and the person\'s words, or supersede the requirement with kb_supersede citing them; to reverse it, roll its work back.';

function record(value: unknown): Record<string, unknown> | undefined {
  // rationale: every field read from a value that is no object is undefined,
  // as it is from no record.
  // Stryker disable next-line ConditionalExpression,LogicalOperator
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined;
}

/** MCP tools that open a pull request or take one out of draft. */
const PR_OPEN_TOOL =
  /(?:^|[_.:])(?:create_pull_request|mark_pull_request_ready(?:_for_review)?|mark_ready_for_review|pull_request_ready)$/;
const PR_UPDATE_TOOL = /(?:^|[_.:])update_pull_request$/;

/** True for a shell command or tool call that opens a pull request or marks one ready. */
export function toolOpensPullRequest(
  toolName: string | undefined,
  toolInput: unknown,
): boolean {
  const input = record(toolInput);
  // Antigravity wraps an MCP call: the tool's name and arguments are fields.
  const wrapped = input?.ToolName ?? input?.toolName;
  // rationale: a missing name matches no pull request tool, whatever stands in.
  // Stryker disable next-line StringLiteral
  const name = typeof wrapped === "string" ? wrapped : (toolName ?? "");
  const args = record(input?.Arguments ?? input?.arguments) ?? input;
  if (PR_OPEN_TOOL.test(name)) return true;
  if (PR_UPDATE_TOOL.test(name)) return args?.draft === false;
  const command =
    shellToolCommand(toolName, toolInput) ??
    [input?.command, input?.CommandLine, input?.cmd].find(
      (value): value is string => typeof value === "string",
    );
  return command !== undefined && commandOpensPullRequest(command);
}

/**
 * The reason every host's pre-tool hook gives for refusing to open a pull
 * request while an assumption is open; undefined when it may run.
 */
export function pullRequestRefusal(
  workspaceRoot: string,
  toolName: string | undefined,
  toolInput: unknown,
): string | undefined {
  if (!toolOpensPullRequest(toolName, toolInput)) return undefined;
  const open = openAssumptions(workspaceRoot);
  if (open.length === 0) return undefined;
  return [
    `Kibi: no pull request is opened or marked ready while the person has not answered ${open.length === 1 ? "an assumption" : `${open.length} assumptions`} this change was made on:`,
    ...open.map((each) => `- ${describeAssumption(each)}`),
    `Put these to the person and wait. ${ASSUMPTION_ANSWER_STEPS}`,
  ].join("\n");
}
