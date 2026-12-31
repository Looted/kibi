import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { kibiPlugin as builtinPlugin } from "@getkibi/plugin-builtin";
import { createJevPlugin } from "@getkibi/plugin-jev";
import {
  KIBI_PLUGIN_API_VERSION,
  type KibiPluginV1,
  NEW_PROPERTY_CHOICE,
  NEW_SUBJECT_CHOICE,
  ONBOARDING_HARVESTER_CAPABILITY_ID,
  PROPERTY_ALIGNMENT_CAPABILITY_ID,
  type PluginMode,
  SEMANTIC_CLASSIFIER_CAPABILITY_ID,
  VOCABULARY_ALIGNMENT_CAPABILITY_ID,
  defineKibiPlugin,
} from "@getkibi/plugin-sdk";

import { executeModelRequirement } from "../../src/operations/modeling/model-requirement.js";
import { composeOnboardingHarvest } from "../../src/plugins/compose-onboarding-harvester.js";
import { composePropertyRanking } from "../../src/plugins/compose-property-alignment.js";
import { composeSemanticClassification } from "../../src/plugins/compose-semantic-classifier.js";
import {
  composeClaimComparison,
  composeSubjectRanking,
} from "../../src/plugins/compose-vocabulary-alignment.js";
import {
  type ProviderNotConsulted,
  mergeNotConsulted,
  providersNotRun,
} from "../../src/plugins/provider-consultation.js";
import {
  CapabilityRegistry,
  createStubBuiltinPlugin,
} from "../../src/plugins/registry.js";
import type {
  OperationContext,
  PrologPort,
  PrologQueryResult,
} from "../../src/public/operations/runtime-types.js";
import { compileIntentSpec } from "../../src/public/operations/specs/planning.js";
import { executeSemanticAdvisor } from "../../src/public/operations/specs/semantic.js";

const SECRET = "TYPESAFE_API_KEY";
const saved = process.env[SECRET];
const workspaceRoot = mkdtempSync(path.join(tmpdir(), "kibi-consultation-"));

beforeEach(() => {
  Reflect.deleteProperty(process.env, SECRET);
});

afterEach(() => {
  if (saved === undefined) Reflect.deleteProperty(process.env, SECRET);
  else process.env[SECRET] = saved;
});

process.on("exit", () =>
  rmSync(workspaceRoot, { recursive: true, force: true }),
);

type Behavior = "answer" | Error;

const coded = (code: string, message: string): Error =>
  Object.assign(new Error(message), { code });

type Provider = Readonly<{
  name: string;
  mode: PluginMode;
  behavior?: Behavior;
  network?: boolean;
  secrets?: string[];
}>;

const CAPABILITIES = [
  SEMANTIC_CLASSIFIER_CAPABILITY_ID,
  VOCABULARY_ALIGNMENT_CAPABILITY_ID,
  PROPERTY_ALIGNMENT_CAPABILITY_ID,
  ONBOARDING_HARVESTER_CAPABILITY_ID,
] as const;

/** A plugin whose every capability answers "nothing to add" or throws. */
function plugin(provider: Provider, calls: string[]): KibiPluginV1 {
  const run = <T>(answer: T): T => {
    calls.push(provider.name);
    if (provider.behavior instanceof Error) throw provider.behavior;
    return answer;
  };
  const id = provider.name;
  return defineKibiPlugin({
    apiVersion: KIBI_PLUGIN_API_VERSION,
    id,
    version: "1.0.0",
    permissions: {
      network: provider.network ?? true,
      metered: false,
      secrets: provider.secrets ?? [SECRET],
    },
    capabilities: {
      semanticClassifier: {
        id: `${id}.classifier`,
        classify: (input) =>
          run({
            decisions: input.propositions.map((p) => ({
              claimKey: p.claimKey,
              lane: "rule" as const,
              confidence: 0.6,
            })),
          }),
      },
      vocabularyAlignment: {
        id: `${id}.vocabulary`,
        rankSubjects: (input) =>
          run({
            decisions: input.clauses.map((c) => ({
              claimKey: c.claimKey,
              choice: NEW_SUBJECT_CHOICE,
              confidence: 0.5,
            })),
          }),
        compareClaims: (input) =>
          run({
            judgments: input.pairs.map((pair) => ({
              pairKey: pair.pairKey,
              sameObligation: false,
              confidence: 0.5,
            })),
          }),
      },
      propertyAlignment: {
        id: `${id}.property`,
        rankProperties: (input) =>
          run({
            decisions: input.clauses.map((c) => ({
              claimKey: c.claimKey,
              choice: NEW_PROPERTY_CHOICE,
              confidence: 0.5,
            })),
          }),
      },
      onboardingHarvester: {
        id: `${id}.harvester`,
        harvest: () =>
          run({ docDecisions: [], symbolDecisions: [], testDecisions: [] }),
      },
    },
  });
}

