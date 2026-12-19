import { describe, expect, test } from "bun:test";
import {
  RULES,
  RULE_NAMES,
  getCanonicalRules,
  getDefaultRules,
  getEffectiveRules,
  getLayerRules,
  getRuleDefinition,
  getRuleEnforcementClass,
  getRuleLayer,
  isCanonicalRule,
  layerRunsAtLevel,
  ruleRunsByDefault,
  validateRuleName,
} from "../../src/utils/rule-registry.js";

const names = (cls: string) =>
  RULES.filter((rule) => rule.enforcementClass === cls)
    .map((rule) => rule.name)
    .sort();

describe("rule registry by enforcement class", () => {
  test("each class holds the rules the registry JSON assigns it", () => {
    expect(names("migration")).toStrictEqual([
      "semantic-completeness",
      "strict-readiness",
    ]);
    expect(names("canonical")).toContain("no-cycles");
    expect(names("advisory")).toContain("entity-id-style");
    expect(RULE_NAMES.size).toBe(RULES.length);
  });

  test("canonical rules are exactly the canonical class", () => {
    expect([...getCanonicalRules()].sort()).toStrictEqual(names("canonical"));
    expect(isCanonicalRule("no-cycles")).toBe(true);
    expect(isCanonicalRule("entity-id-style")).toBe(false);
    expect(isCanonicalRule("unknown-rule")).toBe(false);
  });

  test("default rules are canonical plus advisory", () => {
    expect([...getDefaultRules()].sort()).toStrictEqual(
      [...names("canonical"), ...names("advisory")].sort(),
    );
    expect(ruleRunsByDefault("canonical")).toBe(true);
    expect(ruleRunsByDefault("advisory")).toBe(true);
    expect(ruleRunsByDefault("migration")).toBe(false);
    expect([...getEffectiveRules()].sort()).toStrictEqual(
      [...getDefaultRules()].sort(),
    );
  });

  test("a selection keeps only known rules", () => {
    expect([...getEffectiveRules(["strict-readiness", "nope"])]).toStrictEqual([
      "strict-readiness",
    ]);
    expect([...getEffectiveRules([])]).toStrictEqual([]);
  });

  test("lookups by name", () => {
    expect(getRuleDefinition("no-cycles")?.name).toBe("no-cycles");
    expect(getRuleDefinition("nope")).toBeUndefined();
    expect(getRuleEnforcementClass("strict-readiness")).toBe("migration");
    expect(getRuleEnforcementClass("nope")).toBeUndefined();
  });

  test("validateRuleName lists every valid rule for an unknown name", () => {
    expect(validateRuleName("no-cycles")).toBeNull();
    expect(validateRuleName("nope")).toBe(
      `Unknown rule: nope. Valid rules: ${RULES.map((rule) => rule.name).join(", ")}`,
    );
  });
});

describe("rule registry by layer", () => {
  const verification = [
    "domain-member-uncovered",
    "evidence-floor",
    "must-positive-scenario",
    "must-priority-coverage",
    "proof-contract-claims",
    "proof-contract-symbols",
    "symbol-coverage",
  ];

  test("a rule's layer comes from the registry, unknown for an unknown rule", () => {
    expect(getRuleLayer("symbol-coverage")).toBe("verification");
    expect(getRuleLayer("no-cycles")).toBe("knowledge");
    expect(getRuleLayer("nope")).toBeUndefined();
  });

  test("each layer holds exactly its own rules", () => {
    expect([...getLayerRules("verification")].sort()).toStrictEqual(
      verification,
    );
    const knowledge = getLayerRules("knowledge");
    expect(knowledge.size + verification.length).toBe(RULES.length);
    expect(knowledge.has("no-cycles")).toBe(true);
    expect(knowledge.has("symbol-coverage")).toBe(false);
    expect([...knowledge]).toStrictEqual(
      RULES.filter((rule) => rule.layer === "knowledge").map(
        (rule) => rule.name,
      ),
    );
  });

  test("the knowledge layer runs at every level, the verification layer only at test", () => {
    expect(layerRunsAtLevel("knowledge", "remember")).toBe(true);
    expect(layerRunsAtLevel("knowledge", "test")).toBe(true);
    expect(layerRunsAtLevel("verification", "remember")).toBe(false);
    expect(layerRunsAtLevel("verification", "test")).toBe(true);
  });

  test("the default rules of level remember leave the verification layer out", () => {
    const atRemember = getDefaultRules("remember");
    const atTest = getDefaultRules("test");
    for (const rule of verification) expect(atRemember.has(rule)).toBe(false);
    expect(atTest.has("symbol-coverage")).toBe(true);
    expect(atRemember.has("no-cycles")).toBe(true);
    expect([...getDefaultRules()].sort()).toStrictEqual([...atTest].sort());
    expect([...getEffectiveRules(undefined, "remember")].sort()).toStrictEqual(
      [...atRemember].sort(),
    );
  });
});
