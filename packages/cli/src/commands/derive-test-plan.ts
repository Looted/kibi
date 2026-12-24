/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { prepareOperationInput } from "../cli-validate.js";
import {
  type OperationRuntime,
  executeOperation,
} from "../public/operations/runtime-types.js";
import { testPlanRoute } from "../public/operations/specs/test-plan.js";
import { createCliRuntime } from "../runtime/cli-runtime.js";

export interface DeriveTestPlanCommandOptions {
  lang?: string;
  limit?: string;
  offset?: string;
  uncoveredOnly?: boolean;
  json?: boolean;
}

/** The number a flag spells; other text is kept so validation names it. */
function integerFlag(value: string | undefined): number | string | undefined {
  if (value === undefined) return undefined;
  return /^-?\d+$/.test(value) ? Number(value) : value;
}

export async function deriveTestPlanCommand(
  entityId: string,
  options: DeriveTestPlanCommandOptions,
  runtime: OperationRuntime = createCliRuntime({}),
): Promise<{ exitCode: number }> {
  const prepared = prepareOperationInput(
    {
      entityId,
      language: options.lang?.toLowerCase(),
      limit: integerFlag(options.limit),
      offset: integerFlag(options.offset),
      uncoveredOnly: options.uncoveredOnly,
    },
    testPlanRoute.businessInputSchema,
  );
  if (!prepared.valid) {
    for (const error of prepared.errors) {
      console.error(`Error: ${error}`);
    }
    return { exitCode: 2 };
  }
  const { structuredContent: plan } = await executeOperation(
    runtime,
    {
      name: "kb_model",
      effects: ["kb-read"],
      requiresProlog: true,
      execute: testPlanRoute.execute,
    },
    prepared.businessInput as { entityId: string },
  );
  if (plan === undefined) throw new Error("The test plan came back empty");

  if (options.json) {
    console.log(JSON.stringify(plan, null, 2));
    return { exitCode: 0 };
  }
  const { summary } = plan;
  console.log(
    `Test plan (${plan.version}) for ${plan.entityId} [${plan.entityType}]`,
  );
  console.log(
    `Obligations: ${summary.totalObligations} total (${summary.coveredCount} covered, ${summary.uncoveredCount} uncovered, ${summary.waivedCount} waived, ${summary.unspecifiedCount} unspecified)`,
  );
  console.log(`Forbidden mocks: ${plan.forbiddenMockSymbols.length} symbol(s)`);
  console.log(
    `kb_upsert specs: ${plan.upsertSpecs.length}, template: ${plan.template.filename} (${plan.template.framework})`,
  );
  if (plan.pagination.hasMore) {
    console.log(
      `More obligations: --offset ${plan.pagination.offset + plan.obligations.length}`,
    );
  }
  return { exitCode: 0 };
}
