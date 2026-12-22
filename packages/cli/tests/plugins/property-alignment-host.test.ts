import { describe, expect, it } from "bun:test";
import { kibiPlugin as builtinPlugin } from "@getkibi/plugin-builtin";
import {
  KIBI_PLUGIN_API_VERSION,
  type KibiPluginV1,
  NEW_PROPERTY_CHOICE,
  PROPERTY_ALIGNMENT_CAPABILITY_ID,
  type PropertyAlignmentV1,
  type RankPropertiesInput,
  defineKibiPlugin,
} from "@getkibi/plugin-sdk";
import { inferPropertyValueDimension } from "../../src/operations/modeling/vocabulary-alignment.js";
import { composePropertyRanking } from "../../src/plugins/compose-property-alignment.js";
import { CapabilityRegistry } from "../../src/plugins/registry.js";

function makePlugin(
  id: string,
  propertyAlignment: PropertyAlignmentV1,
): KibiPluginV1 {
  return defineKibiPlugin({
    apiVersion: KIBI_PLUGIN_API_VERSION,
    id,
    version: "0.1.0",
    permissions: { network: false, metered: false, secrets: [] },
    capabilities: { propertyAlignment },
  });
}

function makeRegistry(
  mode: "builtin" | "augment" | "replace" | "shadow",
  external?: KibiPluginV1,
): CapabilityRegistry {
  return new CapabilityRegistry({
    workspaceRoot: process.cwd(),
    builtinFactory: () => builtinPlugin as KibiPluginV1,
    projectConfig:
      mode === "builtin" || !external
        ? {}
        : {
            plugins: [
              {
                package: external.id,
                capabilities: {
                  [PROPERTY_ALIGNMENT_CAPABILITY_ID]: { mode },
                },
              },
            ],
          },
    loadPlugin: async (_root, packageName) => ({
      packageName,
      plugin: external as KibiPluginV1,
      resolved: {
        packageName,
        packageRoot: process.cwd(),
        packageJsonPath: `${process.cwd()}/package.json`,
        packageJson: { name: packageName },
        entryPath: `${process.cwd()}/index.js`,
        entryUrl: `file://${process.cwd()}/index.js`,
      },
    }),
  });
}

const SAMPLE_INPUT: RankPropertiesInput = {
  clauses: [
    {
      claimKey: "exact",
      text: "Response cache TTL is 30 minutes.",
      subjectKey: "cache.response",
      proposedPropertyKey: "ttl",
      valueDimension: "seconds",
      candidates: [
        {
          propertyKey: "ttl",
          valueDimension: "seconds",
          sampleText: "Response cache TTL must be 30 minutes.",
        },
      ],
    },
    {
      claimKey: "synonym",
      text: "Cached responses expire after 1800 seconds.",
      subjectKey: "cache.response",
      proposedPropertyKey: "entry_lifetime",
      valueDimension: "seconds",
      candidates: [
        {
          propertyKey: "ttl",
          valueDimension: "seconds",
          sampleText: "Response cache TTL must be 30 minutes.",
        },
        {
          propertyKey: "max_bytes",
          valueDimension: "bytes",
          sampleText: "Cached response payload must not exceed 1 MB.",
        },
      ],
    },
  ],
};

