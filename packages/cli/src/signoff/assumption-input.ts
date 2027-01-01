import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { rollbackRefusal } from "@getkibi/agent-core/assumption-rollback";
import {
  ASSUMPTION_VERSION,
  type Assumption,
  type AssumptionSide,
  EVIDENCE_KIND,
  LEVEL_KIND,
  SUPERSEDE_KIND,
  assumptionPath,
  serializeAssumption,
} from "@getkibi/agent-core/assumptions";
import { gitText } from "@getkibi/agent-core/default-branch";
import { firmEditStatementHash } from "@getkibi/agent-core/firm-edit-review";
import { InputError } from "../cli-errors.js";
import { assertNoCredentialValue } from "../credential-values.js";
import {
  isCurrentFirmRequirement,
  requirementStatement,
} from "../public/impact/firm-edit-gate.js";
import { readWorkspaceRequirement } from "../public/impact/requirement-statements.js";
import type { SignoffDecision } from "./model.js";

/**
 * `kibi signoff --assume`: record a choice the agent made where only the
 * person decides and no code edit carries it (a moved Kibi level, a lowered
 * `required_evidence`, a firm requirement it would supersede or restate) as an
 * open assumption. It approves and supersedes nothing: the commit goes
 * through with a warning, and no pull request opens until the person answers.
 */

export const ASSUME_INPUT_EXAMPLE =
  '{"assumptions":[{"kind":"evidence","requirementId":"REQ-...","from":"tested","to":"asserted","question":"...","recommendation":"...","rollback":[]}]}';

const KINDS = [LEVEL_KIND, EVIDENCE_KIND, SUPERSEDE_KIND];

function invalid(detail: string): InputError {
  return new InputError("VALIDATION_FAILED", detail);
}

function text(
  record: Record<string, unknown>,
  name: string,
  where: string,
  what: string,
): string {
  const value = record[name];
  const flat =
    typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  if (flat === "") throw invalid(`${where}.${name} is required: ${what}.`);
  return flat;
}

/** The decision of the change that a `level` or `evidence` entry records. */
function decisionNamed(
  decisions: readonly SignoffDecision[],
  entry: { kind: string; requirementId?: string; from: string; to: string },
  where: string,
): SignoffDecision {
  const found = decisions.find(
    (decision) =>
      decision.kind === entry.kind &&
      (decision.kind === "level" ||
        decision.requirementId === entry.requirementId) &&
      decision.from === entry.from &&
      decision.to === entry.to,
  );
  if (found === undefined)
    throw invalid(
      `${where} names no decision of this change: make the change first, then record it. ${
        decisions.length === 0
          ? "The change holds none."
          : `It holds: ${decisions
              .map((decision) =>
                decision.kind === "level"
                  ? `level ${decision.from} to ${decision.to}`
                  : `evidence ${decision.requirementId} ${decision.from} to ${decision.to}`,
              )
              .join("; ")}.`
      }`,
    );
  return found;
}

/** The workspace's statement of a requirement; refused when it is unknown. */
function statementOf(
  workspaceRoot: string,
  requirementId: string,
  where: string,
): { statement: string; firm: boolean } {
  const requirement = /^REQ-[A-Za-z0-9._-]+$/.test(requirementId)
    ? readWorkspaceRequirement(workspaceRoot, requirementId)
    : undefined;
  if (requirement === undefined)
    throw invalid(
      `${where}.requirementId ${requirementId} is not a requirement in .kb/requirements.`,
    );
  return {
    statement: requirementStatement(requirement),
    firm: isCurrentFirmRequirement(requirement),
  };
}

