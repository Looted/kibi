import { describe, expect, test } from "bun:test";

import { InputError, KbRejection } from "../src/cli-errors.js";
import { executeOperation } from "../src/cli-protocol.js";
import {
  assertNoCredentialValue,
  credentialValueFields,
} from "../src/credential-values.js";
import { buildLogicApplyPlan } from "../src/operations/modeling/logic-modeling.js";
import { upsertFailure } from "../src/operations/mutation/contradictions.js";
import { factKindShapeHints } from "../src/operations/mutation/strict-fact.js";
import { malformedKeyFields } from "../src/operations/mutation/validation.js";
import { preflightApplyPlan } from "../src/operations/planning/apply-plan.js";
import { loadStoredCompilePlan } from "../src/operations/planning/plan-store.js";
import { redactedInput } from "../src/public/operations/input-recovery.js";
import { migrationPlanHash } from "../src/public/operations/migration-plan.js";
import {
  MODEL_ROUTES,
  SKILL_ROUTES,
  dispatchComposite,
} from "../src/public/operations/specs/composite.js";

const none = {} as never;

/** The coded input error a call throws. */
async function inputError(call: () => unknown): Promise<string> {
  try {
    await call();
  } catch (error) {
    expect(error).toBeInstanceOf(InputError);
    expect((error as InputError).code).toBe("VALIDATION_FAILED");
    return (error as InputError).detail;
  }
  throw new Error("the call was not refused");
}

describe("composite routes", () => {
  test("a missing selector or field is an input error", async () => {
    expect(
      await inputError(() => dispatchComposite("mode", MODEL_ROUTES, {}, none)),
    ).toBe("mode must be one of: analyze, requirement, predicates, test-plan");
    expect(
      await inputError(() =>
        dispatchComposite("action", SKILL_ROUTES, { action: "read" }, none),
      ),
    ).toBe("id is required when action is read");
  });

  test("the CLI model command answers VALIDATION_FAILED", async () => {
    const answer = await executeOperation(
      "kb_model",
      { mode: "requirement" },
      none,
    );
    expect(answer.exitCode).toBe(2);
    expect(JSON.parse(answer.stdout as string).error).toMatchObject({
      code: "VALIDATION_FAILED",
      message: "text is required when mode is requirement",
    });
  });
});

describe("modeling and plan input checks", () => {
  test("logic IR the validator refuses", async () => {
    expect(
      await inputError(() =>
        buildLogicApplyPlan({ text: "t", logic: {} as never, source: "s" }),
      ),
    ).toStartWith("Logic IR validation failed: ");
  });

  test("a plan hash that names no stored plan, or an expired one", async () => {
    const context = {
      workspaceRoot: "/nonexistent-kibi-workspace",
      clock: () => new Date(),
    } as never;
    expect(
      await inputError(() => loadStoredCompilePlan(context, "a".repeat(64))),
    ).toContain("no compiled plan with hash aaaaaaaaaaaa");
  });

  test("an apply call without a plan object or a usable hash", async () => {
    for (const [args, said] of [
      [{}, "pass approvedPlanHash"],
      [{ approvedPlanHash: "x" }, "must be a SHA-256 hash"],
      [{ plan: 1, approvedPlanHash: "x" }, "plan must be an object"],
    ] as const) {
      expect(
        await inputError(() => preflightApplyPlan(args as never, none)),
      ).toContain(said);
    }
  });

  const body = {
    version: "kibi.migration-plan.v2" as const,
    expected: {},
    scope: {},
    actions: [
      {
        id: "one",
        state: "blocked",
        safety: "automatic",
        autoApplicable: true,
        dependsOn: [],
      },
      {
        id: "two",
        state: "ready",
        safety: "manual",
        autoApplicable: false,
        dependsOn: [],
      },
      {
        id: "three",
        state: "ready",
        safety: "automatic",
        autoApplicable: true,
        dependsOn: ["one"],
      },
    ],
    diagnostics: [],
  };
  const planHash = migrationPlanHash(body);
  const plan = { ...body, planHash };
  const apply = (over: Record<string, unknown>) => () =>
    preflightApplyPlan(
      {
        plan,
        approvedPlanHash: planHash,
        approvedActionIds: ["one"],
        ...over,
      } as never,
      none,
    );

  test.each<[string, Record<string, unknown>, string]>([
    ["a hash that is none", { approvedPlanHash: "x" }, "SHA-256 planHash"],
    [
      "another plan's hash",
      { approvedPlanHash: "b".repeat(64) },
      "does not match plan.planHash",
    ],
    [
      "a changed plan",
      { plan: { ...plan, diagnostics: ["new"] } },
      "does not match the canonical plan body",
    ],
    ["no action", { approvedActionIds: [] }, "at least one action"],
    ["an unknown action", { approvedActionIds: ["no"] }, "not present"],
    ["a blocked action", {}, "'one' is blocked"],
    ["a manual action", { approvedActionIds: ["two"] }, "not automatic"],
    [
      "a dependency left out",
      { approvedActionIds: ["three"] },
      "requires approved dependency 'one'",
    ],
  ])("a migration apply with %s", async (_name, over, said) => {
    expect(await inputError(apply(over))).toContain(said);
  });
});

