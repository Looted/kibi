import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  COMMIT_ID,
  copyReversed,
  recordedCommits,
  undoWork,
  workCommits,
  workReverted,
} from "./assumption-rollback.js";
import { commandOpensPullRequest, shellToolCommand } from "./bash-command.js";
import {
  type DecisionApproval,
  approvalMatches,
  readWorkspaceApprovals,
} from "./decision-approvals.js";
import {
  firmEditReceiptPath,
  firmEditStatementHash,
  readRequirementStatement,
} from "./firm-edit-review.js";
import { readKibiLevel } from "./kibi-level.js";
import {
  readEntitySummary,
  supersedingRequirement,
} from "./knowledge-index.js";
import {
  EVIDENCE_LEVELS,
  type EvidenceLevel,
  currentEvidenceFloor,
} from "./level-guard.js";
import {
  UNAPPROVED_RECOMMENDATION,
  UNAPPROVED_REQUIREMENT_KIND,
  unapprovedQuestion,
  unapprovedRequirements,
} from "./unapproved-requirements.js";

/**
 * Assumptions: a choice the agent made for itself where only the person can
 * decide, recorded so it can carry on and the person can decide at the end.
 * An assumption is the agent's own, never the person's approval. While it is
 * open the change cannot become a pull request or reach the default branch;
 * nothing else is refused. It closes when the person's words confirm it, when
 * the requirement is superseded or restated, or when the work it names is
 * reversed.
 *
 * One file per requirement, kind and symbol under `.kb/assumptions/`, and
 * one per Kibi level change under `.kb/assumptions/_level/`, which names no
 * requirement. A reader keeps records of kinds it does not know, so later
 * kinds show up in the same places. `openAssumptions` also lists, without a
 * file, each unapproved requirement the branch's change touches (see
 * `unapproved-requirements`).
 */

/** Workspace-relative directory of the assumption records. */
export const ASSUMPTIONS_DIR = ".kb/assumptions";

export const ASSUMPTION_VERSION = 1;

/** The kind for a firm requirement the code disagrees with. */
export const CODE_CONTRADICTION_KIND = "code_contradiction";

/** The kind for an edit that makes part of a firm requirement false. */
export const RULE_CHANGE_KIND = "rule_change";

/** The kind for a change of the project's Kibi level. */
export const LEVEL_KIND = "level";

/** The kind for a lowered `required_evidence`. */
export const EVIDENCE_KIND = "evidence";

/** The kind for a firm requirement the agent would supersede or restate. */
export const SUPERSEDE_KIND = "supersede";

/** The directory of the records that name no requirement. */
const LEVEL_DIR = "_level";

export type AssumptionSide = "keep_code" | "make_change";