/** A builtin whose answers are all resolved, all unresolved, or a failure. */
function builtin(state: "resolved" | "unresolved" | "failing"): KibiPluginV1 {
  const stub = createStubBuiltinPlugin();
  const failWhenAsked = <T>(answer: T): T => {
    if (state === "failing") throw new Error("builtin broke");
    return answer;
  };
  const resolved = state === "resolved";
  return {
    ...stub,
    capabilities: {
      ...stub.capabilities,
      semanticClassifier: {
        id: "test.classifier",
        classify: (input) =>
          failWhenAsked({
            decisions: input.propositions.map((p) => ({
              claimKey: p.claimKey,
              lane: resolved ? ("strict_property" as const) : ("none" as const),
              confidence: 1,
            })),
          }),
      },
      vocabularyAlignment: {
        id: "test.vocabulary",
        rankSubjects: (input) =>
          failWhenAsked({
            decisions: input.clauses.map((c) => ({
              claimKey: c.claimKey,
              choice: resolved
                ? (c.candidates[0]?.subjectKey ?? NEW_SUBJECT_CHOICE)
                : NEW_SUBJECT_CHOICE,
              confidence: 1,
            })),
          }),
        compareClaims: (input) =>
          failWhenAsked({
            judgments: input.pairs.map((pair) => ({
              pairKey: pair.pairKey,
              sameObligation: resolved,
              confidence: 1,
            })),
          }),
      },
      propertyAlignment: {
        id: "test.property",
        rankProperties: (input) =>
          failWhenAsked({
            decisions: input.clauses.map((c) => ({
              claimKey: c.claimKey,
              choice: resolved
                ? (c.candidates[0]?.propertyKey ?? NEW_PROPERTY_CHOICE)
                : NEW_PROPERTY_CHOICE,
              confidence: 1,
            })),
          }),
      },
      onboardingHarvester: {
        id: "test.harvester",
        harvest: (input) =>
          failWhenAsked({
            docDecisions: (input.docSpans ?? []).map((span) => ({
              spanKey: span.spanKey,
              kind: resolved
                ? ("normative_intent" as const)
                : ("ignore" as const),
              confidence: 1,
            })),
            symbolDecisions: [],
            testDecisions: [],
          }),
      },
    },
  } as KibiPluginV1;
}

function registryOf(
  providers: readonly Provider[],
  state: "resolved" | "unresolved" | "failing" = "unresolved",
  calls: string[] = [],
  base: KibiPluginV1 = builtin(state),
): CapabilityRegistry {
  return new CapabilityRegistry({
    workspaceRoot,
    builtinFactory: () => base,
    projectConfig: {
      plugins: providers.map((provider) => ({
        package: provider.name,
        capabilities: Object.fromEntries(
          CAPABILITIES.map((id) => [id, { mode: provider.mode }]),
        ),
      })),
    },
    loadPlugin: async (_root, packageName) => ({
      packageName,
      plugin: plugin(
        providers.find((p) => p.name === packageName) as Provider,
        calls,
      ),
      resolved: {
        packageName,
        packageRoot: workspaceRoot,
        packageJsonPath: path.join(workspaceRoot, "package.json"),
        packageJson: { name: packageName },
        entryPath: path.join(workspaceRoot, "index.js"),
        entryUrl: `file://${workspaceRoot}/index.js`,
      },
    }),
  });
}

const RANK = {
  clauses: [
    {
      claimKey: "c",
      text: "Sessions expire",
      proposedSubjectKey: "session",
      candidates: [{ subjectKey: "session.lifetime", score: 0.5 }],
    },
  ],
};
const PAIRS = {
  pairs: [
    {
      pairKey: "p",
      sharedKey: "session.lifetime",
      left: { claimText: "a" },
      right: { claimText: "b" },
    },
  ],
};
const PROPERTIES = {
  clauses: [
    {
      claimKey: "c",
      text: "Sessions expire",
      subjectKey: "session.lifetime",
      proposedPropertyKey: "ttl",
      candidates: [{ propertyKey: "lifetime" }],
    },
  ],
};
const PROPOSITIONS = {
  propositions: [{ claimKey: "c", statement: "Sessions expire" }],
};
const HARVEST = {
  docSpans: [{ spanKey: "d", path: "a.md", line: 1, text: "text" }],
};

