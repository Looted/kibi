import { describe, expect, it } from "bun:test";

import {
  ONBOARDING_NO_MATCH_CHOICE,
  validateHarvestOnboardingResult,
  validateKibiPlugin,
} from "@getkibi/plugin-sdk";

import {
  BuiltinOnboardingHarvester,
  createBuiltinOnboardingHarvester,
  kibiPlugin,
} from "../src/index.js";

describe("BuiltinOnboardingHarvester", () => {
  it("is exported on builtin kibiPlugin and satisfies kibi.plugin.v1 validation", () => {
    const validated = validateKibiPlugin(kibiPlugin);
    expect(validated.capabilities.onboardingHarvester?.id).toBe(
      "kibi-plugin-builtin.onboarding-harvester",
    );
    const created = createBuiltinOnboardingHarvester();
    expect(created).toBeInstanceOf(BuiltinOnboardingHarvester);
    expect(created.id).toBe("kibi-plugin-builtin.onboarding-harvester");
  });

  it("returns empty decisions when optional collections are omitted", () => {
    const harvester = createBuiltinOnboardingHarvester();
    expect(harvester.harvest({})).toStrictEqual({
      docDecisions: [],
      symbolDecisions: [],
      testDecisions: [],
    });
  });

  it("classifies doc spans, symbol roles, and exact token matches across boundary conditions", () => {
    const harvester = createBuiltinOnboardingHarvester();
    const input = {
      docSpans: [
        {
          spanKey: "q-todo",
          path: "docs/spec.md",
          line: 1,
          text: "  TODO: decide retry window  ",
        },
        {
          spanKey: "q-mark",
          path: "docs/spec.md",
          line: 2,
          text: "Does guest quota apply?   ",
        },
        {
          spanKey: "q-mid-mark-not-question",
          path: "docs/spec.md",
          line: 3,
          text: "See ?param in query string docs",
        },
        {
          spanKey: "q-mid-todo-not-question",
          path: "docs/spec.md",
          line: 4,
          text: "The todo list table stores items",
        },
        {
          spanKey: "r1",
          path: "docs/spec.md",
          line: 5,
          text: "  Rationale: avoids thundering herds",
        },
        {
          spanKey: "r-mid-not-rationale",
          path: "docs/spec.md",
          line: 6,
          text: "No rationale: field is needed here",
        },
        {
          spanKey: "n1",
          path: "docs/spec.md",
          line: 7,
          text: "Tokens shall expire within 15 minutes",
        },
        {
          spanKey: "i1",
          path: "README.md",
          line: 8,
          text: "Run npm install to get started",
        },
      ],
      symbols: [
        {
          symbolKey: "s-type",
          path: "src/types.ts",
          name: "WebhookOptions",
          kind: "  INTERFACE  ",
          signature: "export interface WebhookOptions {}",
        },
        {
          symbolKey: "s-enum",
          path: "src/types.ts",
          name: "Mode",
          kind: "enum",
          signature: "export enum Mode {}",
        },
        {
          symbolKey: "s-alias",
          path: "src/types.ts",
          name: "Id",
          kind: "type",
          signature: "export type Id = string;",
        },
        {
          symbolKey: "s-const-space",
          path: "src/webhook/policy.ts",
          name: "  MAX_WEBHOOK_SKEW  ",
          kind: "const",
          signature: "export const MAX_WEBHOOK_SKEW = 300;",
        },
        {
          symbolKey: "s-const-tight",
          path: "src/webhook/policy.ts",
          name: "MIN_SKEW",
          kind: "const",
          signature: "const MIN_SKEW=5;",
        },
        {
          symbolKey: "s-const-prefix-lower",
          path: "src/webhook/policy.ts",
          name: "foo_MAX_SKEW",
          kind: "const",
          signature: "const foo_MAX_SKEW = 5;",
        },
        {
          symbolKey: "s-const-suffix-lower",
          path: "src/webhook/policy.ts",
          name: "MAX_SKEW_foo",
          kind: "const",
          signature: "const MAX_SKEW_foo = 5;",
        },
        {
          symbolKey: "s-const-str",
          path: "src/webhook/policy.ts",
          name: "MAX_WEBHOOK_MODE",
          kind: "const",
          signature: "export const MAX_WEBHOOK_MODE = 'strict';",
        },
        {
          symbolKey: "s-wire",
          path: "src/router.ts",
          name: "registerRoutes",
          kind: "function",
          signature: "export function registerRoutes()",
        },
        {
          symbolKey: "s-acronym",
          path: "a.ts",
          name: "parseJWTClaim",
          kind: "function",
          signature: "export function parseJWTClaim()",
        },
        {
          symbolKey: "s-short",
          path: "a.ts",
          name: "x",
          kind: "function",
          signature: "export function x()",
        },
      ],
      testBlocks: [
        {
          testKey: "t-75-tie-first",
          path: "tests/jwt.test.ts",
          line: 10,
          suiteTitle: "jwt",
          testTitle: "alpha beta delta",
        },
        {
          testKey: "t-50-below",
          path: "tests/jwt.test.ts",
          line: 20,
          testTitle: "alpha beta gamma omega",
        },
        {
          testKey: "t-subj-only",
          path: "tests/subj.test.ts",
          line: 30,
          testTitle: "customsubjtoken",
        },
        {
          testKey: "t-empty-tokens",
          path: "tests/empty.test.ts",
          line: 40,
          testTitle: "a b",
        },
      ],
      requirementTargets: [
        {
          requirementKey: "req:jwt",
          statement: "Parse JWT claim tokens",
        },
        {
          requirementKey: "req:tie-1",
          statement: "jwt alpha beta rules",
        },
        {
          requirementKey: "req:tie-2",
          statement: "jwt alpha delta rules",
        },
        {
          requirementKey: "req:subj",
          subjectKey: "customsubjtoken",
          statement: "Unrelated prose",
        },
      ],
    };

    const result = validateHarvestOnboardingResult(
      harvester.harvest(input),
      input,
    );

    expect(result.docDecisions).toStrictEqual([
      { spanKey: "q-todo", kind: "open_question", confidence: 1 },
      { spanKey: "q-mark", kind: "open_question", confidence: 1 },
      { spanKey: "q-mid-mark-not-question", kind: "ignore", confidence: 0 },
      { spanKey: "q-mid-todo-not-question", kind: "ignore", confidence: 0 },
      { spanKey: "r1", kind: "rationale", confidence: 1 },
      { spanKey: "r-mid-not-rationale", kind: "ignore", confidence: 0 },
      { spanKey: "n1", kind: "normative_intent", confidence: 1 },
      { spanKey: "i1", kind: "ignore", confidence: 0 },
    ]);

    expect(result.symbolDecisions).toStrictEqual([
      {
        symbolKey: "s-type",
        role: "type_only",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 1,
      },
      {
        symbolKey: "s-enum",
        role: "type_only",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 1,
      },
      {
        symbolKey: "s-alias",
        role: "type_only",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 1,
      },
      {
        symbolKey: "s-const-space",
        role: "config_invariant",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 0.5,
      },
      {
        symbolKey: "s-const-tight",
        role: "config_invariant",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 0.5,
      },
      {
        symbolKey: "s-const-prefix-lower",
        role: "behavioral",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 0.5,
      },
      {
        symbolKey: "s-const-suffix-lower",
        role: "behavioral",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 0.5,
      },
      {
        symbolKey: "s-const-str",
        role: "behavioral",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 0.5,
      },
      {
        symbolKey: "s-wire",
        role: "wiring",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 1,
      },
      {
        symbolKey: "s-acronym",
        role: "behavioral",
        matchedRequirementKey: "req:jwt",
        confidence: 1,
      },
      {
        symbolKey: "s-short",
        role: "behavioral",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 0.5,
      },
    ]);

    expect(result.testDecisions).toStrictEqual([
      {
        testKey: "t-75-tie-first",
        matchedRequirementKey: "req:tie-1",
        confidence: 0.75,
      },
      {
        testKey: "t-50-below",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 0,
      },
      {
        testKey: "t-subj-only",
        matchedRequirementKey: "req:subj",
        confidence: 1,
      },
      {
        testKey: "t-empty-tokens",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 0,
      },
    ]);

    // Omitted requirementTargets returns no_match with confidence 0 for tests and 0.5 fallback for symbols
    const noTargets = harvester.harvest({
      symbols: input.symbols.slice(9, 10),
      testBlocks: input.testBlocks.slice(0, 1),
    });
    expect(noTargets.symbolDecisions[0]).toStrictEqual({
      symbolKey: "s-acronym",
      role: "behavioral",
      matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
      confidence: 0.5,
    });
    expect(noTargets.testDecisions[0]).toStrictEqual({
      testKey: "t-75-tie-first",
      matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
      confidence: 0,
    });
  });
});