export type Assumption = {
  version: typeof ASSUMPTION_VERSION;
  /** `code_contradiction`, or a kind this build does not know. */
  kind: string;
  /** Absent only for the `level` kind. */
  requirementId?: string;
  /**
   * The hash of the statement the choice was made against; absent only for
   * the `level` kind.
   */
  statementHash?: string;
  question: string;
  recommendation: string;
  /** The commits that carry the work, so it can be rolled back. */
  rollback: string[];
  /** HEAD when it was first recorded: the work's commits come after it. */
  recordedHead?: string;
  /**
   * The blob of the file as it was when recorded about code no commit holds, so
   * undoing it keeps what was in the work tree before.
   */
  snapshotBlob?: string;
  /** How to undo the work, as `openAssumptions` reads it; never written. */
  undo?: string;
  recordedAt: string;
  sourceFile?: string;
  symbol?: string;
  behaviourCommit?: string;
  behaviourSubject?: string;
  side?: AssumptionSide;
  /**
   * For other kinds: what would change, `{from, to}` for `level` and
   * `evidence`, `{proposedStatement}` for `supersede`. Kept as given.
   */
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

/** The `{from, to}` move a `level` or `evidence` record names. */
export function assumedMove(
  record: Pick<Assumption, "change">,
): { from: string; to: string } | undefined {
  const { from, to } = record.change ?? {};
  return isText(from) && isText(to) ? { from, to } : undefined;
}

/**
 * Where the assumption for one requirement, kind and symbol lives. The `level`
 * kind has no requirement: it is filed by the move it names.
 */
export function assumptionPath(
  requirementId: string | undefined,
  kind: string,
  sourceFile = "",
  symbol = "",
  change?: Record<string, unknown>,
): string | undefined {
  if (kind === LEVEL_KIND) {
    const move = assumedMove({ change } as Pick<Assumption, "change">);
    return move === undefined
      ? undefined
      : `${ASSUMPTIONS_DIR}/${LEVEL_DIR}/${createHash("sha256")
          .update(`${move.from}\0${move.to}`)
          .digest("hex")
          .slice(0, 32)}.json`;
  }
  // The other kinds of one symbol are filed apart from its contradiction.
  const file =
    sourceFile !== "" && kind !== CODE_CONTRADICTION_KIND
      ? `${kind}:${sourceFile}`
      : sourceFile;
  const receipt = firmEditReceiptPath(
    // A missing id reads as "undefined", which is not a requirement id.
    String(requirementId),
    file || kind,
    symbol || kind,
  );
  return receipt === undefined
    ? undefined
    : `${ASSUMPTIONS_DIR}/${requirementId}/${path.basename(receipt)}`;
}

/** The file of a record that was read, so it can be rewritten or traced. */
export function assumptionFile(record: Assumption): string {
  // A parsed record always names what its path is made of.
  return assumptionPath(
    record.requirementId,
    record.kind,
    record.sourceFile,
    record.symbol,
    record.change,
  ) as string;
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
  if (record.version !== ASSUMPTION_VERSION || !isText(record.kind))
    return undefined;
  if (
    record.kind === LEVEL_KIND
      ? assumedMove(record as Pick<Assumption, "change">) === undefined
      : !isText(record.requirementId) ||
        !REQUIREMENT_ID.test(record.requirementId) ||
        !isText(record.statementHash)
  )
    return undefined;
  if (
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
      (record.behaviourCommit !== undefined &&
        !isText(record.behaviourCommit)) ||
      (record.side !== "keep_code" && record.side !== "make_change"))
  )
    return undefined;
  // These reach Git as revisions: anything but an id is dropped. The record
  // itself stays, so it still holds the pull request back.
  for (const key of ["recordedHead", "behaviourCommit", "snapshotBlob"]) {
    const id = record[key];
    if (id !== undefined && !(isText(id) && COMMIT_ID.test(id)))
      delete record[key];
  }
  return record as Assumption;
}

/** The record as written to its file, with a final newline. */
export function serializeAssumption(record: Assumption): string {
  const { undo: _read, ...written } = record;
  return `${JSON.stringify(written, null, 2)}\n`;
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
    record.baseFileHash !== record.workFileHash &&
    // A copy Kibi kept may hold the work, so a file back to it shows no
    // reversal.
    record.snapshotBlob === undefined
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
  const mergeHead = git(workspaceRoot, [
    "rev-parse",
    "--verify",
    "MERGE_HEAD",
  ])?.trim();
  const gitHeads = Object.keys(process.env)
    .map((key) => /^GITHEAD_([0-9a-f]{40})$/i.exec(key)?.[1])
    .filter((oid): oid is string => oid !== undefined);
  return (
    workReverted(
      workspaceRoot,
      recordedCommits(workspaceRoot, record, assumptionFile(record)),
      ["HEAD", ...(mergeHead ? [mergeHead] : []), ...gitHeads],
    ) &&
    // A copy Kibi kept holds what no commit did: reverts alone can leave it.
    (record.snapshotBlob === undefined || copyReversed(workspaceRoot, record))
  );
}

/**
 * True when nothing answered the record: the person has not, and its
 * requirement still stands with the statement the choice was made against.
 * A `level` record has no requirement, so only the person's words answer it.
 */
export function assumptionUnanswered(
  record: Assumption,
  statement: string | undefined,
  supersededBy: string | undefined,
): boolean {
  // A move of the level or of an evidence floor waits for an approval or its
  // reversal, whatever happens to the requirement's words meanwhile.
  if (record.kind === LEVEL_KIND || record.kind === EVIDENCE_KIND)
    return record.confirmed === undefined;
  return (
    record.confirmed === undefined &&
    supersededBy === undefined &&
    statement !== undefined &&
    record.statementHash === firmEditStatementHash(statement)
  );
}