type Composition = Readonly<{
  notConsulted: readonly ProviderNotConsulted[];
}>;

/** Every composition of the four capabilities, under one operation each. */
const COMPOSITIONS: ReadonlyArray<
  readonly [
    string,
    string,
    (registry: CapabilityRegistry, operation: string) => Promise<Composition>,
  ]
> = [
  [
    "subject ranking",
    "kb_model_requirement",
    async (registry, operationName) =>
      composeSubjectRanking(await registry.resolveVocabularyAlignment(), RANK, {
        operationName,
      }),
  ],
  [
    "claim comparison",
    "kb_model_requirement",
    async (registry, operationName) =>
      composeClaimComparison(
        await registry.resolveVocabularyAlignment(),
        PAIRS,
        { operationName },
      ),
  ],
  [
    "property ranking",
    "kb_model_requirement",
    async (registry, operationName) =>
      composePropertyRanking(
        await registry.resolvePropertyAlignment(),
        PROPERTIES,
        { operationName },
      ),
  ],
  [
    "semantic classification",
    "kb_semantic_advisor",
    async (registry, operationName) =>
      composeSemanticClassification(
        await registry.resolveSemanticClassifiers(),
        PROPOSITIONS,
        { operationName },
      ),
  ],
  [
    "onboarding harvest",
    "kb_plan_bootstrap",
    async (registry, operationName) =>
      composeOnboardingHarvest(
        await registry.resolveOnboardingHarvester(),
        HARVEST,
        { operationName },
      ),
  ],
];

const reasons = (result: Composition) =>
  result.notConsulted.map((item) => `${item.packageName}:${item.reason}`);

describe("compositions report the providers that gave no answer", () => {
  for (const [label, operation, compose] of COMPOSITIONS) {
    // The harvester's operation admits only providers that stay offline.
    const offline = operation !== "kb_plan_bootstrap";

    test(`${label}: a provider that answered is not listed`, async () => {
      for (const mode of ["augment", "replace", "shadow"] as const) {
        const calls: string[] = [];
        const result = await compose(
          registryOf(
            [{ name: "ext", mode, network: offline }],
            "unresolved",
            calls,
          ),
          operation,
        );
        expect(calls).toEqual(["ext"]);
        expect(result.notConsulted).toEqual([]);
      }
    });

    test(`${label}: augment skipped by the builtin answer, a replace answer, a replace failure and a builtin failure`, async () => {
      const augment = {
        name: "aug",
        mode: "augment",
        network: offline,
      } as const;
      const settled = await compose(
        registryOf([augment], "resolved"),
        operation,
      );
      expect(settled.notConsulted).toEqual([
        expect.objectContaining({
          packageName: "aug",
          pluginId: "aug",
          mode: "augment",
          reason: "builtin_resolved",
          message: expect.stringContaining(
            "not consulted: the built-in answer resolved every item.",
          ),
        }),
      ]);
      const replace = {
        name: "rep",
        mode: "replace",
        network: offline,
      } as const;
      expect(
        reasons(await compose(registryOf([replace, augment]), operation)),
      ).toEqual(["aug:replace_answered"]);
      expect(
        reasons(
          await compose(
            registryOf([
              { ...replace, behavior: coded("timeout", "slow") },
              augment,
            ]),
            operation,
          ),
        ),
      ).toEqual(["rep:provider_error", "aug:not_run"]);
      // The classifier still asks augment providers about a claim the failed
      // builtin never decided; the other compositions have nothing to refine.
      expect(
        reasons(await compose(registryOf([augment], "failing"), operation)),
      ).toEqual(label === "semantic classification" ? [] : ["aug:not_run"]);
    });

    test(`${label}: a missing secret and a failed call are told apart`, async () => {
      const provider = {
        name: "ext",
        mode: "augment",
        network: offline,
        behavior: coded("missing_api_key", "no key"),
      } as const;
      const missing = await compose(registryOf([provider]), operation);
      expect(missing.notConsulted).toEqual([
        expect.objectContaining({
          reason: "missing_secret",
          code: "missing_api_key",
          secrets: [SECRET],
          message: expect.stringContaining(
            `not consulted: ${SECRET} is not set. Set it in ~/.config/kibi/env or <workspace>/.env.kibi, then restart Kibi.`,
          ),
        }),
      ]);
      // With the secret present, the same code is only a provider failure.
      process.env[SECRET] = "value-of-the-key";
      const failed = await compose(registryOf([provider]), operation);
      expect(reasons(failed)).toEqual(["ext:provider_error"]);
    });

    test(`${label}: an operation outside the allowlist calls nobody and says so`, async () => {
      const calls: string[] = [];
      const result = await compose(
        registryOf(
          [{ name: "ext", mode: "replace", network: offline }],
          "unresolved",
          calls,
        ),
        "kb_check",
      );
      expect(calls).toEqual([]);
      expect(result.notConsulted).toEqual([
        expect.objectContaining({
          reason: "operation_not_allowed",
          message: expect.stringContaining("kb_check never calls external"),
        }),
      ]);
    });
  }

  test("an offline-only operation names the providers it filters out", async () => {
    for (const [label, , compose] of COMPOSITIONS) {
      // The advisor, modeling and harvest compositions all filter the same way.
      const result = await compose(
        registryOf([{ name: "net", mode: "shadow", network: true }]),
        "kb_plan_bootstrap",
      );
      expect([label, reasons(result)]).toEqual([label, ["net:offline_only"]]);
      expect(result.notConsulted[0]?.message).toContain(
        "kb_plan_bootstrap calls only providers that declare network: false.",
      );
    }
  });

  test("a second augment provider is told the earlier one resolved everything", async () => {
    const result = await composeSemanticClassification(
      await registryOf([
        { name: "first", mode: "augment" },
        { name: "second", mode: "augment" },
      ]).resolveSemanticClassifiers(),
      PROPOSITIONS,
      { operationName: "kb_semantic_advisor" },
    );
    expect(result.notConsulted.map((item) => item.message)).toEqual([
      "second (semantic classifier) not consulted: the earlier providers resolved every item.",
    ]);
  });
});

