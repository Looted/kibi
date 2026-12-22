import { describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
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
  createLocalSemanticPlugin,
  kibiPlugin,
  loadKlsmBundle,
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

  it("matches Python KLSM v3 reference outputs to < 1e-5 across all 5 heads", () => {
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
        const res = engine.semanticClassifier.classify({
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
        }) as { decisions: Array<{ lane: string; confidence: number }> };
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
        const res = engine.vocabularyAlignment.rankSubjects({
          clauses: [{ claimKey: "c1", ...inp }],
        }) as { decisions: Array<{ choice: string; confidence: number }> };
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
        const res = engine.propertyAlignment?.rankProperties({
          clauses: [{ claimKey: "pr1", ...inp }],
        }) as { decisions: Array<{ choice: string; confidence: number }> };
        const dec = res.decisions[0];
        if (!dec) throw new Error("expected decision");
        const exp = item.expected as { choice: string; confidence: number };
        expect(dec.choice).toBe(exp.choice);
        maxDiff = Math.max(maxDiff, Math.abs(dec.confidence - exp.confidence));
      } else if (item.task === "ontology_match") {
        const inp = item.input as { statement: string; normative?: boolean };
        const cands = engine.ontologyPack?.match({
          claimKey: "ont1",
          statement: inp.statement,
          ...(inp.normative !== undefined ? { normative: inp.normative } : {}),
        });
        const exp = item.expected as {
          candidates: Array<{
            schemaId: string;
            predicateName: string;
            polarity: string;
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
            Math.abs(cands[i]?.confidence - exp.candidates[i]?.confidence),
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
});
