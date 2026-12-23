import { expect, test } from "bun:test";
import type { PrologProcess } from "@getkibi/runtime";
import { handleKbDeriveTestPlan } from "../../src/tools/derive-test-plan.js";

test("the test-plan mode asks the session engine for typed calls", async () => {
  const methods: string[] = [];
  const prolog = {
    rpc: async (method: string) => {
      methods.push(method);
      return { ok: true, result: { found: false, entity: null } };
    },
  } as unknown as PrologProcess;

  await expect(
    handleKbDeriveTestPlan(prolog, { entityId: "REQ-absent" }),
  ).rejects.toThrow("Entity not found: REQ-absent");
  expect(methods).toEqual(["get_entity"]);
});
