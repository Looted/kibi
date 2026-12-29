import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  type CompareClaimsInput,
  NEW_PROPERTY_CHOICE,
  PROPERTY_ALIGNMENT_CAPABILITY_ID,
  type PluginProviderStamp,
  type PropertyAlignmentV1,
  type RankPropertiesInput,
  type RankSubjectsInput,
  type VocabularyAlignmentV1,
} from "@getkibi/plugin-sdk";
import {
  alignRequirementVocabulary,
  inferPropertyValueDimension,
  readSubjectClaims,
  readSubjectVocabulary,
} from "../../../src/operations/modeling/vocabulary-alignment.js";
import type {
  CapabilityModeResolution,
  CapabilityProviderBinding,
  CapabilityRegistry,
} from "../../../src/plugins/registry.js";
import { resolveKbPlPath } from "../../../src/prolog.js";
import { useCoreModuleGoal } from "../../../src/prolog/codec.js";
import type {
  OperationContext,
  PrologPort,
} from "../../../src/public/operations/runtime-types.js";
import { fail, ok, scriptedProlog } from "../fake-prolog.js";
import { cleanupWorkspaces, workspace } from "../workspace.js";

afterAll(cleanupWorkspaces);

const MODULE = path.join(
  path.dirname(resolveKbPlPath()),
  "semantic_quality.pl",
);
const goal = (inner: string) =>
  `(${useCoreModuleGoal(MODULE)}, call(${inner}))`;
const VOCABULARY_GOAL = goal("semantic_quality:subject_vocabulary_json(Json)");

describe("readSubjectVocabulary", () => {
  test("loads the module and reads the JSON binding", async () => {
    const rows = [{ factId: "F", subjectKey: "s" }];
    const { prolog, goals } = scriptedProlog([
      ok({ Json: JSON.stringify(rows) }),
    ]);
    expect(await readSubjectVocabulary(prolog)).toStrictEqual(rows);
    expect(goals).toStrictEqual([VOCABULARY_GOAL]);
  });

  test("reads double-encoded, empty, missing and non-list bindings", async () => {
    const rows = [{ factId: "F", subjectKey: "s" }];
    for (const [bindings, expected] of [
      [{ Json: JSON.stringify(JSON.stringify(rows)) }, rows],
      [{ Json: "" }, []],
      [{}, []],
      [{ Json: '{"a":1}' }, []],
    ] as const) {
      const { prolog } = scriptedProlog([ok(bindings)]);
      expect((await readSubjectVocabulary(prolog)) as unknown).toStrictEqual(
        expected,
      );
    }
  });

  test("names the query failure", async () => {
    await expect(
      readSubjectVocabulary(scriptedProlog([fail("no module")]).prolog),
    ).rejects.toThrow(new Error("Vocabulary query failed: no module"));
    await expect(
      readSubjectVocabulary(scriptedProlog([fail()]).prolog),
    ).rejects.toThrow(new Error("Vocabulary query failed: unknown error"));
  });
});

describe("readSubjectClaims", () => {
  test("queries nothing for no keys", async () => {
    const { prolog, goals } = scriptedProlog([ok()]);
    expect(await readSubjectClaims(prolog, [])).toStrictEqual([]);
    expect(goals).toStrictEqual([]);
  });

  test("lists every key as an atom", async () => {
    const claims = [{ factId: "F", subjectKey: "a.b", signature: "x" }];
    const { prolog, goals } = scriptedProlog([
      ok({ Json: JSON.stringify(claims) }),
    ]);
    expect(await readSubjectClaims(prolog, ["a.b", "c"])).toStrictEqual(claims);
    expect(goals).toStrictEqual([
      goal("semantic_quality:subject_claims_json(['a.b',c], Json)"),
    ]);
    const other = scriptedProlog([ok({ Json: "{}" })]);
    expect(await readSubjectClaims(other.prolog, ["c"])).toStrictEqual([]);
  });
});

type Choice = { choice: string; confidence: number } | null;

function provider(
  id: string,
  choice: Choice | Error,
  same: Record<string, { sameObligation: boolean; confidence: number }> = {},
  compareError?: Error,
) {
  const ranked: RankSubjectsInput[] = [];
  const compared: CompareClaimsInput[] = [];
  const capability: VocabularyAlignmentV1 = {
    id,
    rankSubjects: (input) => {
      ranked.push(input);
      if (choice instanceof Error) throw choice;
      return {
        decisions: choice
          ? input.clauses.map((clause) => ({
              claimKey: clause.claimKey,
              ...choice,
            }))
          : [],
      };
    },
    compareClaims: (input) => {
      compared.push(input);
      if (compareError) throw compareError;
      return {
        judgments: input.pairs.flatMap((pair) => {
          const judgment = same[pair.pairKey];
          return judgment ? [{ pairKey: pair.pairKey, ...judgment }] : [];
        }),
      };
    },
  };
  return { capability, ranked, compared };
}

