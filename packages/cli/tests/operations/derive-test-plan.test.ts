import { describe, expect, test } from "bun:test";
import {
  TEST_PLAN_VERSION,
  deriveTestPlan,
} from "../../src/operations/test-plan/derive-test-plan.js";
import type { RpcDeriveObligationsResult } from "../../src/prolog/rpc-protocol.js";

const SAMPLE_REPORT: RpcDeriveObligationsResult = {
  entityId: "REQ-retry-limit",
  obligations: [
    {
      obligationId: "OBL-AABBCCDDEEFF",
      dimension: "numeric_boundary",
      claimKey: "CLAIM-RETRY",
      factIds: ["FACT-retry-max"],
      subjectKey: "retry.policy",
      propertyKey: "max_attempts",
      generator: "boundary",
      description: "gt 3",
      predicted: "rejection",
      coverage: "uncovered",
      scenarios: [],
    },
    {
      obligationId: "OBL-112233445566",
      dimension: "logic_mcdc",
      claimKey: "CLAIM-ACCESS",
      factIds: ["FACT-access-rule"],
      generator: "mcdc_clause_flip",
      description: "MC/DC flip conjunct #0",
      predicted: "rejection",
      coverage: "covered",
      scenarios: ["SCEN-access-0"],
    },
  ],
  totalObligations: 2,
  coveredCount: 1,
  uncoveredCount: 1,
  waivedCount: 0,
  offset: 0,
  limit: 12,
  hasMore: false,
  previewLimitReached: false,
  byDimension: {
    numeric_boundary: 1,
    logic_mcdc: 1,
    pairwise: 0,
    string_regex: 0,
    state_order: 0,
  },
};

describe("deriveTestPlan (kibi.test-plan.v1)", () => {
  test("emits deterministic kibi.test-plan.v1 with applyPlanBatches and forbiddenMockSymbols", () => {
    const plan = deriveTestPlan({
      entityId: "REQ-retry-limit",
      entityType: "req",
      language: "typescript",
      uncoveredOnly: true,
      obligationsReport: SAMPLE_REPORT,
      forbiddenMockSymbols: [
        {
          symbolId: "SYM-retry-execute",
          name: "executeWithRetry",
          sourceFile: "src/retry.ts",
          relationship: "implements",
        },
      ],
    });

    expect(plan.version).toBe(TEST_PLAN_VERSION);
    expect(plan.obligations).toHaveLength(1);
    expect(plan.obligations[0]?.obligationId).toBe("OBL-AABBCCDDEEFF");
    expect(plan.forbiddenMockSymbols).toHaveLength(1);
    expect(plan.forbiddenMockSymbols[0]?.symbolId).toBe("SYM-retry-execute");
    // 1 draft scenario + 1 test entity
    expect(plan.applyPlanBatches).toHaveLength(2);
    expect(plan.applyPlanBatches[0]?.type).toBe("scenario");
    expect(plan.applyPlanBatches[0]?.properties.expects).toBe("rejection");
    expect(plan.applyPlanBatches[1]?.type).toBe("test");
    expect(plan.template.framework).toBe("fast-check");
    expect(plan.template.content).toContain("executeWithRetry (src/retry.ts)");
  });

  test("renders language-aware templates for python, rust, and prolog", () => {
    const py = deriveTestPlan({
      entityId: "ADR-layer-dag",
      entityType: "adr",
      language: "python",
      obligationsReport: SAMPLE_REPORT,
      forbiddenMockSymbols: [],
    });
    expect(py.template.framework).toBe("hypothesis");
    expect(py.template.filename).toEndWith(".py");

    const rs = deriveTestPlan({
      entityId: "ADR-layer-dag",
      entityType: "adr",
      language: "rust",
      obligationsReport: SAMPLE_REPORT,
      forbiddenMockSymbols: [],
    });
    expect(rs.template.framework).toBe("proptest");
    expect(rs.template.filename).toEndWith(".rs");

    const pl = deriveTestPlan({
      entityId: "ADR-layer-dag",
      entityType: "adr",
      language: "prolog",
      obligationsReport: SAMPLE_REPORT,
      forbiddenMockSymbols: [],
    });
    expect(pl.template.framework).toBe("plunit");
    expect(pl.template.filename).toEndWith(".plt");
  });
});
