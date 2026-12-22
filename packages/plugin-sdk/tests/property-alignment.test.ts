import { describe, expect, it } from "bun:test";

import {
  KIBI_PLUGIN_API_VERSION,
  NEW_PROPERTY_CHOICE,
  PROPERTY_ALIGNMENT_CAPABILITY_ID,
  PluginValidationError,
  defineKibiPlugin,
  isCapabilityId,
  validateKibiPlugin,
  validateProjectKibiConfig,
  validateRankPropertiesResult,
} from "../src/index.js";

describe("kibi.property-alignment.v1 contract", () => {
  it("recognizes PROPERTY_ALIGNMENT_CAPABILITY_ID and validates plugin registration", () => {
    expect(isCapabilityId(PROPERTY_ALIGNMENT_CAPABILITY_ID)).toBe(true);

    const plugin = validateKibiPlugin(
      defineKibiPlugin({
        apiVersion: KIBI_PLUGIN_API_VERSION,
        id: "test-property-plugin",
        version: "0.1.0",
        permissions: { network: false, metered: false, secrets: [] },
        capabilities: {
          propertyAlignment: {
            id: "test-property-plugin.align",
            model: "  klsm-v3-int8  ",
            rankProperties: () => ({ decisions: [] }),
          },
        },
      }),
    );
    expect(plugin.capabilities.propertyAlignment?.id).toBe(
      "test-property-plugin.align",
    );
    expect(plugin.capabilities.propertyAlignment?.model).toBe("klsm-v3-int8");

    const withoutModel = validateKibiPlugin(
      defineKibiPlugin({
        apiVersion: KIBI_PLUGIN_API_VERSION,
        id: "test-property-plugin-no-model",
        version: "0.1.0",
        permissions: { network: false, metered: false, secrets: [] },
        capabilities: {
          propertyAlignment: {
            id: "test-property-plugin.no-model",
            rankProperties: () => ({ decisions: [] }),
          },
        },
      }),
    );
    expect("model" in (withoutModel.capabilities.propertyAlignment ?? {})).toBe(
      false,
    );
  });

  it("rejects duplicate replace providers for kibi.property-alignment.v1 in project config", () => {
    const valid = validateProjectKibiConfig({
      plugins: [
        {
          package: "@getkibi/plugin-local-semantic",
          capabilities: {
            [PROPERTY_ALIGNMENT_CAPABILITY_ID]: { mode: "augment" },
          },
        },
      ],
    });
    expect(
      valid.plugins?.[0]?.capabilities[PROPERTY_ALIGNMENT_CAPABILITY_ID]?.mode,
    ).toBe("augment");

    expect(() =>
      validateProjectKibiConfig({
        plugins: [
          {
            package: "pkg-a",
            capabilities: {
              [PROPERTY_ALIGNMENT_CAPABILITY_ID]: { mode: "replace" },
            },
          },
          {
            package: "pkg-b",
            capabilities: {
              [PROPERTY_ALIGNMENT_CAPABILITY_ID]: { mode: "replace" },
            },
          },
        ],
      }),
    ).toThrow(PluginValidationError);
  });

  it("accepts supplied candidate choices and new_property, and rejects foreign choices", () => {
    const clauses = [
      {
        claimKey: "c1",
        valueDimension: "seconds" as const,
        candidates: [
          { propertyKey: "ttl", valueDimension: "seconds" as const },
          { propertyKey: "max_bytes", valueDimension: "bytes" as const },
        ],
      },
      {
        claimKey: "c2",
        valueDimension: "seconds" as const,
        candidates: [
          { propertyKey: "ttl", valueDimension: "seconds" as const },
        ],
      },
    ];

    const ok = validateRankPropertiesResult(
      {
        decisions: [
          { claimKey: "c1", choice: "ttl", confidence: 0.91 },
          { claimKey: "c2", choice: NEW_PROPERTY_CHOICE, confidence: 0.88 },
        ],
      },
      clauses,
    );
    expect(ok.decisions).toHaveLength(2);
    expect(ok.decisions[0]?.choice).toBe("ttl");
    expect(ok.decisions[1]?.choice).toBe(NEW_PROPERTY_CHOICE);

    // Rejects invented/foreign property key not in supplied candidates
    expect(() =>
      validateRankPropertiesResult(
        {
          decisions: [
            { claimKey: "c1", choice: "invented_key", confidence: 0.95 },
          ],
        },
        clauses,
      ),
    ).toThrow(PluginValidationError);

    // Rejects foreign claimKey
    expect(() =>
      validateRankPropertiesResult(
        {
          decisions: [{ claimKey: "unknown", choice: "ttl", confidence: 0.9 }],
        },
        clauses,
      ),
    ).toThrow(PluginValidationError);
  });

  it("enforces physical-dimension compatibility and rejects cross-dimension merges", () => {
    const clauses = [
      {
        claimKey: "c1",
        valueDimension: "seconds" as const,
        candidates: [
          { propertyKey: "max_bytes", valueDimension: "bytes" as const },
          { propertyKey: "untyped_prop", valueDimension: "unknown" as const },
        ],
      },
    ];

    // Hard physical-dimension guard: seconds cannot merge into bytes
    expect(() =>
      validateRankPropertiesResult(
        {
          decisions: [
            { claimKey: "c1", choice: "max_bytes", confidence: 0.99 },
          ],
        },
        clauses,
      ),
    ).toThrow(/incompatible dimension/i);

    // Unknown / omitted dimensions remain allowed on either side
    const allowedRightUnknown = validateRankPropertiesResult(
      {
        decisions: [
          { claimKey: "c1", choice: "untyped_prop", confidence: 0.8 },
        ],
      },
      clauses,
    );
    expect(allowedRightUnknown.decisions[0]?.choice).toBe("untyped_prop");

    for (const [clauseDim, candDim] of [
      [undefined, "bytes"],
      ["seconds", undefined],
      ["unknown", "bytes"],
      ["seconds", "unknown"],
    ] as const) {
      const ok = validateRankPropertiesResult(
        { decisions: [{ claimKey: "c1", choice: "p", confidence: 0.7 }] },
        [
          {
            claimKey: "c1",
            ...(clauseDim ? { valueDimension: clauseDim } : {}),
            candidates: [
              {
                propertyKey: "p",
                ...(candDim ? { valueDimension: candDim } : {}),
              },
            ],
          },
        ],
      );
      expect(ok.decisions[0]?.choice).toBe("p");
    }
  });

  it("rejects malformed propertyAlignment capabilities and malformed rankProperties results", () => {
    const expectValidationError = (
      fn: () => unknown,
      code: string,
      messageSubstr: string,
    ) => {
      try {
        fn();
        throw new Error("Expected PluginValidationError");
      } catch (err) {
        expect(err).toBeInstanceOf(PluginValidationError);
        const e = err as PluginValidationError;
        expect(e.code).toBe(code);
        expect(e.message).toContain(messageSubstr);
      }
    };

    expectValidationError(
      () =>
        validateKibiPlugin({
          apiVersion: KIBI_PLUGIN_API_VERSION,
          id: "bad-prop-plugin",
          version: "0.1.0",
          permissions: { network: false, metered: false, secrets: [] },
          capabilities: { propertyAlignment: { id: "bad" } },
        }),
      "INVALID_CAPABILITY",
      "propertyAlignment must expose rankProperties()",
    );

    expectValidationError(
      () =>
        validateKibiPlugin({
          apiVersion: KIBI_PLUGIN_API_VERSION,
          id: "bad-prop-model",
          version: "0.1.0",
          permissions: { network: false, metered: false, secrets: [] },
          capabilities: {
            propertyAlignment: {
              id: "bad",
              model: "   ",
              rankProperties: () => ({ decisions: [] }),
            },
          },
        }),
      "INVALID_CAPABILITY",
      "propertyAlignment.model must be a non-empty string when provided",
    );

    expectValidationError(
      () =>
        validateKibiPlugin({
          apiVersion: KIBI_PLUGIN_API_VERSION,
          id: "bad-prop-model-type",
          version: "0.1.0",
          permissions: { network: false, metered: false, secrets: [] },
          capabilities: {
            propertyAlignment: {
              id: "bad",
              model: 123,
              rankProperties: () => ({ decisions: [] }),
            },
          },
        }),
      "INVALID_CAPABILITY",
      "propertyAlignment.model must be a non-empty string when provided",
    );

    expectValidationError(
      () =>
        validateKibiPlugin({
          apiVersion: KIBI_PLUGIN_API_VERSION,
          id: "bad-prop-id",
          version: "0.1.0",
          permissions: { network: false, metered: false, secrets: [] },
          capabilities: {
            propertyAlignment: {
              id: "",
              rankProperties: () => ({ decisions: [] }),
            },
          },
        }),
      "INVALID_CAPABILITY",
      "propertyAlignment.id",
    );

    const clauses = [
      {
        claimKey: "c1",
        valueDimension: "seconds" as const,
        candidates: [
          { propertyKey: "ttl", valueDimension: "seconds" as const },
          { propertyKey: "max_bytes", valueDimension: "bytes" as const },
        ],
      },
    ];
    expectValidationError(
      () => validateRankPropertiesResult(null, clauses),
      "INVALID_CAPABILITY_RESULT",
      "rankProperties result must include decisions[]",
    );
    expectValidationError(
      () => validateRankPropertiesResult({ decisions: [null] }, clauses),
      "INVALID_CAPABILITY_RESULT",
      "decisions[0] must be an object",
    );
    expectValidationError(
      () =>
        validateRankPropertiesResult(
          { decisions: [{ claimKey: "", choice: "ttl", confidence: 0.8 }] },
          clauses,
        ),
      "INVALID_CAPABILITY_RESULT",
      "decisions[0].claimKey",
    );
    expectValidationError(
      () =>
        validateRankPropertiesResult(
          {
            decisions: [{ claimKey: "foreign", choice: "ttl", confidence: 0.8 }],
          },
          clauses,
        ),
      "INVALID_CAPABILITY_RESULT",
      "foreign claimKey 'foreign' is not in the supplied rankProperties input",
    );
    expectValidationError(
      () =>
        validateRankPropertiesResult(
          {
            decisions: [
              { claimKey: "c1", choice: "ttl", confidence: 0.8 },
              { claimKey: "c1", choice: "ttl", confidence: 0.9 },
            ],
          },
          clauses,
        ),
      "INVALID_CAPABILITY_RESULT",
      "duplicate decision for claimKey 'c1'",
    );
    expectValidationError(
      () =>
        validateRankPropertiesResult(
          { decisions: [{ claimKey: "c1", choice: "", confidence: 0.8 }] },
          clauses,
        ),
      "INVALID_CAPABILITY_RESULT",
      "decisions[0].choice",
    );
    expectValidationError(
      () =>
        validateRankPropertiesResult(
          {
            decisions: [
              { claimKey: "c1", choice: "invented", confidence: 0.8 },
            ],
          },
          clauses,
        ),
      "INVALID_CAPABILITY_RESULT",
      `decisions[0].choice 'invented' is neither a supplied candidate nor ${NEW_PROPERTY_CHOICE}`,
    );
    expectValidationError(
      () =>
        validateRankPropertiesResult(
          {
            decisions: [
              { claimKey: "c1", choice: "max_bytes", confidence: 0.8 },
            ],
          },
          clauses,
        ),
      "INVALID_CAPABILITY_RESULT",
      "decisions[0].choice 'max_bytes' has incompatible dimension 'bytes' for clause dimension 'seconds'",
    );
    expectValidationError(
      () =>
        validateRankPropertiesResult(
          { decisions: [{ claimKey: "c1", choice: "ttl", confidence: 2 }] },
          clauses,
        ),
      "INVALID_CAPABILITY_RESULT",
      "decisions[0].confidence",
    );
  });
});