/** True when a recorded approval answers the move a record names. */
export function assumptionApproved(
  record: Assumption,
  approvals: readonly DecisionApproval[],
): boolean {
  const move = assumedMove(record);
  if (
    move === undefined ||
    (record.kind !== LEVEL_KIND && record.kind !== EVIDENCE_KIND)
  )
    return false;
  const key = {
    kind: record.kind,
    ...(record.kind === EVIDENCE_KIND && record.requirementId !== undefined
      ? { requirementId: record.requirementId }
      : {}),
    ...move,
  } as const;
  return approvals.some((approval) => approvalMatches(approval, key));
}

/**
 * True when the workspace no longer holds the move a `level` or `evidence`
 * record names: the level is back where it was, or the requirement's evidence
 * floor is as high again.
 */
function assumedMoveUndone(workspaceRoot: string, record: Assumption): boolean {
  const move = assumedMove(record);
  if (move === undefined) return false;
  if (record.kind === LEVEL_KIND)
    return readKibiLevel(workspaceRoot).level === move.from;
  if (record.kind !== EVIDENCE_KIND) return false;
  const floor = currentEvidenceFloor(
    workspaceRoot,
    record.requirementId as string,
  );
  return (
    floor !== undefined &&
    EVIDENCE_LEVELS.indexOf(floor) >=
      EVIDENCE_LEVELS.indexOf(move.from as EvidenceLevel)
  );
}

/**
 * True when nothing in the workspace answered the record: no words of the
 * person, no superseding requirement, no recorded approval.
 */
export function assumptionWaiting(
  workspaceRoot: string,
  record: Assumption,
  approvals: readonly DecisionApproval[] = readWorkspaceApprovals(
    workspaceRoot,
  ),
): boolean {
  if (assumptionApproved(record, approvals)) return false;
  const id = record.requirementId;
  // rationale: only a level record names no requirement, and it is answered by
  // the person's words alone, which the reading below also finds.
  // Stryker disable next-line ConditionalExpression
  if (id === undefined)
    return assumptionUnanswered(record, undefined, undefined);
  if (record.kind === EVIDENCE_KIND) {
    // A firm superseding requirement carries the person's words; one the
    // agent wrote on its own answers nothing.
    const superseder = supersedingRequirement(workspaceRoot, id);
    if (
      superseder !== undefined &&
      // rationale: `doubt: false` only skips work; the firmness is the same.
      // Stryker disable next-line BooleanLiteral,ObjectLiteral
      readEntitySummary(workspaceRoot, superseder, { doubt: false })
        .firmness === "firm"
    )
      return false;
    return assumptionUnanswered(record, undefined, undefined);
  }
  return assumptionUnanswered(
    record,
    readRequirementStatement(workspaceRoot, id),
    supersedingRequirement(workspaceRoot, id),
  );
}

/**
 * A record with the commits that carry its work and how to undo it, as the
 * workspace holds them now. A record read from a Git tree names neither. The
 * commit that added the record is one of them when it is the work's own.
 */
export function withRollback(
  workspaceRoot: string,
  record: Assumption,
  tip = "HEAD",
): Assumption {
  const file = assumptionFile(record);
  const added = String(
    git(workspaceRoot, [
      "log",
      "--diff-filter=A",
      "--format=%h",
      "--end-of-options",
      tip,
      "--",
      file,
    ]) ?? "",
  )
    .split("\n")
    .filter(Boolean);
  const { named, found, unclear } = workCommits(
    workspaceRoot,
    {
      ...record,
      rollback: [...record.rollback, ...added],
      // A record written before the start of work was kept: the commit that
      // added it is the first the work is known by.
      recordedHead:
        record.recordedHead ??
        (added.length === 0 ? undefined : `${added.at(-1)}^`),
    },
    file,
    tip,
  );
  const rollback = [...new Set([...named, ...found])];
  return {
    ...record,
    rollback,
    undo: undoWork(
      workspaceRoot,
      record.sourceFile,
      rollback,
      unclear,
      record.snapshotBlob,
    ),
  };
}

/** The derived items, in the shape of a record. */
export function derivedAssumptions(
  workspaceRoot: string,
  options: Readonly<{ commit?: string }> = {},
): Assumption[] {
  return unapprovedRequirements(workspaceRoot, options).map((item) => ({
    version: ASSUMPTION_VERSION,
    kind: UNAPPROVED_REQUIREMENT_KIND,
    requirementId: item.requirementId,
    statementHash: item.statementHash,
    question: unapprovedQuestion(item),
    recommendation: UNAPPROVED_RECOMMENDATION,
    rollback: item.rollback,
    recordedAt: item.since,
  }));
}