describe("failure notes", () => {
  const classify = async (behavior: Error, secrets?: string[]) =>
    (
      await composeSemanticClassification(
        await registryOf([
          {
            name: "ext",
            mode: "augment",
            behavior,
            ...(secrets ? { secrets } : {}),
          },
        ]).resolveSemanticClassifiers(),
        PROPOSITIONS,
        { operationName: "kb_semantic_advisor" },
      )
    ).notConsulted[0] as ProviderNotConsulted;

  test("never carry a secret value or a credential-looking token", async () => {
    process.env[SECRET] = "plain-secret-value";
    const note = await classify(
      coded(
        "plain-secret-value",
        "bad plain-secret-value api_key=hunter2 sk-abc123",
      ),
    );
    expect(note.message).toContain("the call to it failed ([redacted])");
    expect(JSON.stringify(note)).not.toMatch(
      /plain-secret-value|hunter2|sk-abc123/,
    );
  });

  test("recognise a missing secret from the message, and list every unset name", async () => {
    const note = await classify(new Error("EXTRA_TOKEN is not set"), [
      "EXTRA_TOKEN",
      "OTHER_TOKEN",
    ]);
    expect(note.reason).toBe("missing_secret");
    expect(note.message).toContain(
      "EXTRA_TOKEN, OTHER_TOKEN are not set. Set them in",
    );
  });

  test("do not blame a secret the failure does not mention or the plugin does not declare", async () => {
    expect((await classify(new Error("socket closed"))).reason).toBe(
      "provider_error",
    );
    expect((await classify(coded("missing_api_key", "x"), [])).reason).toBe(
      "provider_error",
    );
  });
});

