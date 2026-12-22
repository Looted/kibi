/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import type {
  ObligationDimension,
  RpcDeriveObligationsResult,
  RpcTestObligation,
} from "../../prolog/rpc-protocol.js";

export const TEST_PLAN_VERSION = "kibi.test-plan.v1" as const;

export type TestPlanLanguage = "typescript" | "python" | "rust" | "prolog";

export type ForbiddenMockSymbol = Readonly<{
  symbolId: string;
  name: string;
  sourceFile: string;
  relationship: "implements" | "constrained_by";
}>;

export type ApplyPlanUpsertEntry = Readonly<{
  type: "scenario" | "test";
  id: string;
  properties: Readonly<Record<string, unknown>>;
  relationships: readonly Readonly<{
    type: string;
    from: string;
    to: string;
  }>[];
}>;

export type TestPlanTemplate = Readonly<{
  language: TestPlanLanguage;
  framework: "fast-check" | "hypothesis" | "proptest" | "plunit";
  filename: string;
  content: string;
}>;

export type TestPlanResult = Readonly<{
  version: typeof TEST_PLAN_VERSION;
  entityId: string;
  entityType: "req" | "adr";
  language: TestPlanLanguage;
  summary: Readonly<{
    totalObligations: number;
    coveredCount: number;
    uncoveredCount: number;
    waivedCount: number;
    previewLimitReached: boolean;
    byDimension: Readonly<Record<ObligationDimension, number>>;
  }>;
  pagination: Readonly<{
    offset: number;
    limit: number;
    hasMore: boolean;
  }>;
  obligations: readonly RpcTestObligation[];
  forbiddenMockSymbols: readonly ForbiddenMockSymbol[];
  applyPlanBatches: readonly ApplyPlanUpsertEntry[];
  template: TestPlanTemplate;
}>;

export type DeriveTestPlanInput = Readonly<{
  entityId: string;
  entityType: "req" | "adr";
  language?: TestPlanLanguage;
  uncoveredOnly?: boolean;
  obligationsReport: RpcDeriveObligationsResult;
  forbiddenMockSymbols: readonly ForbiddenMockSymbol[];
}>;

function slugifyId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function buildApplyPlanBatches(
  entityId: string,
  obligations: readonly RpcTestObligation[],
): readonly ApplyPlanUpsertEntry[] {
  const entries: ApplyPlanUpsertEntry[] = [];
  const baseSlug = slugifyId(entityId.replace(/^(REQ|ADR)-/i, ""));
  const testId = `TEST-${baseSlug}-obligations`;

  for (const obl of obligations) {
    if (obl.coverage === "covered" || obl.coverage === "waived") continue;
    const oblSuffix = obl.obligationId.replace(/^OBL-/i, "").toLowerCase();
    const scenId = `SCEN-${baseSlug}-${oblSuffix}`;
    entries.push({
      type: "scenario",
      id: scenId,
      properties: {
        title: `${obl.dimension}: ${obl.description}`,
        status: "draft",
        expects: obl.predicted === "rejection" ? "rejection" : "success",
      },
      relationships: [
        { type: "specified_by", from: entityId, to: scenId },
        { type: "verified_by", from: scenId, to: testId },
      ],
    });
  }

  if (entries.length > 0) {
    entries.push({
      type: "test",
      id: testId,
      properties: {
        title: `Derived obligation tests for ${entityId}`,
        status: "active",
      },
      relationships: [{ type: "validates", from: testId, to: entityId }],
    });
  }

  return entries;
}

