import { describe, expect, test } from "bun:test";
import {
  exceptionFootingAction,
  exceptionFootingInput,
} from "../../../src/operations/mutation/assumptions.js";
import type { UpsertInput } from "../../../src/operations/mutation/types.js";

/**
 * A statement that leaves something out of its rule needs the person's reason
 * for leaving it out in rests_on, in their words. The step is required, names
 * the clause, and fires only when the write sets or changes the statement or
 * rests_on, for a requirement a person stated.
 */

const QUOTE =
  "Label every new bin. Don't touch the existing warehouse bins: there are only two and the night shift clears them by hand.";
const STATEMENT =
  "Every new bin gets a label. Existing warehouse bins are left untouched.";

function written(
  extra: Record<string, unknown> = {},
  origin: Record<string, unknown> = { kind: "human", ref: QUOTE },
): Record<string, unknown> {
  return { title: "Every new bin gets a label", origin, ...extra };
}

function ask(
  entity: Record<string, unknown>,
  changed = true,
  statement = STATEMENT,
) {
  return exceptionFootingAction({
    id: "REQ-bin-label",
    statement,
    changed,
    after: entity,
  });
}

describe("exceptionFootingAction", () => {
  test("an exception with no rests_on is a required kb_upsert step that names the clause", () => {
    expect(ask(written())).toEqual({
      operation: "kb_upsert",
      reason:
        'REQ-bin-label leaves "Existing warehouse bins are left untouched." out of its rule, and its rests_on holds nothing the person said about that. Ask for, or quote from what they said, their reason for leaving it out (how many, whose, for how long, who handles it) and record it in REQ-bin-label\'s rests_on in their words; a reason that may not last is what a later change needs to know.',
      required: true,
    });
  });

  test("a rests_on fact the person did not say does not cover it", () => {
    expect(
      ask(
        written({
          rests_on: [
            "A bin past its scan date is treated as if it does not exist",
          ],
        }),
      ),
    ).toBeDefined();
  });

  test("a rests_on entry in the person's words about it covers it", () => {
    expect(
      ask(written({ rests_on: ["Don't touch the existing warehouse bins"] })),
    ).toBeUndefined();
  });

  test("a write that changes neither statement nor rests_on, a statement without an exception, or an agent origin is not asked", () => {
    expect(ask(written(), false)).toBeUndefined();
    expect(ask(written(), true, "Every new bin gets a label.")).toBeUndefined();
    expect(
      ask(written({}, { kind: "agent", ref: "Team chat" })),
    ).toBeUndefined();
  });

  test("a requirement with no origin is asked", () => {
    expect(ask({ title: "x" })).toBeDefined();
  });
});

describe("exceptionFootingInput", () => {
  const input = (extra: Partial<UpsertInput> = {}, properties = {}) =>
    ({ type: "req", id: "REQ-bin-label", properties, ...extra }) as UpsertInput;

  test("the statement is the body's statement, else the semantic text, else the title", () => {
    const body = `${STATEMENT}\n\n## Why this changed\n\nOps asked.\n`;
    expect(
      exceptionFootingInput(input(), true, undefined, written(), body)
        .statement,
    ).toBe(STATEMENT);
    expect(
      exceptionFootingInput(
        input(),
        true,
        undefined,
        written({ semantic_text: "Sem." }),
        "",
      ).statement,
    ).toBe("Sem.");
    expect(
      exceptionFootingInput(input(), true, undefined, written(), "").statement,
    ).toBe("Every new bin gets a label");
  });

  test("a new requirement, a sent body or rests_on, or a changed title counts as a change; a link-only write does not", () => {
    const stored = written();
    const changed = (i: UpsertInput, created: boolean, now = stored) =>
      exceptionFootingInput(i, created, stored, now, "").changed;
    expect(changed(input(), true)).toBe(true);
    expect(changed(input({ document: { body: "x" } }), false)).toBe(true);
    expect(changed(input({}, { rests_on: [] }), false)).toBe(true);
    expect(changed(input(), false, written({ title: "New" }))).toBe(true);
    expect(changed(input(), false, written({ semantic_text: "S" }))).toBe(true);
    expect(changed(input(), false)).toBe(false);
  });
});
