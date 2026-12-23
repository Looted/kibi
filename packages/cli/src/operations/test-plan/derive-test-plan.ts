/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { createHash } from "node:crypto";
import type {
  ObligationDimension,
  RpcDeriveObligationsResult,
  RpcTestObligation,
} from "../../prolog/rpc-protocol.js";

export const TEST_PLAN_VERSION = "kibi.test-plan.v1" as const;

export const TEST_PLAN_LANGUAGES = [
  "typescript",
  "python",
  "rust",
  "prolog",
] as const;

export type TestPlanLanguage = (typeof TEST_PLAN_LANGUAGES)[number];

export type ForbiddenMockSymbol = Readonly<{
  symbolId: string;
  name: string;
  sourceFile: string;
  relationship: "implements" | "constrained_by";
}>;

/** One `kb_upsert` input. */
export type TestPlanUpsertSpec = Readonly<{
  type: "fact" | "scenario" | "test" | "req" | "adr";
  id: string;
  properties: Readonly<Record<string, unknown>>;
  relationships: readonly Readonly<{
    type: string;
    from: string;
    to: string;
  }>[];
}>;

export type SkippedObligation = Readonly<{
  obligationId: string;
  reason: string;
}>;

export type TestPlanTemplate = Readonly<{
  language: TestPlanLanguage;
  framework: "bun:test" | "pytest" | "cargo-test" | "plunit";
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
    unspecifiedCount: number;
    previewLimitReached: boolean;
    byDimension: Readonly<Record<ObligationDimension, number>>;
  }>;
  pagination: Readonly<{
    offset: number;
    limit: number;
    /** How many obligations the pages are cut from. */
    total: number;
    hasMore: boolean;
  }>;
  obligations: readonly RpcTestObligation[];
  forbiddenMockSymbols: readonly ForbiddenMockSymbol[];
  /** Inputs for `kb_upsert`, to apply in this order. */
  upsertSpecs: readonly TestPlanUpsertSpec[];
  /** Uncovered or unspecified obligations of this page with no drafted spec. */
  skippedObligations: readonly SkippedObligation[];
  nextSteps: readonly string[];
  template: TestPlanTemplate;
}>;

export type DeriveTestPlanInput = Readonly<{
  entityId: string;
  entityType: "req" | "adr";
  /** The entity's stored title and status, restated when it is linked. */
  entityTitle: string;
  entityStatus: string;
  language?: TestPlanLanguage;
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

function shortHash(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(value))
    .digest("hex")
    .slice(0, 12);
}

/** Text safe inside a one-line comment or quoted title. */
function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function factSpec(
  baseSlug: string,
  assumption: Readonly<Record<string, unknown>>,
): TestPlanUpsertSpec {
  const id = `FACT-${baseSlug}-${shortHash(assumption)}`;
  if (assumption.fact_kind === "predicate") {
    const args = assumption.predicate_args as readonly string[];
    const canonical = `${assumption.predicate_name}(${args.join(",")})`;
    return {
      type: "fact",
      id,
      properties: {
        title: `Assumed: ${canonical}`,
        status: "active",
        fact_kind: "predicate",
        ...(assumption.predicate_namespace === "default"
          ? {}
          : { predicate_namespace: assumption.predicate_namespace }),
        predicate_name: assumption.predicate_name,
        predicate_args: args,
        canonical_key: canonical,
        polarity: assumption.polarity,
      },
      relationships: [],
    };
  }
  const { value, value_type, ...rest } = assumption;
  return {
    type: "fact",
    id,
    properties: {
      title: oneLine(
        `Assumed: ${assumption.subject_key}.${assumption.property_key} ${assumption.operator} ${JSON.stringify(value)}`,
      ),
      status: "active",
      ...rest,
      value_type,
      [`value_${String(value_type)}`]: value,
    },
    relationships: [],
  };
}

/**
 * The `kb_upsert` inputs for the page's uncovered obligations: a draft test,
 * the facts each scenario assumes, the draft scenarios, and last the planned
 * entity with its links to them (a link is written with its source). Ids
 * depend on what they hold, so planning again never rewrites an applied
 * record with other content.
 */
function buildUpsertSpecs(input: DeriveTestPlanInput): {
  upsertSpecs: readonly TestPlanUpsertSpec[];
  skippedObligations: readonly SkippedObligation[];
} {
  const { entityId, entityType } = input;
  const skipped: SkippedObligation[] = [];
  const drafted: RpcTestObligation[] = [];
  for (const obl of input.obligationsReport.obligations) {
    if (obl.coverage === "covered" || obl.coverage === "waived") continue;
    if (obl.coverage === "unspecified" || obl.predicted === "unspecified") {
      skipped.push({
        obligationId: obl.obligationId,
        reason:
          "no expected outcome, or no fact can state this case; a person decides it",
      });
    } else if ((obl.assumptions ?? []).length === 0) {
      skipped.push({
        obligationId: obl.obligationId,
        reason: "no facts can state this case",
      });
    } else {
      drafted.push(obl);
    }
  }

  if (drafted.length === 0)
    return { upsertSpecs: [], skippedObligations: skipped };

  const baseSlug = slugifyId(entityId.replace(/^(REQ|ADR)-/i, ""));
  const testId = `TEST-${baseSlug}-obligations-${shortHash(
    drafted.map((obl) => obl.obligationId),
  )}`;
  const facts = new Map<string, TestPlanUpsertSpec>();
  const scenarios: TestPlanUpsertSpec[] = drafted.map((obl) => {
    const scenId = `SCEN-${baseSlug}-${obl.obligationId.replace(/^OBL-/i, "").toLowerCase()}`;
    const assumed = new Set<string>();
    for (const assumption of obl.assumptions ?? []) {
      const fact = factSpec(baseSlug, assumption);
      facts.set(fact.id, fact);
      assumed.add(fact.id);
    }
    return {
      type: "scenario",
      id: scenId,
      properties: {
        title: oneLine(`${obl.dimension}: ${obl.description}`),
        status: "draft",
        expects: obl.predicted,
      },
      relationships: [
        ...[...assumed].map((factId) => ({
          type: "assumes",
          from: scenId,
          to: factId,
        })),
        { type: "verified_by", from: scenId, to: testId },
      ],
    };
  });

  return {
    upsertSpecs: [
      {
        type: "test",
        id: testId,
        properties: {
          title: `Derived obligation tests for ${entityId}`,
          status: "draft",
        },
        relationships: [{ type: "validates", from: testId, to: entityId }],
      },
      ...facts.values(),
      ...scenarios,
      {
        type: entityType,
        id: entityId,
        properties: {
          title: input.entityTitle,
          status: input.entityStatus,
        },
        relationships: scenarios.map((scenario) => ({
          type: "specified_by",
          from: entityId,
          to: scenario.id,
        })),
      },
    ],
    skippedObligations: skipped,
  };
}