function binding(
  capability: VocabularyAlignmentV1,
  mode: "builtin" | "replace",
): CapabilityProviderBinding<VocabularyAlignmentV1> {
  return {
    pluginId: capability.id,
    pluginVersion: "1.0.0",
    packageName: mode === "builtin" ? null : `pkg-${capability.id}`,
    mode,
    permissions: { network: false, metered: false, secrets: [] },
    external: mode !== "builtin",
    capability,
    stamp: {
      pluginId: capability.id,
      pluginVersion: "1.0.0",
      capability: "kibi.vocabulary-alignment.v1",
      mode,
      external: mode !== "builtin",
      network: false,
      metered: false,
    } as unknown as PluginProviderStamp,
  };
}

function context(
  prolog: PrologPort | undefined,
  builtin: VocabularyAlignmentV1,
  replace?: VocabularyAlignmentV1,
): OperationContext {
  const resolution: CapabilityModeResolution<VocabularyAlignmentV1> = {
    builtin: binding(builtin, "builtin"),
    replace: replace ? binding(replace, "replace") : null,
    augment: [],
    shadow: [],
  };
  const registry = {
    resolveVocabularyAlignment: async () => resolution,
  } as unknown as CapabilityRegistry;
  return {
    workspaceRoot: "/nonexistent",
    signal: new AbortController().signal,
    clock: () => new Date(0),
    ...(prolog ? { prolog } : {}),
    ensurePlugins: async () => registry,
  };
}

const VOCABULARY = [
  {
    factId: "FACT-SESSION",
    subjectKey: "session.timeout",
    title: "Session timeout",
  },
  { factId: "FACT-DERIVED", subjectKey: "req.derived", reqDerived: true },
  { factId: "FACT-CART", subjectKey: "cart.size" },
];
const CLAUSE = {
  claimKey: "CLAIM-1",
  statement: "Session timeout must be 30 minutes.",
  proposedSubjectKey: "session.timeout",
};
const builtinStamp = {
  pluginId: "builtin",
  pluginVersion: "1.0.0",
  capability: "kibi.vocabulary-alignment.v1",
  mode: "builtin",
  external: false,
  network: false,
  metered: false,
};

/** Prolog answering the vocabulary query, then the claims query. */
function kb(claims: unknown[] = []) {
  return scriptedProlog([
    ok({ Json: JSON.stringify(VOCABULARY) }),
    ok({ Json: JSON.stringify(claims) }),
  ]);
}

