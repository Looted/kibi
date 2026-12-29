import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { buildUpsertCommitGoal } from "../../src/operations/mutation/contradictions.js";
import { buildPropertyList } from "../../src/operations/mutation/serialization.js";
import { effectiveRelationships } from "../../src/operations/mutation/upsert.js";
import { analyzeSemanticAdvisorInput } from "../../src/operations/semantic-advisor/analyze-prose.js";
import { nodeFilesystem } from "../../src/public/operations/node-ports.js";
import type {
  OperationContext,
  PrologPort,
  PrologQueryResult,
} from "../../src/public/operations/runtime-types.js";
import {
  deleteSpec,
  upsertSpec,
  validateUpsertSpec,
} from "../../src/public/operations/specs/mutation.js";

type QueryHandler = (goal: string) => PrologQueryResult;

function createContext(handler: QueryHandler): {
  readonly context: OperationContext;
  readonly query: ReturnType<typeof mock>;
  readonly save: ReturnType<typeof mock>;
} {
  const query = mock(async (goal: string) => handler(goal));
  const save = mock(async () => ({ success: true, bindings: {} }));
  const prolog: PrologPort = {
    query,
    nextSolution: async () => null,
    save,
  };
  return {
    context: {
      workspaceRoot: process.cwd(),
      signal: new AbortController().signal,
      clock: () => new Date("2026-07-21T12:00:00.000Z"),
      prolog,
    },
    query,
    save,
  };
}

/** Goals a dry run must never send: anything that writes the store. */
function writeGoals(query: ReturnType<typeof mock>): string[] {
  return query.mock.calls
    .map(([goal]) => String(goal))
    .filter((goal) => /kb_commit|kb_assert|kb_retract|kb_save/.test(goal));
}

const payload = {
  type: "req",
  id: "REQ-MUTATION-SHARED",
  properties: {
    title: "Shared mutation executor",
    status: "open",
    source: "test://mutation/shared",
  },
} as const;

const proofReceipt = {
  version: "kibi.proof-receipt.v1",
  receipt_id: "PR-MUTATION-000001",
  test_id: "TEST-RECEIPT",
  scope: "end_to_end",
  outcome: "passed",
  code_snapshot: "a".repeat(64),
  environment_hash: "b".repeat(64),
  started_at: "2026-07-21T11:55:00.000Z",
  finished_at: "2026-07-21T12:00:00.000Z",
  artifact_digest: "c".repeat(64),
  contract_hash: "d".repeat(64),
  fingerprint: "e".repeat(64),
  fingerprint_components: {
    contract: "1a".repeat(32),
    integration: "2a".repeat(32),
    command: "3a".repeat(32),
    bindings: "4a".repeat(32),
    producer: "5a".repeat(32),
  },
  integration_id: "self-proof",
  producer: { name: "kibi-command-producer" },
  command_argv: ["node", "scripts/proof.mjs"],
  run_outcome: "passed",
  proof_results: [
    {
      symbol_id: "SYM-RECEIPT-CASE",
      target: "default",
      outcome: "passed",
      binding: "aggregate_run",
      attempts: { status: "unavailable" },
    },
  ],
} as const;

const proofContract = {
  version: "kibi.proof-contract.v1",
  integration: "self-proof",
  required_proofs: [{ symbol_id: "SYM-RECEIPT-CASE", target: "default" }],
  success_policy: "all_required_first_attempt",
} as const;

