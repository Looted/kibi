/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import {
  type ForbiddenMockSymbol,
  type TestPlanLanguage,
  deriveTestPlan,
} from "../operations/test-plan/derive-test-plan.js";
import { escapeAtom } from "../prolog/codec.js";
import type {
  RpcDeriveObligationsResult,
  RpcEntityRecord,
  RpcRelationshipRecord,
} from "../prolog/rpc-protocol.js";
import { withAttachedBranchProlog } from "./discovery-shared.js";

export interface DeriveTestPlanCommandOptions {
  lang?: string;
  limit?: string;
  offset?: string;
  uncoveredOnly?: boolean;
  json?: boolean;
}

const VALID_LANGUAGES = new Set<TestPlanLanguage>([
  "typescript",
  "python",
  "rust",
  "prolog",
]);

async function callDaemonRpc<T>(
  prolog: { query: (goal: string) => Promise<{ success: boolean; bindings: Record<string, string>; error?: string }> },
  method: string,
  params: Record<string, unknown>,
): Promise<{ ok: true; result: T } | { ok: false; error: { message: string } }> {
  const payload = JSON.stringify({ method, params });
  const goal = `kibi_rpc_server:dispatch_rpc_json('${escapeAtom(payload)}', _Status, _Resp), with_output_to(string(Json), json:json_write_dict(current_output, _Resp, [width(0)]))`;
  const res = await prolog.query(goal);
  if (!res.success || !res.bindings.Json) {
    return { ok: false, error: { message: res.error ?? "RPC query failed" } };
  }
  const raw = res.bindings.Json.replace(/^"|"$/g, "").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  return JSON.parse(raw) as { ok: true; result: T } | { ok: false; error: { message: string } };
}

export async function deriveTestPlanCommand(
  entityId: string,
  options: DeriveTestPlanCommandOptions,
): Promise<{ exitCode: number }> {
  const lang = (options.lang ?? "typescript").toLowerCase() as TestPlanLanguage;
  if (!VALID_LANGUAGES.has(lang)) {
    console.error(
      `Error: Unsupported --lang "${options.lang}". Use typescript, python, rust, or prolog.`,
    );
    return { exitCode: 1 };
  }
  const limit = Number.parseInt(options.limit ?? "12", 10);
  const offset = Number.parseInt(options.offset ?? "0", 10);

  return withAttachedBranchProlog(async (prolog) => {
    const entityResp = await callDaemonRpc<
      { found: true; entity: RpcEntityRecord } | { found: false; entity: null }
    >(prolog, "get_entity", { id: entityId, includeHeavy: false });
    if (!entityResp.ok || !entityResp.result.found) {
      console.error(`Error: Entity not found: ${entityId}`);
      return { exitCode: 1 };
    }
    const entityType =
      entityResp.result.entity.type === "adr" ? "adr" : "req";

    const oblResp = await callDaemonRpc<RpcDeriveObligationsResult>(
      prolog,
      "derive_obligations",
      {
        entityId,
        limit: Number.isFinite(limit) ? limit : 12,
        offset: Number.isFinite(offset) ? offset : 0,
      },
    );
    if (!oblResp.ok) {
      console.error(`Error deriving obligations: ${oblResp.error.message}`);
      return { exitCode: 1 };
    }

    const relType = entityType === "adr" ? "constrained_by" : "implements";
    const relResp = await callDaemonRpc<{
      relationships: readonly RpcRelationshipRecord[];
    }>(prolog, "list_relationships", {
      type: relType,
      to: entityId,
      limit: 200,
      offset: 0,
    });
    const forbiddenMockSymbols: ForbiddenMockSymbol[] = [];
    if (relResp.ok) {
      for (const rel of relResp.result.relationships) {
        const symResp = await callDaemonRpc<
          { found: true; entity: RpcEntityRecord } | { found: false; entity: null }
        >(prolog, "get_entity", { id: rel.from, includeHeavy: false });
        if (symResp.ok && symResp.result.found) {
          const props = symResp.result.entity.props;
          forbiddenMockSymbols.push({
            symbolId: rel.from,
            name: String(props.title ?? rel.from),
            sourceFile: String(props.sourceFile ?? props.source ?? ""),
            relationship: relType,
          });
        }
      }
    }

    const plan = deriveTestPlan({
      entityId,
      entityType,
      language: lang,
      uncoveredOnly: options.uncoveredOnly === true,
      obligationsReport: oblResp.result,
      forbiddenMockSymbols,
    });

    if (options.json) {
      console.log(JSON.stringify(plan, null, 2));
    } else {
      console.log(
        `Test plan (${plan.version}) for ${plan.entityId} [${plan.entityType}]`,
      );
      console.log(
        `Obligations: ${plan.summary.totalObligations} total (${plan.summary.coveredCount} covered, ${plan.summary.uncoveredCount} uncovered, ${plan.summary.waivedCount} waived)`,
      );
      console.log(
        `Forbidden mocks: ${plan.forbiddenMockSymbols.length} symbol(s)`,
      );
      console.log(
        `Apply-plan batch entries: ${plan.applyPlanBatches.length}, template: ${plan.template.filename} (${plan.template.framework})`,
      );
    }
    return { exitCode: 0 };
  });
}
