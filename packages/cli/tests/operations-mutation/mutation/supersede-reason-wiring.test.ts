import { afterAll, describe, expect, mock, test } from "bun:test";
import { KbRejection } from "../../../src/cli-errors.js";

type Gaps = { id: string; reason: string }[];

/** What the mocked reading of the superseded reasons answers. */
const STATE: {
  gaps: Gaps;
  reason: string | undefined;
  notes: string[];
  fail: boolean;
  refuse: boolean;
} = { gaps: [], reason: "New.", notes: [], fail: false, refuse: false };

const modulePath = "../../../src/operations/mutation/supersede-reason.js";
// A copy: the module's own exports are replaced by the mock below.
const actual = { ...(await import(modulePath)) };

mock.module(modulePath, () => ({
  ...actual,
  supersedeReasons: async () => {
    if (STATE.fail) throw new Error("engine down");
    return { reason: STATE.reason, gaps: STATE.gaps, dropped: [] };
  },
  assertSupersededReasons: async () => {
    if (STATE.refuse)
      throw new KbRejection("VALIDATION_FAILED", "refused", [
        actual.SUPERSEDE_REASON_ISSUE,
      ]);
    return STATE.notes;
  },
}));

// Other files in this process read the real module.
afterAll(() => {
  mock.module(modulePath, () => actual);
});

const { upsertRetry } = await import(
  "../../../src/operations/mutation/implemented-by.js"
);
const { executeRecord } = await import(
  "../../../src/operations/mutation/record-execute.js"
);
const { recordUpsertPayload } = await import(
  "../../../src/operations/mutation/record.js"
);
const { executeUpsert } = await import(
  "../../../src/operations/mutation/upsert.js"
);

type Context = Parameters<typeof upsertRetry>[2];
const WITH_PROLOG = {
  workspaceRoot: "/kibi-supersede-wiring",
  prolog: { query: async () => ({ success: false, bindings: {} }) },
} as unknown as Context;
const WITHOUT_PROLOG = { workspaceRoot: "/kibi-supersede-wiring" } as Context;
const ISSUES = [actual.SUPERSEDE_REASON_ISSUE];
const EARLIER: Gaps = [{ id: "REQ-old", reason: "Owners forget." }];

function upsertInput(properties: Record<string, unknown> = {}) {
  return {
    type: "req",
    id: "REQ-new",
    properties: { title: "New", ...properties },
    why: "New.",
  } as Parameters<typeof upsertRetry>[1];
}

describe("the retry that carries a superseded reason", () => {
  test("kb_upsert's retry puts each earlier reason in why, and in a rationale that was sent", async () => {
    STATE.gaps = EARLIER;
    const refusal = new KbRejection("VALIDATION_FAILED", "refused", ISSUES);
    const plain = await upsertRetry(
      refusal,
      upsertInput(),
      WITH_PROLOG,
      {} as never,
    );
    const why = (plain?.input as { why: string }).why;
    expect(why).toContain("New.");
    expect(why).toContain("Owners forget.");
    expect(
      (plain?.input as { properties: Record<string, unknown> }).properties,
    ).toEqual({ title: "New" });
    const both = await upsertRetry(
      refusal,
      upsertInput({ rationale: "New." }),
      WITH_PROLOG,
      {} as never,
    );
    expect(
      (both?.input as { properties: { rationale: string } }).properties
        .rationale,
    ).toBe((both?.input as { why: string }).why);
  });

  test("there is no retry when nothing is left to carry, or Prolog is not there", async () => {
    const refusal = new KbRejection("VALIDATION_FAILED", "refused", ISSUES);
    STATE.gaps = [];
    expect(
      await upsertRetry(refusal, upsertInput(), WITH_PROLOG, {} as never),
    ).toBeUndefined();
    STATE.gaps = EARLIER;
    expect(
      await upsertRetry(refusal, upsertInput(), WITHOUT_PROLOG, {} as never),
    ).toBeUndefined();
  });
});

