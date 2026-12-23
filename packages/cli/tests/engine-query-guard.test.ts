import { describe, expect, test } from "bun:test";
import { goalCheckFailure } from "../src/engine-query-guard.js";

describe("engine query guard", () => {
  test("names the guard's reason in the refusal", () => {
    expect(
      goalCheckFailure("permission_error(call, kibi_engine_goal, shell/1)")
        .message,
    ).toBe(
      "Kibi engine accepts only typed Kibi predicates; arbitrary Prolog goals are not exposed (permission_error(call, kibi_engine_goal, shell/1))",
    );
  });

  test("reports a check that failed as a failure, not as a refusal", () => {
    expect(goalCheckFailure("resource_error(memory)").message).toBe(
      "Kibi engine could not check the goal: resource_error(memory)",
    );
    expect(goalCheckFailure(undefined).message).toBe(
      "Kibi engine could not check the goal: undefined",
    );
  });
});
