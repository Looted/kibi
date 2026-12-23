/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { OperationError } from "../../../cli-errors.js";
import {
  type ForbiddenMockSymbol,
  TEST_PLAN_LANGUAGES,
  type TestPlanLanguage,
  type TestPlanResult,
  deriveTestPlan,
} from "../../../operations/test-plan/derive-test-plan.js";
import type {
  EngineRpcMethod,
  EngineRpcParams,
  EngineRpcResult,
  RpcEntityRecord,
} from "../../../prolog/rpc-protocol.js";
import type { OperationContext, PrologPort } from "../runtime-types.js";
import type { OperationResult } from "../types.js";

export type DeriveTestPlanArgs = {
  readonly entityId: string;
  readonly language?: TestPlanLanguage;
  readonly limit?: number;
  readonly offset?: number;
  readonly uncoveredOnly?: boolean;
};

/** The one engine method planning needs. */
type TestPlanProlog = Pick<PrologPort, "rpc">;

export type TestPlanContext = Readonly<{
  prolog?: TestPlanProlog;
  ensureProlog?: () => Promise<TestPlanProlog | undefined>;
}>;

/** Page sizes of the RPC server: links per call, and entities per batch. */
const RELATIONSHIP_PAGE = 5000;
const ENTITY_BATCH = 1000;

/** One typed RPC call; a failure is an error, never an empty answer. */
async function call<M extends EngineRpcMethod>(
  prolog: TestPlanProlog,
  method: M,
  params: EngineRpcParams<M>,
): Promise<EngineRpcResult<M>> {
  if (prolog.rpc === undefined) {
    throw new OperationError(
      "RPC_UNAVAILABLE",
      "This Kibi runtime cannot make typed engine calls",
    );
  }
  const response = await prolog.rpc(method, params);
  if (!response.ok) {
    throw new OperationError(
      "RPC_FAILED",
      `Engine call ${method} failed (${response.error.code}): ${response.error.message}`,
    );
  }
  return response.result;
}

/** Every production symbol linked to the entity, fetched in batches. */
async function forbiddenMockSymbols(
  prolog: TestPlanProlog,
  entityId: string,
  relationship: ForbiddenMockSymbol["relationship"],
): Promise<readonly ForbiddenMockSymbol[]> {
  const ids: string[] = [];
  for (let offset = 0; ; offset += RELATIONSHIP_PAGE) {
    const page = await call(prolog, "list_relationships", {
      type: relationship,
      to: entityId,
      limit: RELATIONSHIP_PAGE,
      offset,
    });
    ids.push(...page.relationships.map((link) => link.from));
    if (!page.hasMore) break;
  }

  const symbols = new Map<string, RpcEntityRecord>();
  for (let start = 0; start < ids.length; start += ENTITY_BATCH) {
    const page = await call(prolog, "list_entities", {
      ids: ids.slice(start, start + ENTITY_BATCH),
      limit: ENTITY_BATCH,
    });
    for (const entity of page.entities) symbols.set(entity.id, entity);
  }

  return ids.map((id) => {
    const symbol = symbols.get(id);
    if (symbol === undefined) {
      throw new OperationError(
        "SYMBOL_NOT_FOUND",
        `${id} has a ${relationship} link to ${entityId} but is not in the KB; run kb_check`,
      );
    }
    return {
      symbolId: id,
      name: String(symbol.props.title ?? id),
      sourceFile: String(symbol.props.sourceFile ?? symbol.props.source ?? ""),
      relationship,
    };
  });
}

export async function executeDeriveTestPlan(
  input: DeriveTestPlanArgs,
  context: TestPlanContext,
): Promise<OperationResult<TestPlanResult>> {
  const prolog = context.prolog ?? (await context.ensureProlog?.());
  if (prolog === undefined) {
    throw new Error("Test planning requires a Prolog runtime");
  }
  const { entityId } = input;
  const found = await call(prolog, "get_entity", {
    id: entityId,
    includeHeavy: false,
  });
  if (!found.found) {
    throw new OperationError(
      "ENTITY_NOT_FOUND",
      `Entity not found: ${entityId}`,
    );
  }
  const entityType = found.entity.type;
  if (entityType !== "req" && entityType !== "adr") {
    throw new OperationError(
      "UNSUPPORTED_ENTITY_TYPE",
      `A test plan is derived for a req or an adr; ${entityId} is a ${entityType}`,
    );
  }

  const report = await call(prolog, "derive_obligations", {
    entityId,
    limit: input.limit ?? 12,
    offset: input.offset ?? 0,
    uncoveredOnly: input.uncoveredOnly === true,
  });
  const symbols = await forbiddenMockSymbols(
    prolog,
    entityId,
    entityType === "adr" ? "constrained_by" : "implements",
  );
  const plan = deriveTestPlan({
    entityId,
    entityType,
    entityTitle: String(found.entity.props.title ?? entityId),
    entityStatus: String(found.entity.props.status ?? "active"),
    language: input.language ?? "typescript",
    obligationsReport: report,
    forbiddenMockSymbols: symbols,
  });
  const { summary } = plan;
  return {
    content: [
      {
        type: "text",
        text: `Test plan for ${entityId}: ${summary.uncoveredCount} of ${summary.totalObligations} obligations uncovered, ${plan.upsertSpecs.length} kb_upsert specs, ${symbols.length} symbols that must not be mocked.${
          plan.pagination.hasMore
            ? ` More obligations: call again with offset ${plan.pagination.offset + plan.obligations.length}.`
            : ""
        }`,
      },
    ],
    structuredContent: plan,
  };
}

/**
 * The `test-plan` mode of kb_model: its input and executor, shared by the CLI
 * command `kibi derive-test-plan`.
 */
export const testPlanRoute = {
  name: "kb_model_test_plan",
  businessInputSchema: {
    type: "object",
    required: ["entityId"],
    properties: {
      entityId: {
        type: "string",
        minLength: 1,
        description: "test-plan: req or adr id.",
      },
      language: {
        type: "string",
        enum: TEST_PLAN_LANGUAGES,
        description: "test-plan: language (default typescript).",
      },
      limit: {
        type: "integer",
        minimum: 1,
        maximum: 200,
        description: "test-plan: obligations per page (default 12).",
      },
      offset: {
        type: "integer",
        minimum: 0,
        description: "test-plan: obligation offset.",
      },
      uncoveredOnly: {
        type: "boolean",
        description: "test-plan: uncovered only.",
      },
    },
  },
  execute: executeDeriveTestPlan,
} as const;
