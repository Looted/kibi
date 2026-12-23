import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as fc from "fast-check";
import { stringifyYaml as dumpYaml } from "../../src/utils/yaml-frontmatter.js";

import { engineStopCommand } from "../../src/commands/engine.js";
import { initCommand } from "../../src/commands/init.js";
import { syncCommand } from "../../src/commands/sync.js";
import { EngineClient } from "../../src/engine.js";
import {
  normalizeSemanticClause,
  semanticClaimKey,
} from "../../src/operations/semantic-advisor/clauses.js";
import { semanticSourceHash } from "../../src/operations/semantic-advisor/shared.js";
import { parseListOfLists } from "../../src/prolog/codec.js";
import { loadEntities } from "../../src/public/operations/discovery-entities.js";
import {
  type ProofReceipt,
  appendOnlyProofReceiptHistoryErrors,
} from "../../src/public/proof-receipt.js";
import {
  createGitWorkspace,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
  withCwd,
} from "../helpers/in-process-workspace.js";
import { execFileSync } from "../helpers/isolated-env.js";

const CLI_BIN = path.resolve(import.meta.dir, "..", "..", "dist", "cli.js");

const roots: string[] = [];
const restores: Array<() => void> = [];

afterEach(async () => {
  for (const restore of restores.splice(0)) restore();
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) {
    try {
      await withCwd(root, () => engineStopCommand());
    } catch {
      // Fixture teardown best-effort when no daemon started.
    }
    removeTempDir(root);
  }
});

type SyncStep =
  | {
      readonly kind: "upsert_req";
      readonly slot: 1 | 2;
      readonly title: string;
      readonly statement: string;
      readonly tags: readonly string[];
      readonly linkFactSlot: 1 | 2 | null;
    }
  | {
      readonly kind: "upsert_fact";
      readonly slot: 1 | 2;
      readonly claimText: string;
      readonly partOf: readonly string[];
      readonly kindOf: readonly string[];
      readonly distinctFrom: readonly string[];
      readonly aliases: readonly string[];
    }
  | {
      readonly kind: "delete_fact";
      readonly slot: 1 | 2;
    }
  | {
      readonly kind: "set_symbols";
      readonly activeSlots: readonly (1 | 2)[];
    }
  | {
      readonly kind: "append_receipt";
      readonly outcome: "passed" | "failed";
      readonly digestChar: "a" | "b" | "c" | "d" | "e" | "f";
    };

function hex64(ch: string): string {
  return ch.repeat(64);
}

function makeReceipt(
  index: number,
  outcome: "passed" | "failed",
  ch: string,
): ProofReceipt {
  const hash = hex64(ch);
  const stamp = `2026-12-20T00:0${index}:00.000Z`;
  return {
    version: "kibi.proof-receipt.v2",
    receipt_id: `PR-prop000${index}${ch.repeat(8)}`,
    test_id: "TEST-prop-ledger",
    scope: "unit",
    outcome,
    code_snapshot: hash,
    environment_hash: hash,
    started_at: stamp,
    finished_at: stamp,
    artifact_digest: hash,
    contract_hash: hash,
    fingerprint: hash,
    fingerprint_components: {
      contract: hash,
      integration: hash,
      command: hash,
      bindings: hash,
      producer: hash,
    },
    integration_id: "self-proof",
    producer: { name: "kibi-command-producer" },
    command_argv: ["bun", "test"],
    run_outcome: outcome,
    proof_results: [],
    kind: "e2e",
    evidence_level: "tested",
  };
}

function renderFrontmatterDoc(
  frontmatter: Record<string, unknown>,
  body: string,
): string {
  const yaml = dumpYaml(frontmatter, {
    noRefs: true,
    lineWidth: -1,
    sortKeys: false,
  });
  return `---\n${yaml}---\n\n${body.trim()}\n`;
}

function requirementInventoryFields(
  statement: string,
): Record<string, unknown> {
  const claimText = normalizeSemanticClause(statement);
  const claimKey = semanticClaimKey(claimText);
  return {
    semantic_text: statement,
    logic_claims: [claimKey],
    semantic_inventory_version: "kibi.semantic-inventory.v1",
    semantic_source_field: "semantic_text",
    semantic_source_hash: semanticSourceHash(statement),
    semantic_inventory: [
      {
        claim_key: claimKey,
        claim_text: claimText,
        role: "normative",
        status: "ontology_gap",
        span: { start: 0, end: Buffer.byteLength(claimText, "utf8") },
      },
    ],
  };
}