describe("composePropertyRanking host integration", () => {
  it("resolves exact normalized matches via builtin and leaves synonyms as new_property", async () => {
    const registry = makeRegistry("builtin");
    const res = await composePropertyRanking(
      await registry.resolvePropertyAlignment(),
      SAMPLE_INPUT,
      { operationName: "kb_model_requirement" },
    );
    expect(res.fallbackUsed).toBe(false);
    expect(res.diagnostics).toEqual([]);
    expect(res.results).toEqual([
      { claimKey: "exact", choice: "ttl", confidence: 1 },
      { claimKey: "synonym", choice: NEW_PROPERTY_CHOICE, confidence: 1 },
    ]);
  });

  it("refines only unresolved clauses in augment mode and gates external calls by allowlist", async () => {
    const seenKeys: string[] = [];
    const ext = makePlugin("ext-prop", {
      id: "ext-prop.align",
      model: "test-v1",
      rankProperties(input) {
        seenKeys.push(...input.clauses.map((c) => c.claimKey));
        return {
          decisions: input.clauses.map((c) => ({
            claimKey: c.claimKey,
            choice: "ttl",
            confidence: 0.92,
          })),
        };
      },
    });

    const registry = makeRegistry("augment", ext);
    const resolution = await registry.resolvePropertyAlignment();

    // Non-allowlisted operation (kb_check) must never call external provider
    const checkRes = await composePropertyRanking(resolution, SAMPLE_INPUT, {
      operationName: "kb_check",
    });
    expect(seenKeys).toEqual([]);
    expect(checkRes.results[1]?.choice).toBe(NEW_PROPERTY_CHOICE);

    // Allowlisted modeling operation sends only the unresolved clause ("synonym")
    const modelRes = await composePropertyRanking(resolution, SAMPLE_INPUT, {
      operationName: "kb_model_requirement",
    });
    expect(seenKeys).toEqual(["synonym"]);
    expect(modelRes.results).toEqual([
      { claimKey: "exact", choice: "ttl", confidence: 1 },
      { claimKey: "synonym", choice: "ttl", confidence: 0.92 },
    ]);
  });

  it("falls back to builtin when replace provider attempts a cross-dimension merge", async () => {
    const badReplace = makePlugin("bad-dim-prop", {
      id: "bad-dim-prop.align",
      rankProperties(input) {
        return {
          decisions: input.clauses.map((c) => ({
            claimKey: c.claimKey,
            choice: c.claimKey === "synonym" ? "max_bytes" : "ttl",
            confidence: 0.99,
          })),
        };
      },
    });

    const registry = makeRegistry("replace", badReplace);
    const res = await composePropertyRanking(
      await registry.resolvePropertyAlignment(),
      SAMPLE_INPUT,
      { operationName: "kb_model_requirement" },
    );
    expect(res.fallbackUsed).toBe(true);
    expect(res.diagnostics.length).toBeGreaterThan(0);
    expect(res.results).toEqual([
      { claimKey: "exact", choice: "ttl", confidence: 1 },
      { claimKey: "synonym", choice: NEW_PROPERTY_CHOICE, confidence: 1 },
    ]);
  });

  it("records shadow comparisons without changing canonical results", async () => {
    const shadow = makePlugin("shadow-prop", {
      id: "shadow-prop.align",
      rankProperties(input) {
        return {
          decisions: input.clauses.map((c) => ({
            claimKey: c.claimKey,
            choice: "ttl",
            confidence: 0.85,
          })),
        };
      },
    });

    const registry = makeRegistry("shadow", shadow);
    const res = await composePropertyRanking(
      await registry.resolvePropertyAlignment(),
      SAMPLE_INPUT,
      { operationName: "kb_model_requirement" },
    );
    expect(res.results[1]?.choice).toBe(NEW_PROPERTY_CHOICE);
    expect(res.shadowComparisons).toHaveLength(1);
    expect(res.shadowComparisons[0]?.results[1]?.choice).toBe("ttl");
  });

  it("infers physical dimensions from Prolog 8-arg property signatures", () => {
    expect(
      inferPropertyValueDimension(
        undefined,
        undefined,
        "property('cache.response',max_bytes,lte,int,1048576,bytes,global,positive)",
      ),
    ).toBe("bytes");
    expect(
      inferPropertyValueDimension(
        undefined,
        undefined,
        "property('cache.response',ttl,eq,int,1800,seconds,global,positive)",
      ),
    ).toBe("seconds");
    expect(
      inferPropertyValueDimension(
        undefined,
        undefined,
        "property('auth.session',mfa_required,eq,bool,true,none,global,positive)",
      ),
    ).toBe("bool");
  });
});