function renderTemplate(
  entityId: string,
  entityType: "req" | "adr",
  language: TestPlanLanguage,
  obligations: readonly RpcTestObligation[],
  forbiddenMocks: readonly ForbiddenMockSymbol[],
): TestPlanTemplate {
  const slug = slugifyId(entityId);
  const forbiddenComment =
    forbiddenMocks.length > 0
      ? forbiddenMocks.map((s) => `${s.name} (${s.sourceFile})`).join(", ")
      : "none";

  if (language === "python") {
    const cases = obligations
      .map(
        (o) =>
          `# ${o.obligationId} [${o.dimension}] (${o.predicted}): ${o.description}`,
      )
      .join("\n");
    return {
      language,
      framework: "hypothesis",
      filename: `test_${slug.replace(/-/g, "_")}.py`,
      content: [
        `"""Derived test plan for ${entityId} (${entityType}).`,
        `Forbidden mocks (must execute real code): ${forbiddenComment}`,
        `"""`,
        `from hypothesis import given, strategies as st`,
        ``,
        cases || `# No uncovered obligations for ${entityId}`,
        ``,
        `@given(st.integers())`,
        `def test_${slug.replace(/-/g, "_")}_obligations(value: int) -> None:`,
        `    assert value == value  # Replace with real assertion against ${entityId}`,
        ``,
      ].join("\n"),
    };
  }

  if (language === "rust") {
    const cases = obligations
      .map(
        (o) =>
          `// ${o.obligationId} [${o.dimension}] (${o.predicted}): ${o.description}`,
      )
      .join("\n");
    return {
      language,
      framework: "proptest",
      filename: `${slug.replace(/-/g, "_")}_test.rs`,
      content: [
        `// Derived test plan for ${entityId} (${entityType})`,
        `// Forbidden mocks (must execute real code): ${forbiddenComment}`,
        `use proptest::prelude::*;`,
        ``,
        cases || `// No uncovered obligations for ${entityId}`,
        ``,
        `proptest! {`,
        `    #[test]`,
        `    fn ${slug.replace(/-/g, "_")}_obligations(input in any::<i64>()) {`,
        `        prop_assert_eq!(input, input); // Replace with real assertion against ${entityId}`,
        `    }`,
        `}`,
        ``,
      ].join("\n"),
    };
  }

  if (language === "prolog") {
    const cases = obligations
      .map(
        (o) =>
          `% ${o.obligationId} [${o.dimension}] (${o.predicted}): ${o.description}`,
      )
      .join("\n");
    return {
      language,
      framework: "plunit",
      filename: `${slug.replace(/-/g, "_")}.plt`,
      content: [
        `% Derived test plan for ${entityId} (${entityType})`,
        `% Forbidden mocks (must execute real code): ${forbiddenComment}`,
        `:- begin_tests(${slug.replace(/-/g, "_")}).`,
        ``,
        cases || `% No uncovered obligations for ${entityId}`,
        ``,
        `test(obligations_hold) :-`,
        `    assertion(true). % Replace with real predicate check for ${entityId}`,
        ``,
        `:- end_tests(${slug.replace(/-/g, "_")}).`,
        ``,
      ].join("\n"),
    };
  }

  // Default: TypeScript with fast-check + Kibi case witness / architectural certificate hook
  const cases = obligations
    .map(
      (o) =>
        `  // ${o.obligationId} [${o.dimension}] (${o.predicted}): ${o.description}`,
    )
    .join("\n");
  return {
    language: "typescript",
    framework: "fast-check",
    filename: `${slug}.test.ts`,
    content: [
      `// Derived test plan for ${entityId} (${entityType})`,
      `// Forbidden mocks (must execute real code): ${forbiddenComment}`,
      ["import { describe, expect, test } ", "from ", '"bun:test";'].join(""),
      ["import fc ", "from ", '"fast-check";'].join(""),
      ``,
      `describe("${entityId} derived obligations", () => {`,
      cases || `  // No uncovered obligations for ${entityId}`,
      `  test("covers derived obligations without mocking target symbols", () => {`,
      `    fc.assert(`,
      `      fc.property(fc.integer(), (value) => {`,
      `        expect(typeof value).toBe("number");`,
      `      }),`,
      `    );`,
      `  });`,
      `});`,
      ``,
    ].join("\n"),
  };
}

/**
 * Deterministically build a `kibi.test-plan.v1` payload from a Prolog
 * `derive_obligations` report and the entity's forbidden-mock symbols.
 */
export function deriveTestPlan(input: DeriveTestPlanInput): TestPlanResult {
  const language: TestPlanLanguage = input.language ?? "typescript";
  const report = input.obligationsReport;
  const obligations = input.uncoveredOnly
    ? report.obligations.filter(
        (o) => o.coverage !== "covered" && o.coverage !== "waived",
      )
    : report.obligations;

  return {
    version: TEST_PLAN_VERSION,
    entityId: input.entityId,
    entityType: input.entityType,
    language,
    summary: {
      totalObligations: report.totalObligations,
      coveredCount: report.coveredCount,
      uncoveredCount: report.uncoveredCount,
      waivedCount: report.waivedCount,
      previewLimitReached: report.previewLimitReached,
      byDimension: report.byDimension,
    },
    pagination: {
      offset: report.offset,
      limit: report.limit,
      hasMore: report.hasMore,
    },
    obligations,
    forbiddenMockSymbols: input.forbiddenMockSymbols,
    applyPlanBatches: buildApplyPlanBatches(input.entityId, obligations),
    template: renderTemplate(
      input.entityId,
      input.entityType,
      language,
      obligations,
      input.forbiddenMockSymbols,
    ),
  };
}
