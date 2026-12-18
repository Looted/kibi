import { afterAll, describe, expect, mock, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const modulePath = "../../src/public/operations/discovery-entities.js";
// A copy: the module's own exports are replaced by the mock below.
const actual = { ...(await import(modulePath)) };

/** The stored requirements the mocked store answers with, by id. */
const STORED: Record<string, Record<string, unknown>> = {
  "REQ-old": { id: "REQ-old", type: "req", status: "open", title: "Old" },
};

mock.module(modulePath, () => ({
  ...actual,
  loadEntities: async (
    _prolog: unknown,
    input: { id?: string },
  ): Promise<Record<string, unknown>[]> => {
    const row = input.id === undefined ? undefined : STORED[input.id];
    return row === undefined ? [] : [row];
  },
}));

// Other files in this process read the real module.
afterAll(() => {
  mock.module(modulePath, () => actual);
});

const { buildSupersedePlan } = await import(
  "../../src/operations/supersede/plan.js"
);

describe("the supersede plan's reason", () => {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-plan-why-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const context = {
    workspaceRoot: root,
    prolog: {
      query: async () => ({ success: true, bindings: { Fs: "[]" } }),
    },
  } as unknown as Parameters<typeof buildSupersedePlan>[1];
  const input = (extra: Record<string, unknown>) =>
    ({
      from: "REQ-old",
      to: "REQ-new",
      statement: "REQ-new must hold for every sender.",
      why: "Owners asked.",
      origin: { kind: "human", ref: "owners asked for it, forget the old one" },
      ...extra,
    }) as Parameters<typeof buildSupersedePlan>[0];

  test("under the minimum is refused with the shared rule", async () => {
    const refused = await buildSupersedePlan(input({}), context).catch(
      (error) => error,
    );
    expect(refused.message).toContain(
      "The reason for replacing REQ-old is 2 words and must be at least 12",
    );
    expect(refused.message).not.toContain("so none is carried");
    expect(refused.issues).toEqual([{ rule: "why_too_short", field: "why" }]);
  });

  test("under the minimum with dropsReason says none is carried", async () => {
    const refused = await buildSupersedePlan(
      input({ dropsReason: "forget the old one" }),
      context,
    ).catch((error) => error);
    expect(refused.message).toContain("so none is carried");
  });
});
