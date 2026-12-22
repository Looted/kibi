import { describe, expect, it } from "bun:test";

import {
  type HarvestOnboardingInput,
  type HarvestOnboardingResult,
  ONBOARDING_HARVESTER_CAPABILITY_ID,
  ONBOARDING_NO_MATCH_CHOICE,
  type OnboardingHarvesterV1,
  type PluginProviderStamp,
} from "@getkibi/plugin-sdk";

import { composeOnboardingHarvest } from "../../src/plugins/compose-onboarding-harvester.js";
import type {
  CapabilityModeResolution,
  CapabilityProviderBinding,
} from "../../src/plugins/registry.js";

function makeBinding(
  id: string,
  mode: CapabilityProviderBinding<OnboardingHarvesterV1>["mode"],
  harvest: OnboardingHarvesterV1["harvest"],
  network = false,
): CapabilityProviderBinding<OnboardingHarvesterV1> {
  const stamp: PluginProviderStamp = {
    pluginId: id,
    pluginVersion: "1.0.0",
    capability: ONBOARDING_HARVESTER_CAPABILITY_ID,
    mode: mode === "builtin" ? "augment" : mode,
    external: mode !== "builtin",
    network,
    metered: false,
  };
  return {
    pluginId: id,
    pluginVersion: "1.0.0",
    packageName: mode === "builtin" ? null : `pkg-${id}`,
    mode,
    permissions: { network, metered: false, secrets: [] },
    external: mode !== "builtin",
    capability: { id: `${id}.harvester`, harvest },
    stamp,
  };
}

const SAMPLE_INPUT: HarvestOnboardingInput = {
  docSpans: [
    { spanKey: "d1", path: "docs/a.md", line: 1, text: "line 1" },
    { spanKey: "d2", path: "docs/a.md", line: 2, text: "line 2" },
  ],
  symbols: [
    {
      symbolKey: "s1",
      path: "src/a.ts",
      name: "verifyToken",
      kind: "function",
      signature: "export function verifyToken()",
    },
    {
      symbolKey: "s2",
      path: "src/a.ts",
      name: "MAX_TTL",
      kind: "const",
      signature: "export const MAX_TTL = 60",
    },
  ],
  testBlocks: [
    {
      testKey: "t1",
      path: "tests/a.test.ts",
      line: 5,
      testTitle: "verifies token",
    },
  ],
  requirementTargets: [{ requirementKey: "r1", statement: "Verify token" }],
};

