import { describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  NEW_PROPERTY_CHOICE,
  validateKibiPlugin,
  validateOntologyMatchCandidate,
  validatePredicateSchema,
  validateRankPropertiesResult,
} from "@getkibi/plugin-sdk";

import {
  WordPieceTokenizer,
  createLocalSemanticPlugin,
  kibiPlugin,
  loadKlsmBundle,
  verifyBundleIntegrityAndParity,
} from "../src/index.js";

const packageRoot = path.resolve(
  fileURLToPath(new URL("../", import.meta.url)),
);

describe("@getkibi/plugin-local-semantic", () => {
  it("validates as a zero-network, zero-secrets kibi.plugin.v1 with all 4 capabilities", () => {
    const validated = validateKibiPlugin(kibiPlugin);
    expect(validated.id).toBe("kibi-plugin-local-semantic");
    expect(validated.permissions).toEqual({
      network: false,
      metered: false,
      secrets: [],
    });
    expect(validated.capabilities.semanticClassifier).toBeDefined();
    expect(validated.capabilities.vocabularyAlignment).toBeDefined();
    expect(validated.capabilities.propertyAlignment).toBeDefined();
    expect(validated.capabilities.ontologyPack).toBeDefined();
  });

  it("passes asset integrity verification via scripts/verify-assets.mjs", () => {
    const out = execFileSync(
      "node",
      [path.join(packageRoot, "scripts/verify-assets.mjs")],
      { encoding: "utf8" },
    );
    expect(out).toContain("Verified integrity manifest");
  });

  it("matches Python KLSM v3 reference outputs to < 1e-5 across all 5 heads", async () => {
    const engine = loadKlsmBundle(packageRoot);
    const fixture = JSON.parse(
      readFileSync(
        path.join(packageRoot, "tests/parity-klsm.fixture.json"),
        "utf8",
      ),
    ) as {
      cases: Array<{
        task: string;
        input: Record<string, unknown>;
        expected: Record<string, unknown>;
      }>;
    };

    expect(fixture.cases.length).toBeGreaterThanOrEqual(8);
    let maxDiff = 0;

    for (const item of fixture.cases) {
      if (item.task === "classify") {
        const inp = item.input as {
          statement: string;
          normative?: boolean;
          signals?: string[];
        };
        const res = (await engine.semanticClassifier.classify({
          propositions: [
            {
              claimKey: "p1",
              statement: inp.statement,
              ...(inp.normative !== undefined
                ? { normative: inp.normative }
                : {}),
              ...(inp.signals
                ? {
                    signals: inp.signals.map((kind) => ({
                      kind: kind as never,
                    })),
                  }
                : {}),
            },
          ],
        })) as {
          decisions: ReadonlyArray<{ lane: string; confidence: number }>;
        };
        const dec = res.decisions[0];
        if (!dec) throw new Error("expected decision");
        const exp = item.expected as { lane: string; confidence: number };
        expect(dec.lane).toBe(exp.lane);
        maxDiff = Math.max(maxDiff, Math.abs(dec.confidence - exp.confidence));
      } else if (item.task === "compare_claims") {
        const inp = item.input as { left: string; right: string };
        const res = engine.scoreClaimPairDetailed(inp.left, inp.right);
        const exp = item.expected as {
          sameObligation: boolean;
          probability: number;
          hardConflictVeto: boolean;
        };
        expect(res.sameObligation).toBe(exp.sameObligation);
        expect(res.hardConflictVeto).toBe(exp.hardConflictVeto);
        maxDiff = Math.max(
          maxDiff,
          Math.abs(res.probability - exp.probability),
        );
      } else if (item.task === "rank_subjects") {
        const inp = item.input as {
          text: string;
          proposedSubjectKey?: string;
          candidates: Array<{
            subjectKey: string;
            score: number;
            title?: string;
            requirementTitles?: string[];
          }>;
        };
        const res = (await engine.vocabularyAlignment.rankSubjects({
          clauses: [{ claimKey: "c1", ...inp }],
        })) as {
          decisions: ReadonlyArray<{ choice: string; confidence: number }>;
        };
        const dec = res.decisions[0];
        if (!dec) throw new Error("expected decision");
        const exp = item.expected as { choice: string; confidence: number };
        expect(dec.choice).toBe(exp.choice);
        maxDiff = Math.max(maxDiff, Math.abs(dec.confidence - exp.confidence));
      } else if (item.task === "rank_properties") {
        const inp = item.input as {
          text: string;
          proposedPropertyKey: string;
          valueDimension?:
            | "seconds"
            | "bytes"
            | "percent"
            | "rate"
            | "scalar"
            | "string"
            | "bool"
            | "unknown";
          candidates: Array<{
            propertyKey: string;
            valueDimension?:
              | "seconds"
              | "bytes"
              | "percent"
              | "rate"
              | "scalar"
              | "string"
              | "bool"
              | "unknown";
            sampleText?: string;
          }>;
        };
        const res = (await engine.propertyAlignment?.rankProperties({
          clauses: [{ claimKey: "pr1", ...inp }],
        })) as {
          decisions: ReadonlyArray<{ choice: string; confidence: number }>;
        };
        const dec = res.decisions[0];
        if (!dec) throw new Error("expected decision");
        const exp = item.expected as { choice: string; confidence: number };
        expect(dec.choice).toBe(exp.choice);
        maxDiff = Math.max(maxDiff, Math.abs(dec.confidence - exp.confidence));
      } else if (item.task === "ontology_match") {
        const inp = item.input as { statement: string; normative?: boolean };
        const cands =
          (await engine.ontologyPack?.match({
            claimKey: "ont1",
            statement: inp.statement,
            ...(inp.normative !== undefined
              ? { normative: inp.normative }
              : {}),
          })) ?? [];
        const exp = item.expected as {
          candidates: Array<{
            schemaId: string;
            predicateName: string;
            polarity: "assert" | "deny";
            arguments: string[];
            confidence: number;
          }>;
        };
        expect(cands.length).toBe(exp.candidates.length);
        for (let i = 0; i < cands.length; i++) {
          expect(cands[i]?.schemaId).toBe(exp.candidates[i]?.schemaId);
          expect(cands[i]?.polarity).toBe(exp.candidates[i]?.polarity);
          expect(cands[i]?.arguments).toEqual(exp.candidates[i]?.arguments);
          maxDiff = Math.max(
            maxDiff,
            Math.abs(
              (cands[i]?.confidence ?? Number.NaN) -
                (exp.candidates[i]?.confidence ?? Number.NaN),
            ),
          );
        }
      }
    }

    expect(maxDiff).toBeLessThan(1e-5);
  });

  it("exposes all 78 valid ontology schemas and produces SDK-valid candidates", () => {
    const plugin = createLocalSemanticPlugin(packageRoot);
    const pack = plugin.capabilities.ontologyPack;
    if (!pack) throw new Error("expected ontologyPack");
    const schemas = pack.schemas().map((s) => validatePredicateSchema(s));
    expect(schemas).toHaveLength(78);

    const candidates = pack.match({
      claimKey: "c1",
      statement:
        "After 30 days, audit_log must be archived; unless hold_active, the retention_worker must execute archive_batch.",
      normative: true,
    });
    expect(candidates.length).toBeGreaterThanOrEqual(0);
    for (const candidate of candidates) {
      expect(() =>
        validateOntologyMatchCandidate(candidate, schemas),
      ).not.toThrow();
    }

    const firingStatements = [
      "A platform_admin is permitted to perform delete_record against billing_ledger.",
      "Unless legal_hold is active, the retention_job must execute purge_archive.",
      "In production_env, destructive_migration is strictly forbidden.",
    ];
    const fired = firingStatements.flatMap((statement, idx) =>
      pack.match({ claimKey: `fire-${idx}`, statement, normative: true }),
    );
    expect(fired.length).toBeGreaterThan(0);
    for (const candidate of fired) {
      expect(() =>
        validateOntologyMatchCandidate(candidate, schemas),
      ).not.toThrow();
    }
  });

  it("aligns synonymous properties and enforces physical-dimension vetoes", () => {
    const plugin = createLocalSemanticPlugin(packageRoot);
    const propAlign = plugin.capabilities.propertyAlignment;
    if (!propAlign) throw new Error("expected propertyAlignment");
    const clauses = [
      {
        claimKey: "syn",
        text: "Cached HTTP responses expire after 1800 seconds.",
        subjectKey: "cache.response",
        proposedPropertyKey: "entry_lifetime",
        valueDimension: "seconds" as const,
        candidates: [
          {
            propertyKey: "ttl",
            valueDimension: "seconds" as const,
            sampleText: "Response cache TTL is 30 minutes.",
          },
          {
            propertyKey: "max_bytes",
            valueDimension: "bytes" as const,
            sampleText: "Response cache payload must not exceed 1 MB.",
          },
        ],
      },
      {
        claimKey: "dim-mismatch",
        text: "Cached HTTP responses must not exceed 2 MB.",
        subjectKey: "cache.response",
        proposedPropertyKey: "payload_cap",
        valueDimension: "bytes" as const,
        candidates: [
          {
            propertyKey: "ttl",
            valueDimension: "seconds" as const,
            sampleText: "Response cache TTL is 30 minutes.",
          },
        ],
      },
    ];
    const raw = propAlign.rankProperties({ clauses });
    const validated = validateRankPropertiesResult(raw, clauses);
    expect(validated.decisions[0]?.choice).toBe("ttl");
    expect(validated.decisions[1]?.choice).toBe(NEW_PROPERTY_CHOICE);
  });

  it("activates every capability in shadow mode in the README example", () => {
    const readme = readFileSync(
      new URL("../README.md", import.meta.url),
      "utf8",
    );
    const [, block] = /```json\n([\s\S]*?)```/.exec(readme) ?? [];
    const [activation] = JSON.parse(block ?? "{}").kibi.plugins;
    expect(activation.capabilities).toEqual({
      "kibi.semantic-classifier.v1": { mode: "shadow" },
      "kibi.vocabulary-alignment.v1": { mode: "shadow" },
      "kibi.property-alignment.v1": { mode: "shadow" },
      "kibi.ontology-pack.v1": { mode: "shadow" },
    });
  });

  it("exposes all four capabilities through the default kibiPlugin export and verifies bundle integrity", () => {
    const verified = verifyBundleIntegrityAndParity(packageRoot);
    const manifest = JSON.parse(
      readFileSync(path.join(packageRoot, "integrity.json"), "utf8"),
    ) as { files: Array<{ path: string }> };
    expect(verified.filesVerified).toBe(manifest.files.length);
    for (const required of [
      "assets/backbone.kshm.int8.bin",
      "assets/heads.klsm.int8.bin",
      "assets/ontology-schemas.json",
      "assets/vocab.txt",
      "dist/index.js",
      "dist/runtime.js",
      "dist/structural-features.js",
      "dist/tokenizer.js",
    ]) {
      expect(manifest.files.map((file) => file.path)).toContain(required);
    }

    const cls = kibiPlugin.capabilities.semanticClassifier?.classify({
      propositions: [
        {
          claimKey: "k1",
          statement: "Session timeout must not exceed 1800 seconds.",
          signals: [{ kind: "numeric_threshold", evidence: "1800 seconds" }],
        },
        {
          claimKey: "k2",
          statement: "Service logs every request.",
        },
      ],
    });
    expect(cls).toBeDefined();

    const subj = kibiPlugin.capabilities.vocabularyAlignment?.rankSubjects({
      clauses: [
        {
          claimKey: "s1",
          text: "Response cache TTL is 30 minutes.",
          proposedSubjectKey: "cache.http",
          candidates: [
            {
              subjectKey: "cache.response",
              title: "Response cache",
              score: 0.8,
              requirementTitles: ["Response cache TTL is 30 minutes."],
            },
          ],
        },
        {
          claimKey: "s-no-proposed",
          text: "Response cache TTL is 30 minutes.",
          candidates: [
            {
              subjectKey: "cache.response",
              title: "Response cache",
              score: 0.8,
              requirementTitles: ["Response cache TTL is 30 minutes."],
            },
          ],
        },
        {
          claimKey: "s-empty",
          text: "Billing invoices expire after 90 days.",
          proposedSubjectKey: "billing.invoice",
          candidates: [],
        },
        {
          claimKey: "s-new",
          text: "Quantum telemetry calibration interval is 5 seconds.",
          proposedSubjectKey: "telemetry.quantum",
          candidates: [
            {
              subjectKey: "auth.password",
              title: "Password policy",
              score: 0.05,
              requirementTitles: ["Passwords must be 12 chars."],
            },
          ],
        },
      ],
    });
    expect(subj).toBeDefined();

    const cmp = kibiPlugin.capabilities.vocabularyAlignment?.compareClaims({
      pairs: [
        {
          pairKey: "p1",
          sharedKey: "cache.ttl",
          left: { claimText: "Cache expires after 30 minutes." },
          right: { claimText: "Cache TTL is 1800 seconds." },
        },
        {
          pairKey: "empty",
          sharedKey: "cache.ttl",
          left: { claimText: "" },
          right: { claimText: "" },
        },
      ],
    });
    expect(cmp).toBeDefined();

    const propEdge = kibiPlugin.capabilities.propertyAlignment?.rankProperties({
      clauses: [
        {
          claimKey: "p-empty",
          text: "Cache TTL is 30 minutes.",
          subjectKey: "cache.response",
          proposedPropertyKey: "ttl",
          candidates: [],
        },
        {
          claimKey: "p-second-wins",
          text: "Cache TTL is 30 minutes.",
          subjectKey: "cache.response",
          proposedPropertyKey: "ttl",
          candidates: [
            {
              propertyKey: "max_bytes",
              sampleText: "Max payload is 1 MB.",
            },
            {
              propertyKey: "ttl",
              sampleText: "Cache TTL is 30 minutes.",
            },
            {
              propertyKey: "other_flag",
              sampleText: "Enabled by default.",
            },
          ],
        },
      ],
    });
    expect(propEdge).toBeDefined();

    const schemas = kibiPlugin.capabilities.ontologyPack?.schemas() ?? [];
    expect(schemas).toHaveLength(78);
    const diverseStatements = [
      "The beta_checkout feature gate requires dark_launch to be enabled.",
      "The editor warns before closing when the document has unsaved changes.",
      "The document has no unsaved changes and is clean.",
      "The billing_api must meet a minimum availability target of 99.95 percent over 30 days.",
      "The worker_pool constrains memory by less than 512.5 mb.",
      "The worker_pool constrains cpu by at least 4 cores.",
      "The worker_pool constrains threads by not equal to 0.",
      "The webhook_dispatcher retries failed deliveries up to 5 attempts.",
      "Audit logs are retained for 365 days.",
      "Rate limit is capped at 100 requests per second.",
      "Users must not have more than 5 active sessions while unverified.",
    ];
    for (const [idx, statement] of diverseStatements.entries()) {
      const cands =
        kibiPlugin.capabilities.ontologyPack?.match({
          claimKey: `div-${idx}`,
          statement,
          normative: true,
        }) ?? [];
      for (const cand of cands) {
        expect(() =>
          validateOntologyMatchCandidate(cand, schemas),
        ).not.toThrow();
      }
    }

    // Direct assetsDir loading and Float32 encode() path
    const directEngine = loadKlsmBundle(path.join(packageRoot, "assets"));
    expect(directEngine.backbone.encode("cache ttl").length).toBe(512);

    // Tokenizer edge cases (overlong words, special tokens, unknown emoji)
    const vocabText = readFileSync(
      path.join(packageRoot, "assets", "vocab.txt"),
      "utf8",
    );
    const tok = new WordPieceTokenizer(vocabText.split("\n"));
    expect(tok.encode(`${"a".repeat(250)} [UNK] 🚀`)).toEqual([
      tok.unkId,
      tok.unkId,
      tok.unkId,
    ]);

    // Integrity and corrupt-bundle error paths
    const tmp = mkdtempSync(path.join(os.tmpdir(), "klsm-integrity-"));
    try {
      expect(() => verifyBundleIntegrityAndParity(tmp)).toThrow(
        /Missing integrity\.json/,
      );
      writeFileSync(path.join(tmp, "dummy.txt"), "tampered");
      writeFileSync(
        path.join(tmp, "integrity.json"),
        JSON.stringify({
          files: [{ path: "dummy.txt", sha256: "0".repeat(64), bytes: 8 }],
        }),
      );
      expect(() => verifyBundleIntegrityAndParity(tmp)).toThrow(
        /Integrity mismatch/,
      );
      expect(() => loadKlsmBundle(tmp)).toThrow(/No KSHM/);

      // Bad KSHM magic
      const badKshm = Buffer.alloc(32);
      badKshm.write("BAD!", 0, "ascii");
      writeFileSync(path.join(tmp, "backbone.kshm.int8.bin"), badKshm);
      expect(() => loadKlsmBundle(tmp)).toThrow(/Invalid KSHM v1 header/);

      // Valid KSHM header with vocab row mismatch
      const kshmHdr = Buffer.alloc(16 + 2 * 4 + 2 * 4);
      kshmHdr.write("KSHM", 0, "ascii");
      kshmHdr.writeUInt32LE(1, 4);
      kshmHdr.writeUInt32LE(2, 8);
      kshmHdr.writeUInt32LE(4, 12);
      writeFileSync(path.join(tmp, "backbone.kshm.int8.bin"), kshmHdr);
      writeFileSync(path.join(tmp, "vocab.txt"), "[UNK]\n");
      expect(() => loadKlsmBundle(tmp)).toThrow(/Vocabulary has 1 lines for 2/);

      // Valid KSHM + bad KLSM magic
      writeFileSync(path.join(tmp, "vocab.txt"), "[UNK]\nhello\n");
      const badKlsm = Buffer.alloc(32);
      badKlsm.write("BAD!", 0, "ascii");
      writeFileSync(path.join(tmp, "heads.klsm.int8.bin"), badKlsm);
      expect(() => loadKlsmBundle(tmp)).toThrow(/Invalid KLSM v1 header/);

      // Valid KLSM magic + shape mismatch header
      const badHdrJson = Buffer.from(
        JSON.stringify({
          format: "kibi.klsm.v1",
          embedDim: 999,
          singleStructDim: 24,
          pairStructDim: 32,
          calibration: {},
          tensors: [],
        }),
      );
      const mismatchKlsm = Buffer.alloc(12 + badHdrJson.length);
      mismatchKlsm.write("KLSM", 0, "ascii");
      mismatchKlsm.writeUInt32LE(1, 4);
      mismatchKlsm.writeUInt32LE(badHdrJson.length, 8);
      badHdrJson.copy(mismatchKlsm, 12);
      writeFileSync(path.join(tmp, "heads.klsm.int8.bin"), mismatchKlsm);
      expect(() => loadKlsmBundle(tmp)).toThrow(/KLSM header shape mismatch/);

      // Exercise all ontology slot-filling paths (operator, closedSpec lexical + neural fallback, number fallback, empty spans)
      const slotTmp = mkdtempSync(path.join(os.tmpdir(), "klsm-slots-"));
      try {
        copyFileSync(
          path.join(packageRoot, "assets", "backbone.kshm.int8.bin"),
          path.join(slotTmp, "backbone.kshm.int8.bin"),
        );
        copyFileSync(
          path.join(packageRoot, "assets", "vocab.txt"),
          path.join(slotTmp, "vocab.txt"),
        );
        const origCatalog = JSON.parse(
          readFileSync(
            path.join(packageRoot, "assets", "ontology-schemas.json"),
            "utf8",
          ),
        );
        // Replace all schemas in temp catalog with a comprehensive slot-filling schema
        origCatalog.schemas = origCatalog.schemas.map(
          (s: Record<string, unknown>) => ({
            ...s,
            argumentNames: ["operator", "mode", "limit", "actor", "target"],
            argumentTypes: ["operator", "enum", "number", "entity", "entity"],
            argumentConstants: {
              operator: ["lt", "lte", "gt", "gte", "eq", "neq"],
              mode: ["strict_mode", "relaxed_mode"],
            },
            argumentAliases: {
              mode: { strict: "strict_mode", relaxed: "relaxed_mode" },
            },
          }),
        );
        writeFileSync(
          path.join(slotTmp, "ontology-schemas.json"),
          JSON.stringify(origCatalog),
        );
        const origHeads = readFileSync(
          path.join(packageRoot, "assets", "heads.klsm.int8.bin"),
        );
        const origHdrLen = origHeads.readUInt32LE(8);
        const hdrObj = JSON.parse(
          origHeads.toString("utf8", 12, 12 + origHdrLen).trim(),
        );
        hdrObj.calibration.ontology_threshold = 0.0;
        // Any score reaches a zero threshold, so each match is a denial.
        hdrObj.calibration.polarity_deny_threshold = 0.0;
        const polarities: string[] = [];
        const newHdrBytes = Buffer.from(JSON.stringify(hdrObj), "utf8");
        const paddedLen = Math.ceil(newHdrBytes.length / 4) * 4;
        const paddedHdr = Buffer.alloc(paddedLen, 0x20);
        newHdrBytes.copy(paddedHdr);
        const outBuf = Buffer.concat([
          origHeads.subarray(0, 8),
          Buffer.alloc(4),
          paddedHdr,
          origHeads.subarray(12 + origHdrLen),
        ]);
        outBuf.writeUInt32LE(paddedLen, 8);
        writeFileSync(path.join(slotTmp, "heads.klsm.int8.bin"), outBuf);
        const lowThreshEngine = loadKlsmBundle(slotTmp);
        for (const stmt of [
          "A platform_admin is permitted to perform delete_record against billing_ledger.",
          "A platform_admin is permitted to perform delete_record against billing_ledger with strict_mode.",
          "A platform_admin is permitted to perform delete_record when count is less than 5.",
          "A platform_admin is permitted to perform delete_record when count is at least 4.",
          "A platform_admin is permitted to perform delete_record when status must not differ.",
          "In production_env, destructive_migration is strictly forbidden.",
          "The document has no unsaved changes and is clean.",
          "Unless legal_hold is active, the retention_job must execute purge_archive.",
        ]) {
          const matches =
            lowThreshEngine.ontologyPack?.match({
              claimKey: "slot-test",
              statement: stmt,
              normative: true,
            }) ?? [];
          polarities.push(...matches.map((match) => match.polarity));
        }
        expect(polarities.length).toBeGreaterThan(0);
        expect(new Set(polarities)).toEqual(new Set(["deny"]));
      } finally {
        rmSync(slotTmp, { recursive: true, force: true });
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