/** One assumption of an input, checked against the workspace. */
function assumptionOf(
  item: unknown,
  where: string,
  workspaceRoot: string,
  decisions: readonly SignoffDecision[],
  recordedAt: string,
): Assumption {
  if (item === null || typeof item !== "object" || Array.isArray(item))
    throw invalid(`${where} must be an object`);
  const fields = item as Record<string, unknown>;
  const kind = fields.kind;
  if (typeof kind !== "string" || !KINDS.includes(kind))
    throw invalid(
      `${where}.kind must be ${KINDS.join(", ")}; an edit that changes a firm rule is recorded with kibi review-firm-edit (verdict changes).`,
    );
  const rollback = fields.rollback ?? [];
  if (
    !Array.isArray(rollback) ||
    !rollback.every((commit) => typeof commit === "string" && commit !== "")
  )
    throw invalid(`${where}.rollback must list commits`);
  const refusal = rollbackRefusal(workspaceRoot, rollback);
  if (refusal !== undefined) throw invalid(`${where}: ${refusal}.`);
  const head = gitText(workspaceRoot, ["rev-parse", "--verify", "-q", "HEAD"]);
  const common = {
    ...(head ? { recordedHead: head } : {}),
    version: ASSUMPTION_VERSION,
    kind,
    question: text(
      fields,
      "question",
      where,
      "the question the person has to answer",
    ),
    recommendation: text(
      fields,
      "recommendation",
      where,
      "what you recommend and did",
    ),
    rollback: rollback as string[],
    recordedAt,
  } as const;
  if (kind === SUPERSEDE_KIND) {
    const requirementId = text(fields, "requirementId", where, "the rule");
    const { statement, firm } = statementOf(
      workspaceRoot,
      requirementId,
      where,
    );
    if (!firm)
      throw invalid(
        `${where}: ${requirementId} is not a current firm requirement, so supersede or restate it directly.`,
      );
    const side = fields.side;
    if (side !== "keep_code" && side !== "make_change")
      throw invalid(`${where}.side must be keep_code or make_change`);
    return {
      ...common,
      requirementId,
      statementHash: firmEditStatementHash(statement),
      side: side as AssumptionSide,
      change: {
        proposedStatement: text(
          fields,
          "proposedStatement",
          where,
          "the statement you would record",
        ),
      },
    };
  }
  const requirementId =
    kind === EVIDENCE_KIND
      ? text(fields, "requirementId", where, "the requirement")
      : undefined;
  const move = {
    from: text(fields, "from", where, "the value before the change"),
    to: text(fields, "to", where, "the value the change sets"),
  };
  decisionNamed(
    decisions,
    {
      kind,
      ...(requirementId === undefined ? {} : { requirementId }),
      ...move,
    },
    where,
  );
  return {
    ...common,
    ...(requirementId === undefined
      ? {}
      : {
          requirementId,
          statementHash: firmEditStatementHash(
            statementOf(workspaceRoot, requirementId, where).statement,
          ),
        }),
    side: "make_change",
    change: move,
  };
}

/** The assumptions an input records, validated against the workspace. */
export function parseAssumptionsInput(
  raw: string,
  workspaceRoot: string,
  decisions: readonly SignoffDecision[],
  now: Date,
): Assumption[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw invalid(
      `Assumptions input is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const list = (parsed as { assumptions?: unknown } | null)?.assumptions;
  if (!Array.isArray(list) || list.length === 0)
    throw invalid(`Assumptions input must be ${ASSUME_INPUT_EXAMPLE}`);
  return list.map((item, index) =>
    assumptionOf(
      item,
      `assumptions[${index}]`,
      workspaceRoot,
      decisions,
      now.toISOString(),
    ),
  );
}

/** Write each assumption to its file; returns the repo-relative paths. */
export function writeAssumptions(
  workspaceRoot: string,
  assumptions: readonly Assumption[],
): string[] {
  assertNoCredentialValue({ assumptions });
  return assumptions.map((assumption) => {
    // A validated assumption always yields a path.
    const relative = assumptionPath(
      assumption.requirementId,
      assumption.kind,
      "",
      "",
      assumption.change,
    ) as string;
    const absolute = path.join(workspaceRoot, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, serializeAssumption(assumption));
    return relative;
  });
}