describe("kb_record's refusal of a replaced reason", () => {
  const INPUT = {
    statement: "Keys rotate yearly.",
    why: "New.",
    saidBy: "agent",
    supersedes: ["REQ-old"],
    code: [{ file: "src/keys.ts", symbol: "rotate" }],
  } as Parameters<typeof executeRecord>[0];

  function deps(refusal: KbRejection) {
    return {
      exists: () => async () => false,
      upsert: async () => {
        throw refusal;
      },
      check: async () => {
        throw new Error("never checked");
      },
      currentRequirements: async () => [],
      recorded: async () => undefined,
      declarations: async (file: string) => ({
        file,
        names: ["rotate"],
        resolves: () => true,
      }),
    } as unknown as Parameters<typeof executeRecord>[2];
  }

  test("carries the earlier reason in a kb_record retry", async () => {
    STATE.gaps = EARLIER;
    STATE.fail = false;
    const error = (await executeRecord(
      INPUT,
      WITH_PROLOG as never,
      deps(new KbRejection("VALIDATION_FAILED", "refused", ISSUES)),
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error.message).toBe("refused");
    expect(error.retry?.operation).toBe("kb_record");
    expect((error.retry?.input as { why: string }).why).toContain(
      "Owners forget.",
    );
    expect(error.retry?.input.supersedes).toEqual(["REQ-old"]);
  });

  test("keeps kb_upsert's refusal when the reasons cannot be read", async () => {
    STATE.fail = true;
    const refusal = new KbRejection("VALIDATION_FAILED", "refused", ISSUES);
    const error = await executeRecord(
      INPUT,
      WITH_PROLOG as never,
      deps(refusal),
    ).catch((failure: unknown) => failure);
    STATE.fail = false;
    expect(error).toBe(refusal);
  });
});

describe("what a kb_record input says about what it replaces", () => {
  test("a replaced requirement is a supersedes link and the dropping words travel along", () => {
    const base = {
      statement: "Keys rotate yearly.",
      why: "New.",
      saidBy: "user",
      code: [{ file: "src/keys.ts", symbol: "rotate" }],
    } as Parameters<typeof recordUpsertPayload>[0];
    const plain = recordUpsertPayload(base, "REQ-new");
    expect(plain.relationships).toBeUndefined();
    expect((plain as { dropsReason?: string }).dropsReason).toBeUndefined();
    const replacing = recordUpsertPayload(
      {
        ...base,
        supersedes: ["REQ-a", "REQ-b"],
        dropsReason: "no longer applies",
        test: "TEST-keys",
      } as typeof base,
      "REQ-new",
    );
    expect(replacing.relationships).toEqual([
      { type: "verified_by", from: "REQ-new", to: "TEST-keys" },
      { type: "supersedes", from: "REQ-new", to: "REQ-a" },
      { type: "supersedes", from: "REQ-new", to: "REQ-b" },
    ]);
    expect((replacing as { dropsReason?: string }).dropsReason).toBe(
      "no longer applies",
    );
    const onlySupersedes = recordUpsertPayload(
      { ...base, supersedes: ["REQ-a"] } as typeof base,
      "REQ-new",
    );
    expect(onlySupersedes.relationships).toEqual([
      { type: "supersedes", from: "REQ-new", to: "REQ-a" },
    ]);
  });
});

describe("kb_upsert checks the reason of what it replaces first", () => {
  test("a refusal is a dry run's preview that says so, and a write's error", async () => {
    STATE.refuse = true;
    const input = {
      type: "req",
      id: "REQ-new",
      properties: { title: "New" },
    } as Parameters<typeof executeUpsert>[0];
    const preview = await executeUpsert(
      { ...input, dryRun: true },
      WITH_PROLOG as never,
    );
    expect(
      (preview.structuredContent as unknown as { valid: boolean }).valid,
    ).toBe(false);
    await expect(executeUpsert(input, WITH_PROLOG as never)).rejects.toThrow(
      "refused",
    );
    STATE.refuse = false;
  });

  test("a write that drops a reason on cited words goes on, and Prolog is not required", async () => {
    STATE.notes = ["dropped note"];
    const input = {
      type: "req",
      id: "REQ-new",
      properties: { title: "New" },
      plannedFacts: [],
    } as unknown as Parameters<typeof executeUpsert>[0];
    await expect(executeUpsert(input, WITH_PROLOG as never)).rejects.toThrow();
    await expect(
      executeUpsert(input, WITHOUT_PROLOG as never),
    ).rejects.toThrow();
  });
});