describe("mergeNotConsulted and providersNotRun", () => {
  const item = (
    reason: ProviderNotConsulted["reason"],
    capability = "kibi.vocabulary-alignment.v1",
    packageName = "pkg",
  ): ProviderNotConsulted => ({
    pluginId: `${packageName}-id`,
    packageName,
    capability,
    mode: "augment",
    reason,
    message: `${packageName} ${capability} ${reason}`,
  });

  test("keeps one entry per provider, capability and reason", () => {
    expect(
      mergeNotConsulted(
        [
          item("builtin_resolved"),
          item("builtin_resolved"),
          item("builtin_resolved", "kibi.property-alignment.v1"),
          item("builtin_resolved", undefined, "other"),
        ],
        [],
      ),
    ).toHaveLength(3);
  });

  test("drops a skip for a provider another step called", () => {
    expect(
      mergeNotConsulted(
        [item("builtin_resolved")],
        [{ pluginId: "pkg-id", capability: "kibi.vocabulary-alignment.v1" }],
      ),
    ).toEqual([]);
    expect(
      mergeNotConsulted(
        [item("builtin_resolved"), item("missing_secret")],
        [],
      ).map((entry) => entry.reason),
    ).toEqual(["missing_secret"]);
  });

  test("lists configured providers of an unreached capability without loading them", async () => {
    const calls: string[] = [];
    const registry = registryOf(
      [{ name: "ext", mode: "shadow" }],
      "unresolved",
      calls,
    );
    expect(
      await providersNotRun(
        async () => registry,
        VOCABULARY_ALIGNMENT_CAPABILITY_ID,
        "why.",
      ),
    ).toEqual([
      {
        packageName: "ext",
        capability: VOCABULARY_ALIGNMENT_CAPABILITY_ID,
        mode: "shadow",
        reason: "not_run",
        message: "ext (vocabulary alignment) not consulted: why.",
      },
    ]);
    expect(
      await providersNotRun(undefined, VOCABULARY_ALIGNMENT_CAPABILITY_ID, "x"),
    ).toEqual([]);
    expect(
      await providersNotRun(
        async () => {
          throw new Error("no registry");
        },
        VOCABULARY_ALIGNMENT_CAPABILITY_ID,
        "x",
      ),
    ).toEqual([]);
    const bare = new CapabilityRegistry({ workspaceRoot, projectConfig: {} });
    expect(
      await providersNotRun(
        async () => bare,
        VOCABULARY_ALIGNMENT_CAPABILITY_ID,
        "x",
      ),
    ).toEqual([]);
  });
});

function fakeProlog(claims: unknown[] = []): PrologPort {
  return {
    query: async (goal): Promise<PrologQueryResult> => {
      // The store holds no entity, so a derived requirement id is free.
      if (goal.startsWith("once(")) return { success: false, bindings: {} };
      if (goal.includes("subject_vocabulary_json")) {
        return {
          success: true,
          bindings: {
            Json: JSON.stringify([
              {
                factId: "FACT-SUBJ-SESSION",
                subjectKey: "session.lifetime",
                title: "Session lifetime",
                requirements: [],
              },
            ]),
          },
        };
      }
      if (goal.includes("subject_claims_json")) {
        return { success: true, bindings: { Json: JSON.stringify(claims) } };
      }
      return { success: true, bindings: {} };
    },
    nextSolution: async () => null,
    save: async () => ({ success: true, bindings: {} }),
  };
}

function context(
  registry: CapabilityRegistry,
  overrides: Partial<OperationContext> = {},
): OperationContext {
  return {
    workspaceRoot,
    signal: new AbortController().signal,
    clock: () => new Date(0),
    prolog: fakeProlog(),
    ensurePlugins: async () => registry,
    ...overrides,
  };
}

