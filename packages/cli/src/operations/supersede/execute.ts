/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { InputError } from "../../cli-errors.js";
import { syncCommand } from "../../commands/sync.js";
import {
  settledInput,
  withReadings,
} from "../../public/operations/input-forms.js";
import { assertCallHoldsNoSecret } from "../../public/operations/input-recovery.js";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import { quotable } from "../../public/operations/secret-echo.js";
import type { OperationResult } from "../../public/operations/types.js";
import { similarWarnings } from "../mutation/quality-warnings.js";
import { similarRequirementIds } from "../mutation/similar-requirements.js";
import { executeApplyPlan } from "../planning/apply-plan.js";
import { normalizeSupersedeInput } from "./input.js";
import {
  type SupersedeInput,
  type SupersedePlan,
  buildSupersedePlan,
} from "./plan.js";

export type SupersedeOutcome = "plan_returned" | "plan_applied" | "dry_run";

export type SupersedePayload = {
  readonly outcome: SupersedeOutcome;
  readonly from: string;
  readonly to: string;
  readonly planHash: string;
  /** ready: the plan applies with approvedPlanHash; blocked: diagnostics say why not. */
  readonly status: "ready" | "blocked";
  readonly plan: SupersedePlan;
  readonly diagnostics: readonly string[];
  readonly written: boolean;
  readonly skippedEffects?: readonly string[];
  readonly applied?: Readonly<Record<string, unknown>>;
  /** What to check about the applied replacement; never a refusal. */
  readonly warnings?: readonly string[];
  readonly nextActions: readonly Readonly<Record<string, unknown>>[];
};

function summary(plan: SupersedePlan): string {
  const report = plan.supersede;
  return `${report.movedLinks.length} link(s) move, ${report.factsCloned.length} fact(s) carry over, ${report.testsToReprove.length} test(s) to prove again, ${report.sourceTags.length} source line(s) tag ${report.from}`;
}

/**
 * A plan applies without the source-first refresh of a symbol's coordinates,
 * so a symbol it re-pointed is placed nowhere until the store is compiled
 * again: compile it now, as the next kibi sync would. Returns why that did not
 * work, or undefined (also when the plan re-points no symbol).
 */
export async function compileAfterSymbolRepoint(
  plan: SupersedePlan,
  context: OperationContext,
): Promise<string | undefined> {
  if (!plan.steps.some((step) => step.type === "symbol")) return undefined;
  return syncCommand({ workspaceRoot: context.workspaceRoot }).then(
    (sync) =>
      sync.success ? undefined : "kibi sync did not complete successfully",
    (error: unknown) =>
      error instanceof Error ? error.message : String(error),
  );
}

/**
 * The current requirements the replacement may repeat. It advises a write that
 * is already applied, so a failed read leaves the list out.
 */
async function similarToReplacement(
  input: SupersedeInput,
  context: OperationContext,
): Promise<string[]> {
  if (context.prolog === undefined) return [];
  return similarWarnings(
    {
      id: input.to,
      prolog: context.prolog,
      relationships: [{ type: "supersedes", to: input.from }],
      similar: (statement) =>
        similarRequirementIds(statement, context.workspaceRoot),
    },
    input.statement,
  ).catch((): string[] => []);
}

/**
 * kb_supersede: replace one requirement with another in two calls. Without
 * approvedPlanHash it returns the plan and writes nothing. With it, the plan
 * is recomputed against the live KB and applied through kb_apply_plan's
 * all-or-nothing journaled commit; a stale or different hash writes nothing.
 */
export async function executeSupersede(
  given: SupersedeInput,
  context: OperationContext,
): Promise<OperationResult<SupersedePayload>> {
  // Judged as sent and first, so no later answer repeats a secret value.
  assertCallHoldsNoSecret("kb_supersede", given);
  const normalized = normalizeSupersedeInput(
    given as unknown as Record<string, unknown>,
  );
  const input = settledInput<SupersedeInput>(normalized);
  const result = await supersede(input, context);
  return withReadings(result, normalized.applied, input);
}

