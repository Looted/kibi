import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

/**
 * Decision approvals: the person's recorded answer to a decision only they
 * make, a change of the Kibi level or a lowered `required_evidence`, one
 * tracked JSON file per decision under `.kb/decision-approvals/`. The commit
 * gate and the open assumptions read them.
 */

export const DECISION_APPROVALS_DIR = ".kb/decision-approvals";

export const DECISION_APPROVAL_VERSION = 1;

export type DecisionKind = "level" | "evidence";

/** What an approval matches: the kind, the requirement and both ends of the move. */
export type DecisionKey = Readonly<{
  kind: DecisionKind;
  requirementId?: string;
  from: string;
  to: string;
}>;

export type DecisionApproval = DecisionKey &
  Readonly<{
    version: typeof DECISION_APPROVAL_VERSION;
    approvedBy: string;
    /** The person's own words that approved the change, quoted. */
    ref: string;
    recordedAt: string;
  }>;

export const DECISION_REQUIREMENT_ID = /^REQ-[A-Za-z0-9._-]+$/;

/** Whether an approval answers the decision with this key. */
export function approvalMatches(
  approval: DecisionKey,
  key: DecisionKey,
): boolean {
  return (
    approval.kind === key.kind &&
    approval.requirementId === key.requirementId &&
    approval.from === key.from &&
    approval.to === key.to
  );
}

/** The approval a file holds; undefined when it is not a well-formed one. */
export function parseDecisionApproval(
  text: string | undefined,
): DecisionApproval | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text as string);
  } catch {
    return undefined;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return undefined;
  const fields = value as Record<string, unknown>;
  const text_ = (name: string): string | undefined =>
    typeof fields[name] === "string" && (fields[name] as string).trim() !== ""
      ? (fields[name] as string)
      : undefined;
  const { kind } = fields;
  const requirementId = text_("requirementId");
  const from = text_("from");
  const to = text_("to");
  const approvedBy = text_("approvedBy");
  const ref = text_("ref");
  const recordedAt = text_("recordedAt");
  if (
    fields.version !== DECISION_APPROVAL_VERSION ||
    (kind !== "level" && kind !== "evidence") ||
    (kind === "evidence" &&
      (requirementId === undefined ||
        !DECISION_REQUIREMENT_ID.test(requirementId))) ||
    from === undefined ||
    to === undefined ||
    approvedBy === undefined ||
    ref === undefined ||
    recordedAt === undefined
  )
    return undefined;
  return {
    version: DECISION_APPROVAL_VERSION,
    kind,
    ...(kind === "evidence" ? { requirementId: requirementId as string } : {}),
    from,
    to,
    approvedBy,
    ref,
    recordedAt,
  };
}

/**
 * The approvals under `.kb/decision-approvals/` that `names` lists, each read
 * with `read`; a file that is not a well-formed approval is skipped.
 */
export function readApprovals(
  names: readonly string[],
  read: (name: string) => string | undefined,
): DecisionApproval[] {
  const approvals: DecisionApproval[] = [];
  for (const name of [...names].sort()) {
    if (!name.endsWith(".json")) continue;
    const approval = parseDecisionApproval(read(name));
    if (approval !== undefined) approvals.push(approval);
  }
  return approvals;
}

/** The approvals in the workspace's `.kb/decision-approvals/`, in file order. */
export function readWorkspaceApprovals(
  workspaceRoot: string,
): DecisionApproval[] {
  let names: string[];
  try {
    names = readdirSync(path.join(workspaceRoot, DECISION_APPROVALS_DIR));
  } catch {
    return [];
  }
  return readApprovals(names, (name) => {
    try {
      return readFileSync(
        path.join(workspaceRoot, DECISION_APPROVALS_DIR, name),
        "utf8",
      );
    } catch {
      return undefined;
    }
  });
}
