import { describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ONBOARDING_NO_MATCH_CHOICE,
  validateHarvestOnboardingResult,
  validateKibiPlugin,
} from "@getkibi/plugin-sdk";

import {
  extractCrossModalFeatures,
  extractDocSpanFeatures,
  extractQuantities,
  extractSymbolFeatures,
  klomPreprocessCodeProse,
} from "../src/features.js";
import {
  WordPieceTokenizer,
  createOnboardingPlugin,
  kibiPlugin,
  loadKlomBundle,
  verifyBundleIntegrityAndParity,
} from "../src/index.js";

const packageRoot = path.resolve(
  fileURLToPath(new URL("../", import.meta.url)),
);

describe("@getkibi/plugin-onboarding (KLOM v1)", () => {
  it("validates as a zero-network, zero-secrets kibi.plugin.v1 with onboardingHarvester", () => {
    const validated = validateKibiPlugin(kibiPlugin);
    expect(validated.id).toBe("kibi-plugin-onboarding");
    expect(validated.permissions).toEqual({
      network: false,
      metered: false,
      secrets: [],
    });
    expect(validated.capabilities.onboardingHarvester?.id).toBe(
      "kibi-plugin-onboarding.harvester",
    );
    expect(validated.capabilities.onboardingHarvester?.model).toBe(
      "klom-v1-int8",
    );
  });

  it("passes asset integrity verification and matches Python KLOM v1 parity vectors to < 1e-6", () => {
    const out = execFileSync(
      "node",
      [path.join(packageRoot, "scripts/verify-assets.mjs")],
      { encoding: "utf8" },
    );
    expect(out).toContain("Verified integrity manifest");

    const parity = verifyBundleIntegrityAndParity(packageRoot);
    expect(parity.verifiedFiles).toBeGreaterThanOrEqual(15);
    expect(parity.maxFloatDiff).toBeLessThan(1e-6);
  });

  it("harvests non-modal doc spans, symbol roles, undocumented invariants, and cross-modal matches", async () => {
    const plugin = createOnboardingPlugin(packageRoot);
    const harvester = plugin.capabilities.onboardingHarvester;
    if (!harvester) throw new Error("expected onboardingHarvester");

    const input = {
      docSpans: [
        {
          spanKey: "docs/security.md#L10",
          path: "docs/security.md",
          line: 10,
          heading: "Security & Limits",
          text: "Inbound signed webhook timestamps expire after 300 seconds and return HTTP 401.",
        },
        {
          spanKey: "docs/security.md#L14",
          path: "docs/security.md",
          line: 14,
          heading: "Rationale",
          text: "Why: prevents captured webhook deliveries from being replayed hours later.",
        },
        {
          spanKey: "docs/security.md#L18",
          path: "docs/security.md",
          line: 18,
          heading: "Notes",
          text: "Currently legacy unsigned internal healthhooks bypass timestamp verification.",
        },
        {
          spanKey: "docs/security.md#L22",
          path: "docs/security.md",
          line: 22,
          heading: "Open Questions",
          text: "TODO: decide whether clock-skew tolerance should be configurable per tenant?",
        },
        {
          spanKey: "README.md#L5",
          path: "README.md",
          line: 5,
          heading: "Quickstart",
          text: "Run npm install && docker compose up to start local development.",
        },
      ],
      symbols: [
        {
          symbolKey: "src/webhooks/policy.ts::verifyWebhookTimestampWindow",
          path: "src/webhooks/policy.ts",
          name: "verifyWebhookTimestampWindow",
          kind: "function",
          signature: "export function verifyWebhookTimestampWindow(ts: number)",
        },
        {
          symbolKey: "src/webhooks/types.ts::WebhookVerifyOptions",
          path: "src/webhooks/types.ts",
          name: "WebhookVerifyOptions",
          kind: "interface",
          signature:
            "export interface WebhookVerifyOptions { readonly toleranceSec: number; }",
        },
        {
          symbolKey: "src/webhooks/router.ts::registerWebhookRoutes",
          path: "src/webhooks/router.ts",
          name: "registerWebhookRoutes",
          kind: "function",
          signature: "export function registerWebhookRoutes(app: Router)",
        },
        {
          symbolKey: "src/billing/limits.ts::MAX_INVOICE_RETRY_ATTEMPTS",
          path: "src/billing/limits.ts",
          name: "MAX_INVOICE_RETRY_ATTEMPTS",
          kind: "const",
          signature: "export const MAX_INVOICE_RETRY_ATTEMPTS = 5;",
        },
      ],
      testBlocks: [
        {
          testKey: "tests/webhook_dispatcher.test.ts#L12",
          path: "tests/webhook_dispatcher.test.ts",
          line: 12,
          suiteTitle: "webhook HMAC replay protection",
          testTitle: "rejects replayed webhook payloads older than 5 minutes",
        },
        {
          testKey: "tests/helpers.test.ts#L4",
          path: "tests/helpers.test.ts",
          line: 4,
          testTitle: "mock fixture factory builds fake user record",
        },
      ],
      requirementTargets: [
        {
          requirementKey: "req:webhook-window",
          subjectKey: "webhook_dispatcher.signature_tolerance",
          statement:
            "Inbound signed webhook timestamps must fall within a 5 minute replay window.",
        },
      ],
    };

    const raw = await harvester.harvest(input);
    const validated = validateHarvestOnboardingResult(raw, input);

    const docByKey = new Map(validated.docDecisions.map((d) => [d.spanKey, d]));
    expect(docByKey.get("docs/security.md#L10")?.kind).toBe("normative_intent");
    expect(docByKey.get("docs/security.md#L14")?.kind).toBe("rationale");
    expect(docByKey.get("docs/security.md#L18")?.kind).toBe("observation");
    expect(docByKey.get("docs/security.md#L22")?.kind).toBe("open_question");
    expect(docByKey.get("README.md#L5")?.kind).toBe("ignore");

    const symByKey = new Map(
      validated.symbolDecisions.map((d) => [d.symbolKey, d]),
    );
    expect(
      symByKey.get("src/webhooks/policy.ts::verifyWebhookTimestampWindow")
        ?.role,
    ).toBe("behavioral");
    expect(
      symByKey.get("src/webhooks/policy.ts::verifyWebhookTimestampWindow")
        ?.matchedRequirementKey,
    ).toBe("req:webhook-window");
    expect(
      symByKey.get("src/webhooks/types.ts::WebhookVerifyOptions")?.role,
    ).toBe("type_only");
    expect(
      symByKey.get("src/webhooks/types.ts::WebhookVerifyOptions")
        ?.matchedRequirementKey,
    ).toBe(ONBOARDING_NO_MATCH_CHOICE);
    expect(
      symByKey.get("src/webhooks/router.ts::registerWebhookRoutes")?.role,
    ).toBe("wiring");
    expect(
      symByKey.get("src/billing/limits.ts::MAX_INVOICE_RETRY_ATTEMPTS")?.role,
    ).toBe("config_invariant");
    expect(
      symByKey.get("src/billing/limits.ts::MAX_INVOICE_RETRY_ATTEMPTS")
        ?.matchedRequirementKey,
    ).toBe(ONBOARDING_NO_MATCH_CHOICE);

    const testByKey = new Map(
      validated.testDecisions.map((d) => [d.testKey, d]),
    );
    expect(
      testByKey.get("tests/webhook_dispatcher.test.ts#L12")
        ?.matchedRequirementKey,
    ).toBe("req:webhook-window");
    expect(
      testByKey.get("tests/helpers.test.ts#L4")?.matchedRequirementKey,
    ).toBe(ONBOARDING_NO_MATCH_CHOICE);

    // Also verify empty/no-target calls
    const noTargets = await harvester.harvest({
      symbols: input.symbols.slice(0, 1),
      testBlocks: input.testBlocks.slice(0, 1),
    });
    expect(noTargets.symbolDecisions[0]?.matchedRequirementKey).toBe(
      ONBOARDING_NO_MATCH_CHOICE,
    );
    expect(noTargets.testDecisions[0]?.matchedRequirementKey).toBe(
      ONBOARDING_NO_MATCH_CHOICE,
    );
  });

  it("handles corrupt bundles, integrity mismatches, tokenizer edge cases, and SI quantity conversions", () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "klom-test-"));
    try {
      expect(() => loadKlomBundle(tmp)).toThrow(/Missing KLOM v1 binary/);
      expect(() => verifyBundleIntegrityAndParity(tmp)).toThrow(
        /Missing integrity\.json/,
      );

      mkdirSync(path.join(tmp, "assets"), { recursive: true });
      writeFileSync(path.join(tmp, "assets", "klom-v1.int8.bin"), "BAD!");
      expect(() => loadKlomBundle(tmp)).toThrow(/Invalid KLOM magic/);

      const badVer = Buffer.alloc(28);
      badVer.write("KLOM", 0, "ascii");
      badVer.writeUInt32LE(99, 4);
      writeFileSync(path.join(tmp, "assets", "klom-v1.int8.bin"), badVer);
      expect(() => loadKlomBundle(tmp)).toThrow(/Unsupported KLOM format/);

      const badLayers = Buffer.alloc(28);
      badLayers.write("KLOM", 0, "ascii");
      badLayers.writeUInt32LE(2, 4);
      badLayers.writeUInt32LE(2, 8);
      badLayers.writeUInt32LE(4, 12);
      badLayers.writeUInt32LE(3, 16);
      badLayers.writeUInt32LE(5, 20);
      writeFileSync(path.join(tmp, "assets", "klom-v1.int8.bin"), badLayers);
      expect(() => loadKlomBundle(tmp)).toThrow(/Expected 8 KLOM layers/);

      const badVocab = Buffer.alloc(32);
      badVocab.write("KLOM", 0, "ascii");
      badVocab.writeUInt32LE(2, 4);
      badVocab.writeUInt32LE(5, 8);
      badVocab.writeUInt32LE(4, 12);
      badVocab.writeUInt32LE(8, 16);
      badVocab.writeUInt32LE(5, 20);
      badVocab.write("[UNK]", 24, "utf8");
      writeFileSync(path.join(tmp, "assets", "klom-v1.int8.bin"), badVocab);
      expect(() => loadKlomBundle(tmp)).toThrow(/vocabulary line count/);

      // Integrity record format + missing/mismatch checks
      writeFileSync(
        path.join(tmp, "integrity.json"),
        JSON.stringify({ files: { "missing.txt": { sha256: "abc" } } }),
      );
      expect(() => verifyBundleIntegrityAndParity(tmp)).toThrow(
        /Integrity entry missing/,
      );
      writeFileSync(path.join(tmp, "missing.txt"), "hello");
      expect(() => verifyBundleIntegrityAndParity(tmp)).toThrow(
        /SHA-256 mismatch/,
      );

      // Drift error when parity.json expectations disagree with binary weights
      const driftDir = mkdtempSync(path.join(os.tmpdir(), "klom-drift-"));
      try {
        mkdirSync(path.join(driftDir, "assets"), { recursive: true });
        const realBin = readFileSync(
          path.join(packageRoot, "assets/klom-v1.int8.bin"),
        );
        writeFileSync(path.join(driftDir, "assets/klom-v1.int8.bin"), realBin);
        const driftedParity = JSON.parse(
          readFileSync(path.join(packageRoot, "assets/parity.json"), "utf8"),
        );
        driftedParity.cases.codeMatch.score = 0.0;
        const parityBytes = Buffer.from(JSON.stringify(driftedParity));
        writeFileSync(path.join(driftDir, "assets/parity.json"), parityBytes);
        writeFileSync(
          path.join(driftDir, "integrity.json"),
          JSON.stringify({
            files: [
              {
                path: "assets/klom-v1.int8.bin",
                sha256: createHash("sha256").update(realBin).digest("hex"),
              },
              {
                path: "assets/parity.json",
                sha256: createHash("sha256").update(parityBytes).digest("hex"),
              },
            ],
          }),
        );
        expect(() => verifyBundleIntegrityAndParity(driftDir)).toThrow(
          /parity drift/,
        );
      } finally {
        rmSync(driftDir, { recursive: true, force: true });
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }

    // Tokenizer & feature helper coverage
    expect(() => new WordPieceTokenizer(["a", "b"])).toThrow(/no \[UNK\]/);
    const tok = new WordPieceTokenizer([
      "[UNK]",
      "[CLS]",
      "web",
      "##hook",
      "中",
    ]);
    expect(
      tok.encode(`[CLS] webhook zzz 中 \u0000 ${"x".repeat(120)}`),
    ).toContain(0);

    expect(klomPreprocessCodeProse("verifyHMAC_Token/v2.ts")).toBe(
      "verify HMAC Token v2 ts",
    );
    const qs = extractQuantities(
      "Limit 10 MB vs 10 Mb and 5 minutes (99%) or 42",
    );
    expect(qs.map((q) => q.dimension)).toEqual([
      "bits",
      "bits",
      "seconds",
      "percent",
      "scalar",
    ]);
    expect(qs[0]?.canonicalValue).toBeGreaterThan(qs[1]?.canonicalValue ?? 0);

    expect(extractDocSpanFeatures("| col |").length).toBe(16);
    expect(
      extractSymbolFeatures("Foo", "class", "export class Foo", "src/a.ts")
        .length,
    ).toBe(16);
    expect(extractCrossModalFeatures("", "", "", "")[13]).toBe(0);
    // Cross-modal conflicting SI quantities (5 minutes vs 60 seconds) + short strings
    const conflict = extractCrossModalFeatures(
      "timeout 60 seconds",
      "a.ts",
      "must expire in 5 minutes",
      "ab",
    );
    expect(conflict[7]).toBe(1);

    const engine = loadKlomBundle(packageRoot);
    expect(engine.encode("   ").every((v) => v === 0)).toBe(true);
    const parityJson = JSON.parse(
      readFileSync(path.join(packageRoot, "assets/parity.json"), "utf8"),
    );
    expect(parityJson.modelId).toBe("klom-v1-int8");
  });

  it("classifies realistic heading-less non-modal Markdown spans above bootstrap confidence floors", async () => {
    const plugin = createOnboardingPlugin(packageRoot);
    const harvester = plugin.capabilities.onboardingHarvester;
    if (!harvester) throw new Error("expected onboardingHarvester");
    const result = await harvester.harvest({
      docSpans: [
        {
          spanKey: "q1",
          path: "docs/api.md",
          line: 10,
          text: "Is the export endpoint still used by the mobile app?",
        },
        {
          spanKey: "n1",
          path: "docs/api.md",
          line: 14,
          text: "Uploads larger than 10 MB are rejected with a 413 error.",
        },
        {
          spanKey: "n2",
          path: "docs/api.md",
          line: 18,
          text: "Sessions expire after 30 minutes of inactivity.",
        },
        {
          spanKey: "o1",
          path: "docs/api.md",
          line: 22,
          text: "Currently the staging worker polls every 60 seconds as a workaround for queue lag.",
        },
        {
          spanKey: "r1",
          path: "docs/api.md",
          line: 26,
          text: "We chose SQLite over Postgres because single-file local storage requires zero setup.",
        },
        {
          spanKey: "i1",
          path: "README.md",
          line: 4,
          text: "Install the CLI with npm install -g @getkibi/cli.",
        },
      ],
      symbols: [],
      testBlocks: [],
      requirementTargets: [],
    });

    const byKey = new Map(result.docDecisions.map((d) => [d.spanKey, d]));
    expect(byKey.get("q1")?.kind).toBe("open_question");
    expect(byKey.get("q1")?.confidence).toBeGreaterThanOrEqual(0.7);
    expect(byKey.get("n1")?.kind).toBe("normative_intent");
    expect(byKey.get("n1")?.confidence).toBeGreaterThanOrEqual(0.75);
    expect(byKey.get("n2")?.kind).toBe("normative_intent");
    expect(byKey.get("n2")?.confidence).toBeGreaterThanOrEqual(0.75);
    expect(byKey.get("o1")?.kind).toBe("observation");
    expect(byKey.get("o1")?.confidence).toBeGreaterThanOrEqual(0.7);
    expect(byKey.get("r1")?.kind).toBe("rationale");
    expect(byKey.get("r1")?.confidence).toBeGreaterThanOrEqual(0.7);
    expect(byKey.get("i1")?.kind).toBe("ignore");
  });
});