async function supersede(
  input: SupersedeInput,
  context: OperationContext,
): Promise<OperationResult<SupersedePayload>> {
  if (input.approvedPlanHash !== undefined && input.dryRun === true)
    throw new InputError(
      "SUPERSEDE_DRY_RUN_WITH_HASH",
      "kb_supersede: dryRun and approvedPlanHash cannot be combined. Omit approvedPlanHash to preview the plan, or omit dryRun to apply it. Nothing was written.",
    );
  const plan = await buildSupersedePlan(input, context);
  const base = {
    from: input.from,
    to: input.to,
    planHash: plan.planHash,
    status: plan.status as "ready" | "blocked",
    plan,
    diagnostics: plan.diagnostics,
  };
  if (input.approvedPlanHash === undefined) {
    const { approvedPlanHash: _unused, dryRun: _dry, ...planInput } = input;
    const ready = plan.status === "ready";
    const payload: SupersedePayload = {
      outcome: input.dryRun === true ? "dry_run" : "plan_returned",
      ...base,
      written: false,
      skippedEffects: ["kb-write", "workspace-write"],
      nextActions: ready
        ? [
            {
              operation: "kb_supersede",
              input: { ...planInput, approvedPlanHash: plan.planHash },
              reason: `Review the plan (${summary(plan)}), then repeat this call with approvedPlanHash to apply it all-or-nothing.`,
              required: true,
            },
          ]
        : [
            {
              operation: "kb_supersede",
              reason: `The plan is blocked: ${plan.diagnostics.join("; ")}. Fix what it names and call kb_supersede again.`,
              required: true,
            },
          ],
    };
    return {
      content: [
        {
          type: "text",
          text: `kb_supersede ${input.from} -> ${input.to}: ${ready ? "plan ready" : "plan blocked"} (${summary(plan)}). Nothing was written.`,
        },
      ],
      structuredContent: payload,
    };
  }
  if (input.approvedPlanHash.toLowerCase() !== plan.planHash)
    throw new InputError(
      "SUPERSEDE_PLAN_HASH_MISMATCH",
      `kb_supersede: approvedPlanHash ${String(quotable(input.approvedPlanHash)).slice(0, 12)} does not match the current plan ${plan.planHash.slice(0, 12)} for ${input.from} -> ${input.to}. The KB, the sources or the input changed since that plan was returned. Call kb_supersede without approvedPlanHash, review the new plan, and approve its planHash. Nothing was written.`,
    );
  if (plan.status !== "ready")
    throw new InputError(
      "SUPERSEDE_PLAN_BLOCKED",
      `kb_supersede: the plan for ${input.from} -> ${input.to} is blocked and cannot be applied: ${plan.diagnostics.join("; ")}. Nothing was written.`,
    );
  const applied = await executeApplyPlan(
    { plan, approvedPlanHash: plan.planHash },
    context,
  );
  const result = applied.structuredContent as unknown as Readonly<
    Record<string, unknown>
  >;
  const placementFailure = await compileAfterSymbolRepoint(plan, context);
  const warnings = await similarToReplacement(input, context);
  const payload: SupersedePayload = {
    outcome: "plan_applied",
    ...base,
    written: true,
    applied: result,
    ...(warnings.length === 0 ? {} : { warnings }),
    nextActions: [
      ...(placementFailure === undefined
        ? []
        : [
            {
              operation: "kibi sync",
              reason: `The re-pointed symbols have no coordinates until the store is compiled again (${placementFailure}). Run kibi sync --refresh-symbol-coordinates.`,
              required: true,
            },
          ]),
      {
        operation: "kb_check",
        input: { changed: true },
        reason: `Confirm the ${plan.supersede.reviewRequired.length} moved link(s) and scenario(s) still do what ${input.to} says, then prove the tests again with kibi prove --requirement ${input.to}.`,
        required: true,
      },
    ],
  };
  return {
    content: [
      {
        type: "text",
        text: `kb_supersede ${input.from} -> ${input.to}: applied plan ${plan.planHash.slice(0, 12)} (${summary(plan)}).`,
      },
    ],
    structuredContent: payload,
  };
}
