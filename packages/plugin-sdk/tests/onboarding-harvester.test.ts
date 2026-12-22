import { describe, expect, it } from "bun:test";

import {
  HARVESTED_DOC_SPAN_KINDS,
  HARVESTED_SYMBOL_ROLES,
  KIBI_PLUGIN_API_VERSION,
  ONBOARDING_HARVESTER_CAPABILITY_ID,
  ONBOARDING_NO_MATCH_CHOICE,
  PluginValidationError,
  defineKibiPlugin,
  isCapabilityId,
  validateHarvestOnboardingResult,
  validateKibiPlugin,
  validateOnboardingHarvester,
  validateProjectKibiConfig,
} from "../src/index.js";

describe("kibi.onboarding-harvester.v1 contract", () => {
  const expectErr = (
    fn: () => unknown,
    code: string,
    expectedMessage: string,
  ): void => {
    let caught: unknown;
    try {
      fn();
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(PluginValidationError);
    const e = caught as PluginValidationError;
    expect(e.code).toBe(code);
    expect(e.message).toBe(expectedMessage);
  };

  it("recognizes ONBOARDING_HARVESTER_CAPABILITY_ID, constants, and plugin registration", () => {
    expect(ONBOARDING_HARVESTER_CAPABILITY_ID).toBe(
      "kibi.onboarding-harvester.v1",
    );
    expect(ONBOARDING_NO_MATCH_CHOICE).toBe("no_match");
    expect([...HARVESTED_DOC_SPAN_KINDS]).toStrictEqual([
      "normative_intent",
      "rationale",
      "observation",
      "open_question",
      "ignore",
    ]);
    expect([...HARVESTED_SYMBOL_ROLES]).toStrictEqual([
      "behavioral",
      "type_only",
      "wiring",
      "config_invariant",
    ]);
    expect(isCapabilityId(ONBOARDING_HARVESTER_CAPABILITY_ID)).toBe(true);

    const withModel = validateKibiPlugin(
      defineKibiPlugin({
        apiVersion: KIBI_PLUGIN_API_VERSION,
        id: "test-onboarding-plugin",
        version: "0.1.0",
        permissions: { network: false, metered: false, secrets: [] },
        capabilities: {
          onboardingHarvester: {
            id: "  test-onboarding-plugin.harvester  ",
            model: "  klom-v1-int8  ",
            harvest: () => ({
              docDecisions: [],
              symbolDecisions: [],
              testDecisions: [],
            }),
          },
        },
      }),
    );
    expect(withModel.capabilities.onboardingHarvester?.id).toBe(
      "test-onboarding-plugin.harvester",
    );
    expect(withModel.capabilities.onboardingHarvester?.model).toBe(
      "klom-v1-int8",
    );

    const withoutModel = validateKibiPlugin(
      defineKibiPlugin({
        apiVersion: KIBI_PLUGIN_API_VERSION,
        id: "test-onboarding-no-model",
        version: "0.1.0",
        permissions: { network: false, metered: false, secrets: [] },
        capabilities: {
          onboardingHarvester: {
            id: "test-onboarding.no-model",
            harvest: () => ({
              docDecisions: [],
              symbolDecisions: [],
              testDecisions: [],
            }),
          },
        },
      }),
    );
    expect(
      "model" in (withoutModel.capabilities.onboardingHarvester ?? {}),
    ).toBe(false);
  });

  it("validates project config modes and rejects duplicate replace providers", () => {
    const valid = validateProjectKibiConfig({
      plugins: [
        {
          package: "@getkibi/plugin-onboarding",
          capabilities: {
            [ONBOARDING_HARVESTER_CAPABILITY_ID]: { mode: "replace" },
          },
        },
      ],
    });
    expect(
      valid.plugins?.[0]?.capabilities[ONBOARDING_HARVESTER_CAPABILITY_ID]
        ?.mode,
    ).toBe("replace");

    expect(() =>
      validateProjectKibiConfig({
        plugins: [
          {
            package: "pkg-a",
            capabilities: {
              [ONBOARDING_HARVESTER_CAPABILITY_ID]: { mode: "replace" },
            },
          },
          {
            package: "pkg-b",
            capabilities: {
              [ONBOARDING_HARVESTER_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      }),
    ).toThrow(PluginValidationError);
  });

  it("rejects malformed onboardingHarvester capability descriptors", () => {
    for (const bad of [null, undefined, "x", [], {}, { harvest: "nope" }]) {
      expectErr(
        () => validateOnboardingHarvester(bad),
        "INVALID_CAPABILITY",
        "onboardingHarvester must expose harvest()",
      );
    }

    for (const badId of [undefined, 42, "", "   "]) {
      expectErr(
        () => validateOnboardingHarvester({ id: badId, harvest: () => ({}) }),
        "INVALID_CAPABILITY",
        "onboardingHarvester.id must be a non-empty string",
      );
    }

    for (const badModel of [123, null, "", "   "]) {
      expectErr(
        () =>
          validateOnboardingHarvester({
            id: "ok",
            model: badModel,
            harvest: () => ({}),
          }),
        "INVALID_CAPABILITY",
        "onboardingHarvester.model must be a non-empty string when provided",
      );
    }
  });

  it("validates harvest results strictly against closed sets and unit intervals", () => {
    const input = {
      docSpans: [
        { spanKey: "  d1  ", path: "docs/a.md", line: 1, text: "abc" },
        { spanKey: "d2", path: "docs/a.md", line: 2, text: "def" },
      ],
      symbols: [
        {
          symbolKey: "src/a.ts::foo",
          path: "src/a.ts",
          name: "foo",
          kind: "function",
          signature: "export function foo()",
        },
        {
          symbolKey: "src/a.ts::MAX_X",
          path: "src/a.ts",
          name: "MAX_X",
          kind: "const",
          signature: "export const MAX_X = 5",
        },
      ],
      testBlocks: [
        {
          testKey: "tests/a.test.ts#L10",
          path: "tests/a.test.ts",
          line: 10,
          testTitle: "enforces foo",
        },
        {
          testKey: "tests/a.test.ts#L20",
          path: "tests/a.test.ts",
          line: 20,
          testTitle: "helper check",
        },
      ],
      requirementTargets: [{ requirementKey: "req:1", statement: "Foo rule" }],
    };

    // Valid empty & omitted input collections
    expect(
      validateHarvestOnboardingResult(
        { docDecisions: [], symbolDecisions: [], testDecisions: [] },
        {},
      ),
    ).toStrictEqual({
      docDecisions: [],
      symbolDecisions: [],
      testDecisions: [],
    });

    const trimmedInput = {
      ...input,
      docSpans: [
        { spanKey: "d1", path: "docs/a.md", line: 1, text: "abc" },
        { spanKey: "d2", path: "docs/a.md", line: 2, text: "def" },
      ],
    };

    const valid = validateHarvestOnboardingResult(
      {
        docDecisions: [
          { spanKey: "  d1  ", kind: "  normative_intent  ", confidence: 0 },
          { spanKey: "d2", kind: "open_question", confidence: 1 },
        ],
        symbolDecisions: [
          {
            symbolKey: "  src/a.ts::foo  ",
            role: "  behavioral  ",
            matchedRequirementKey: "  req:1  ",
            confidence: 0.75,
          },
          {
            symbolKey: "src/a.ts::MAX_X",
            role: "config_invariant",
            matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
            confidence: 0,
          },
        ],
        testDecisions: [
          {
            testKey: "  tests/a.test.ts#L10  ",
            matchedRequirementKey: "req:1",
            confidence: 1,
          },
          {
            testKey: "tests/a.test.ts#L20",
            matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
            confidence: 0.25,
          },
        ],
      },
      trimmedInput,
    );
    expect(valid).toStrictEqual({
      docDecisions: [
        { spanKey: "d1", kind: "normative_intent", confidence: 0 },
        { spanKey: "d2", kind: "open_question", confidence: 1 },
      ],
      symbolDecisions: [
        {
          symbolKey: "src/a.ts::foo",
          role: "behavioral",
          matchedRequirementKey: "req:1",
          confidence: 0.75,
        },
        {
          symbolKey: "src/a.ts::MAX_X",
          role: "config_invariant",
          matchedRequirementKey: "no_match",
          confidence: 0,
        },
      ],
      testDecisions: [
        {
          testKey: "tests/a.test.ts#L10",
          matchedRequirementKey: "req:1",
          confidence: 1,
        },
        {
          testKey: "tests/a.test.ts#L20",
          matchedRequirementKey: "no_match",
          confidence: 0.25,
        },
      ],
    });

    // Top-level shape failures
    for (const badTop of [
      null,
      "x",
      [],
      {},
      { symbolDecisions: [], testDecisions: [] },
      { docDecisions: "x", symbolDecisions: [], testDecisions: [] },
      { docDecisions: [], symbolDecisions: "x", testDecisions: [] },
      { docDecisions: [], symbolDecisions: [], testDecisions: "x" },
    ]) {
      expectErr(
        () => validateHarvestOnboardingResult(badTop, trimmedInput),
        "INVALID_CAPABILITY_RESULT",
        "harvest result must include docDecisions[], symbolDecisions[], and testDecisions[]",
      );
    }

    // docDecisions errors
    for (const nonObj of [null, "x", []]) {
      expectErr(
        () =>
          validateHarvestOnboardingResult(
            {
              docDecisions: [nonObj],
              symbolDecisions: [],
              testDecisions: [],
            },
            trimmedInput,
          ),
        "INVALID_CAPABILITY_RESULT",
        "docDecisions[0] must be an object",
      );
    }
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [{ spanKey: "  ", kind: "ignore", confidence: 0.5 }],
            symbolDecisions: [],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "docDecisions[0].spanKey must be a non-empty string",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [
              { spanKey: "foreign", kind: "ignore", confidence: 0.5 },
            ],
            symbolDecisions: [],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "foreign spanKey 'foreign' is not in the supplied docSpans",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [
              { spanKey: "d1", kind: "ignore", confidence: 0.5 },
              { spanKey: "d1", kind: "rationale", confidence: 0.5 },
            ],
            symbolDecisions: [],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "duplicate decision for spanKey 'd1'",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [{ spanKey: "d1", kind: "", confidence: 0.5 }],
            symbolDecisions: [],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "docDecisions[0].kind must be a non-empty string",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [{ spanKey: "d1", kind: "bogus", confidence: 0.5 }],
            symbolDecisions: [],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "docDecisions[0].kind 'bogus' is not a valid HarvestedDocSpanKind",
    );
    for (const badConf of [-0.01, 1.01, Number.NaN, "0.5"]) {
      expectErr(
        () =>
          validateHarvestOnboardingResult(
            {
              docDecisions: [
                { spanKey: "d1", kind: "ignore", confidence: badConf },
              ],
              symbolDecisions: [],
              testDecisions: [],
            },
            trimmedInput,
          ),
        "INVALID_CAPABILITY_RESULT",
        "docDecisions[0].confidence must be a number in [0, 1]",
      );
    }

    // symbolDecisions errors
    for (const nonObj of [null, 1, []]) {
      expectErr(
        () =>
          validateHarvestOnboardingResult(
            {
              docDecisions: [],
              symbolDecisions: [nonObj],
              testDecisions: [],
            },
            trimmedInput,
          ),
        "INVALID_CAPABILITY_RESULT",
        "symbolDecisions[0] must be an object",
      );
    }
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [
              {
                symbolKey: "",
                role: "behavioral",
                matchedRequirementKey: "no_match",
                confidence: 0.5,
              },
            ],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "symbolDecisions[0].symbolKey must be a non-empty string",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [
              {
                symbolKey: "foreign",
                role: "behavioral",
                matchedRequirementKey: "no_match",
                confidence: 0.5,
              },
            ],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "foreign symbolKey 'foreign' is not in the supplied symbols",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [
              {
                symbolKey: "src/a.ts::foo",
                role: "behavioral",
                matchedRequirementKey: "no_match",
                confidence: 0.5,
              },
              {
                symbolKey: "src/a.ts::foo",
                role: "wiring",
                matchedRequirementKey: "no_match",
                confidence: 0.5,
              },
            ],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "duplicate decision for symbolKey 'src/a.ts::foo'",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [
              {
                symbolKey: "src/a.ts::foo",
                role: " ",
                matchedRequirementKey: "no_match",
                confidence: 0.5,
              },
            ],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "symbolDecisions[0].role must be a non-empty string",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [
              {
                symbolKey: "src/a.ts::foo",
                role: "bogus",
                matchedRequirementKey: "no_match",
                confidence: 0.5,
              },
            ],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "symbolDecisions[0].role 'bogus' is not a valid HarvestedSymbolRole",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [
              {
                symbolKey: "src/a.ts::foo",
                role: "behavioral",
                matchedRequirementKey: "",
                confidence: 0.5,
              },
            ],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "symbolDecisions[0].matchedRequirementKey must be a non-empty string",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [
              {
                symbolKey: "src/a.ts::foo",
                role: "behavioral",
                matchedRequirementKey: "invented_req",
                confidence: 0.5,
              },
            ],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "symbolDecisions[0].matchedRequirementKey 'invented_req' is neither a supplied requirementKey nor no_match",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [
              {
                symbolKey: "src/a.ts::foo",
                role: "behavioral",
                matchedRequirementKey: "no_match",
                confidence: 1.5,
              },
            ],
            testDecisions: [],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "symbolDecisions[0].confidence must be a number in [0, 1]",
    );

    // testDecisions errors
    for (const nonObj of [null, false, []]) {
      expectErr(
        () =>
          validateHarvestOnboardingResult(
            {
              docDecisions: [],
              symbolDecisions: [],
              testDecisions: [nonObj],
            },
            trimmedInput,
          ),
        "INVALID_CAPABILITY_RESULT",
        "testDecisions[0] must be an object",
      );
    }
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [],
            testDecisions: [
              {
                testKey: " ",
                matchedRequirementKey: "no_match",
                confidence: 0,
              },
            ],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "testDecisions[0].testKey must be a non-empty string",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [],
            testDecisions: [
              {
                testKey: "foreign",
                matchedRequirementKey: "no_match",
                confidence: 0,
              },
            ],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "foreign testKey 'foreign' is not in the supplied testBlocks",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [],
            testDecisions: [
              {
                testKey: "tests/a.test.ts#L10",
                matchedRequirementKey: "no_match",
                confidence: 0,
              },
              {
                testKey: "tests/a.test.ts#L10",
                matchedRequirementKey: "req:1",
                confidence: 0.9,
              },
            ],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "duplicate decision for testKey 'tests/a.test.ts#L10'",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [],
            testDecisions: [
              {
                testKey: "tests/a.test.ts#L10",
                matchedRequirementKey: "",
                confidence: 0,
              },
            ],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "testDecisions[0].matchedRequirementKey must be a non-empty string",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [],
            testDecisions: [
              {
                testKey: "tests/a.test.ts#L10",
                matchedRequirementKey: "req:invented",
                confidence: 0.5,
              },
            ],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "testDecisions[0].matchedRequirementKey 'req:invented' is neither a supplied requirementKey nor no_match",
    );
    expectErr(
      () =>
        validateHarvestOnboardingResult(
          {
            docDecisions: [],
            symbolDecisions: [],
            testDecisions: [
              {
                testKey: "tests/a.test.ts#L10",
                matchedRequirementKey: "no_match",
                confidence: -0.5,
              },
            ],
          },
          trimmedInput,
        ),
      "INVALID_CAPABILITY_RESULT",
      "testDecisions[0].confidence must be a number in [0, 1]",
    );
  });
});