describe("alignRequirementVocabulary", () => {
  test("needs Prolog", async () => {
    const { capability } = provider("builtin", null);
    expect(
      await alignRequirementVocabulary(context(undefined, capability), CLAUSE),
    ).toBe(null);
  });

  test("declares a new subject without a decision", async () => {
    const { capability, ranked } = provider("builtin", null);
    const { prolog, goals } = kb();
    const outcome = await alignRequirementVocabulary(
      context(prolog, capability),
      { ...CLAUSE, proposedSubjectKey: "brand.new" },
    );
    expect(outcome?.subject.decision).toBe("declare_new");
    expect(outcome?.subject.subjectKey).toBe("brand.new");
    expect(outcome?.subject.existingFactId).toBe(null);
    expect(outcome?.subject.confidence).toBe(1);
    expect(outcome?.redundancyCandidates).toStrictEqual([]);
    expect(outcome?.stamps).toStrictEqual([builtinStamp]);
    expect(outcome?.fallbackUsed).toBe(false);
    expect(outcome?.diagnostics).toStrictEqual([]);
    expect(goals).toStrictEqual([VOCABULARY_GOAL]);
    // Derived subjects are never candidates.
    const candidates = ranked[0]?.clauses[0]?.candidates ?? [];
    // Ranked candidates stay when the proposed key names no subject.
    expect(candidates.map((c) => c.subjectKey)).toStrictEqual([
      "session.timeout",
    ]);
    expect(ranked[0]?.clauses[0]).toMatchObject({
      claimKey: "CLAIM-1",
      text: CLAUSE.statement,
      proposedSubjectKey: "brand.new",
    });
  });

  test("declares a new subject when the provider chooses one", async () => {
    const { capability } = provider("builtin", {
      choice: "new_subject",
      confidence: 0.4,
    });
    const outcome = await alignRequirementVocabulary(
      context(kb().prolog, capability),
      CLAUSE,
    );
    expect(outcome?.subject).toMatchObject({
      decision: "declare_new",
      subjectKey: "session.timeout",
      existingFactId: null,
      confidence: 0.4,
    });
  });

  test("adds the exact existing subject to the candidates", async () => {
    const { capability, ranked } = provider("builtin", null);
    await alignRequirementVocabulary(context(kb().prolog, capability), {
      ...CLAUSE,
      statement: "Unrelated words entirely.",
      proposedSubjectKey: "session.timeout",
    });
    expect(ranked[0]?.clauses[0]?.candidates.at(-1)).toStrictEqual({
      subjectKey: "session.timeout",
      score: 0,
      title: "Session timeout",
    });
    const untitled = provider("builtin", null);
    await alignRequirementVocabulary(
      context(kb().prolog, untitled.capability),
      {
        ...CLAUSE,
        statement: "Unrelated words entirely.",
        proposedSubjectKey: "cart.size",
      },
    );
    expect(untitled.ranked[0]?.clauses[0]?.candidates.at(-1)).toStrictEqual({
      subjectKey: "cart.size",
      score: 0,
    });
    const absent = provider("builtin", null);
    await alignRequirementVocabulary(context(kb().prolog, absent.capability), {
      ...CLAUSE,
      statement: "Unrelated words entirely.",
      proposedSubjectKey: "req.derived",
    });
    expect(
      absent.ranked[0]?.clauses[0]?.candidates.map((c) => c.subjectKey),
    ).not.toContain("req.derived");
  });

  test("keeps ranked candidates that already hold the proposed key", async () => {
    const outside = provider("builtin", null);
    await alignRequirementVocabulary(context(kb().prolog, outside.capability), {
      ...CLAUSE,
      statement: "Cart size must stay small.",
    });
    // The proposed key ranks outside the candidates, so it is added.
    expect(
      outside.ranked[0]?.clauses[0]?.candidates.map((c) => c.subjectKey),
    ).toStrictEqual(["cart.size", "session.timeout"]);
    const { capability, ranked } = provider("builtin", null);
    await alignRequirementVocabulary(context(kb().prolog, capability), CLAUSE);
    const keys = ranked[0]?.clauses[0]?.candidates.map((c) => c.subjectKey);
    expect(keys?.filter((key) => key === "session.timeout")).toStrictEqual([
      "session.timeout",
    ]);
    expect(ranked[0]?.clauses[0]?.candidates[0]?.score).toBeGreaterThan(0);
  });

  test("reuses a chosen subject and reports paraphrase duplicates", async () => {
    const claims = [
      {
        factId: "FACT-A",
        subjectKey: "session.timeout",
        signature: "sig-a",
        claimText: "Sessions time out after 30 minutes.",
        requirements: ["REQ-1"],
      },
      {
        factId: "FACT-B",
        subjectKey: "session.timeout",
        signature: "sig-b",
        title: "B title",
      },
      { factId: "FACT-C", subjectKey: "session.timeout", signature: "sig-c" },
      { factId: "FACT-D", subjectKey: "session.timeout", signature: "sig-d" },
    ];
    const { capability, compared } = provider(
      "builtin",
      { choice: "session.timeout", confidence: 0.7 },
      {
        "FACT-A": { sameObligation: true, confidence: 0.8 },
        "FACT-B": { sameObligation: true, confidence: 0.6 },
        "FACT-C": { sameObligation: true, confidence: 0.5 },
        "FACT-D": { sameObligation: false, confidence: 0.9 },
      },
    );
    const { prolog, goals } = kb(claims);
    const outcome = await alignRequirementVocabulary(
      context(prolog, capability),
      CLAUSE,
    );
    expect(outcome?.subject).toMatchObject({
      decision: "reuse_existing",
      subjectKey: "session.timeout",
      existingFactId: "FACT-SESSION",
      confidence: 0.7,
    });
    expect(goals[1]).toBe(
      goal("semantic_quality:subject_claims_json(['session.timeout'], Json)"),
    );
    expect(compared[0]?.pairs).toStrictEqual([
      {
        pairKey: "FACT-A",
        sharedKey: "session.timeout",
        left: { claimText: CLAUSE.statement },
        right: {
          claimText: "Sessions time out after 30 minutes.",
          signature: "sig-a",
          factId: "FACT-A",
        },
      },
      {
        pairKey: "FACT-B",
        sharedKey: "session.timeout",
        left: { claimText: CLAUSE.statement },
        right: { claimText: "B title", signature: "sig-b", factId: "FACT-B" },
      },
      {
        pairKey: "FACT-C",
        sharedKey: "session.timeout",
        left: { claimText: CLAUSE.statement },
        right: { claimText: "FACT-C", signature: "sig-c", factId: "FACT-C" },
      },
      {
        pairKey: "FACT-D",
        sharedKey: "session.timeout",
        left: { claimText: CLAUSE.statement },
        right: { claimText: "FACT-D", signature: "sig-d", factId: "FACT-D" },
      },
    ]);
    expect(outcome?.redundancyCandidates).toStrictEqual([
      {
        factId: "FACT-A",
        subjectKey: "session.timeout",
        requirementIds: ["REQ-1"],
        claimText: "Sessions time out after 30 minutes.",
        signature: "sig-a",
        confidence: 0.8,
      },
      {
        factId: "FACT-B",
        subjectKey: "session.timeout",
        requirementIds: [],
        claimText: "B title",
        signature: "sig-b",
        confidence: 0.6,
      },
      {
        factId: "FACT-C",
        subjectKey: "session.timeout",
        requirementIds: [],
        claimText: "",
        signature: "sig-c",
        confidence: 0.5,
      },
    ]);
    expect(outcome?.stamps).toStrictEqual([builtinStamp, builtinStamp]);
    expect(outcome?.fallbackUsed).toBe(false);
  });

  test("reuses the subject the provider chose, not the first one", async () => {
    const { capability } = provider("builtin", {
      choice: "cart.size",
      confidence: 0.6,
    });
    const outcome = await alignRequirementVocabulary(
      context(kb().prolog, capability),
      {
        ...CLAUSE,
        statement: "Cart size must stay small.",
        proposedSubjectKey: "cart.size",
      },
    );
    expect(outcome?.subject).toMatchObject({
      decision: "reuse_existing",
      subjectKey: "cart.size",
      existingFactId: "FACT-CART",
      confidence: 0.6,
    });
  });

  test("treats a new_subject choice as new even when a subject has that key", async () => {
    const { capability } = provider("builtin", {
      choice: "new_subject",
      confidence: 0.3,
    });
    const { prolog } = scriptedProlog([
      ok({
        Json: JSON.stringify([
          { factId: "FACT-NEW", subjectKey: "new_subject" },
        ]),
      }),
    ]);
    const outcome = await alignRequirementVocabulary(
      context(prolog, capability),
      {
        ...CLAUSE,
        proposedSubjectKey: "new_subject",
      },
    );
    expect(outcome?.subject).toMatchObject({
      decision: "declare_new",
      subjectKey: "new_subject",
      existingFactId: null,
      confidence: 0.3,
    });
  });

  test("reports a replace provider's failures and the builtin fallback", async () => {
    const builtin = provider("builtin", {
      choice: "session.timeout",
      confidence: 0.7,
    });
    const failingRank = provider("ext", new Error("rank down"));
    const outcome = await alignRequirementVocabulary(
      context(kb().prolog, builtin.capability, failingRank.capability),
      CLAUSE,
    );
    expect(outcome?.fallbackUsed).toBe(true);
    expect(outcome?.diagnostics.length).toBe(1);
    expect(outcome?.stamps.map((stamp) => stamp.pluginId)).toStrictEqual([
      "builtin",
      "ext",
    ]);
    expect(outcome?.stamps[0]).toStrictEqual({
      ...builtinStamp,
      fallbackUsed: true,
    });

    const failingCompare = provider(
      "ext",
      { choice: "session.timeout", confidence: 0.6 },
      {},
      new Error("compare down"),
    );
    const second = await alignRequirementVocabulary(
      context(kb().prolog, builtin.capability, failingCompare.capability),
      CLAUSE,
    );
    expect(second?.fallbackUsed).toBe(true);
    expect(second?.diagnostics.length).toBe(1);
    expect(second?.stamps.map((stamp) => stamp.pluginId)).toStrictEqual([
      "ext",
      "builtin",
    ]);
  });

  test("records each shadow answer under its operation when the log is on", async () => {
    const root = workspace("vocab-shadow-");
    mkdirSync(path.join(root, ".kb"), { recursive: true });
    const { capability } = provider("builtin", {
      choice: "session.timeout",
      confidence: 0.7,
    });
    const shadowed = context(kb().prolog, capability);
    const registry = await shadowed.ensurePlugins?.();
    const resolution = await registry?.resolveVocabularyAlignment();
    const model = provider("model", { choice: "new_subject", confidence: 0.2 });
    const saved = process.env.KIBI_SHADOW_LOG;
    process.env.KIBI_SHADOW_LOG = "1";
    try {
      await alignRequirementVocabulary(
        {
          ...shadowed,
          workspaceRoot: root,
          ensurePlugins: async () =>
            ({
              resolveVocabularyAlignment: async () => ({
                ...resolution,
                shadow: [binding(model.capability, "replace")],
              }),
            }) as unknown as CapabilityRegistry,
        },
        CLAUSE,
      );
    } finally {
      if (saved === undefined)
        Reflect.deleteProperty(process.env, "KIBI_SHADOW_LOG");
      else process.env.KIBI_SHADOW_LOG = saved;
    }
    const [first] = readFileSync(
      path.join(root, ".kb/briefs/shadow/answers.jsonl"),
      "utf8",
    )
      .trim()
      .split("\n");
    expect(JSON.parse(first as string)).toMatchObject({
      operation: "kb_model_requirement",
      builtin: "session.timeout",
      shadow: "new_subject",
    });
  });

  test("falls back to the builtin registry without a plugin runtime", async () => {
    const root = workspace("vocab-align-");
    const outcome = await alignRequirementVocabulary(
      {
        workspaceRoot: root,
        signal: new AbortController().signal,
        clock: () => new Date(0),
        prolog: kb().prolog,
      },
      CLAUSE,
    );
    expect(outcome?.subject.decision).toBe("reuse_existing");
    expect(outcome?.stamps.length).toBeGreaterThan(0);
    expect(outcome?.fallbackUsed).toBe(false);
  });

  test("infers physical dimensions from units, Prolog signatures, and value types", () => {
    for (const u of [
      "ms",
      "millisecond",
      "milliseconds",
      "s",
      "sec",
      "secs",
      "second",
      "seconds",
      "m",
      "min",
      "mins",
      "minute",
      "minutes",
      "h",
      "hr",
      "hrs",
      "hour",
      "hours",
      "d",
      "day",
      "days",
    ]) {
      expect(inferPropertyValueDimension(`  ${u.toUpperCase()}  `)).toBe(
        "seconds",
      );
    }
    for (const u of [
      "b",
      "byte",
      "bytes",
      "kb",
      "kib",
      "mb",
      "mib",
      "gb",
      "gib",
    ]) {
      expect(inferPropertyValueDimension(u)).toBe("bytes");
    }
    for (const u of ["%", "percent", "percentage"]) {
      expect(inferPropertyValueDimension(u)).toBe("percent");
    }
    for (const u of [
      "rpm",
      "rps",
      "req/s",
      "req/min",
      "requests/min",
      "requests/minute",
    ]) {
      expect(inferPropertyValueDimension(u)).toBe("rate");
    }
    // 8-arg and 6-arg Prolog property(...) signatures including commas & escaped quotes
    expect(
      inferPropertyValueDimension(
        undefined,
        undefined,
        "property('cache,entry','t\\'tl',lte,int,30,'seconds',global,positive)",
      ),
    ).toBe("seconds");
    expect(
      inferPropertyValueDimension(
        undefined,
        undefined,
        "  property('cache.entry','ttl',lte,int,30, 'ms')  ",
      ),
    ).toBe("seconds");
    // Non-property(...) or unclosed signature does not parse as Prolog property(...)
    expect(
      inferPropertyValueDimension(
        undefined,
        undefined,
        "other('a','b',lte,int,30,ms,global,positive)",
      ),
    ).toBe("unknown");
    expect(
      inferPropertyValueDimension(
        undefined,
        undefined,
        "property('a','b',lte,int,30,ms,global,positive",
      ),
    ).toBe("unknown");
    expect(
      inferPropertyValueDimension(
        undefined,
        undefined,
        "property('cache.entry', 'size', lte, int, 10, none, global, positive)",
      ),
    ).toBe("scalar");
    expect(
      inferPropertyValueDimension(undefined, undefined, "p(a,SECONDS)"),
    ).toBe("seconds");
    expect(
      inferPropertyValueDimension(undefined, undefined, "p(a,'seconds')"),
    ).toBe("seconds");
    expect(
      inferPropertyValueDimension(undefined, undefined, "p(a,bytes)"),
    ).toBe("bytes");
    expect(
      inferPropertyValueDimension(undefined, undefined, "p(a,'bytes')"),
    ).toBe("bytes");
    expect(
      inferPropertyValueDimension(undefined, undefined, "p(a,percent)"),
    ).toBe("percent");
    expect(
      inferPropertyValueDimension(undefined, undefined, "p(a,'percent')"),
    ).toBe("percent");
    expect(inferPropertyValueDimension(undefined, "  STRING  ")).toBe("string");
    expect(inferPropertyValueDimension(undefined, "bool")).toBe("bool");
    expect(inferPropertyValueDimension(undefined, "boolean")).toBe("bool");
    expect(inferPropertyValueDimension(undefined, "int")).toBe("scalar");
    expect(inferPropertyValueDimension(undefined, "number")).toBe("scalar");
    expect(inferPropertyValueDimension(undefined, "object")).toBe("unknown");
    expect(inferPropertyValueDimension(undefined, undefined, undefined)).toBe(
      "unknown",
    );
  });

  test("aligns property keys when reusing an existing subject and handles reuse, new_property, and empty decisions", async () => {
    const claims = [
      {
        factId: "FACT-P1",
        subjectKey: "session.timeout",
        propertyKey: "idle_ttl",
        signature:
          "property('session.timeout','idle_ttl',lte,int,30,seconds,global,positive)",
        claimText: "Idle sessions expire after 30 seconds.",
      },
      {
        factId: "FACT-P2",
        subjectKey: "session.timeout",
        propertyKey: "label",
        signature: "untyped_sig",
        title: "Session label",
      },
    ];
    const { capability } = provider("builtin", {
      choice: "session.timeout",
      confidence: 0.9,
    });
    const propStamp = {
      pluginId: "builtin",
      pluginVersion: "1.0.0",
      capability: PROPERTY_ALIGNMENT_CAPABILITY_ID,
      mode: "builtin",
      external: false,
      network: false,
      metered: false,
    } as unknown as PluginProviderStamp;
    const runWithPropChoice = async (
      choice: string | null,
      confidence: number,
      valueDimension?: "seconds",
    ) => {
      const propInputs: RankPropertiesInput[] = [];
      const propCapability: PropertyAlignmentV1 = {
        id: "builtin.prop",
        rankProperties: (input) => {
          propInputs.push(input);
          return {
            decisions:
              choice === null
                ? []
                : [
                    {
                      claimKey: input.clauses[0]!.claimKey,
                      choice,
                      confidence,
                    },
                  ],
          };
        },
      };
      const baseCtx = context(kb(claims).prolog, capability);
      const baseRegistry = await baseCtx.ensurePlugins!();
      const propResolution: CapabilityModeResolution<PropertyAlignmentV1> = {
        builtin: {
          pluginId: "builtin",
          pluginVersion: "1.0.0",
          packageName: null,
          mode: "builtin",
          permissions: { network: false, metered: false, secrets: [] },
          external: false,
          capability: propCapability,
          stamp: propStamp,
        },
        replace: null,
        augment: [],
        shadow: [],
      };
      const ctx: OperationContext = {
        ...baseCtx,
        ensurePlugins: async () =>
          ({
            resolveVocabularyAlignment: () =>
              baseRegistry.resolveVocabularyAlignment(),
            resolvePropertyAlignment: async () => propResolution,
          }) as unknown as CapabilityRegistry,
      };
      const outcome = await alignRequirementVocabulary(ctx, {
        ...CLAUSE,
        proposedPropertyKey: "timeout_duration",
        ...(valueDimension ? { valueDimension } : {}),
      });
      return { outcome, propInputs };
    };

    // 1. Reuse existing property
    const reused = await runWithPropChoice("idle_ttl", 0.93, "seconds");
    expect(reused.propInputs[0]?.clauses[0]).toMatchObject({
      claimKey: CLAUSE.claimKey,
      text: CLAUSE.statement,
      subjectKey: "session.timeout",
      proposedPropertyKey: "timeout_duration",
      valueDimension: "seconds",
    });
    expect(reused.outcome?.property).toStrictEqual({
      decision: "reuse_existing",
      propertyKey: "idle_ttl",
      confidence: 0.93,
      candidates: [
        {
          propertyKey: "idle_ttl",
          valueDimension: "seconds",
          sampleText: "Idle sessions expire after 30 seconds.",
        },
        {
          propertyKey: "label",
          sampleText: "Session label",
        },
      ],
    });

    // 2. Declare new property when provider returns NEW_PROPERTY_CHOICE
    const declared = await runWithPropChoice(NEW_PROPERTY_CHOICE, 0.42);
    expect(declared.outcome?.property).toMatchObject({
      decision: "declare_new",
      propertyKey: "timeout_duration",
      confidence: 0.42,
    });
    expect("valueDimension" in (declared.propInputs[0]?.clauses[0] ?? {})).toBe(
      false,
    );

    // 3. Empty decisions falls back to declare_new with confidence 1
    const empty = await runWithPropChoice(null, 0);
    expect(empty.outcome?.property).toMatchObject({
      decision: "declare_new",
      propertyKey: "timeout_duration",
      confidence: 1,
    });

    // 4. No property alignment when no proposedPropertyKey is supplied
    const noProp = await alignRequirementVocabulary(
      context(kb(claims).prolog, capability),
      CLAUSE,
    );
    expect("property" in (noProp ?? {})).toBe(false);

    // 5. Skips property alignment when existing claims have no propertyKey
    let resolvedPropCalls = 0;
    const noPropKeyClaims = [
      {
        factId: "FACT-NOPROP",
        subjectKey: "session.timeout",
        signature: "untyped_sig",
        claimText: "No property key",
      },
    ];
    const baseNoPropCtx = context(kb(noPropKeyClaims).prolog, capability);
    const baseNoPropReg = await baseNoPropCtx.ensurePlugins!();
    const skipped = await alignRequirementVocabulary(
      {
        ...baseNoPropCtx,
        ensurePlugins: async () =>
          ({
            resolveVocabularyAlignment: () =>
              baseNoPropReg.resolveVocabularyAlignment(),
            resolvePropertyAlignment: async () => {
              resolvedPropCalls++;
              throw new Error("should not resolve property alignment");
            },
          }) as unknown as CapabilityRegistry,
      },
      { ...CLAUSE, proposedPropertyKey: "timeout_duration" },
    );
    expect(resolvedPropCalls).toBe(0);
    expect("property" in (skipped ?? {})).toBe(false);

    // 6. Passes operationName so external replace property-alignment provider is allowed
    const baseExtCtx = context(kb(claims).prolog, capability);
    const baseExtReg = await baseExtCtx.ensurePlugins!();
    const extPropStamp: PluginProviderStamp = {
      pluginId: "ext-prop",
      pluginVersion: "1.0.0",
      capability: PROPERTY_ALIGNMENT_CAPABILITY_ID,
      mode: "replace",
      external: true,
      network: false,
      metered: false,
    };
    const extOutcome = await alignRequirementVocabulary(
      {
        ...baseExtCtx,
        ensurePlugins: async () =>
          ({
            resolveVocabularyAlignment: () =>
              baseExtReg.resolveVocabularyAlignment(),
            resolvePropertyAlignment: async () => ({
              builtin: {
                pluginId: "builtin",
                pluginVersion: "1.0.0",
                packageName: null,
                mode: "builtin" as const,
                permissions: { network: false, metered: false, secrets: [] },
                external: false,
                capability: {
                  id: "builtin.prop",
                  rankProperties: (input: RankPropertiesInput) => ({
                    decisions: [
                      {
                        claimKey: input.clauses[0]!.claimKey,
                        choice: NEW_PROPERTY_CHOICE,
                        confidence: 0.1,
                      },
                    ],
                  }),
                },
                stamp: propStamp,
              },
              replace: {
                pluginId: "ext-prop",
                pluginVersion: "1.0.0",
                packageName: "ext-prop-pkg",
                mode: "replace" as const,
                permissions: { network: false, metered: false, secrets: [] },
                external: true,
                capability: {
                  id: "ext.prop",
                  rankProperties: (input: RankPropertiesInput) => ({
                    decisions: [
                      {
                        claimKey: input.clauses[0]!.claimKey,
                        choice: "idle_ttl",
                        confidence: 0.97,
                      },
                    ],
                  }),
                },
                stamp: extPropStamp,
              },
              augment: [],
              shadow: [],
            }),
          }) as unknown as CapabilityRegistry,
      },
      {
        ...CLAUSE,
        proposedPropertyKey: "timeout_duration",
        valueDimension: "seconds",
      },
    );
    expect(extOutcome?.property?.decision).toBe("reuse_existing");
    expect(extOutcome?.property?.propertyKey).toBe("idle_ttl");
    expect(extOutcome?.property?.confidence).toBe(0.97);
    expect(extOutcome?.fallbackUsed).toBe(false);

    // 7. Reports fallbackUsed=true when external replace property-alignment provider fails
    const baseFailCtx = context(kb(claims).prolog, capability);
    const baseFailReg = await baseFailCtx.ensurePlugins!();
    const failOutcome = await alignRequirementVocabulary(
      {
        ...baseFailCtx,
        ensurePlugins: async () =>
          ({
            resolveVocabularyAlignment: () =>
              baseFailReg.resolveVocabularyAlignment(),
            resolvePropertyAlignment: async () => ({
              builtin: {
                pluginId: "builtin",
                pluginVersion: "1.0.0",
                packageName: null,
                mode: "builtin" as const,
                permissions: { network: false, metered: false, secrets: [] },
                external: false,
                capability: {
                  id: "builtin.prop",
                  rankProperties: (input: RankPropertiesInput) => ({
                    decisions: [
                      {
                        claimKey: input.clauses[0]!.claimKey,
                        choice: NEW_PROPERTY_CHOICE,
                        confidence: 0.5,
                      },
                    ],
                  }),
                },
                stamp: propStamp,
              },
              replace: {
                pluginId: "ext-prop",
                pluginVersion: "1.0.0",
                packageName: "ext-prop-pkg",
                mode: "replace" as const,
                permissions: { network: false, metered: false, secrets: [] },
                external: true,
                capability: {
                  id: "ext.prop",
                  rankProperties: () => {
                    throw new Error("prop provider down");
                  },
                },
                stamp: extPropStamp,
              },
              augment: [],
              shadow: [],
            }),
          }) as unknown as CapabilityRegistry,
      },
      {
        ...CLAUSE,
        proposedPropertyKey: "timeout_duration",
        valueDimension: "seconds",
      },
    );
    expect(failOutcome?.fallbackUsed).toBe(true);
    expect(failOutcome?.diagnostics.length).toBeGreaterThan(0);
  });
});

