import { describe, expect, test } from "bun:test";
import {
  checkCommandGoal,
  goalGuardCheck,
  goalRefusal,
} from "../src/engine-query-guard.js";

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

  test("checks every rule when none is named, else exactly that rule", () => {
    expect(checkCommandGoal(undefined)).toBe(
      "checks:check_all_json(JsonString)",
    );
    for (const rule of ["a", "a_b9", "source-quarantined"]) {
      expect(checkCommandGoal(rule)).toBe(
        `checks:check_selected_json(['${rule}'], JsonString)`,
      );
    }
  });

  test("refuses anything that is not a lowercase rule name", () => {
    for (const rule of [null, 7, ["a"], "", "A", "9a", "a b", "a')", "xA"]) {
      expect(() => checkCommandGoal(rule)).toThrow(
        "engine.check.rule must be a lowercase rule name",
      );
    }
  });
});