describe("composeOnboardingHarvest", () => {
  const builtinHarvest: OnboardingHarvesterV1["harvest"] = (inp) => ({
    docDecisions: (inp.docSpans ?? []).map((s) => ({
      spanKey: s.spanKey,
      kind: "ignore",
      confidence: 0,
    })),
    symbolDecisions: (inp.symbols ?? []).map((s) => ({
      symbolKey: s.symbolKey,
      role: "behavioral",
      matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
      confidence: 0,
    })),
    testDecisions: (inp.testBlocks ?? []).map((t) => ({
      testKey: t.testKey,
      matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
      confidence: 0,
    })),
  });

  it("ignores external providers outside kb_plan_bootstrap and strips network:true providers on kb_plan_bootstrap", async () => {
    const extCalls: string[] = [];
    const resolution: CapabilityModeResolution<OnboardingHarvesterV1> = {
      builtin: makeBinding("builtin", "builtin", builtinHarvest),
      replace: makeBinding(
        "net-rep",
        "replace",
        () => {
          extCalls.push("net-rep");
          return { docDecisions: [], symbolDecisions: [], testDecisions: [] };
        },
        true,
      ),
      augment: [],
      shadow: [],
    };

    const offAllowlist = await composeOnboardingHarvest(
      resolution,
      SAMPLE_INPUT,
      { operationName: "kb_check" },
    );
    expect(extCalls).toHaveLength(0);
    expect(offAllowlist.stamps[0]?.pluginId).toBe("builtin");

    const onBootstrap = await composeOnboardingHarvest(
      resolution,
      SAMPLE_INPUT,
      { operationName: "kb_plan_bootstrap" },
    );
    expect(extCalls).toHaveLength(0);
    expect(onBootstrap.stamps[0]?.pluginId).toBe("builtin");
  });

  it("merges replace provider results over builtin and falls back to builtin on invalid/throwing replace", async () => {
    const replaceOk = makeBinding("klom", "replace", () => ({
      docDecisions: [
        { spanKey: "d1", kind: "normative_intent", confidence: 0.9 },
      ],
      symbolDecisions: [
        {
          symbolKey: "s1",
          role: "behavioral",
          matchedRequirementKey: "r1",
          confidence: 0.88,
        },
      ],
      testDecisions: [
        { testKey: "t1", matchedRequirementKey: "r1", confidence: 0.92 },
      ],
    }));
    const merged = await composeOnboardingHarvest(
      {
        builtin: makeBinding("builtin", "builtin", builtinHarvest),
        replace: replaceOk,
        augment: [],
        shadow: [],
      },
      SAMPLE_INPUT,
      { operationName: "kb_plan_bootstrap" },
    );
    expect(merged.fallbackUsed).toBe(false);
    expect(merged.result.docDecisions).toStrictEqual([
      { spanKey: "d1", kind: "normative_intent", confidence: 0.9 },
      { spanKey: "d2", kind: "ignore", confidence: 0 },
    ]);
    expect(merged.result.symbolDecisions[0]?.matchedRequirementKey).toBe("r1");
    expect(merged.result.symbolDecisions[1]?.matchedRequirementKey).toBe(
      "no_match",
    );

    // Invalid foreign requirement key triggers fallback to builtin
    const badReplace = makeBinding("bad", "replace", () => ({
      docDecisions: [],
      symbolDecisions: [
        {
          symbolKey: "s1",
          role: "behavioral",
          matchedRequirementKey: "invented",
          confidence: 0.9,
        },
      ],
      testDecisions: [],
    }));
    const fallback = await composeOnboardingHarvest(
      {
        builtin: makeBinding("builtin", "builtin", builtinHarvest),
        replace: badReplace,
        augment: [],
        shadow: [],
      },
      SAMPLE_INPUT,
      { operationName: "kb_plan_bootstrap" },
    );
    expect(fallback.fallbackUsed).toBe(true);
    expect(fallback.diagnostics[0]?.code).toBe("INVALID_CAPABILITY_RESULT");
    expect(fallback.stamps[0]?.fallbackUsed).toBe(true);

    // Both replace and builtin fail
    const bothFail = await composeOnboardingHarvest(
      {
        builtin: makeBinding("builtin-bad", "builtin", () => {
          throw new Error("builtin down");
        }),
        replace: badReplace,
        augment: [],
        shadow: [],
      },
      SAMPLE_INPUT,
      { operationName: "kb_plan_bootstrap" },
    );
    expect(bothFail.diagnostics).toHaveLength(2);

    // Builtin fails without replace, and augment runs with omitted requirementTargets
    const noTargetsInput: HarvestOnboardingInput = {
      docSpans: [{ spanKey: "d1", path: "docs/a.md", line: 1, text: "line 1" }],
    };
    const builtinFailNoReplace = await composeOnboardingHarvest(
      {
        builtin: makeBinding("builtin-bad", "builtin", () => {
          throw new Error("builtin down");
        }),
        replace: null,
        augment: [],
        shadow: [],
      },
      noTargetsInput,
      { operationName: "kb_plan_bootstrap" },
    );
    expect(builtinFailNoReplace.diagnostics).toHaveLength(1);

    const augWithoutTargets = await composeOnboardingHarvest(
      {
        builtin: makeBinding("builtin", "builtin", builtinHarvest),
        replace: null,
        augment: [
          makeBinding("aug-ok", "augment", () => ({
            docDecisions: [],
            symbolDecisions: [],
            testDecisions: [],
          })),
        ],
        shadow: [],
      },
      noTargetsInput,
      { operationName: "kb_plan_bootstrap" },
    );
    expect(augWithoutTargets.stamps).toHaveLength(2);
  });

  it("runs augment providers on unresolved subsets and records shadow comparisons without merging", async () => {
    const augCalls: HarvestOnboardingInput[] = [];
    const aug1 = makeBinding("aug1", "augment", () => {
      throw new Error("aug1 failed");
    });
    const aug2 = makeBinding("aug2", "augment", (inp) => {
      augCalls.push(inp);
      return {
        docDecisions: [
          { spanKey: "d1", kind: "open_question", confidence: 0.85 },
          { spanKey: "d2", kind: "observation", confidence: 0.81 },
        ],
        symbolDecisions: [
          {
            symbolKey: "s1",
            role: "behavioral",
            matchedRequirementKey: "r1",
            confidence: 0.9,
          },
          {
            symbolKey: "s2",
            role: "config_invariant",
            matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
            confidence: 0.95,
          },
        ],
        testDecisions: [
          { testKey: "t1", matchedRequirementKey: "r1", confidence: 0.93 },
        ],
      };
    });
    let aug3Called = false;
    const aug3 = makeBinding("aug3", "augment", () => {
      aug3Called = true;
      return { docDecisions: [], symbolDecisions: [], testDecisions: [] };
    });

    const shadowOk = makeBinding("sh-ok", "shadow", () => ({
      docDecisions: [{ spanKey: "d1", kind: "rationale", confidence: 0.7 }],
      symbolDecisions: [],
      testDecisions: [],
    }));
    const shadowErr = makeBinding("sh-err", "shadow", () => {
      throw new Error("shadow boom");
    });

    const res: HarvestOnboardingResult | unknown =
      await composeOnboardingHarvest(
        {
          builtin: makeBinding("builtin", "builtin", builtinHarvest),
          replace: null,
          augment: [aug1, aug2, aug3],
          shadow: [shadowOk, shadowErr],
        },
        SAMPLE_INPUT,
        { operationName: "kb_plan_bootstrap" },
      );
    const composed = res as Awaited<
      ReturnType<typeof composeOnboardingHarvest>
    >;
    expect(augCalls).toHaveLength(1);
    expect(aug3Called).toBe(false);
    expect(composed.result.docDecisions[0]?.kind).toBe("open_question");
    expect(composed.result.symbolDecisions[1]?.role).toBe("config_invariant");
    expect(composed.result.testDecisions[0]?.matchedRequirementKey).toBe("r1");
    expect(composed.shadowComparisons).toHaveLength(1);
    expect(composed.shadowComparisons[0]?.stamp.pluginId).toBe("sh-ok");
    expect(composed.diagnostics.map((d) => d.pluginId)).toStrictEqual([
      "aug1",
      "sh-err",
    ]);

    // Low-confidence builtin config_invariant (0.5) is forwarded to augment and can be upgraded or reclassified
    const lowConfBuiltin = makeBinding("builtin-low", "builtin", (inp) => ({
      docDecisions: [],
      symbolDecisions: (inp.symbols ?? []).map((s) => ({
        symbolKey: s.symbolKey,
        role: "config_invariant",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 0.5,
      })),
      testDecisions: [],
    }));
    const reclassifyAug = makeBinding("aug-reclass", "augment", () => ({
      docDecisions: [],
      symbolDecisions: [
        {
          symbolKey: "s1",
          role: "wiring",
          matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
          confidence: 0.91,
        },
        {
          symbolKey: "s2",
          role: "config_invariant",
          matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
          confidence: 0.94,
        },
      ],
      testDecisions: [],
    }));
    const upgraded = await composeOnboardingHarvest(
      {
        builtin: lowConfBuiltin,
        replace: null,
        augment: [reclassifyAug],
        shadow: [],
      },
      { symbols: SAMPLE_INPUT.symbols },
      { operationName: "kb_plan_bootstrap" },
    );
    expect(upgraded.result.symbolDecisions).toStrictEqual([
      {
        symbolKey: "s1",
        role: "wiring",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 0.91,
      },
      {
        symbolKey: "s2",
        role: "config_invariant",
        matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
        confidence: 0.94,
      },
    ]);
  });
});