describe("providers the alignment did not consult", () => {
  const PROPERTY = PROPERTY_ALIGNMENT_CAPABILITY_ID;
  const claims = [
    {
      factId: "FACT-P1",
      subjectKey: "session.timeout",
      propertyKey: "idle_ttl",
      signature: "untyped_sig",
      claimText: "Idle sessions expire.",
    },
  ];
  const external = <T>(id: string, capability: T) => ({
    pluginId: id,
    pluginVersion: "1.0.0",
    packageName: `pkg-${id}`,
    mode: "augment" as const,
    permissions: { network: false, metered: false, secrets: [] },
    external: true,
    capability,
    stamp: {
      pluginId: id,
      capability: "kibi.vocabulary-alignment.v1",
      mode: "augment",
    } as unknown as PluginProviderStamp,
  });
  const propertyResolution = () => {
    const rank = (id: string): PropertyAlignmentV1 => ({
      id,
      rankProperties: (input) => ({
        decisions: [
          {
            claimKey: input.clauses[0]?.claimKey ?? "",
            choice: "idle_ttl",
            confidence: 0.99,
          },
        ],
      }),
    });
    return {
      builtin: {
        ...external("builtin", rank("builtin")),
        packageName: null,
        mode: "builtin" as const,
        external: false,
      },
      replace: null,
      augment: [external("prop", rank("prop"))],
      shadow: [],
    };
  };
  const run = async (
    choice: Choice,
    vocabulary: VocabularyAlignmentV1,
    clause: Partial<typeof CLAUSE> & { proposedPropertyKey?: string } = {},
    rows: unknown[] = claims,
  ) => {
    const base = context(
      kb(rows).prolog,
      provider("builtin", choice, {
        "FACT-P1": { sameObligation: false, confidence: 0.2 },
      }).capability,
    );
    const registry = (await base.ensurePlugins?.()) as CapabilityRegistry;
    const outcome = await alignRequirementVocabulary(
      {
        ...base,
        ensurePlugins: async () =>
          ({
            resolveVocabularyAlignment: async () => ({
              ...(await registry.resolveVocabularyAlignment()),
              augment: [external("vocab", vocabulary)],
            }),
            resolvePropertyAlignment: async () => propertyResolution(),
            getProjectConfig: async () => ({
              plugins: [
                {
                  package: "pkg-prop",
                  capabilities: { [PROPERTY]: { mode: "augment" } },
                },
              ],
            }),
          }) as unknown as CapabilityRegistry,
      },
      { ...CLAUSE, ...clause },
    );
    return outcome?.notConsulted?.map((item) => item.message);
  };
  const reuse = { choice: "session.timeout", confidence: 0.9 };

  test("says why property keys were not aligned", async () => {
    const silent = provider("vocab", null).capability;
    expect(
      await run({ choice: "new_subject", confidence: 0.9 }, silent, {
        proposedPropertyKey: "ttl",
      }),
    ).toStrictEqual([
      "pkg-prop (property alignment) not consulted: this clause declares a new subject, so there are no property keys to align with.",
    ]);
    expect(
      await run(reuse, silent, { proposedPropertyKey: "ttl" }, [
        { ...claims[0], propertyKey: undefined },
      ]),
    ).toContain(
      "pkg-prop (property alignment) not consulted: the existing subject has no property keys to align with.",
    );
  });

  test("merges the entries of the subject, property and claim compositions", async () => {
    const fails = provider(
      "vocab",
      null,
      {},
      new Error("compare down"),
    ).capability;
    expect(
      await run(reuse, fails, { proposedPropertyKey: "ttl" }),
    ).toStrictEqual([
      "pkg-prop (property alignment) not consulted: the built-in answer resolved every item.",
      "pkg-vocab (vocabulary alignment) not consulted: the call to it failed (unknown): compare down",
    ]);
    expect(await run(reuse, provider("vocab", null).capability)).toStrictEqual([
      "pkg-prop (property alignment) not consulted: this claim proposes no property key, so there was none to align.",
    ]);
  });
});