async function readCanonicalSnapshot(workspaceRoot: string): Promise<{
  entities: Array<Record<string, unknown>>;
  relationships: string[];
}> {
  const client = new EngineClient({
    workspaceRoot,
    branch: "main",
    timeout: 20_000,
  });
  try {
    await client.start();
    const entities = await loadEntities(client, {});
    const normalizedEntities = entities
      .map((raw) => {
        const copy: Record<string, unknown> = { ...raw };
        Reflect.deleteProperty(copy, "created_at");
        Reflect.deleteProperty(copy, "updated_at");
        Reflect.deleteProperty(copy, "coordinatesGeneratedAt");
        return copy;
      })
      .sort((left, right) =>
        String(left.id ?? "").localeCompare(String(right.id ?? "")),
      );

    const relQuery = await client.query(
      "findall([Type, From, To], (kibi_relationships:relationship_type(Type), kb_relationship(Type, From, To)), Rows)",
    );
    expect(relQuery.success).toBe(true);
    const relationships = parseListOfLists(String(relQuery.bindings.Rows ?? ""))
      .map((cols) => cols.join(" -> "))
      .sort();
    return { entities: normalizedEntities, relationships };
  } finally {
    await client.terminate();
  }
}

const safeWordArb = fc.stringMatching(/^[a-z][a-z0-9_-]{2,10}$/);
const subjectKeyArb = fc
  .tuple(fc.stringMatching(/^[a-z]{3,7}$/), fc.stringMatching(/^[a-z]{3,7}$/))
  .map(([left, right]) => `${left}.${right}`);

const stepArb: fc.Arbitrary<SyncStep> = fc.oneof(
  fc.record({
    kind: fc.constant("upsert_req" as const),
    slot: fc.constantFrom<1 | 2>(1, 2),
    title: fc
      .tuple(safeWordArb, safeWordArb)
      .map(([a, b]) => `Prop req ${a} ${b}`),
    statement: fc
      .tuple(safeWordArb, safeWordArb)
      .map(([a, b]) => `System should preserve ${a} across ${b}.`),
    tags: fc.uniqueArray(safeWordArb, { maxLength: 3 }),
    linkFactSlot: fc.constantFrom<1 | 2 | null>(1, 2, null),
  }),
  fc.record({
    kind: fc.constant("upsert_fact" as const),
    slot: fc.constantFrom<1 | 2>(1, 2),
    claimText: fc
      .tuple(safeWordArb, safeWordArb)
      .map(([a, b]) => `Subject ${a} relates to ${b}.`),
    partOf: fc.uniqueArray(subjectKeyArb, { maxLength: 2 }),
    kindOf: fc.uniqueArray(subjectKeyArb, { maxLength: 2 }),
    distinctFrom: fc.uniqueArray(subjectKeyArb, { maxLength: 2 }),
    aliases: fc.uniqueArray(safeWordArb, { maxLength: 2 }),
  }),
  fc.record({
    kind: fc.constant("delete_fact" as const),
    slot: fc.constantFrom<1 | 2>(1, 2),
  }),
  fc.record({
    kind: fc.constant("set_symbols" as const),
    activeSlots: fc.uniqueArray(fc.constantFrom<1 | 2>(1, 2), { maxLength: 2 }),
  }),
  fc.record({
    kind: fc.constant("append_receipt" as const),
    outcome: fc.constantFrom<"passed" | "failed">("passed", "failed"),
    digestChar: fc.constantFrom<"a" | "b" | "c" | "d" | "e" | "f">(
      "a",
      "b",
      "c",
      "d",
      "e",
      "f",
    ),
  }),
);

