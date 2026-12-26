import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  DECISION_APPROVALS_DIR,
  DECISION_APPROVAL_VERSION,
  type DecisionApproval,
  type DecisionKey,
  DECISION_REQUIREMENT_ID as REQUIREMENT_ID,
  approvalMatches,
  readApprovals,
} from "@getkibi/agent-core/decision-approvals";
import { InputError } from "../cli-errors.js";
import { assertNoCredentialValue } from "../credential-values.js";
import type { SignoffDecision } from "./model.js";

export {
  DECISION_APPROVALS_DIR,
  DECISION_APPROVAL_VERSION,
  type DecisionApproval,
  type DecisionKey,
  type DecisionKind,
  approvalMatches,
  parseDecisionApproval,
  readApprovals,
  readWorkspaceApprovals,
} from "@getkibi/agent-core/decision-approvals";

/**
 * Decision approvals: the person's recorded answer to a decision only they
 * make, a change of the Kibi level or a lowered `required_evidence`. The
 * agent records the person's stated answer with their own words quoted (the
 * trust model of `origin.ref` and `origin.approved_by`), one tracked JSON file
 * per decision under `.kb/decision-approvals/`. `kibi check --staged` blocks
 * the commit of such a change until a staged or committed approval matches it,
 * unless an open assumption records it for the person to decide before the
 * pull request.
 */

/** Placeholders the agent replaces with the person's name and words. */
export const APPROVED_BY_PLACEHOLDER = "<the person's name>";
export const REF_PLACEHOLDER = "<the person's own words, quoted>";

/** The key of a signoff decision. */
export function decisionKeyOf(decision: SignoffDecision): DecisionKey {
  return decision.kind === "level"
    ? { kind: "level", from: decision.from, to: decision.to }
    : {
        kind: "evidence",
        requirementId: decision.requirementId,
        from: decision.from,
        to: decision.to,
      };
}

/** The approval that answers a decision, if one is recorded. */
export function approvalFor(
  approvals: readonly DecisionApproval[],
  decision: SignoffDecision,
): DecisionApproval | undefined {
  const key = decisionKeyOf(decision);
  return approvals.find((approval) => approvalMatches(approval, key));
}

/** The repo-relative path of the record that answers a decision. */
export function decisionApprovalPath(key: DecisionKey): string {
  const digest = createHash("sha256")
    .update(`${key.kind}\0${key.requirementId ?? ""}\0${key.from}\0${key.to}`)
    .digest("hex")
    .slice(0, 16);
  const name =
    key.kind === "level" ? "level" : `evidence-${key.requirementId ?? ""}`;
  return `${DECISION_APPROVALS_DIR}/${name}--${digest}.json`;
}

export function serializeDecisionApproval(approval: DecisionApproval): string {
  return `${JSON.stringify(approval, null, 2)}\n`;
}

/**
 * The approvals in the Git index (committed or staged), read with `git`.
 * `git` runs a command in the workspace and returns its stdout.
 */
export function readIndexApprovals(
  git: (args: readonly string[]) => string,
): DecisionApproval[] {
  let names: string[];
  try {
    names = git(["ls-files", "--", DECISION_APPROVALS_DIR]).split("\n");
  } catch {
    return [];
  }
  return readApprovals(names, (name) => {
    try {
      return git(["show", `:${name}`]);
    } catch {
      return undefined;
    }
  });
}

function invalid(detail: string): InputError {
  return new InputError("VALIDATION_FAILED", detail);
}

/** The input of one approval, with the decision's fields filled in. */
export function decisionApprovalInput(
  decision: SignoffDecision,
): Record<string, string> {
  return {
    ...decisionKeyOf(decision),
    approvedBy: APPROVED_BY_PLACEHOLDER,
    ref: REF_PLACEHOLDER,
  };
}

function requiredText(
  record: Record<string, unknown>,
  name: string,
  where: string,
  placeholder?: string,
): string {
  const value = record[name];
  const text =
    typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (text === "" || text === placeholder)
    throw invalid(
      `${where}.${name} is required: ${
        name === "approvedBy"
          ? "the name of the person who approved the change"
          : name === "ref"
            ? "the person's own words that approved it, quoted"
            : "the value of the decision"
      }. Ask the person; never write it for them.`,
    );
  return text;
}

/** The approvals an input records, validated: none is written from a guess. */
export function parseDecisionApprovalsInput(
  raw: string,
  now: Date,
): DecisionApproval[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw invalid(
      `Approvals input is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const list = Array.isArray(parsed)
    ? parsed
    : (parsed as { approvals?: unknown } | null)?.approvals;
  if (!Array.isArray(list) || list.length === 0)
    throw invalid(
      'Approvals input must be {"approvals":[...]} or an array with at least one approval',
    );
  return list.map((item, index) => {
    const where = `approvals[${index}]`;
    if (item === null || typeof item !== "object" || Array.isArray(item))
      throw invalid(`${where} must be an object`);
    const record = item as Record<string, unknown>;
    const { kind } = record;
    if (kind !== "level" && kind !== "evidence")
      throw invalid(`${where}.kind must be level or evidence`);
    const requirementId =
      kind === "evidence"
        ? requiredText(record, "requirementId", where)
        : undefined;
    if (requirementId !== undefined && !REQUIREMENT_ID.test(requirementId))
      throw invalid(
        `${where}.requirementId must be a requirement id (REQ-...)`,
      );
    return {
      version: DECISION_APPROVAL_VERSION,
      kind,
      ...(requirementId === undefined ? {} : { requirementId }),
      from: requiredText(record, "from", where),
      to: requiredText(record, "to", where),
      approvedBy: requiredText(
        record,
        "approvedBy",
        where,
        APPROVED_BY_PLACEHOLDER,
      ),
      ref: requiredText(record, "ref", where, REF_PLACEHOLDER),
      recordedAt: now.toISOString(),
    };
  });
}

/** Write each approval to its file; returns the repo-relative paths. */
export function writeDecisionApprovals(
  workspaceRoot: string,
  approvals: readonly DecisionApproval[],
): string[] {
  assertNoCredentialValue({ approvals });
  const written: string[] = [];
  for (const approval of approvals) {
    const relative = decisionApprovalPath(approval);
    const absolute = path.join(workspaceRoot, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, serializeDecisionApproval(approval));
    written.push(relative);
  }
  return written;
}
