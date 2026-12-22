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
            model: "klsm-v3-int8",
            rankProperties: () => ({ decisions: [] }),
          },
        },
      }),
    );
    expect(plugin.capabilities.propertyAlignment?.id).toBe(
      "test-property-plugin.align",
    );
    expect(plugin.capabilities.propertyAlignment?.model).toBe("klsm-v3-int8");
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

    // Unknown dimension remains allowed
    const allowed = validateRankPropertiesResult(
      {
        decisions: [
          { claimKey: "c1", choice: "untyped_prop", confidence: 0.8 },
        ],
      },
      clauses,
    );
    expect(allowed.decisions[0]?.choice).toBe("untyped_prop");
  });

  it("rejects malformed propertyAlignment capabilities and malformed rankProperties results", () => {
    expect(() =>
      validateKibiPlugin({
        apiVersion: KIBI_PLUGIN_API_VERSION,
        id: "bad-prop-plugin",
        version: "0.1.0",
        permissions: { network: false, metered: false, secrets: [] },
        capabilities: { propertyAlignment: { id: "bad" } },
      }),
    ).toThrow(PluginValidationError);

    expect(() =>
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
    ).toThrow(PluginValidationError);

    const clauses = [
      {
        claimKey: "c1",
        valueDimension: "seconds" as const,
        candidates: [
          { propertyKey: "ttl", valueDimension: "seconds" as const },
        ],
      },
    ];
    expect(() => validateRankPropertiesResult(null, clauses)).toThrow(
      PluginValidationError,
    );
    expect(() =>
      validateRankPropertiesResult({ decisions: [null] }, clauses),
    ).toThrow(PluginValidationError);
    expect(() =>
      validateRankPropertiesResult(
        {
          decisions: [{ claimKey: "foreign", choice: "ttl", confidence: 0.8 }],
        },
        clauses,
      ),
    ).toThrow(PluginValidationError);
    expect(() =>
      validateRankPropertiesResult(
        {
          decisions: [
            { claimKey: "c1", choice: "ttl", confidence: 0.8 },
            { claimKey: "c1", choice: "ttl", confidence: 0.9 },
          ],
        },
        clauses,
      ),
    ).toThrow(PluginValidationError);
  });
});