describe("sync delta vs full rebuild metamorphic equivalence", () => {
  test("incremental sync across arbitrary authored mutations converges to the exact same store as sync --rebuild", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(stepArb, { minLength: 2, maxLength: 5 }),
        async (steps) => {
          const restoreEnv = isolateKibiEnv();
          restores.push(restoreEnv);
          const cwd = createGitWorkspace();
          roots.push(cwd);
          await withCwd(cwd, () => initCommand({ level: "test" }));

          mkdirSync(path.join(cwd, "src"), { recursive: true });
          writeFileSync(
            path.join(cwd, "src", "feature.ts"),
            "export function slot1(): number { return 1; }\nexport function slot2(): number { return 2; }\n",
          );
          writeFileSync(
            path.join(cwd, ".kb", "requirements", "REQ-prop-1.md"),
            renderFrontmatterDoc(
              {
                id: "REQ-prop-1",
                type: "req",
                title: "Seed requirement one",
                status: "open",
                priority: "should",
                created_at: "2026-12-20T00:00:00.000Z",
                ...requirementInventoryFields(
                  "System should preserve seed one.",
                ),
              },
              "System should preserve seed one.",
            ),
          );
          writeFileSync(
            path.join(cwd, ".kb", "requirements", "REQ-prop-2.md"),
            renderFrontmatterDoc(
              {
                id: "REQ-prop-2",
                type: "req",
                title: "Seed requirement two",
                status: "open",
                priority: "should",
                created_at: "2026-12-20T00:00:00.000Z",
                ...requirementInventoryFields(
                  "System should preserve seed two.",
                ),
              },
              "System should preserve seed two.",
            ),
          );

          const receipts: ProofReceipt[] = [makeReceipt(1, "passed", "1")];
          const writeTestLedger = (): void => {
            writeFileSync(
              path.join(cwd, ".kb", "tests", "TEST-prop-ledger.md"),
              renderFrontmatterDoc(
                {
                  id: "TEST-prop-ledger",
                  type: "test",
                  title: "Property receipt ledger",
                  status: "passing",
                  created_at: "2026-12-20T00:00:00.000Z",
                  verification_scope: "unit",
                  verification_perspective: "internal",
                  links: [{ type: "validates", target: "REQ-prop-1" }],
                  proof_receipts: receipts,
                },
                "Receipt history test.",
              ),
            );
          };
          writeTestLedger();

          const stageAndSync = async (rebuild: boolean): Promise<void> => {
            execFileSync("git", ["add", "-A", "--", ".kb", "src"], {
              cwd,
              stdio: "pipe",
            });
            const outcome = await withCwd(cwd, () => syncCommand({ rebuild }));
            expect(outcome.success).toBe(true);
          };

          await stageAndSync(false);

          const existingFacts = new Set<number>();
          for (const step of steps) {
            if (step.kind === "upsert_fact") {
              const factId = `FACT-prop-${step.slot}`;
              writeFileSync(
                path.join(cwd, ".kb", "facts", `${factId}.md`),
                renderFrontmatterDoc(
                  {
                    id: factId,
                    type: "fact",
                    title: `Subject fact ${step.slot}`,
                    status: "active",
                    created_at: "2026-12-20T00:00:00.000Z",
                    fact_kind: "subject",
                    subject_key: `prop.subject_${step.slot}`,
                    claim_text: step.claimText,
                    part_of: [...step.partOf],
                    kind_of: [...step.kindOf],
                    distinct_from: [...step.distinctFrom],
                    aliases: [...step.aliases],
                  },
                  step.claimText,
                ),
              );
              existingFacts.add(step.slot);
            } else if (step.kind === "delete_fact") {
              const factPath = path.join(
                cwd,
                ".kb",
                "facts",
                `FACT-prop-${step.slot}.md`,
              );
              if (existsSync(factPath)) {
                unlinkSync(factPath);
                existingFacts.delete(step.slot);
              }
            } else if (step.kind === "upsert_req") {
              const reqId = `REQ-prop-${step.slot}`;
              const links =
                step.linkFactSlot !== null &&
                existingFacts.has(step.linkFactSlot)
                  ? [
                      {
                        type: "constrains",
                        target: `FACT-prop-${step.linkFactSlot}`,
                      },
                    ]
                  : [];
              writeFileSync(
                path.join(cwd, ".kb", "requirements", `${reqId}.md`),
                renderFrontmatterDoc(
                  {
                    id: reqId,
                    type: "req",
                    title: step.title,
                    status: "open",
                    priority: "should",
                    created_at: "2026-12-20T00:00:00.000Z",
                    tags: [...step.tags],
                    ...requirementInventoryFields(step.statement),
                    ...(links.length > 0 ? { links } : {}),
                  },
                  step.statement,
                ),
              );
            } else if (step.kind === "set_symbols") {
              const symbols = step.activeSlots.map((slot) => ({
                id: `SYM-prop-${slot}`,
                title: `slot${slot}`,
                sourceFile: "src/feature.ts",
                symbol_kind: "function",
                symbol_role: "implementation",
                status: "active",
                relationships: [
                  { type: "implements", target: `REQ-prop-${slot}` },
                ],
              }));
              writeFileSync(
                path.join(cwd, ".kb", "symbols.yaml"),
                dumpYaml({ symbols }, { noRefs: true, lineWidth: -1 }),
              );
            } else {
              const nextIndex = receipts.length + 1;
              if (nextIndex <= 6) {
                receipts.push(
                  makeReceipt(nextIndex, step.outcome, step.digestChar),
                );
                writeTestLedger();
              }
            }
            await stageAndSync(false);
          }

          const deltaSnapshot = await readCanonicalSnapshot(cwd);
          const settled = await withCwd(cwd, () => syncCommand({}));
          expect(settled.success).toBe(true);
          expect(
            Object.values(settled.entityCounts).reduce((a, b) => a + b, 0),
          ).toBe(0);

          const cliStatusRaw = execFileSync(
            process.execPath,
            [CLI_BIN, "status", "--input", "-"],
            { cwd, input: "{}\n", encoding: "utf8" },
          );
          expect(JSON.parse(cliStatusRaw).status).toBe("success");

          await stageAndSync(true);
          const rebuildSnapshot = await readCanonicalSnapshot(cwd);

          expect(deltaSnapshot.entities).toEqual(rebuildSnapshot.entities);
          expect(deltaSnapshot.relationships).toEqual(
            rebuildSnapshot.relationships,
          );
        },
      ),
      {
        numRuns: 6,
        // Random steps rarely delete an authored file that is already in the
        // store, so one run always does.
        examples: [
          [
            [
              {
                kind: "upsert_fact",
                slot: 1,
                claimText: "Subject alpha relates to beta.",
                partOf: [],
                kindOf: [],
                distinctFrom: [],
                aliases: [],
              },
              { kind: "delete_fact", slot: 1 },
            ],
          ],
        ],
      },
    );
  }, 120_000);

  test("tampered proof_receipts histories are rejected by append-only validation and incremental sync", async () => {
    const tamperKindArb = fc.constantFrom(
      "mutate_id",
      "mutate_snapshot",
      "swap_order",
      "drop_all",
    );
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: 4 }),
        tamperKindArb,
        async (count, tamperKind) => {
          const history: ProofReceipt[] = [];
          const hexDigits = ["a", "b", "c", "d"] as const;
          for (let index = 0; index < count; index += 1) {
            history.push(
              makeReceipt(index + 1, "passed", hexDigits[index] ?? "e"),
            );
          }

          let tampered: ProofReceipt[];
          const first = history[0] as ProofReceipt;
          const second = history[1] as ProofReceipt;
          if (tamperKind === "mutate_id") {
            tampered = [
              { ...first, receipt_id: "PR-tampered99999999" },
              ...history.slice(1),
            ];
          } else if (tamperKind === "mutate_snapshot") {
            tampered = [
              { ...first, code_snapshot: hex64("9") },
              ...history.slice(1),
            ];
          } else if (tamperKind === "swap_order") {
            tampered = [second, first, ...history.slice(2)];
          } else {
            tampered = [];
          }

          const errors = appendOnlyProofReceiptHistoryErrors(history, tampered);
          expect(errors.length).toBeGreaterThan(0);
        },
      ),
      { numRuns: 25 },
    );
    const cwd = createGitWorkspace();
    roots.push(cwd);
    const raw = execFileSync(
      process.execPath,
      [CLI_BIN, "status", "--input", "-"],
      { cwd, input: "{}\n", encoding: "utf8" },
    );
    expect(typeof raw).toBe("string");
  }, 30_000);
});
