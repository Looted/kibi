// executable_for TEST-knowledge-write-credential-values
// Every write route refuses a secret value before it reads anything else, so
// none of these calls needs a store: a route that lost its check would fail
// for the missing store instead.
import { describe, expect, test } from "bun:test";
import { KbRejection } from "../src/cli-errors.js";
import { executePlanBootstrap } from "../src/operations/bootstrap/generate.js";
import { executeSuggestPredicates } from "../src/operations/modeling/suggest-predicates.js";
import { executeUpsertRequest } from "../src/operations/mutation/implemented-by.js";
import { executeRecord } from "../src/operations/mutation/record-execute.js";
import {
  executeUpsert,
  validateUpsertForCommit,
} from "../src/operations/mutation/upsert.js";
import { executeValidateUpsert } from "../src/operations/mutation/validate-upsert.js";
import {
  executeApplyPlan,
  preflightApplyPlan,
} from "../src/operations/planning/apply-plan.js";
import { executeCompileIntent } from "../src/operations/planning/compile-intent.js";
import { executeSupersede } from "../src/operations/supersede/execute.js";
import { executeReviewFirmEdit } from "../src/public/operations/firm-edit-review.js";
import { toKibiResult } from "../src/public/operations/result-envelope.js";

// Built from parts so that no scanner reads this file as holding a key.
const KEY = ["sk_", "live_", "4eC39HqLyjWZ"].join("");
const CODE = "CREDENTIAL_VALUE_IN_KNOWLEDGE";
const none = {} as never;

const upsert = {
  type: "req",
  id: "REQ-a",
  properties: { title: `Uses ${KEY}` },
};

async function refusal(call: () => unknown): Promise<KbRejection> {
  try {
    await call();
  } catch (error) {
    expect(error).toBeInstanceOf(KbRejection);
    expect((error as KbRejection).code).toBe(CODE);
    expect((error as Error).message).not.toContain(KEY);
    return error as KbRejection;
  }
  throw new Error("the call was not refused");
}

const redacted = (operation: string) => ({
  operation,
  input: expect.anything(),
  reason: expect.stringContaining("<placeholder>"),
});

describe("the write routes", () => {
  test("kb_record refuses and offers itself again", async () => {
    const error = await refusal(() =>
      executeRecord({ statement: `Uses ${KEY}` } as never, none),
    );
    expect(error.retry).toEqual(redacted("kb_record"));
    expect(error.retry?.input).toEqual({ statement: "Uses <redacted>" });
  });

  test.each([
    ["executeUpsert", () => executeUpsert(upsert as never, none)],
    ["executeUpsertRequest", () => executeUpsertRequest(upsert as never, none)],
  ])("%s refuses and offers kb_upsert again", async (_name, call) => {
    const error = await refusal(call);
    expect(error.retry).toEqual(redacted("kb_upsert"));
    expect(JSON.stringify(error.retry)).toContain("<redacted>");
    expect(JSON.stringify(error.retry)).not.toContain(KEY);
  });

  test("kb_upsert names the value before any other fault of the call", async () => {
    await refusal(() =>
      executeUpsertRequest(
        {
          ...upsert,
          relationships: [{ type: "covered_by", target: "TEST-b" }],
        } as never,
        none,
      ),
    );
  });

  test("a dry run answers invalid instead of throwing", async () => {
    const answer = await executeUpsertRequest(
      { ...upsert, dryRun: true } as never,
      none,
    );
    expect(answer.structuredContent).toMatchObject({
      valid: false,
      errorCode: CODE,
      dryRun: true,
    });
    expect(JSON.stringify(answer)).not.toContain(KEY);
  });

  test("a validation answers invalid", async () => {
    const answer = await executeValidateUpsert(upsert as never, none);
    expect(answer.structuredContent).toMatchObject({
      valid: false,
      errors: [expect.stringContaining(CODE)],
    });
    expect(JSON.stringify(answer)).not.toContain(KEY);
  });

  test("a plan's step is refused on its way to the store", async () => {
    await refusal(() => validateUpsertForCommit(upsert as never, none));
  });

  test("kb_supersede refuses and offers itself again", async () => {
    const error = await refusal(() =>
      executeSupersede({ reason: `Uses ${KEY}` } as never, none),
    );
    expect(error.retry).toEqual(redacted("kb_supersede"));
    expect(error.retry?.input).toEqual({ reason: "Uses <redacted>" });
  });

  test.each([
    [
      "kb_compile_intent",
      () => executeCompileIntent({ intent: `Uses ${KEY}` } as never, none),
    ],
    [
      "kb_plan_bootstrap",
      () =>
        executePlanBootstrap(
          { bootstrapContext: { projectSummary: `Uses ${KEY}` } } as never,
          none,
        ),
    ],
  ])(
    "%s refuses before it plans and offers itself again",
    async (name, run) => {
      const error = await refusal(run);
      expect(error.retry).toEqual(redacted(name));
    },
  );

  test("predicate suggestion refuses before it can store a plan", async () => {
    await refusal(() =>
      executeSuggestPredicates({ text: `Uses ${KEY}` }, none),
    );
  });

  test("an error envelope does not repeat an issued key", () => {
    const envelope = toKibiResult({ name: "kb_query", effects: [] }, null, {
      status: "error",
      error: {
        code: "VALIDATION_FAILED",
        message: `No entity ${KEY}.`,
        retryable: false,
      },
    });
    expect(envelope.error).toEqual({
      code: "VALIDATION_FAILED",
      message: "No entity <redacted>.",
      retryable: false,
    });
  });

  test("a firm-edit review refuses and offers itself again", async () => {
    const input = { dryRun: true, reviews: [{ note: `Uses ${KEY}` }] };
    const error = await refusal(() =>
      executeReviewFirmEdit(input as never, none),
    );
    expect(error.retry).toEqual(redacted("kb_review_firm_edit"));
    expect(error.retry?.input).toEqual({
      dryRun: true,
      reviews: [{ note: "Uses <redacted>" }],
    });
    expect(error.message).toContain("reviews[0].note");
  });

  const hash = "a".repeat(64);
  test.each(["declaredContext", "actions", "steps", "sourceWrites"])(
    "a plan is refused for a value in its %s",
    async (part) => {
      const args = {
        approvedPlanHash: hash,
        plan: { [part]: [{ note: KEY }] },
      };
      for (const run of [preflightApplyPlan, executeApplyPlan]) {
        const error = await refusal(() => run(args as never, none));
        expect(error.message).toContain(`${part}[0].note`);
      }
    },
  );

  test("a migration plan is not read as a write", async () => {
    const args = {
      approvedPlanHash: hash,
      plan: { version: "kibi.migration-plan.v2", actions: [{ note: KEY }] },
    };
    let thrown: unknown;
    try {
      await executeApplyPlan(args as never, none);
    } catch (error) {
      thrown = error;
    }
    expect((thrown as { code?: string } | undefined)?.code).not.toBe(CODE);
  });
});