describe("store refusals", () => {
  const record = (code: string) =>
    ({ code, message: "symbol S cannot mix" }) as never;

  test("a write the store's rules refuse is a rejection", () => {
    const refused = upsertFailure("S", "raw", record("validation_error"));
    expect(refused).toBeInstanceOf(InputError);
    expect((refused as InputError).code).toBe("VALIDATION_FAILED");
    expect(
      upsertFailure("S", "raw", record("internal_error")),
    ).not.toBeInstanceOf(InputError);
  });

  test("fact shapes name the rule", () => {
    const fact = (over: Record<string, unknown>) =>
      factKindShapeHints({ type: "fact", ...over });
    expect(fact({ fact_kind: "subject" })).toEqual([
      "fact_kind 'subject' requires subject_key.",
    ]);
    expect(fact({ fact_kind: "subject", subject_key: "a.b" })).toEqual([]);
    const value = {
      fact_kind: "property_value",
      subject_key: "a.b",
      property_key: "c",
    };
    for (const [operator, needs] of [
      ["matches", "string"],
      ["includes", "set"],
      ["subset_of", "set"],
      ["excludes", "set"],
    ]) {
      expect(
        fact({ ...value, operator, value_type: "int", value_int: 1 })[0],
      ).toBe(`operator '${operator}' requires value_type '${needs}'.`);
    }
    expect(
      fact({
        ...value,
        operator: "matches",
        value_type: "string",
        value_string: "x",
      }),
    ).toEqual([]);
    expect(
      fact({
        ...value,
        operator: "excludes",
        value_type: "set",
        value_set: ["x"],
      }),
    ).toEqual([]);
    expect(
      fact({ ...value, operator: "eq", value_type: "int", value_int: 1 }),
    ).toEqual([]);
    // A missing value_type is named once, as missing.
    expect(fact({ ...value, operator: "matches", value_string: "x" })[0]).toBe(
      "fact_kind 'property_value' requires value_type.",
    );
  });
});

describe("fact keys", () => {
  const SECRET = ["Zx9vQ2wE", "77kLm"].join("");

  test("a secret under a key field is found as under any other", () => {
    for (const field of ["subject_key", "property_key"]) {
      const value = { [field]: `app.DB_PASSWORD=${SECRET}` };
      expect(credentialValueFields(value).map((found) => found.field)).toEqual([
        field,
      ]);
      expect(() => assertNoCredentialValue(value)).toThrow(KbRejection);
      expect(
        credentialValueFields({ [field]: "auth.password_policy" }),
      ).toEqual([]);
    }
  });
});

describe("a retry input", () => {
  test("names the field in place of a key that is not shaped like one", () => {
    expect(
      redactedInput({
        type: "fact",
        plannedFacts: [{ properties: { property_key: "a=b" } }],
        properties: { subject_key: "private words", title: "a b" },
        subject_key: "billing.invoice",
        count: 1,
        none: null,
      }),
    ).toStrictEqual({
      type: "fact",
      plannedFacts: [
        { properties: { property_key: "<fill in property_key>" } },
      ],
      properties: { subject_key: "<fill in subject_key>", title: "a b" },
      subject_key: "billing.invoice",
      count: 1,
      none: null,
    });
  });
});

describe("an unfilled key placeholder", () => {
  test("is no key, whichever step put it there", () => {
    for (const sent of ["private words", "<subject_key>"]) {
      const retry = redactedInput({ subject_key: sent }) as {
        subject_key: string;
      };
      expect(retry.subject_key).toBe("<fill in subject_key>");
      expect(malformedKeyFields(retry)).toEqual(["subject_key"]);
    }
  });
});
