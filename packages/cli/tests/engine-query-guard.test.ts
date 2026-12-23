import { describe, expect, test } from "bun:test";
import { goalGuardCheck, goalRefusal } from "../src/engine-query-guard.js";

describe("engine query guard", () => {
  test("hands the guard the goal's UTF-8 text in Base64", () => {
    expect(goalGuardCheck("member(X, ['é'])")).toBe(
      `kibi_goal_guard:kibi_check_goal_base64('${Buffer.from("member(X, ['é'])", "utf8").toString("base64")}')`,
    );
  });

  test("names the guard's reason in the refusal", () => {
    expect(goalRefusal("refused(shell/1)").message).toBe(
      "Kibi engine accepts only typed Kibi predicates; arbitrary Prolog goals are not exposed (refused(shell/1))",
    );
  });
});