/**
 * Every open assumption of the workspace, of every kind, with the commits
 * that carry its work in `rollback`: the recorded ones, then the derived
 * ones. The one reading the pull request gate, the git hooks, `kibi check`,
 * the stop hooks and signoff all share.
 */
export function openAssumptions(workspaceRoot: string): Assumption[] {
  const approvals = readWorkspaceApprovals(workspaceRoot);
  const recorded = readAssumptions(workspaceRoot)
    .filter((record) => {
      const id = record.requirementId;
      const status =
        id === undefined
          ? undefined
          : // rationale: `doubt: false` only skips work; the status is the same.
            // Stryker disable next-line BooleanLiteral,ObjectLiteral
            readEntitySummary(workspaceRoot, id, { doubt: false }).status;
      return (
        status !== "rejected" &&
        status !== "deprecated" &&
        assumptionWaiting(workspaceRoot, record, approvals) &&
        !assumedMoveUndone(workspaceRoot, record) &&
        !assumptionReversed(workspaceRoot, record)
      );
    })
    .map((record) => withRollback(workspaceRoot, record));
  return [...recorded, ...derivedAssumptions(workspaceRoot)];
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
  const kept =
    record.snapshotBlob === undefined
      ? ""
      : " (putting the copy back does not close the assumption: only the person's answer, or a full reversal by revert, does)";
  return `${rollbackSteps(record)}${kept}`;
}

function rollbackSteps(record: Assumption): string {
  if (record.undo !== undefined) return record.undo;
  if (record.rollback.length === 0) return "undo the uncommitted edit";
  // Kibi derives an unapproved requirement's commits itself; a record read
  // without the workspace names commits nothing has checked.
  return record.kind === UNAPPROVED_REQUIREMENT_KIND
    ? `git revert ${record.rollback.join(" ")}`
    : "Kibi cannot tell which commits are the work, so it names none";
}

/** What a record is about: its requirement, or the change it names. */
export function assumptionSubject(record: Assumption): string {
  const move = assumedMove(record);
  if (record.kind === LEVEL_KIND)
    return `Kibi level ${move?.from} to ${move?.to}`;
  const id = record.requirementId as string;
  if (record.kind === EVIDENCE_KIND && move !== undefined)
    return `${id} required_evidence ${move.from} to ${move.to}`;
  const proposed = record.change?.proposedStatement;
  if (record.kind === SUPERSEDE_KIND && isText(proposed))
    return `${id} proposed as "${proposed.replace(/\s+/g, " ").trim()}"`;
  return record.kind === RULE_CHANGE_KIND ? `${id} changed by an edit` : id;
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
  return `${assumptionSubject(record)}${where}${behind}. Question: ${record.question} Recommendation: ${record.recommendation} Roll back: ${assumptionRollbackText(record)}.`;
}

/**
 * What an agent does about a conflict only the person can decide: it goes on
 * with the side it recommends and asks at the end.
 */
export const ASSUME_AND_CARRY_ON =
  'Do not stop to wait for the answer: pick the side you recommend (keep the code, or make the requested change), record it with kb_review_firm_edit verdict "assumption" (side keep_code or make_change, conflictQuestion: your question, note: your recommendation, leave rollback out: Kibi works out how to undo your work), carry on, and end your final message with the question. Prefer keeping the code when the change would undo a security or data-safety choice.';

/** How the person answers an open assumption. */
export const ASSUMPTION_ANSWER_STEPS =
  "To confirm one, record verdict \"holds\" with kb_review_firm_edit and the person's words where the rule stays, or supersede the requirement with kb_supersede citing them; record their words on a Kibi level or required_evidence change with kibi signoff --approve; approve an unapproved requirement by recording origin.approved_by; to reverse one, roll its work back. Where Kibi kept a copy of the file, putting that copy back does not close the assumption: only the person's answer, or a full reversal by revert, does.";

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
  /(?:^|[_.:])(?:create_pull_request|mark_pull_request_ready_for_review|mark_ready_for_review|pull_request_ready)$/;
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
