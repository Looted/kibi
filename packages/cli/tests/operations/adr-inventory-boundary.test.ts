// executable_for TEST-kibi-adr-evidence-ladder
import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  inventoryQuarantine,
  inventoryRefusalMessage,
} from "../../src/commands/sync/quarantine.js";
import { extractFromMarkdownString } from "../../src/extractors/markdown.js";
import { planInventoryRederivation } from "../../src/operations/migration/inventory-rederive.js";
import { inventoryCommitWarnings } from "../../src/operations/mutation/inventory-commit-warning.js";
import { withServerSemanticInventory } from "../../src/operations/mutation/requirement-semantics.js";
import { analyzeUpsertSemantics } from "../../src/operations/mutation/upsert.js";
import { analyzeSemanticAdvisorInput } from "../../src/operations/semantic-advisor/analyze-prose.js";
import {
  semanticInventoryContract,
  validateSemanticInventoryBoundary,
} from "../../src/operations/semantic-advisor/ingestion-boundary.js";
import { stagedInventoryDriftViolations } from "../../src/traceability/staged-inventory-drift.js";

const STATEMENT = "The domain layer must import only the ids module.";
const WIDENED = `${STATEMENT} It must never read the clock.`;

function payloadOf(properties: Record<string, unknown>) {
  return { type: "adr", id: "ADR-a", properties, relationships: [] };
}

/** The ledger the advisor derives for one statement. */
function ledger(statement: string): Record<string, unknown> {
  const payload = payloadOf({ status: "accepted", semantic_text: statement });
  return semanticInventoryContract(
    payload,
    analyzeSemanticAdvisorInput({ payload }).receipt,
  );
}

function boundary(properties: Record<string, unknown>) {
  const payload = payloadOf(properties);
  return validateSemanticInventoryBoundary(
    payload,
    [],
    analyzeSemanticAdvisorInput({ payload }).receipt,
  );
}

const missing = (contract: Record<string, unknown>) => ({
  ...contract,
  semantic_inventory: (
    contract.semantic_inventory as Record<string, unknown>[]
  ).map((entry) => ({ ...entry, status: "missing" })),
});

const current = () => ({
  status: "accepted",
  semantic_text: STATEMENT,
  ...missing(ledger(STATEMENT)),
});

const drifted = () => ({ ...current(), semantic_text: WIDENED });

function document(properties: Record<string, unknown>): string {
  const front = Object.entries({
    id: "ADR-a",
    title: "Boundary",
    type: "adr",
    ...properties,
  })
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join("\n");
  return `---\n${front}\n---\n\nA decision.\n`;
}

const root = mkdtempSync(path.join(os.tmpdir(), "kibi-adr-boundary-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const FILE = ".kb/adr/ADR-a.md";
function write(content: string): void {
  mkdirSync(path.join(root, ".kb/adr"), { recursive: true });
  writeFileSync(path.join(root, FILE), content);
}

describe("the inventory boundary of an ADR", () => {
  test("holds an ADR that carries a ledger to its statement", () => {
    expect(boundary(current())).toMatchObject({ applicable: true, errors: [] });
    const errors = boundary(drifted()).errors.join("; ");
    expect(errors).toContain("semantic_source_hash must equal");
    expect(errors).toContain("must contain exactly 2 proposition(s)");
  });

  test("does not let an emptied statement keep its ledger", () => {
    const { semantic_text: _text, ...emptied } = current();
    expect(boundary(emptied).errors.join("; ")).toContain(
      "semantic_source_hash must equal",
    );
  });

  test("asks nothing of an ADR without a ledger or one that no longer holds", () => {
    expect(
      boundary({ status: "accepted", semantic_text: WIDENED }).applicable,
    ).toBeFalse();
    expect(
      boundary({ ...drifted(), status: "superseded" }).applicable,
    ).toBeFalse();
  });

  test("an upsert analyzes only an ADR with a ledger, without requirement advice", () => {
    expect(
      analyzeUpsertSemantics(
        payloadOf({ status: "accepted", semantic_text: WIDENED }),
      ),
    ).toEqual({ receipt: null, warnings: [] });
    const held = analyzeUpsertSemantics(payloadOf(current()));
    expect(held.receipt?.propositions).toHaveLength(1);
    expect(held.warnings).toEqual([]);
  });

  test("an upsert re-derives a restated ledger only while each grounded claim survives", async () => {
    const base = ledger(STATEMENT);
    const entries = base.semantic_inventory as Record<string, unknown>[];
    const stored = {
      ...current(),
      ...base,
      semantic_inventory: entries.map((e) => ({ ...e, status: "modeled" })),
    };
    const staged = {
      entities: new Map([
        ["FACT-1", { type: "fact", claim_key: entries[0]?.claim_key }],
      ]),
    } as never;
    const links = [{ type: "requires_property", from: "ADR-a", to: "FACT-1" }];
    const restate = async (statement: string) => {
      const sent = payloadOf({ semantic_text: statement });
      const { input } = await withServerSemanticInventory(
        sent,
        sent,
        links,
        {} as never,
        staged,
        { entity: async () => stored } as never,
      );
      const written = payloadOf({
        status: "accepted",
        ...(input.properties ?? {}),
      });
      return validateSemanticInventoryBoundary(
        written,
        links,
        analyzeSemanticAdvisorInput({
          payload: { ...written, relationships: links },
        }).receipt,
      ).errors.join("; ");
    };

    expect(await restate(WIDENED)).toBe("");
    expect(
      await restate("The domain layer may import only the clock module."),
    ).toContain(
      "modeled semantic_inventory entries (0) must equal logical grounding relationships (1)",
    );
  });

  test("the staged check names the drifted ADR", () => {
    const [violation] = stagedInventoryDriftViolations({
      stagedPaths: new Set([FILE]),
      snapshotEntities: [extractFromMarkdownString(document(drifted()), FILE)],
      readBase: () => document(current()),
    });
    expect(violation?.message).toContain("does not match the ADR's prose");
  });

  test("migrate plans the re-derivation and a write warns", () => {
    write(document(drifted()));
    const [plan] = planInventoryRederivation(root);
    expect(plan?.requirementId).toBe("ADR-a");
    expect(plan?.entityType).toBe("adr");
    expect(plan?.safe).toBeTrue();
    expect(inventoryCommitWarnings("adr", root, FILE)).toHaveLength(1);
  });

  test("sync refusals name the ADR", () => {
    expect(
      inventoryQuarantine(FILE, ["stale"], false, "hash", "ADR").fix,
    ).toContain("with the ADR's id and complete prose");
    expect(
      inventoryRefusalMessage(
        new Map([
          [
            FILE,
            {
              id: "ADR-a",
              errors: ["stale"],
              uninventoried: false,
              noun: "ADR" as const,
            },
          ],
        ]),
      ),
    ).toStartWith("1 source(s) failed proposition-complete ingestion:");
  });
});