describe("shared mutation operation specs", () => {
  const originalBranch = process.env.KIBI_BRANCH;

  beforeEach(() => {
    process.env.KIBI_BRANCH = "test-branch";
  });

  afterEach(() => {
    if (originalBranch === undefined) {
      Reflect.deleteProperty(process.env, "KIBI_BRANCH");
    } else {
      process.env.KIBI_BRANCH = originalBranch;
    }
  });
  test("effective relationship projection preserves repeated and omitted outgoing relationships", async () => {
    const { context } = createContext((goal): PrologQueryResult => {
      if (goal === "once(kb_entity('REQ-PROJECTION', _, _))") {
        return { success: true, bindings: {} };
      }
      if (goal.includes("findall(To, kb_relationship(requires_property")) {
        return {
          success: true,
          bindings: { Targets: "['FACT-A','FACT-B']" },
        };
      }
      if (goal.includes("findall(To, kb_relationship(specified_by")) {
        return {
          success: true,
          bindings: { Targets: "['SCEN-KEEP']" },
        };
      }
      if (goal.includes("findall(From, kb_relationship(verified_by")) {
        return {
          success: true,
          bindings: { Sources: "['REQ-INCOMING']" },
        };
      }
      if (goal.startsWith("findall(To,")) {
        return { success: true, bindings: { Targets: "[]" } };
      }
      if (goal.startsWith("findall(From,")) {
        return { success: true, bindings: { Sources: "[]" } };
      }
      throw new Error(`Unexpected goal: ${goal}`);
    });
    const input = {
      type: "req",
      id: "REQ-PROJECTION",
      properties: { title: "Projection", status: "open" },
      relationships: [
        {
          type: "verified_by",
          from: "REQ-PROJECTION",
          to: "TEST-NEW",
          metadata: { source: "explicit" },
        },
      ],
    } as const;

    const relationships = await effectiveRelationships(
      input,
      { id: input.id, type: input.type },
      input.relationships,
      context,
    );

    expect(relationships).toEqual(
      expect.arrayContaining([
        {
          type: "requires_property",
          from: "REQ-PROJECTION",
          to: "FACT-A",
        },
        {
          type: "requires_property",
          from: "REQ-PROJECTION",
          to: "FACT-B",
        },
        {
          type: "specified_by",
          from: "REQ-PROJECTION",
          to: "SCEN-KEEP",
        },
        input.relationships[0],
      ]),
    );
    expect(relationships).toHaveLength(4);
  });

  test("builds one combined commit goal without a second auto-save", () => {
    const goal = buildUpsertCommitGoal({
      entity: {
        type: "req",
        id: "REQ-COMMIT-GOAL",
        title: "Commit goal",
        status: "open",
      },
      relationships: [
        {
          type: "verified_by",
          from: "REQ-COMMIT-GOAL",
          to: "TEST-COMMIT-GOAL",
          metadata: { source: "test" },
        },
      ],
      skipContradictionCheck: false,
    });

    expect(goal).toContain("kb_commit_upsert(req");
    expect(goal).toContain("rel(verified_by, 'REQ-COMMIT-GOAL'");
    expect(goal).toContain("false, ChangeKind)");
    expect(goal).not.toContain("rdf_transaction");
  });

  test("serializes semantic inventory as one quoted JSON value", () => {
    const properties = buildPropertyList({
      id: "REQ-INVENTORY",
      type: "req",
      semantic_inventory: [
        {
          claim_key: "CLAIM-ABCDEF0123456789",
          claim_text: "A stable claim",
          role: "normative",
          status: "modeled",
          span: { start: 0, end: 14 },
        },
      ],
    });

    expect(properties).toContain(
      'semantic_inventory="[{\\"claim_key\\":\\"CLAIM-ABCDEF0123456789\\"',
    );
    expect(properties).not.toContain(
      'semantic_inventory=[{"claim_key":"CLAIM-ABCDEF0123456789"',
    );
  });

  test("serializes receipt history as one quoted JSON value", () => {
    const properties = buildPropertyList({
      id: "TEST-RECEIPT",
      type: "test",
      proof_receipts: [proofReceipt],
    });

    expect(properties).toContain(
      'proof_receipts="[{\\"version\\":\\"kibi.proof-receipt.v1\\"',
    );
    expect(properties).not.toContain(
      'proof_receipts=[{"version":"kibi.proof-receipt.v1"',
    );
  });

  test("serializes proof contracts as one quoted JSON value", () => {
    const properties = buildPropertyList({
      id: "TEST-CONTRACT",
      type: "test",
      proof_contract: proofContract,
    });

    expect(properties).toContain(
      'proof_contract="{\\"version\\":\\"kibi.proof-contract.v1\\"',
    );
    expect(properties).not.toContain(
      'proof_contract={"version":"kibi.proof-contract.v1"',
    );
  });

  test("validate-upsert accepts source-bound receipt history", async () => {
    const { context, query, save } = createContext(() => ({
      success: true,
      bindings: { Results: "[]" },
    }));

    const result = await validateUpsertSpec.execute(
      {
        type: "test",
        id: "TEST-RECEIPT",
        properties: {
          title: "Fresh receipt",
          status: "failing",
          verification_scope: "end_to_end",
          proof_receipts: [proofReceipt],
        },
      },
      context,
    );

    expect(result.structuredContent).toMatchObject({
      valid: true,
      normalizedPreview: {
        id: "TEST-RECEIPT",
        proof_receipts: [proofReceipt],
      },
    });
    // The dry run reads the store (the validation a real write runs) but
    // never writes it.
    expect(query).toHaveBeenCalled();
    expect(writeGoals(query)).toEqual([]);
    expect(save).not.toHaveBeenCalled();
  });

  test("validate-upsert rejects duplicate history bound to another test without rewriting historical scope", async () => {
    const { context, save } = createContext(() => ({
      success: false,
      bindings: {},
    }));

    const result = await validateUpsertSpec.execute(
      {
        type: "test",
        id: "TEST-OTHER",
        properties: {
          title: "Mismatched receipt",
          status: "passing",
          verification_scope: "integration",
          proof_receipts: [proofReceipt, proofReceipt],
        },
      },
      context,
    );

    expect(result.structuredContent).toMatchObject({ valid: false });
    const errorText = result.structuredContent?.errors.join(" ") ?? "";
    expect(errorText).toContain("test_id must equal 'TEST-OTHER'");
    expect(errorText).not.toContain("scope must equal");
    expect(errorText).toContain("receipt_id duplicates 'PR-MUTATION-000001'");
    expect(save).not.toHaveBeenCalled();
  });

  test("validate-upsert rejects changes to persisted receipt history", async () => {
    const previousJson = JSON.stringify([proofReceipt]);
    const { context, save } = createContext(() => ({
      success: true,
      bindings: {
        Results: `[['TEST-RECEIPT',test,[proof_receipts=${JSON.stringify(previousJson)}]]]`,
      },
    }));

    const result = await validateUpsertSpec.execute(
      {
        type: "test",
        id: "TEST-RECEIPT",
        properties: {
          title: "Mutated receipt",
          status: "passing",
          verification_scope: "end_to_end",
          proof_receipts: [{ ...proofReceipt, outcome: "failed" }],
        },
      },
      context,
    );

    expect(result.structuredContent).toMatchObject({ valid: false });
    expect(result.structuredContent?.errors.join(" ")).toContain(
      "proof_receipts is append-only",
    );
    expect(save).not.toHaveBeenCalled();
  });

  test("validate-upsert keeps the stored receipt history when an update omits it", async () => {
    const previousJson = JSON.stringify([proofReceipt]);
    const { context, save } = createContext(() => ({
      success: true,
      bindings: {
        Results: `[['TEST-RECEIPT',test,[proof_receipts=${JSON.stringify(previousJson)},verification_scope=end_to_end]]]`,
      },
    }));

    const result = await validateUpsertSpec.execute(
      {
        type: "test",
        id: "TEST-RECEIPT",
        properties: { title: "Renamed test", status: "passing" },
      },
      context,
    );

    expect(result.structuredContent).toMatchObject({
      valid: true,
      normalizedPreview: {
        title: "Renamed test",
        verification_scope: "end_to_end",
        proof_receipts: [proofReceipt],
      },
    });
    expect(save).not.toHaveBeenCalled();
  });

  test("validate-upsert reports a module-load failure as a tool failure, not an invalid payload", async () => {
    // Given: a runtime whose validation dependency cannot be loaded
    const missing = Object.assign(new Error("Cannot find module 'ts-morph'"), {
      code: "MODULE_NOT_FOUND",
    });
    const context: OperationContext = {
      workspaceRoot: process.cwd(),
      signal: new AbortController().signal,
      clock: () => {
        throw missing;
      },
    };

    // When / Then
    await expect(validateUpsertSpec.execute(payload, context)).rejects.toBe(
      missing,
    );
  });

  test("validate-upsert returns a normalized preview without mutation", async () => {
    // Given: every read is empty and the rolled-back contradiction preview
    // passes (it is not a write; writeGoals below still forbids any commit).
    const { context, query, save } = createContext((goal) =>
      goal.startsWith("kb_preview_upsert_contradiction(")
        ? { success: true, bindings: {} }
        : { success: false, bindings: {} },
    );

    // When
    const result = await validateUpsertSpec.execute(payload, context);

    // Then
    expect(result.structuredContent).toMatchObject({
      valid: true,
      errors: [],
      normalizedPreview: {
        id: payload.id,
        type: payload.type,
        title: payload.properties.title,
        status: payload.properties.status,
      },
    });
    expect(writeGoals(query)).toEqual([]);
    expect(save).not.toHaveBeenCalled();
  });

  test("validate-upsert replaces a mismatched claim_key on a fact and reports it as derived", async () => {
    const { context, save } = createContext((goal) =>
      goal.startsWith("kb_preview_upsert_contradiction(")
        ? { success: true, bindings: {} }
        : goal.startsWith("findall(")
          ? { success: true, bindings: { Rows: "[]" } }
          : { success: false, bindings: {} },
    );

    const result = await validateUpsertSpec.execute(
      {
        type: "fact",
        id: "FACT-MISMATCHED-CLAIM",
        properties: {
          title: "Mismatched claim",
          status: "active",
          source: "test://mutation/claim",
          fact_kind: "predicate",
          predicate_name: "dependency_rule",
          predicate_args: ["checkout", "payment", "submission"],
          canonical_key: "dependency_rule(checkout,payment,submission)",
          polarity: "assert",
          claim_key: "CLAIM-AAAAAAAAAAAAAAAA",
          claim_text: "Checkout requires payment before submission.",
        },
      },
      context,
    );

    expect(result.structuredContent).toMatchObject({
      valid: true,
      derivedFields: [{ field: "claim_key", action: "replaced" }],
    });
    expect(save).not.toHaveBeenCalled();
  });

  test("validate-upsert fills in the inventory contract a requirement omits", async () => {
    const { context, save } = createContext((goal) =>
      goal.startsWith("kb_preview_upsert_contradiction(")
        ? { success: true, bindings: {} }
        : { success: false, bindings: {} },
    );
    const properties = {
      title: "OAuth support",
      status: "open",
      semantic_text:
        "System must support OAuth2 authentication. Sessions must expire after 30 minutes.",
    };
    const result = await validateUpsertSpec.execute(
      { type: "req", id: "REQ-OMITTED-LEDGER", properties },
      context,
    );

    expect(result.structuredContent?.errors ?? []).toEqual([]);
    expect(result.structuredContent).toMatchObject({ valid: true });
    const applied = result.structuredContent?.inventoryApplied ?? [];
    expect(applied).toHaveLength(2);
    // No grounding link names either claim, so neither is recorded modeled.
    for (const entry of applied) {
      expect(entry.status).not.toBe("modeled");
      expect(entry.claim_key).not.toBe("");
      expect(entry.claim_text).not.toBe("");
    }
    // The preview is the requirement as the write records it: with the
    // contract the advisor derives for its prose.
    const preview = result.structuredContent?.normalizedPreview ?? {};
    const semantic = analyzeSemanticAdvisorInput({
      payload: {
        type: "req",
        id: "REQ-OMITTED-LEDGER",
        properties,
        relationships: [],
      },
    });
    expect(preview).toMatchObject({
      semantic_inventory_version: "kibi.semantic-inventory.v1",
      semantic_source_field: "semantic_text",
      semantic_source_hash: semantic.receipt.inventory_contract.source_hash,
    });
    expect(save).not.toHaveBeenCalled();
  });

  test("partial semantic_inventory entries are completed from the prose", async () => {
    const { context, save } = createContext((goal) =>
      goal.startsWith("kb_preview_upsert_contradiction(")
        ? { success: true, bindings: {} }
        : { success: false, bindings: {} },
    );
    const text = "System must support OAuth2 authentication.";
    const properties = {
      title: "OAuth support",
      status: "open",
      semantic_text: text,
    };
    const [claim] = analyzeSemanticAdvisorInput({
      payload: {
        type: "req",
        id: "REQ-PARTIAL",
        properties,
        relationships: [],
      },
    }).receipt.propositions;
    const sent = (status: string, id = "REQ-PARTIAL", extra = {}) =>
      validateUpsertSpec.execute(
        {
          type: "req",
          id,
          properties: {
            ...properties,
            ...extra,
            semantic_inventory: [
              { claim_key: claim?.claim_key, status, subjects: ["oauth"] },
            ],
          },
        },
        context,
      );
    const result = await sent("ontology_gap");
    expect(result.structuredContent?.errors ?? []).toEqual([]);
    expect(result.structuredContent?.inventoryApplied).toEqual([
      expect.objectContaining({
        claim_key: claim?.claim_key,
        status: "ontology_gap",
      }),
    ]);
    expect(result.structuredContent?.normalizedPreview).toMatchObject({
      semantic_inventory: [
        expect.objectContaining({
          claim_key: claim?.claim_key,
          claim_text: claim?.claim_text,
          status: "ontology_gap",
          subjects: ["oauth"],
        }),
      ],
    });
    // An entry outside the partial shape is validated as a full entry.
    const invalid = await sent("bogus");
    expect(invalid.structuredContent).toMatchObject({ valid: false });
    expect(invalid.structuredContent?.errors.join(" ")).toContain(
      "must have required property 'claim_text'",
    );
    // A contract field sent along is derived like one left out, so the
    // entries are still completed from the prose.
    const withField = await sent("ontology_gap", "REQ-PARTIAL-AS-SENT", {
      semantic_source_field: "semantic_text",
    });
    expect(withField.structuredContent?.errors ?? []).toEqual([]);
    expect(withField.structuredContent).toMatchObject({ valid: true });
    expect(withField.structuredContent?.inventoryApplied).toHaveLength(1);
    // Entries Kibi does not complete are validated as the entity they would be.
    for (const extra of [
      // A retired requirement is not current: Kibi derives no inventory.
      { status: "retired", retired_reason: "Replaced." },
    ]) {
      const unfilled = await sent("ontology_gap", "REQ-PARTIAL-AS-SENT", extra);
      expect(unfilled.structuredContent).toMatchObject({ valid: false });
      expect(unfilled.structuredContent?.errors.join(" ")).toContain(
        "must have required property 'claim_text'",
      );
    }
    expect(save).not.toHaveBeenCalled();
  });

  test("a requirement that sends part of its inventory has the rest derived, and says what was filled in", async () => {
    const { context, save } = createContext((goal) =>
      goal.startsWith("kb_preview_upsert_contradiction(")
        ? { success: true, bindings: {} }
        : { success: false, bindings: {} },
    );
    const properties = {
      title: "OAuth support",
      status: "open",
      semantic_text:
        "System must support OAuth2 authentication. Sessions must expire after 30 minutes.",
      semantic_inventory_version: "kibi.semantic-inventory.v1",
    };
    const first = await validateUpsertSpec.execute(
      { type: "req", id: "REQ-LEDGER-RESEND", properties },
      context,
    );
    expect(first.structuredContent?.errors ?? []).toEqual([]);
    expect(first.structuredContent).toMatchObject({ valid: true });
    expect(first.structuredContent?.inventoryApplied).toHaveLength(2);
    // The version was sent right: only what was left out is reported.
    expect(first.structuredContent?.derivedFields).toEqual([
      { field: "semantic_source_field", action: "filled" },
      { field: "semantic_source_hash", action: "filled" },
      { field: "logic_claims", action: "filled" },
    ]);

    // Sending back the whole contract Kibi derived reports nothing replaced.
    const preview = first.structuredContent?.normalizedPreview as Record<
      string,
      unknown
    >;
    const second = await validateUpsertSpec.execute(
      {
        type: "req",
        id: "REQ-LEDGER-RESEND",
        properties: {
          ...properties,
          semantic_source_field: preview.semantic_source_field,
          semantic_source_hash: preview.semantic_source_hash,
          logic_claims: preview.logic_claims,
          semantic_inventory: preview.semantic_inventory,
        },
      },
      context,
    );
    expect(second.structuredContent?.errors ?? []).toEqual([]);
    expect(second.structuredContent).toMatchObject({ valid: true });
    expect(second.structuredContent?.derivedFields).toBeUndefined();
    expect(save).not.toHaveBeenCalled();
  });

  test("a stale or malformed derived field is replaced, and a status stays the writer's", async () => {
    const { context } = createContext((goal) =>
      goal.startsWith("kb_preview_upsert_contradiction(")
        ? { success: true, bindings: {} }
        : { success: false, bindings: {} },
    );
    const text = "System must support OAuth2 authentication.";
    const [claim] = analyzeSemanticAdvisorInput({
      payload: {
        type: "req",
        id: "REQ-STALE-DERIVED",
        properties: {
          title: "OAuth support",
          status: "open",
          semantic_text: text,
        },
        relationships: [],
      },
    }).receipt.propositions;
    const result = await validateUpsertSpec.execute(
      {
        type: "req",
        id: "REQ-STALE-DERIVED",
        properties: {
          title: "OAuth support",
          status: "open",
          semantic_text: text,
          semantic_inventory_version: "v0",
          semantic_source_field: "title",
          semantic_source_hash: "not a hash",
          logic_claims: ["CLAIM-STALE"],
          semantic_inventory: [
            { claim_key: claim?.claim_key, status: "ambiguous" },
          ],
        },
      },
      context,
    );
    expect(result.structuredContent?.errors ?? []).toEqual([]);
    expect(result.structuredContent).toMatchObject({ valid: true });
    expect(result.structuredContent?.derivedFields).toEqual([
      { field: "semantic_inventory_version", action: "replaced" },
      { field: "semantic_source_field", action: "replaced" },
      { field: "semantic_source_hash", action: "replaced" },
      { field: "logic_claims", action: "replaced" },
    ]);
    expect(result.structuredContent?.normalizedPreview).toMatchObject({
      semantic_inventory_version: "kibi.semantic-inventory.v1",
      semantic_source_field: "semantic_text",
      semantic_inventory: [
        expect.objectContaining({
          claim_key: claim?.claim_key,
          status: "ambiguous",
        }),
      ],
    });
  });

  test("a filled-in inventory still refuses a grounding link that names no claim", async () => {
    const { context } = createContext((goal) =>
      goal.startsWith("kb_preview_upsert_contradiction(")
        ? { success: true, bindings: {} as Record<string, string> }
        : goal.includes("FACT-UNRELATED") && goal.includes("claim_key")
          ? { success: true, bindings: { ClaimKey: "CLAIM-0000000000000000" } }
          : { success: false, bindings: {} as Record<string, string> },
    );
    const result = await validateUpsertSpec.execute(
      {
        type: "req",
        id: "REQ-UNGROUNDED-LINK",
        properties: {
          title: "OAuth support",
          status: "open",
          semantic_text: "System must support OAuth2 authentication.",
        },
        relationships: [
          {
            type: "requires_property",
            from: "REQ-UNGROUNDED-LINK",
            to: "FACT-UNRELATED",
          },
        ],
      },
      context,
    );
    expect(result.structuredContent).toMatchObject({ valid: false });
    expect(result.structuredContent?.errors.join(" ")).toContain(
      "must equal logical grounding relationships (1)",
    );
  });

  test("a filled-in inventory records a claim modeled when a grounding link names it", async () => {
    const text = "System must support OAuth2 authentication.";
    const [claim] = analyzeSemanticAdvisorInput({
      payload: {
        type: "req",
        id: "REQ-GROUNDED-LINK",
        properties: {
          title: "OAuth support",
          status: "open",
          semantic_text: text,
        },
        relationships: [],
      },
    }).receipt.propositions;
    const { context } = createContext((goal) =>
      goal.startsWith("kb_preview_upsert_contradiction(")
        ? { success: true, bindings: {} as Record<string, string> }
        : goal.includes("FACT-OAUTH") && goal.includes("claim_key")
          ? { success: true, bindings: { ClaimKey: claim?.claim_key ?? "" } }
          : goal.includes("FACT-OAUTH") && !goal.includes("fact_kind")
            ? { success: true, bindings: {} }
            : { success: false, bindings: {} as Record<string, string> },
    );
    const result = await validateUpsertSpec.execute(
      {
        type: "req",
        id: "REQ-GROUNDED-LINK",
        properties: {
          title: "OAuth support",
          status: "open",
          semantic_text: text,
        },
        relationships: [
          {
            type: "requires_property",
            from: "REQ-GROUNDED-LINK",
            to: "FACT-OAUTH",
          },
        ],
      },
      context,
    );
    expect(result.structuredContent?.errors ?? []).toEqual([]);
    expect(result.structuredContent?.inventoryApplied).toEqual([
      expect.objectContaining({
        claim_key: claim?.claim_key,
        status: "modeled",
      }),
    ]);
  });

  test("validate-upsert accepts explicit ontology gaps without claiming consistency", async () => {
    const { context, save } = createContext((goal) =>
      goal.startsWith("kb_preview_upsert_contradiction(")
        ? { success: true, bindings: {} }
        : { success: false, bindings: {} },
    );
    const text = "System must support OAuth2 authentication.";
    const base = {
      type: "req",
      id: "REQ-EXPLICIT-GAP",
      properties: { title: "OAuth support", status: "open", text_ref: text },
    };
    const semantic = analyzeSemanticAdvisorInput({
      payload: { ...base, relationships: [] },
    });
    const contract = semantic.receipt.inventory_contract;

    const result = await validateUpsertSpec.execute(
      {
        ...base,
        properties: {
          ...base.properties,
          logic_claims: semantic.receipt.logic_coverage.expected_claim_keys,
          semantic_inventory_version: contract.version,
          semantic_source_field: contract.source_field,
          semantic_source_hash: contract.source_hash,
          semantic_inventory: semantic.receipt.propositions.map(
            (proposition) => ({ ...proposition, status: "ontology_gap" }),
          ),
        },
      },
      context,
    );

    expect(result.structuredContent).toMatchObject({
      valid: true,
      semanticAdvisor: {
        logic_readiness: "needs_modeling",
        logic_coverage: {
          unresolved_claim_keys: [expect.any(String)],
        },
      },
    });
    expect(save).not.toHaveBeenCalled();
  });

  test("validate-upsert rejects a modeled proposition linked to another claim", async () => {
    const { context, save } = createContext((goal): PrologQueryResult => {
      if (goal.includes("_SemanticGroundProps")) {
        return {
          success: true,
          bindings: { ClaimKey: "CLAIM-AAAAAAAAAAAAAAAA" },
        };
      }
      if (goal.includes("Type, _")) {
        return { success: true, bindings: { Type: "fact" } };
      }
      return { success: true, bindings: {} };
    });
    const text = "System must support OAuth2 authentication.";
    const base = {
      type: "req",
      id: "REQ-WRONG-GROUNDING",
      properties: { title: "OAuth support", status: "open", text_ref: text },
      relationships: [
        {
          type: "requires_predicate",
          from: "REQ-WRONG-GROUNDING",
          to: "FACT-WRONG-CLAIM",
        },
      ],
    };
    const semantic = analyzeSemanticAdvisorInput({ payload: base });
    const contract = semantic.receipt.inventory_contract;

    const result = await validateUpsertSpec.execute(
      {
        ...base,
        properties: {
          ...base.properties,
          logic_claims: semantic.receipt.logic_coverage.expected_claim_keys,
          semantic_inventory_version: contract.version,
          semantic_source_field: contract.source_field,
          semantic_source_hash: contract.source_hash,
          semantic_inventory: semantic.receipt.propositions.map(
            (proposition) => ({ ...proposition, status: "modeled" }),
          ),
        },
      },
      context,
    );

    // The error names both sides of the drift and the remedy, so the agent
    // does not have to diff the stored facts against its ledger by hand.
    const [reported] = (
      result.structuredContent as { errors: readonly unknown[] }
    ).errors;
    const error =
      reported instanceof Error ? reported.message : String(reported);
    const [modeledKey] = semantic.receipt.logic_coverage.expected_claim_keys;
    expect(error).toContain(
      "modeled proposition claim_keys must match logical grounding target claim_keys exactly",
    );
    expect(error).toContain(
      `Modeled claims with no grounding fact declaring their claim_key: '${modeledKey}'.`,
    );
    expect(error).toContain(
      "Grounding facts whose claim_key the inventory no longer models: FACT-WRONG-CLAIM ('CLAIM-AAAAAAAAAAAAAAAA').",
    );
    expect(error).toContain(
      "kb_upsert each grounding fact with the new claim_key and claim_text (same fact id)",
    );
    expect(result.structuredContent).toMatchObject({ valid: false });
    expect(
      (result.structuredContent as { errors: readonly unknown[] }).errors,
    ).toHaveLength(1);
    expect(save).not.toHaveBeenCalled();
  });

  test("validate-upsert rejects a modeled proposition grounded by two facts", async () => {
    const text = "System must support OAuth2 authentication.";
    const base = {
      type: "req",
      id: "REQ-DOUBLE-GROUNDING",
      properties: { title: "OAuth support", status: "open", text_ref: text },
      relationships: [
        {
          type: "requires_predicate",
          from: "REQ-DOUBLE-GROUNDING",
          to: "FACT-OAUTH-A",
        },
        {
          type: "requires_predicate",
          from: "REQ-DOUBLE-GROUNDING",
          to: "FACT-OAUTH-B",
        },
      ],
    };
    const semantic = analyzeSemanticAdvisorInput({ payload: base });
    const contract = semantic.receipt.inventory_contract;
    const [modeledKey] = semantic.receipt.logic_coverage.expected_claim_keys;
    // Both grounding facts declare the claim_key of the one modeled claim.
    const { context, save } = createContext((goal): PrologQueryResult => {
      if (goal.includes("_SemanticGroundProps")) {
        return { success: true, bindings: { ClaimKey: modeledKey } };
      }
      if (goal.includes("Type, _")) {
        return { success: true, bindings: { Type: "fact" } };
      }
      return { success: true, bindings: {} };
    });

    const result = await validateUpsertSpec.execute(
      {
        ...base,
        properties: {
          ...base.properties,
          logic_claims: semantic.receipt.logic_coverage.expected_claim_keys,
          semantic_inventory_version: contract.version,
          semantic_source_field: contract.source_field,
          semantic_source_hash: contract.source_hash,
          semantic_inventory: semantic.receipt.propositions.map(
            (proposition) => ({ ...proposition, status: "modeled" }),
          ),
        },
      },
      context,
    );

    expect(result.structuredContent).toMatchObject({ valid: false });
    const errors = (
      result.structuredContent as { errors: readonly unknown[] }
    ).errors.map((reported) =>
      reported instanceof Error ? reported.message : String(reported),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain(
      "modeled semantic_inventory entries (1) must equal logical grounding relationships (2) [requires_predicate->FACT-OAUTH-A, requires_predicate->FACT-OAUTH-B]",
    );
    expect(save).not.toHaveBeenCalled();
  });

  test("upsert persists through the Prolog save port after one atomic write", async () => {
    // Given
    const { context, query, save } = createContext(
      (goal): PrologQueryResult => {
        if (goal.startsWith("kb_commit_upsert(")) {
          return { success: true, bindings: { ChangeKind: "created" } };
        }
        return { success: false, bindings: {} };
      },
    );

    // When
    const result = await upsertSpec.execute(payload, context);

    // Then
    expect(result.structuredContent).toMatchObject({
      created: 1,
      updated: 0,
      relationships_created: 0,
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringMatching(/^kb_commit_upsert\(/),
    );
    expect(save).not.toHaveBeenCalled();
  });

  test("upsert reports the inventory it filled in, and only then", async () => {
    const { context } = createContext((goal): PrologQueryResult => {
      if (goal.startsWith("kb_commit_upsert(")) {
        return { success: true, bindings: { ChangeKind: "created" } };
      }
      return { success: false, bindings: {} };
    });
    const workspaceRoot = mkdtempSync(path.join(os.tmpdir(), "kibi-filled-"));
    try {
      const filled = await upsertSpec.execute(
        {
          type: "req",
          id: "REQ-FILLED-LEDGER",
          properties: {
            title: "OAuth support",
            status: "open",
            semantic_text:
              "System must support OAuth2 authentication. Sessions must expire after 30 minutes.",
          },
        },
        { ...context, workspaceRoot },
      );
      expect(filled.structuredContent?.inventoryApplied).toHaveLength(2);
      const plain = await upsertSpec.execute(payload, {
        ...context,
        workspaceRoot,
      });
      expect(
        Object.hasOwn(plain.structuredContent ?? {}, "inventoryApplied"),
      ).toBe(false);
    } finally {
      rmSync(workspaceRoot, { recursive: true, force: true });
    }
  });

  test("upsert does not save when its atomic write fails", async () => {
    // Given
    const { context, save } = createContext((goal) => {
      if (goal.startsWith("kb_commit_upsert(")) {
        return {
          success: false,
          bindings: {},
          error: "relationship 2 failed",
        };
      }
      return { success: false, bindings: {} };
    });

    // When
    const invocation = upsertSpec.execute(
      {
        ...payload,
        relationships: [
          { type: "relates_to", from: payload.id, to: "REQ-FIRST" },
          { type: "relates_to", from: payload.id, to: "REQ-SECOND" },
        ],
      },
      context,
    );

    // Then
    await expect(invocation).rejects.toThrow("relationship 2 failed");
    expect(save).not.toHaveBeenCalled();
  });

  test("delete classifies mixed existing and missing ids", async () => {
    // Given
    const { context, query, save } = createContext(
      (goal): PrologQueryResult => {
        if (goal === "once(kb_entity('REQ-DELETE', _, _))") {
          return { success: true, bindings: {} };
        }
        if (goal === "once(kb_entity('REQ-MISSING', _, _))") {
          return { success: false, bindings: {} };
        }
        if (goal.includes("Dependents")) {
          return { success: true, bindings: { Dependents: "[]" } };
        }
        if (goal.includes("findall(['REQ-DELETE',Type,Props]")) {
          return {
            success: true,
            bindings: {
              Results:
                "[['REQ-DELETE',req,[id='REQ-DELETE',title=\"Delete me\",source=\"test://delete\"]]]",
            },
          };
        }
        if (goal.startsWith("rdf_transaction((kb_retract_entity(")) {
          return { success: true, bindings: {} };
        }
        throw new Error(`Unexpected goal: ${goal}`);
      },
    );

    // When
    const result = await deleteSpec.execute(
      { ids: ["REQ-DELETE", "REQ-MISSING"] },
      context,
    );

    // Then
    expect(result.structuredContent).toEqual({
      deleted: 1,
      skipped: 1,
      errors: ["Entity REQ-MISSING does not exist"],
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("kb_retract_entity('REQ-DELETE', req"),
    );
    expect(save).not.toHaveBeenCalled();
  });

  test("delete skips an entity referenced by a dependent", async () => {
    // Given
    const { context, query } = createContext((goal): PrologQueryResult => {
      if (goal.startsWith("once(kb_entity(")) {
        return { success: true, bindings: {} };
      }
      if (goal.includes("Dependents")) {
        return {
          success: true,
          bindings: { Dependents: "[[verified_by,'TEST-001']]" },
        };
      }
      throw new Error(`Unexpected goal: ${goal}`);
    });

    // When
    const result = await deleteSpec.execute({ ids: ["REQ-BLOCKED"] }, context);

    // Then
    expect(result.structuredContent).toEqual({
      deleted: 0,
      skipped: 1,
      errors: [
        "Cannot delete entity REQ-BLOCKED: has dependents (other entities reference it)",
      ],
    });
    expect(
      query.mock.calls.some(([goal]) =>
        String(goal).includes("kb_retract_entity"),
      ),
    ).toBe(false);
  });

  test("folds multiple authored deletions into one source write", async () => {
    const workspaceRoot = mkdtempSync(
      path.join(os.tmpdir(), "kibi-delete-source-fold-"),
    );
    try {
      mkdirSync(path.join(workspaceRoot, ".kb"), { recursive: true });
      const symbolsPath = path.join(workspaceRoot, ".kb", "symbols.yaml");
      const symbols =
        "symbols:\n  - id: SYM-A\n    title: A\n  - id: SYM-B\n    title: B\n";
      writeFileSync(symbolsPath, symbols);
      const { context } = createContext((goal): PrologQueryResult => {
        if (goal.startsWith("once(kb_entity('SYM-"))
          return { success: true, bindings: {} };
        if (goal.includes("Dependents"))
          return { success: true, bindings: { Dependents: "[]" } };
        if (goal.includes("findall(['SYM-A'"))
          return {
            success: true,
            bindings: {
              Results:
                "[['SYM-A',symbol,[id='SYM-A',title='A',source='.kb/symbols.yaml']]]",
            },
          };
        if (goal.includes("findall(['SYM-B'"))
          return {
            success: true,
            bindings: {
              Results:
                "[['SYM-B',symbol,[id='SYM-B',title='B',source='.kb/symbols.yaml']]]",
            },
          };
        throw new Error(`Unexpected goal: ${goal}`);
      });
      const result = await deleteSpec.execute(
        { ids: ["SYM-A", "SYM-B"] },
        {
          ...context,
          workspaceRoot,
          fs: nodeFilesystem,
          branchAttachment: {
            gitBranch: "test-branch",
            kbBranch: "test-branch",
            storePath: path.join(
              workspaceRoot,
              ".kb",
              "branches",
              "test-branch",
            ),
            kind: "exact",
            migrationRequired: false,
          },
        },
      );

      const plan = result.structuredContent?.deletionPlan;
      expect(plan?.entityIds).toEqual(["SYM-A", "SYM-B"]);
      expect(plan?.sourceWrites).toHaveLength(1);
      expect(plan?.sourceWrites?.[0]?.body).not.toContain("SYM-A");
      expect(plan?.sourceWrites?.[0]?.body).not.toContain("SYM-B");
    } finally {
      rmSync(workspaceRoot, { recursive: true, force: true });
    }
  });

  test("an authored deletion plan also removes the entity's outgoing shard rows", async () => {
    const workspaceRoot = mkdtempSync(
      path.join(os.tmpdir(), "kibi-delete-shard-rows-"),
    );
    try {
      mkdirSync(path.join(workspaceRoot, ".kb", "relationships"), {
        recursive: true,
      });
      writeFileSync(
        path.join(workspaceRoot, ".kb", "symbols.yaml"),
        "symbols:\n  - id: SYM-A\n    title: A\n",
      );
      const shard = path.join(workspaceRoot, ".kb", "relationships", "ab.yaml");
      writeFileSync(
        shard,
        [
          "relationships:",
          "  - id: rel-a",
          "    type: implements",
          "    from: SYM-A",
          "    to: REQ-X",
          "    created_at: '2026-01-01T00:00:00Z'",
          "    created_by: test",
          "    source: test",
          "  - id: rel-b",
          "    type: implements",
          "    from: SYM-B",
          "    to: REQ-X",
          "    created_at: '2026-01-01T00:00:00Z'",
          "    created_by: test",
          "    source: test",
          "",
        ].join("\n"),
      );
      const { context } = createContext((goal): PrologQueryResult => {
        if (goal.startsWith("once(kb_entity('SYM-"))
          return { success: true, bindings: {} };
        if (goal.includes("Dependents"))
          return { success: true, bindings: { Dependents: "[]" } };
        if (goal.includes("findall(['SYM-A'"))
          return {
            success: true,
            bindings: {
              Results:
                "[['SYM-A',symbol,[id='SYM-A',title='A',source='.kb/symbols.yaml']]]",
            },
          };
        throw new Error(`Unexpected goal: ${goal}`);
      });
      const result = await deleteSpec.execute(
        { ids: ["SYM-A"] },
        {
          ...context,
          workspaceRoot,
          fs: nodeFilesystem,
          branchAttachment: {
            gitBranch: "test-branch",
            kbBranch: "test-branch",
            storePath: path.join(
              workspaceRoot,
              ".kb",
              "branches",
              "test-branch",
            ),
            kind: "exact",
            migrationRequired: false,
          },
        },
      );

      const writes = result.structuredContent?.deletionPlan?.sourceWrites ?? [];
      const shardWrite = writes.find(
        (write) => write.path === ".kb/relationships/ab.yaml",
      );
      expect(shardWrite?.mode).toBe("write");
      expect(shardWrite?.body).not.toContain("SYM-A");
      expect(shardWrite?.body).toContain("SYM-B");
      expect(
        result.structuredContent?.deletionPlan?.sourceHashes[
          ".kb/relationships/ab.yaml"
        ],
      ).toBeDefined();
    } finally {
      rmSync(workspaceRoot, { recursive: true, force: true });
    }
  });

  test("delete keeps mutation and save in one rollback-safe transaction", async () => {
    // Given
    const { context, query, save } = createContext(
      (goal): PrologQueryResult => {
        if (goal.startsWith("once(kb_entity(")) {
          return { success: true, bindings: {} };
        }
        if (goal.includes("Dependents")) {
          return { success: true, bindings: { Dependents: "[]" } };
        }
        if (goal.includes("findall(['REQ-SAVE-FAIL',Type,Props]")) {
          return {
            success: true,
            bindings: {
              Results:
                "[['REQ-SAVE-FAIL',req,[id='REQ-SAVE-FAIL',title=\"Rollback\"]]]",
            },
          };
        }
        if (goal.startsWith("rdf_transaction(")) {
          return { success: false, bindings: {}, error: "disk full" };
        }
        throw new Error(`Unexpected goal: ${goal}`);
      },
    );

    // When
    const invocation = deleteSpec.execute({ ids: ["REQ-SAVE-FAIL"] }, context);

    // Then
    await expect(invocation).rejects.toThrow(
      "Delete execution failed: Failed to save KB after delete: disk full",
    );
    expect(query).toHaveBeenCalledWith(
      expect.stringMatching(/^rdf_transaction\(\(.*kb_save\)\)$/),
    );
    expect(save).not.toHaveBeenCalled();
  });

  test("delete removes an authored YAML relationship before retracting a live edge", async () => {
    const workspace = await mkdtemp(
      path.join(os.tmpdir(), "kibi-yaml-delete-"),
    );
    try {
      const manifestPath = path.join(workspace, ".kb", "symbols.yaml");
      await mkdir(path.dirname(manifestPath), { recursive: true });
      await writeFile(
        manifestPath,
        [
          "# authored symbols",
          "symbols:",
          "  - id: SYM-YAML-DELETE",
          "    title: Delete one authored relationship",
          "    relationships:",
          "      - type: executable_for",
          "        target: TEST-YAML-DELETE",
          "      - type: implements",
          "        target: REQ-YAML-KEEP",
          "  - id: SYM-YAML-KEEP",
          "    title: Keep this symbol",
          "",
        ].join("\n"),
        "utf8",
      );

      const {
        context: baseContext,
        query,
        save,
      } = createContext((goal): PrologQueryResult => {
        if (goal.includes("findall(['SYM-YAML-DELETE',Type,Props]")) {
          return {
            success: true,
            bindings: {
              Results:
                "[['SYM-YAML-DELETE',symbol,[source='.kb/symbols.yaml']]]",
            },
          };
        }
        if (goal.startsWith("once(kb_relationship(")) {
          return { success: true, bindings: {} };
        }
        if (goal.startsWith("kb_retract_relationship(")) {
          return { success: true, bindings: {} };
        }
        throw new Error(`Unexpected goal: ${goal}`);
      });
      const context: OperationContext = {
        ...baseContext,
        workspaceRoot: workspace,
        fs: nodeFilesystem,
        branchAttachment: {
          gitBranch: "test",
          kbBranch: "test",
          storePath: path.join(workspace, ".kb", "branches", "test"),
          kind: "exact",
          migrationRequired: false,
        },
      };

      const result = await deleteSpec.execute(
        {
          relationships: [
            {
              type: "executable_for",
              from: "SYM-YAML-DELETE",
              to: "TEST-YAML-DELETE",
            },
          ],
        },
        context,
      );

      expect(result.structuredContent).toMatchObject({
        relationships_deleted: 1,
        skipped: 0,
        sync_required: true,
        sourceWrites: [
          expect.objectContaining({
            path: ".kb/symbols.yaml",
            mode: "write",
          }),
        ],
      });
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining("kb_retract_relationship(executable_for"),
      );
      expect(save).toHaveBeenCalledTimes(1);
      const updated = await readFile(manifestPath, "utf8");
      expect(updated).not.toContain("TEST-YAML-DELETE");
      expect(updated).toContain("REQ-YAML-KEEP");
      expect(updated).toContain("SYM-YAML-KEEP");
      expect(updated).toContain("# authored symbols");
    } finally {
      await rm(workspace, { recursive: true, force: true });
    }
  });

  test("delete fails closed when an authored YAML relationship cannot be patched", async () => {
    const workspace = await mkdtemp(
      path.join(os.tmpdir(), "kibi-yaml-delete-invalid-"),
    );
    try {
      const manifestPath = path.join(workspace, ".kb", "symbols.yaml");
      await mkdir(path.dirname(manifestPath), { recursive: true });
      await writeFile(
        manifestPath,
        "symbols:\n  - id: SYM-YAML-INVALID\n    relationships: [\n",
        "utf8",
      );

      const {
        context: baseContext,
        query,
        save,
      } = createContext((goal): PrologQueryResult => {
        if (goal.includes("findall(['SYM-YAML-INVALID',Type,Props]")) {
          return {
            success: true,
            bindings: {
              Results:
                "[['SYM-YAML-INVALID',symbol,[source='.kb/symbols.yaml']]]",
            },
          };
        }
        if (goal.startsWith("once(kb_relationship(")) {
          return { success: true, bindings: {} };
        }
        throw new Error(`Unexpected goal: ${goal}`);
      });
      const context: OperationContext = {
        ...baseContext,
        workspaceRoot: workspace,
        fs: nodeFilesystem,
        branchAttachment: {
          gitBranch: "test",
          kbBranch: "test",
          storePath: path.join(workspace, ".kb", "branches", "test"),
          kind: "exact",
          migrationRequired: false,
        },
      };

      await expect(
        deleteSpec.execute(
          {
            relationships: [
              {
                type: "executable_for",
                from: "SYM-YAML-INVALID",
                to: "TEST-YAML-INVALID",
              },
            ],
          },
          context,
        ),
      ).rejects.toThrow("Authored YAML relationship deletion failed");
      expect(
        query.mock.calls.some(([goal]) =>
          String(goal).startsWith("kb_retract_relationship("),
        ),
      ).toBe(false);
      expect(save).not.toHaveBeenCalled();
    } finally {
      await rm(workspace, { recursive: true, force: true });
    }
  });
});
