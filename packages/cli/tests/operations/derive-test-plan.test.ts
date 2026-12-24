import { describe, expect, test } from "bun:test";
import {
  type DeriveTestPlanInput,
  TEST_PLAN_VERSION,
  deriveTestPlan,
} from "../../src/operations/test-plan/derive-test-plan.js";
import { obligation, report, ruleReport } from "./test-plan-fixtures.js";

function plan(overrides: Partial<DeriveTestPlanInput> = {}) {
  return deriveTestPlan({
    entityId: "REQ-upload-batch-limit",
    entityType: "req",
    entityTitle: "Upload batch limit",
    entityStatus: "open",
    obligationsReport: report([obligation("OBL-000000000001")]),
    forbiddenMockSymbols: [
      {
        symbolId: "SYM-accept",
        name: 'accept"""Batch',
        sourceFile: "src/upload.ts",
        relationship: "implements",
      },
    ],
    ...overrides,
  });
}

describe("deriveTestPlan", () => {
  test("orders the specs so every link target exists first", () => {
    const result = plan();

    expect(result.version).toBe(TEST_PLAN_VERSION);
    expect(result.upsertSpecs.map((s) => s.type)).toEqual([
      "test",
      "fact",
      "scenario",
    ]);
    const [testSpec, fact, scenario] = result.upsertSpecs;
    const entity = result.activationSpecs.at(-1);
    expect(testSpec?.properties.status).toBe("draft");
    expect(fact?.properties.value_int).toBe(6);
    expect(scenario?.properties).toMatchObject({
      status: "draft",
      expects: "rejection",
    });
    expect(scenario?.relationships.map((r) => r.type)).toEqual([
      "assumes",
      "verified_by",
    ]);
    expect(entity?.properties).toEqual({
      title: "Upload batch limit",
      status: "open",
    });
    expect(entity?.relationships).toEqual([
      {
        type: "specified_by",
        from: "REQ-upload-batch-limit",
        to: scenario?.id as string,
      },
    ]);
  });

  test("gives each drafted scenario and test a body naming its source", () => {
    const [testSpec, fact, scenario] = plan().upsertSpecs;

    for (const spec of [testSpec, scenario]) {
      expect(spec?.document?.body).toContain("OBL-000000000001");
      expect(spec?.document?.body).toContain("REQ-upload-batch-limit");
      expect(spec?.document?.body).toContain("Source: FACT-");
    }
    expect(fact?.document).toBeUndefined();
  });

  test("activates and links the drafts only after their test passes", () => {
    const { upsertSpecs, activationSpecs, nextSteps } = plan();
    const [testSpec, , scenario] = upsertSpecs;

    expect(upsertSpecs.some((s) => s.type === "req")).toBe(false);
    expect(activationSpecs.map((s) => [s.id, s.properties.status])).toEqual([
      [testSpec?.id as string, "active"],
      [scenario?.id as string, "active"],
      ["REQ-upload-batch-limit", "open"],
    ]);
    expect(nextSteps.join(" ")).toContain("activationSpecs");
    expect(nextSteps.join(" ")).toContain("<a value outside the set>");
  });

  test("says why an obligation has no outcome when other facts decide it", () => {
    const { skippedObligations } = plan({
      obligationsReport: report([
        obligation("OBL-000000000005", {
          coverage: "unspecified",
          predicted: "unspecified",
          unresolved: "REQ-other refuses this value",
        }),
      ]),
    });

    expect(skippedObligations[0]?.reason).toContain(
      "REQ-other refuses this value",
    );
  });

  test("says when the search for assumptions stopped at its bound", () => {
    const { skippedObligations } = plan({
      obligationsReport: report([
        obligation("OBL-000000000006", {
          assumptions: [],
          searchLimitReached: true,
        }),
      ]),
    });

    expect(skippedObligations[0]?.reason).toContain("search limit");
  });

  test("says that an assumed fact asks for no requirement change", () => {
    expect(plan().nextSteps.join(" ")).toContain("kb_upsert warning");
  });

  test("shares one fact between scenarios that assume the same thing", () => {
    const result = plan({
      obligationsReport: report([
        obligation("OBL-000000000001"),
        obligation("OBL-000000000002"),
      ]),
    });

    expect(result.upsertSpecs.filter((s) => s.type === "fact")).toHaveLength(1);
    expect(
      result.upsertSpecs.filter((s) => s.type === "scenario"),
    ).toHaveLength(2);
  });

  test("drafts nothing for covered or waived obligations", () => {
    const result = plan({
      obligationsReport: report([
        obligation("OBL-000000000001", { coverage: "covered" }),
        obligation("OBL-000000000002", { coverage: "waived" }),
      ]),
    });

    expect(result.upsertSpecs).toEqual([]);
    expect(result.activationSpecs).toEqual([]);
    expect(result.skippedObligations).toEqual([]);
    expect(result.template.content).toContain("No open obligations");
  });

  test("leaves an obligation without an outcome or facts to a person", () => {
    const result = plan({
      obligationsReport: report([
        obligation("OBL-000000000001", {
          coverage: "unspecified",
          predicted: "unspecified",
        }),
        obligation("OBL-000000000002", { assumptions: [] }),
        obligation("OBL-000000000003", { assumptions: undefined }),
      ]),
    });

    expect(result.upsertSpecs).toEqual([]);
    expect(result.skippedObligations.map((s) => s.obligationId)).toEqual([
      "OBL-000000000001",
      "OBL-000000000002",
      "OBL-000000000003",
    ]);
  });

  test("states no outcome for an obligation nothing predicts", () => {
    const result = plan({
      obligationsReport: report([
        obligation("OBL-000000000004", {
          description: "rule does not apply",
          coverage: "unspecified",
          predicted: "unspecified",
        }),
      ]),
    });

    expect(result.upsertSpecs).toEqual([]);
    expect(result.template.content).toContain(
      "OBL-000000000004 [numeric_boundary] (unspecified): rule does not apply",
    );
    expect(result.template.content).not.toMatch(/\((success|rejection)\)/);
    expect(result.template.content).toContain("Not implemented");
  });

  test("drafts predicate facts with their canonical key", () => {
    const [, fact] = plan({ obligationsReport: ruleReport() }).upsertSpecs;

    expect(fact?.properties).toMatchObject({
      fact_kind: "predicate",
      predicate_namespace: "auth",
      canonical_key: "authenticated(some_U)",
      polarity: "assert",
    });
  });

  test("omits the default predicate namespace and links an ADR as an adr", () => {
    const rule = ruleReport();
    const [first] = rule.obligations;
    const result = plan({
      entityId: "ADR-queue",
      entityType: "adr",
      obligationsReport: report([
        obligation("OBL-000000000004", {
          assumptions: (first?.assumptions ?? []).map((a) => ({
            ...a,
            predicate_namespace: "default",
          })),
        }),
      ]),
    });

    expect(result.upsertSpecs[1]?.properties).not.toHaveProperty(
      "predicate_namespace",
    );
    expect(result.activationSpecs.at(-1)?.type).toBe("adr");
  });

  test.each([
    ["typescript", "bun:test", "req-upload-batch-limit.test.ts", "throw new"],
    ["python", "pytest", "test_req_upload_batch_limit.py", "pytest.fail("],
    ["rust", "cargo-test", "req_upload_batch_limit_test.rs", "todo!("],
    ["prolog", "plunit", "req_upload_batch_limit.plt", "throw(not_impl"],
  ] as const)(
    "writes a failing %s template that names the symbols",
    (language, framework, filename, failure) => {
      const { template } = plan({ language });

      expect(template.framework).toBe(framework);
      expect(template.filename).toBe(filename);
      expect(template.content).toContain(failure);
      expect(template.content).toContain("(src/upload.ts)");
      expect(template.content).not.toContain('accept"""Batch');
    },
  );

  test.each(["python", "rust", "prolog"] as const)(
    "says so when a %s template has nothing to test",
    (language) => {
      const { template } = plan({
        language,
        forbiddenMockSymbols: [],
        obligationsReport: report([]),
      });

      expect(template.content).toContain("No open obligations");
      expect(template.content).toContain(": none");
    },
  );
});