const NEXT_STEPS = [
  "Apply upsertSpecs one by one, in order, with kb_upsert.",
  "Save the template and replace each failing body with a check that runs the real code; do not mock a listed symbol.",
  "Draft scenarios do not count as coverage: once its test passes, set the scenario and the test to status active.",
] as const;

function renderTemplate(
  entityId: string,
  entityType: "req" | "adr",
  language: TestPlanLanguage,
  obligations: readonly RpcTestObligation[],
  forbiddenMocks: readonly ForbiddenMockSymbol[],
): TestPlanTemplate {
  const slug = slugifyId(entityId);
  const ident = slug.replace(/-/g, "_");
  const forbidden =
    forbiddenMocks.length > 0
      ? oneLine(
          forbiddenMocks.map((s) => `${s.name} (${s.sourceFile})`).join(", "),
        ).replaceAll('"""', "'''")
      : "none";
  // Covered and waived obligations need no new test.
  const cases = obligations
    .filter((o) => o.coverage !== "covered" && o.coverage !== "waived")
    .map((o) => ({
      name: o.obligationId.replace(/^OBL-/i, "obl_").toLowerCase(),
      label: oneLine(
        `${o.obligationId} [${o.dimension}] (${o.predicted}): ${o.description}`,
      ),
    }));
  const none = `No open obligations for ${entityId}`;

  if (language === "python") {
    return {
      language,
      framework: "pytest",
      filename: `test_${ident}.py`,
      content: [
        `"""Derived test plan for ${entityId} (${entityType}).`,
        `Forbidden mocks (must execute real code): ${forbidden}`,
        `"""`,
        "import pytest",
        "",
        ...(cases.length === 0 ? [`# ${none}`] : []),
        ...cases.flatMap((c) => [
          "",
          `def test_${c.name}() -> None:`,
          `    pytest.fail(${JSON.stringify(`Not implemented: ${c.label}`)})`,
        ]),
        "",
      ].join("\n"),
    };
  }

  if (language === "rust") {
    return {
      language,
      framework: "cargo-test",
      filename: `${ident}_test.rs`,
      content: [
        `// Derived test plan for ${entityId} (${entityType})`,
        `// Forbidden mocks (must execute real code): ${forbidden}`,
        ...(cases.length === 0 ? [`// ${none}`] : []),
        ...cases.flatMap((c) => [
          "",
          `// ${c.label}`,
          "#[test]",
          `fn ${c.name}() {`,
          `    todo!("Not implemented: ${c.name}");`,
          "}",
        ]),
        "",
      ].join("\n"),
    };
  }

  if (language === "prolog") {
    return {
      language,
      framework: "plunit",
      filename: `${ident}.plt`,
      content: [
        `% Derived test plan for ${entityId} (${entityType})`,
        `% Forbidden mocks (must execute real code): ${forbidden}`,
        `:- begin_tests(${ident}).`,
        ...(cases.length === 0 ? [`% ${none}`] : []),
        ...cases.flatMap((c) => [
          "",
          `% ${c.label}`,
          `test(${c.name}) :-`,
          `    throw(not_implemented(${c.name})).`,
        ]),
        "",
        `:- end_tests(${ident}).`,
        "",
      ].join("\n"),
    };
  }

  return {
    language: "typescript",
    framework: "bun:test",
    filename: `${slug}.test.ts`,
    content: [
      `// Derived test plan for ${entityId} (${entityType})`,
      `// Forbidden mocks (must execute real code): ${forbidden}`,
      // Split so that import scanners do not read it as this module's import.
      ["import { describe, test } ", "from ", '"bun:test";'].join(""),
      "",
      `describe(${JSON.stringify(`${entityId} derived obligations`)}, () => {`,
      ...(cases.length === 0 ? [`  // ${none}`] : []),
      ...cases.flatMap((c) => [
        `  test(${JSON.stringify(c.label)}, () => {`,
        `    throw new Error(${JSON.stringify(`Not implemented: ${c.name}`)});`,
        "  });",
      ]),
      "});",
      "",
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
      unspecifiedCount: report.unspecifiedCount,
      previewLimitReached: report.previewLimitReached,
      byDimension: report.byDimension,
    },
    pagination: {
      offset: report.offset,
      limit: report.limit,
      total: report.matchingObligations,
      hasMore: report.hasMore,
    },
    obligations: report.obligations,
    forbiddenMockSymbols: input.forbiddenMockSymbols,
    ...buildUpsertSpecs(input),
    nextSteps: NEXT_STEPS,
    template: renderTemplate(
      input.entityId,
      input.entityType,
      language,
      report.obligations,
      input.forbiddenMockSymbols,
    ),
  };
}
