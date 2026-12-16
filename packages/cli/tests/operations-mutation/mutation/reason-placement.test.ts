import { describe, expect, test } from "bun:test";
import { KbRejection } from "../../../src/cli-errors.js";
import {
  REASON_PLACEMENT_ISSUE,
  assertReasonFieldsPlaced,
  withReasonFieldsMoved,
} from "../../../src/operations/mutation/reason-placement.js";
import { assertRecordFields } from "../../../src/operations/mutation/record.js";
import { executeUpsert } from "../../../src/operations/mutation/upsert.js";
import { validateUpsertInput } from "../../../src/operations/mutation/validation.js";

const EARLIER = "Owners forget to clear the archive by hand.";

function refusal(run: () => unknown): KbRejection {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(KbRejection);
    return error as KbRejection;
  }
  throw new Error("expected a refusal");
}

const base = {
  type: "req",
  id: "REQ-new",
  properties: { title: "New", status: "open", why: EARLIER },
  supersedes: undefined,
} as never;

describe("a reason sent inside properties", () => {
  test("is refused as misplaced, with the input corrected, not as a missing reason", () => {
    const error = refusal(() => assertReasonFieldsPlaced(base));
    expect(error.message).toContain("'why' sent inside properties");
    expect(error.message).toContain("top level of the input");
    expect(error.message).toContain("not missing");
    expect(error.message).not.toContain("neither carries");
    expect(error.message).toContain(
      '"properties":{"title":"New","status":"open"}',
    );
    expect(error.message).toContain(`"why":"${EARLIER}"`);
    expect(error.issues).toEqual([
      { rule: REASON_PLACEMENT_ISSUE.rule, field: "properties.why" },
    ]);
  });

  test("covers dropsReason and its snake_case form, and names every field", () => {
    const input = {
      type: "req",
      id: "REQ-new",
      properties: { dropsReason: "the owner said so", drops_reason: "x" },
    };
    const error = refusal(() => assertReasonFieldsPlaced(input));
    expect(error.message).toContain("'dropsReason', 'drops_reason' sent");
    expect(error.message).toContain("put them at the top level");
    expect(withReasonFieldsMoved(input)).toEqual({
      type: "req",
      id: "REQ-new",
      properties: {},
      dropsReason: "the owner said so",
    });
  });

  test("keeps a top-level value and passes inputs that place their fields", () => {
    const input = { id: "R", properties: { why: "inner" }, why: "outer" };
    expect(withReasonFieldsMoved(input)).toEqual({
      id: "R",
      properties: {},
      why: "outer",
    });
    expect(() =>
      assertReasonFieldsPlaced({ id: "R", why: "a", properties: { t: 1 } }),
    ).not.toThrow();
    expect(() => assertReasonFieldsPlaced({ id: "R" })).not.toThrow();
    expect(() =>
      assertReasonFieldsPlaced({ id: "R", properties: [] }),
    ).not.toThrow();
  });

  test("is refused by schema validation, kb_upsert (before the supersede rule reads the reason) and kb_record", async () => {
    expect(
      refusal(() => validateUpsertInput(base, new Date())).issues[0]?.rule,
    ).toBe(REASON_PLACEMENT_ISSUE.rule);
    const supersede = {
      ...(base as object),
      relationships: [{ type: "supersedes", to: "REQ-old" }],
    } as never;
    const upsert = await executeUpsert(supersede, {
      workspaceRoot: "/kibi-placement",
      prolog: {
        query: async () => {
          throw new Error("the supersede rule must not run first");
        },
      },
    } as never).catch((error: unknown) => error as KbRejection);
    expect((upsert as KbRejection).issues[0]?.rule).toBe(
      REASON_PLACEMENT_ISSUE.rule,
    );
    const record = refusal(() =>
      assertRecordFields({ statement: "s", properties: { why: "w" } }),
    );
    expect(record.message).toContain("kb_record rejected");
  });
});