/** The real Jev plugin, so the missing-key error is the one users get. */
function jevRegistry(mode: PluginMode): CapabilityRegistry {
  return new CapabilityRegistry({
    workspaceRoot,
    builtinFactory: () => builtinPlugin as KibiPluginV1,
    projectConfig: {
      plugins: [
        {
          package: "@getkibi/plugin-jev",
          capabilities: {
            [VOCABULARY_ALIGNMENT_CAPABILITY_ID]: { mode },
            [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: { mode },
          },
        },
      ],
    },
    loadPlugin: async (_root, packageName) => ({
      packageName,
      plugin: createJevPlugin() as KibiPluginV1,
      resolved: {
        packageName,
        packageRoot: workspaceRoot,
        packageJsonPath: path.join(workspaceRoot, "package.json"),
        packageJson: { name: packageName },
        entryPath: path.join(workspaceRoot, "index.js"),
        entryUrl: `file://${workspaceRoot}/index.js`,
      },
    }),
  });
}

const STRICT = "Session lifetime must expire after 30 minutes of idle time.";

type Modeled = {
  notConsulted: ProviderNotConsulted[];
  warnings: Array<{ kind: string; message: string; nextAction: string }>;
  vocabularyAlignment?: Record<string, unknown>;
};

async function model(
  args: Record<string, unknown>,
  operation: OperationContext,
): Promise<{ data: Modeled; text: string }> {
  const result = await executeModelRequirement(
    args as { text: string },
    operation,
  );
  return {
    data: result.structuredContent as unknown as Modeled,
    text: result.content[0]?.text as string,
  };
}

describe("kb_model_requirement says why a provider was not consulted", () => {
  test("in structured output, text and warnings for a missing key", async () => {
    const { data, text } = await model(
      { text: "Idle logins must time out after 30 minutes." },
      context(jevRegistry("augment")),
    );
    const message =
      "@getkibi/plugin-jev (vocabulary alignment) not consulted: TYPESAFE_API_KEY is not set. Set it in ~/.config/kibi/env or <workspace>/.env.kibi, then restart Kibi.";
    expect(data.notConsulted.map((item) => item.message)).toEqual([message]);
    expect(text).toContain(`\n${message}`);
    expect(data.warnings).toContainEqual({
      kind: "provider_not_consulted",
      message,
      nextAction:
        "Set TYPESAFE_API_KEY in ~/.config/kibi/env or <workspace>/.env.kibi, then restart Kibi.",
    });
    expect(data.vocabularyAlignment).not.toHaveProperty("notConsulted");
  });

  test("without a warning when the builtin resolved every item", async () => {
    const { data, text } = await model(
      { text: STRICT },
      context(registryOf([{ name: "aug", mode: "augment" }], "resolved")),
    );
    expect(data.notConsulted.map((item) => item.reason)).toEqual([
      "builtin_resolved",
      // The reused subject has no claims, so property keys were never ranked.
      "not_run",
    ]);
    expect(text).toContain("the built-in answer resolved every item.");
    expect(text).toContain(
      "the existing subject has no property keys to align with.",
    );
    expect(data.warnings.map((warning) => warning.kind)).not.toContain(
      "provider_not_consulted",
    );
  });

  test("as a provider error warning when the call failed", async () => {
    const { data } = await model(
      { text: STRICT },
      context(
        registryOf([
          {
            name: "aug",
            mode: "augment",
            behavior: coded("quota", "over quota"),
          },
        ]),
      ),
    );
    expect(data.warnings).toContainEqual({
      kind: "provider_not_consulted",
      message:
        "aug (vocabulary alignment) not consulted: the call to it failed (quota): over quota",
      nextAction:
        "Check the provider's key, quota and network (kibi doctor shows its setup), then call again.",
    });
    expect(data.notConsulted.map((item) => item.reason)).toContain("not_run");
  });

  test("with an empty list when every activated provider answered or none is activated", async () => {
    const answered = await model(
      { text: "Idle logins must time out after 30 minutes." },
      context(registryOf([{ name: "rep", mode: "shadow" }])),
    );
    // Shadow alignment answered; property keys were never reached.
    expect(answered.data.notConsulted.map((item) => item.capability)).toEqual([
      PROPERTY_ALIGNMENT_CAPABILITY_ID,
    ]);
    const none = await model({ text: STRICT }, context(registryOf([])));
    expect(none.data.notConsulted).toEqual([]);
    expect(none.text).not.toContain("not consulted");
  });

  test("on every path that skips alignment", async () => {
    const registry = () => registryOf([{ name: "aug", mode: "augment" }]);
    const paths: Array<[Record<string, unknown>, string, boolean]> = [
      [
        { text: "It should be nice.", confidence: 0.2 },
        "the claim stayed below the strict threshold",
        true,
      ],
      [{ text: STRICT }, "no Prolog engine was available", false],
      [
        { text: "Checkout must not happen unless the cart total is positive." },
        "the clause was modeled as a typed rule",
        true,
      ],
    ];
    for (const [args, cause, hasProlog] of paths) {
      const operation = context(registry());
      const { prolog: _prolog, ...withoutProlog } = operation;
      const { data, text } = await model(
        args,
        hasProlog ? operation : withoutProlog,
      );
      expect(data.notConsulted.map((item) => item.capability)).toEqual([
        VOCABULARY_ALIGNMENT_CAPABILITY_ID,
        PROPERTY_ALIGNMENT_CAPABILITY_ID,
      ]);
      expect(text).toContain(
        `aug (vocabulary alignment) not consulted: ${cause}, so alignment did not run.`,
      );
    }
  });

  test("for a conditional clause it cannot translate", async () => {
    const { data } = await model(
      {
        text: "Reports may be deleted only when the moon is pleasantly aligned somehow.",
      },
      context(registryOf([{ name: "aug", mode: "augment" }])),
    );
    expect(data.notConsulted[0]?.message).toContain("alignment did not run.");
  });
});

type Advised = {
  capabilityPlugins?: { notConsulted?: ProviderNotConsulted[] };
  warnings: string[];
};

describe("semantic advisor and compile intent name skipped classifiers", () => {
  const advise = async (registry: CapabilityRegistry, text: string) => {
    const result = await executeSemanticAdvisor(
      { text },
      context(registry, {}),
    );
    return {
      data: result.structuredContent as unknown as Advised,
      text: result.content[0]?.text as string,
    };
  };

  test("a skipped augment classifier gets a structured entry and a text line", async () => {
    const { data, text } = await advise(
      registryOf([{ name: "aug", mode: "augment" }], "resolved"),
      STRICT,
    );
    const message =
      "aug (semantic classifier) not consulted: the built-in answer resolved every item.";
    expect(
      data.capabilityPlugins?.notConsulted?.map((item) => item.message),
    ).toEqual([message]);
    expect(text).toContain(`\n${message}`);
    expect(data.warnings.join(" ")).not.toContain("not consulted");
  });

  test("a missing key is named once beside the existing failure warning", async () => {
    const { data, text } = await advise(jevRegistry("augment"), "Be nice.");
    expect(data.capabilityPlugins?.notConsulted?.[0]?.reason).toBe(
      "missing_secret",
    );
    expect(text).toContain("TYPESAFE_API_KEY is not set");
    expect(
      data.warnings.filter((warning) => warning.includes("TYPESAFE_API_KEY")),
    ).toHaveLength(1);
  });

  test("an answering classifier adds nothing", async () => {
    const { data, text } = await advise(
      registryOf([{ name: "aug", mode: "shadow" }]),
      STRICT,
    );
    expect(data.capabilityPlugins).not.toHaveProperty("notConsulted");
    expect(text).not.toContain("not consulted");
  });

  test("compile intent reports it beside the plan, outside the plan hash", async () => {
    const compile = async (providers: Provider[]) => {
      const result = await compileIntentSpec.execute(
        {
          intent: STRICT,
          mode: "create",
          context: "A fixture reason so the plan carries its context.",
        },
        context(registryOf(providers, "resolved"), {
          prolog: {
            ...fakeProlog(),
            queryStatusJson: async () => ({
              success: true,
              bindings: {
                JsonString: JSON.stringify({
                  branch: "develop",
                  snapshotId: "stamp:test",
                  syncedAt: "2026-08-13T00:00:00Z",
                  dirty: false,
                  syncState: "fresh",
                }),
              },
            }),
            query: async () => ({
              success: true,
              bindings: {
                JsonString: "[]",
                Results: "[]",
                Rows: "[]",
                Edges: "[]",
              },
            }),
          },
          git: {
            revParse: async () => "develop",
            showToplevel: async () => workspaceRoot,
            workspaceSnapshot: async () => ({
              version: "kibi.workspace-snapshot.v2",
              hash: "a".repeat(64),
              dirty: false,
              fileCount: 1,
            }),
          },
        }),
      );
      return result;
    };
    const branch = process.env.KIBI_BRANCH;
    process.env.KIBI_BRANCH = "test-branch";
    try {
      const skipped = await compile([{ name: "aug", mode: "augment" }]);
      expect(
        skipped.structuredContent.capabilityPlugins?.notConsulted?.map(
          (item) => item.reason,
        ),
      ).toEqual(["builtin_resolved"]);
      expect(skipped.content[0]?.text).toContain(
        "\naug (semantic classifier) not consulted: the built-in answer resolved every item.",
      );
      expect(skipped.structuredContent.diagnostics.join(" ")).not.toContain(
        "not consulted",
      );
    } finally {
      if (branch === undefined) {
        Reflect.deleteProperty(process.env, "KIBI_BRANCH");
      } else {
        process.env.KIBI_BRANCH = branch;
      }
    }
  });
});
