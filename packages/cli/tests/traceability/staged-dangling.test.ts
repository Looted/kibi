import { describe, expect, test } from "bun:test";
import { danglingViolations } from "../../src/traceability/staged-dangling.js";

describe("dangling relationship findings", () => {
  test("names each link under the full check's rule, with the way out", () => {
    expect(
      danglingViolations([
        { type: "relates_to", from: "REQ-a", to: "REQ-b" },
        { type: "implements", from: "SYM-c", to: "REQ-d" },
      ]),
    ).toStrictEqual([
      {
        rule: "no-dangling-refs",
        entityId: "REQ-a",
        description:
          "REQ-a relates_to REQ-b, but the staged knowledge does not hold both. Restore the missing entity and stage it, or remove the link (kb_delete) and stage that.",
      },
      {
        rule: "no-dangling-refs",
        entityId: "SYM-c",
        description:
          "SYM-c implements REQ-d, but the staged knowledge does not hold both. Restore the missing entity and stage it, or remove the link (kb_delete) and stage that.",
      },
    ]);
  });
});
