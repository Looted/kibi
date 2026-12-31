import { describe, expect, spyOn, test } from "bun:test";
import { prepareOperationInput } from "../../src/cli-validate.js";
import {
  SYMBOL_BATCH_ISSUE,
  stagePlannedFacts,
} from "../../src/operations/mutation/batch-upsert.js";
import { withDerivedFactFields } from "../../src/operations/mutation/derived-fields.js";
import {
  executeUpsertRequest,
  symbolChoice,
} from "../../src/operations/mutation/implemented-by.js";
import { RELATIONSHIP_SOURCE_MISMATCH_ISSUE } from "../../src/operations/mutation/relationships.js";
import type { UpsertInput } from "../../src/operations/mutation/types.js";
import {
  UPSERT_RETRY_HANDLERS,
  buildUpsertRetryForIssues,
  fixTypedValueProperties,
} from "../../src/operations/mutation/upsert-retries.js";
import { analyzeSemanticAdvisorInput } from "../../src/operations/semantic-advisor/analyze-prose.js";
import {
  canonicalPredicateKey,
  semanticClaimKey,
} from "../../src/operations/semantic-advisor/clauses.js";
import { assertSemanticInventoryBoundary } from "../../src/operations/semantic-advisor/ingestion-boundary.js";
import * as discovery from "../../src/public/operations/discovery-entities.js";
import { nothingToConfirm } from "../../src/public/operations/firm-edit-review.js";
import {
  LOSSY_RETRY_REASON,
  RETRY_REASON,
  placeholder,
} from "../../src/public/operations/input-recovery.js";
import { toKibiResult } from "../../src/public/operations/result-envelope.js";
import { REVIEW_FIRM_EDIT_DESCRIPTION } from "../../src/public/operations/specs/firm-edit-review.js";
import { upsertSpec } from "../../src/public/operations/specs/upsert.js";

const EMPTY_CTX = {
  workspaceRoot: "/tmp/unused",
  clock: () => new Date("2026-12-29T00:00:00Z"),
} as never;

/** A file whose only declaration is `name`. */
const declaring = (name: string) => async (file: string) => ({
  file,
  names: [name],
  resolves: (symbol: string) => symbol === name,
});

describe("D4: derived fact keys (claim_key and canonical_key)", () => {
  test("fills omitted claim_key and leaves mismatched sent claim_key untouched for refusal", () => {
    const clause = "API keys must expire within 365 days.";
    const expected = semanticClaimKey(clause);

    const omitted = withDerivedFactFields({
      type: "fact",
      id: "FACT-expiry",
      properties: {
        title: "Expiry",
        status: "active",
        fact_kind: "property_value",
        claim_text: clause,
      },
    });
    expect(omitted.input.properties?.claim_key).toBe(expected);
    expect(omitted.derived).toEqual([{ field: "claim_key", action: "filled" }]);

    const mismatched = withDerivedFactFields({
      type: "fact",
      id: "FACT-expiry",
      properties: {
        title: "Expiry",
        status: "active",
        fact_kind: "property_value",
        claim_text: clause,
        claim_key: "CLAIM-AAAAAAAAAAAAAAAA",
      },
    });
    expect(mismatched.input.properties?.claim_key).toBe(
      "CLAIM-AAAAAAAAAAAAAAAA",
    );
    expect(mismatched.derived).toEqual([]);

    const exact = withDerivedFactFields({
      type: "fact",
      id: "FACT-expiry",
      properties: {
        title: "Expiry",
        status: "active",
        fact_kind: "property_value",
        claim_text: clause,
        claim_key: expected,
      },
    });
    expect(exact.derived).toEqual([]);
  });

  test("keeps observation and meta facts keyless", () => {
    for (const fact_kind of ["observation", "meta"]) {
      const res = withDerivedFactFields({
        type: "fact",
        id: "FACT-note",
        properties: {
          title: "Note",
          status: "active",
          fact_kind,
          claim_text: "Some note.",
        },
      });
      expect(res.input.properties?.claim_key).toBeUndefined();
      expect(res.derived).toEqual([]);
    }
  });

  test("fills omitted canonical_key and leaves mismatched sent canonical_key untouched for refusal", () => {
    const expected = canonicalPredicateKey("permission_rule", [
      "owner",
      "update",
      "api_key",
      "allow",
    ]);
    const omitted = withDerivedFactFields({
      type: "fact",
      id: "FACT-pred",
      properties: {
        title: "Pred",
        status: "active",
        fact_kind: "predicate",
        predicate_name: "permission_rule",
        predicate_args: ["owner", "update", "api_key", "allow"],
      },
    });
    expect(omitted.input.properties?.canonical_key).toBe(expected);
    expect(omitted.derived).toEqual([
      { field: "canonical_key", action: "filled" },
    ]);

    const mismatched = withDerivedFactFields({
      type: "fact",
      id: "FACT-pred",
      properties: {
        title: "Pred",
        status: "active",
        fact_kind: "predicate",
        predicate_name: "permission_rule",
        predicate_args: ["owner", "update", "api_key", "allow"],
        canonical_key: "wrong(a,b)",
      },
    });
    expect(mismatched.input.properties?.canonical_key).toBe("wrong(a,b)");
    expect(mismatched.derived).toEqual([]);
  });

  test("claim_key_mismatch and canonical_key_mismatch refusals carry exact derived-key retries", async () => {
    const clause = "API keys must expire within 365 days.";
    const claimRetry = await buildUpsertRetryForIssues(
      [{ rule: "claim_key_mismatch", field: "claim_key" }],
      {
        input: {
          type: "fact",
          id: "FACT-expiry",
          properties: {
            title: "Expiry",
            status: "active",
            fact_kind: "property_value",
            claim_text: clause,
            claim_key: "CLAIM-AAAAAAAAAAAAAAAA",
          },
        },
        context: EMPTY_CTX,
        resolveFileDeclarations: async () => undefined,
        symbolChoice,
      },
    );
    expect((claimRetry?.input as UpsertInput).properties.claim_key).toBe(
      semanticClaimKey(clause),
    );

    const canonicalRetry = await buildUpsertRetryForIssues(
      [{ rule: "canonical_key_mismatch", field: "canonical_key" }],
      {
        input: {
          type: "fact",
          id: "FACT-pred",
          properties: {
            title: "Pred",
            status: "active",
            fact_kind: "predicate",
            predicate_name: "permission_rule",
            predicate_args: ["owner", "update", "api_key", "allow"],
            canonical_key: "wrong(a,b)",
          },
        },
        context: EMPTY_CTX,
        resolveFileDeclarations: async () => undefined,
        symbolChoice,
      },
    );
    expect(
      (canonicalRetry?.input as UpsertInput).properties.canonical_key,
    ).toBe("permission_rule(owner,update,api_key,allow)");
  });
});

describe("which issue of a refusal the retry answers", () => {
  test("takes the earliest listed issue that yields a retry", async () => {
    const clause = "API keys must expire within 365 days.";
    const ctx = {
      input: {
        type: "fact" as const,
        id: "FACT-both",
        properties: {
          title: "Both",
          status: "active",
          claim_text: clause,
          claim_key: "CLAIM-AAAAAAAAAAAAAAAA",
          predicate_name: "permission_rule",
          predicate_args: ["owner", "allow"],
          canonical_key: "wrong(a,b)",
        },
      },
      context: EMPTY_CTX,
      resolveFileDeclarations: async () => undefined,
      symbolChoice,
    };
    const claim = { rule: "claim_key_mismatch", field: "claim_key" };
    const canonical = {
      rule: "canonical_key_mismatch",
      field: "canonical_key",
    };
    // id_format has no retry handler, so the next issue is answered.
    const claimFirst = await buildUpsertRetryForIssues(
      [{ rule: "id_format", field: "id" }, claim, canonical],
      ctx,
    );
    expect((claimFirst?.input as UpsertInput).properties).toMatchObject({
      claim_key: semanticClaimKey(clause),
      canonical_key: "wrong(a,b)",
    });
    const canonicalFirst = await buildUpsertRetryForIssues(
      [canonical, claim],
      ctx,
    );
    expect((canonicalFirst?.input as UpsertInput).properties).toMatchObject({
      claim_key: "CLAIM-AAAAAAAAAAAAAAAA",
      canonical_key: "permission_rule(owner,allow)",
    });
  });
});

describe("D5: strict typed value contract with exact retries", () => {
  test("refuses value_string with a number and offers value_int retry", () => {
    const prepared = prepareOperationInput(
      {
        type: "fact",
        id: "FACT-retention",
        properties: {
          title: "Retention",
          status: "active",
          fact_kind: "property_value",
          subject_key: "docs.trash",
          property_key: "retention_days",
          operator: "eq",
          value_type: "string",
          value_string: 90,
        },
      },
      upsertSpec.businessInputSchema,
      upsertSpec.inputRecovery,
    );
    expect(prepared.valid).toBe(false);
    if (!prepared.valid) {
      expect(prepared.retryInput?.properties).toMatchObject({
        value_type: "int",
        value_int: 90,
      });
      expect(
        (prepared.retryInput?.properties as Record<string, unknown>)
          .value_string,
      ).toBeUndefined();
    }
  });

  test("a kb_upsert refusal keeps the fitting declared value and names the stray one", async () => {
    const declared = {
      title: "Retention",
      status: "active",
      fact_kind: "property_value",
      subject_key: "docs.trash",
      property_key: "retention_days",
      operator: "eq",
      value_type: "int",
      value_int: 5,
    };
    // value_string is a second typed field; value is an unknown property.
    for (const field of ["value_string", "value"]) {
      const result = await executeUpsertRequest(
        {
          type: "fact",
          id: "FACT-retention",
          dryRun: true,
          properties: { ...declared, [field]: "7" },
        },
        EMPTY_CTX,
      );
      const [action] = (
        result.structuredContent as unknown as {
          nextActions: { input: UpsertInput; reason: string }[];
        }
      ).nextActions;
      expect(action?.input.properties).toEqual(declared);
      expect(action?.reason).toStartWith(LOSSY_RETRY_REASON);
      expect(action?.reason).toContain(
        `Not carried: ${field}, because value_int already holds a value of the declared value_type.`,
      );
      expect(action?.reason).toContain(`properties.${field} = "7"`);
    }
  });

  test("refuses stringified boolean on value_bool and offers boolean retry", () => {
    const prepared = prepareOperationInput(
      {
        type: "fact",
        id: "FACT-inline",
        properties: {
          title: "Inline",
          status: "active",
          fact_kind: "property_value",
          subject_key: "docs.files",
          property_key: "inline",
          operator: "eq",
          value_type: "bool",
          value_bool: "true",
        },
      },
      upsertSpec.businessInputSchema,
      upsertSpec.inputRecovery,
    );
    expect(prepared.valid).toBe(false);
    if (!prepared.valid) {
      expect(prepared.retryInput?.properties).toMatchObject({
        value_type: "bool",
        value_bool: true,
      });
    }
  });

  test("preserves declared value_type when fixing stringified int, wrong field, or unparseable bool", () => {
    expect(
      fixTypedValueProperties({
        fact_kind: "property_value",
        operator: "lte",
        value_type: "int",
        value_int: "365",
      }),
    ).toEqual({
      fact_kind: "property_value",
      operator: "lte",
      value_type: "int",
      value_int: 365,
    });

    expect(
      fixTypedValueProperties({
        fact_kind: "property_value",
        operator: "lte",
        value_type: "int",
        value_string: "365",
      }),
    ).toEqual({
      fact_kind: "property_value",
      operator: "lte",
      value_type: "int",
      value_int: 365,
    });

    expect(
      fixTypedValueProperties({
        fact_kind: "property_value",
        operator: "eq",
        value_type: "bool",
        value_bool: "yes",
      }),
    ).toEqual({
      fact_kind: "property_value",
      operator: "eq",
      value_type: "bool",
      value_bool: placeholder("true or false"),
    });
  });

  test("fixTypedValueProperties handles generic value and missing typed value", () => {
    expect(
      fixTypedValueProperties({ fact_kind: "property_value", value: true }),
    ).toEqual({
      fact_kind: "property_value",
      value_type: "bool",
      value_bool: true,
    });
    const missing = fixTypedValueProperties({
      fact_kind: "property_value",
      value_type: "int",
    });
    expect(missing?.value_int).toBe(placeholder("the int value"));
  });
});

describe("D3 & structural retry map: owner aggregate retries and symbol batch split", () => {
  test("rewrites REQ -> FACT on a fact upsert into one atomic req upsert with plannedFacts", async () => {
    const input: UpsertInput = {
      type: "fact",
      id: "FACT-expiry",
      dryRun: true,
      properties: {
        title: "Expiry",
        status: "active",
        fact_kind: "property_value",
        subject_key: "api.keys",
        property_key: "max_days",
        operator: "lte",
        value_type: "int",
        value_int: 365,
      },
      relationships: [
        {
          type: "requires_property",
          from: "REQ-key-expiry",
          to: "FACT-expiry",
        },
      ],
    };
    const retry = await buildUpsertRetryForIssues(
      [RELATIONSHIP_SOURCE_MISMATCH_ISSUE],
      {
        input,
        context: EMPTY_CTX,
        resolveFileDeclarations: async () => undefined,
        symbolChoice,
      },
    );
    expect(retry?.operation).toBe("kb_upsert");
    expect(retry?.reason).not.toStartWith(LOSSY_RETRY_REASON);
    expect(retry?.input).toMatchObject({
      type: "req",
      id: "REQ-key-expiry",
      dryRun: true,
      plannedFacts: [{ type: "fact", id: "FACT-expiry" }],
      relationships: [
        {
          type: "requires_property",
          from: "REQ-key-expiry",
          to: "FACT-expiry",
        },
      ],
    });
  });

  test("says when it writes a constrains link as the grounding link the fact takes", async () => {
    const retryFor = (fact_kind: string) =>
      buildUpsertRetryForIssues([RELATIONSHIP_SOURCE_MISMATCH_ISSUE], {
        input: {
          type: "fact",
          id: "FACT-expiry",
          properties: { title: "Expiry", status: "active", fact_kind },
          relationships: [
            {
              type: "constrains",
              from: "REQ-key-expiry",
              to: "FACT-expiry",
            },
          ],
        } as UpsertInput,
        context: EMPTY_CTX,
        resolveFileDeclarations: async () => undefined,
        symbolChoice,
      });
    for (const [factKind, type] of [
      ["property_value", "requires_property"],
      ["predicate", "requires_predicate"],
      ["rule", "requires_rule"],
    ] as const) {
      const retry = await retryFor(factKind);
      expect(retry?.input.relationships).toStrictEqual([
        { type, from: "REQ-key-expiry", to: "FACT-expiry" },
      ]);
      expect(retry?.reason).toEndWith(
        ` The constrains link sent is written as ${type}, the grounding link a ${factKind} fact takes.`,
      );
    }
    const subject = await retryFor("subject");
    expect(subject?.reason).toEndWith("its grounding relationship.");
  });

  test("does not use plannedFacts when that form would drop a sent field", async () => {
    const retry = await buildUpsertRetryForIssues(
      [RELATIONSHIP_SOURCE_MISMATCH_ISSUE],
      {
        input: {
          type: "fact",
          id: "FACT-expiry",
          properties: { title: "Expiry", status: "active" },
          relationships: [
            {
              type: "requires_property",
              from: "REQ-key-expiry",
              to: "FACT-expiry",
            },
          ],
          removeRelationships: [
            { type: "relates_to", from: "FACT-expiry", to: "FACT-old" },
          ],
        } as UpsertInput,
        context: EMPTY_CTX,
        resolveFileDeclarations: async () => undefined,
        symbolChoice,
      },
    );
    expect(retry?.input.plannedFacts).toBeUndefined();
    expect(retry?.reason).toStartWith(LOSSY_RETRY_REASON);
  });

  test("rewrites a stored symbol's implements link on a requirement upsert into implementedBy", async () => {
    const symbol = {
      id: "SYM-expiry",
      type: "symbol",
      title: "expireKey",
      sourceFile: "src/keys.ts",
    };
    const loaded = spyOn(discovery, "loadEntities").mockResolvedValue([symbol]);
    try {
      const input: UpsertInput = {
        type: "req",
        id: "REQ-key-expiry",
        properties: { title: "Keys expire", status: "open" },
        relationships: [
          { type: "implements", from: "SYM-expiry", to: "REQ-key-expiry" },
        ],
      };
      const retry = await buildUpsertRetryForIssues(
        [RELATIONSHIP_SOURCE_MISMATCH_ISSUE],
        {
          input,
          context: { prolog: {} } as unknown as typeof EMPTY_CTX,
          resolveFileDeclarations: declaring("expireKey"),
          symbolChoice,
        },
      );
      expect(retry?.input).toStrictEqual({
        type: "req",
        id: "REQ-key-expiry",
        properties: { title: "Keys expire", status: "open" },
        implementedBy: [{ sourceFile: "src/keys.ts", symbol: "expireKey" }],
      });
    } finally {
      loaded.mockRestore();
    }
  });

  test("offers implementedBy only for a title the symbol's file declares", async () => {
    const input: UpsertInput = {
      type: "req",
      id: "REQ-key-expiry",
      properties: {},
      relationships: [
        { type: "implements", from: "SYM-expiry", to: "REQ-key-expiry" },
      ],
    };
    const retryWith = async (
      stored: Record<string, unknown>,
      declared: string,
    ) => {
      const asked: string[][] = [];
      const loaded = spyOn(discovery, "loadEntities").mockResolvedValue([
        { id: "SYM-expiry", type: "symbol", ...stored },
      ]);
      try {
        const retry = await buildUpsertRetryForIssues(
          [RELATIONSHIP_SOURCE_MISMATCH_ISSUE],
          {
            input,
            context: {
              prolog: { query: async () => ({ success: true }) },
            } as unknown as typeof EMPTY_CTX,
            resolveFileDeclarations: (file, requirementId) => {
              asked.push([file, requirementId]);
              return declaring(declared)(file);
            },
            symbolChoice,
          },
        );
        return { retry: retry?.input, asked };
      } finally {
        loaded.mockRestore();
      }
    };
    const stored = { title: "expireKey", sourceFile: "src/keys.ts" };

    const declared = await retryWith(stored, "expireKey");
    expect(declared.asked).toEqual([["src/keys.ts", "REQ-key-expiry"]]);
    expect(declared.retry?.implementedBy).toEqual([
      { sourceFile: "src/keys.ts", symbol: "expireKey" },
    ]);

    // Otherwise the link is offered on the symbol that owns it instead.
    const renamed = await retryWith(stored, "expireApiKey");
    expect(renamed.asked).toEqual([["src/keys.ts", "REQ-key-expiry"]]);
    const unplaced = await retryWith({ title: "expireKey" }, "expireKey");
    expect(unplaced.asked).toEqual([]);
    for (const { retry } of [renamed, unplaced]) {
      expect(retry?.implementedBy).toBeUndefined();
      expect(retry).toMatchObject({
        type: "symbol",
        id: "SYM-expiry",
        relationships: input.relationships,
      });
    }
  });

  test("rewrites REQ -> SCEN on a scenario upsert into an owner upsert marked not ready when scenario has properties", async () => {
    const input: UpsertInput = {
      type: "scenario",
      id: "SCEN-expiry",
      properties: { title: "Expiry scenario", status: "active" },
      relationships: [
        { type: "specified_by", from: "REQ-key-expiry", to: "SCEN-expiry" },
      ],
    };
    const retry = await buildUpsertRetryForIssues(
      [RELATIONSHIP_SOURCE_MISMATCH_ISSUE],
      {
        input,
        context: EMPTY_CTX,
        resolveFileDeclarations: async () => undefined,
        symbolChoice,
      },
    );
    expect(retry?.input).toEqual({
      type: "req",
      id: "REQ-key-expiry",
      relationships: [
        { type: "specified_by", from: "REQ-key-expiry", to: "SCEN-expiry" },
      ],
    });
    expect(retry?.reason).toStartWith(LOSSY_RETRY_REASON);
  });

  test("splits symbol batch refusal into plain symbol upsert marked not ready", async () => {
    const retry = await buildUpsertRetryForIssues([SYMBOL_BATCH_ISSUE], {
      input: {
        type: "symbol",
        id: "SYM-route",
        properties: { title: "registerRoutes", sourceFile: "src/routes.ts" },
        removeRelationships: [
          { type: "implements", from: "SYM-route", to: "REQ-old" },
        ],
      },
      context: EMPTY_CTX,
      resolveFileDeclarations: async () => undefined,
      symbolChoice,
    });
    expect(retry?.input).toEqual({
      type: "symbol",
      id: "SYM-route",
      properties: { title: "registerRoutes", sourceFile: "src/routes.ts" },
    });
    expect(retry?.reason).toStartWith(LOSSY_RETRY_REASON);
  });

  test("strips generated symbol coordinate fields in retry while refusing", async () => {
    const retry = await buildUpsertRetryForIssues(
      [{ rule: "additionalProperties", field: "sourceLine" }],
      {
        input: {
          type: "symbol",
          id: "SYM-route",
          properties: {
            title: "registerRoutes",
            sourceFile: "src/routes.ts",
            sourceLine: 10,
            sourceColumn: 1,
          },
        },
        context: EMPTY_CTX,
        resolveFileDeclarations: async () => undefined,
        symbolChoice,
      },
    );
    expect(retry?.input).toEqual({
      type: "symbol",
      id: "SYM-route",
      properties: { title: "registerRoutes", sourceFile: "src/routes.ts" },
    });
  });

  test("grounding_count retry uses plannedFacts placeholder and never strips modeled status", async () => {
    const input: UpsertInput = {
      type: "req",
      id: "REQ-expiry",
      properties: {
        title: "Expiry",
        status: "open",
        semantic_text: "API keys must expire within 365 days.",
        semantic_inventory: [
          {
            claim_key: semanticClaimKey(
              "API keys must expire within 365 days.",
            ),
            status: "modeled",
          },
        ],
      },
    };
    const retry = await buildUpsertRetryForIssues(
      [{ rule: "grounding_count", field: "relationships" }],
      {
        input,
        context: EMPTY_CTX,
        resolveFileDeclarations: async () => undefined,
        symbolChoice,
      },
    );
    expect(retry?.reason).toStartWith(RETRY_REASON);
    expect(Array.isArray(retry?.input.plannedFacts)).toBe(true);
    expect(
      (retry?.input.properties as Record<string, unknown>).semantic_inventory,
    ).toEqual(input.properties?.semantic_inventory);
  });

  test("every registered rule in UPSERT_RETRY_HANDLERS is either a function or an explicit no_retry reason", () => {
    for (const [rule, handler] of Object.entries(UPSERT_RETRY_HANDLERS)) {
      if (typeof handler !== "function") {
        expect(handler.kind, rule).toBe("no_retry");
        expect(handler.reason.length, rule).toBeGreaterThan(10);
      }
    }
  });
});

describe("Cat 1, Cat 5a ranking, and Cat 6 wording", () => {
  test("grounding > modeled error includes semantic_clauses splitting guidance", () => {
    const text = "API keys must expire within 365 days.";
    const payload = {
      type: "req",
      id: "REQ-expiry",
      properties: {
        title: "Expiry",
        status: "open",
        semantic_text: text,
      },
    };
    const { receipt } = analyzeSemanticAdvisorInput({
      payload: { ...payload, relationships: [] },
    });
    expect(() =>
      assertSemanticInventoryBoundary(
        {
          ...payload,
          properties: {
            ...payload.properties,
            semantic_inventory_version: "kibi.semantic-inventory.v1",
            semantic_source_field: "semantic_text",
            semantic_source_hash: "0".repeat(64),
            semantic_inventory: receipt.propositions.map((p) => ({
              ...p,
              status: "modeled",
            })),
            logic_claims: receipt.propositions.map((p) => p.claim_key),
          },
        },
        [
          { type: "requires_property", from: "REQ-expiry", to: "FACT-1" },
          { type: "requires_rule", from: "REQ-expiry", to: "FACT-2" },
        ],
        receipt,
      ),
    ).toThrow("properties.semantic_clauses");
  });

  test("symbolChoice ranks close symbol names first", () => {
    const names = [
      "alpha",
      "beta",
      "gamma",
      "delta",
      "epsilon",
      "zeta",
      "eta",
      "theta",
      "iota",
      "triggerWebhookDelivery",
    ];
    expect(symbolChoice(names, "triggerWebhook")).toContain(
      "triggerWebhookDelivery",
    );
  });

  test("Cat 6 description and nothingToConfirm clarify holds vs keeps/changes/contradicted", () => {
    expect(REVIEW_FIRM_EDIT_DESCRIPTION).toContain(
      "holds (confirms contradicted/assumption; requestQuote)",
    );
    const msg = nothingToConfirm(
      {
        requirementId: "REQ-expiry",
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
      },
      "API keys must expire after 90 days.",
      "abcdef12",
      { dryRun: false, staged: false },
    );
    expect(msg).toContain("No open contradiction of REQ-expiry");
    expect(msg).toContain(
      'send verdict "keeps" with statementVersion "abcdef12"',
    );
    expect(msg).toContain("kb_review_firm_edit");
  });
});

describe("retries of refusals at their edges", () => {
  const retryFor = (rule: string, input: UpsertInput, context = EMPTY_CTX) =>
    buildUpsertRetryForIssues([{ rule, field: "relationships" }], {
      input,
      context,
      resolveFileDeclarations: declaring("expireKey"),
      symbolChoice,
    });
  const reversed = RELATIONSHIP_SOURCE_MISMATCH_ISSUE.rule;
  const withStore = {
    prolog: { query: async () => ({ success: true }) },
  } as unknown as typeof EMPTY_CTX;

  test("asks for the type of an owner whose id names none, or reads it from the store", async () => {
    const input = {
      type: "scenario",
      id: "SCEN-expiry",
      relationships: [
        { type: "relates_to", from: "keys-note", to: "SCEN-expiry" },
      ],
    } as unknown as UpsertInput;
    const unknown = await retryFor(reversed, input);
    expect(unknown?.input).toEqual({
      type: "<the source entity type>",
      id: "keys-note",
      relationships: input.relationships,
    });
    expect(unknown?.reason).not.toStartWith(LOSSY_RETRY_REASON);

    const loaded = spyOn(discovery, "loadEntities").mockResolvedValue([
      { id: "keys-note", type: "adr", title: "Keys note", status: "accepted" },
    ]);
    try {
      const stored = await retryFor(reversed, input, withStore);
      expect(stored?.input).toMatchObject({ type: "adr", id: "keys-note" });
    } finally {
      loaded.mockRestore();
    }
  });

  test("adds a stored symbol to the implementedBy already sent and keeps the other links", async () => {
    const loaded = spyOn(discovery, "loadEntities").mockResolvedValue([
      {
        id: "SYM-expiry",
        type: "symbol",
        title: "expireKey",
        sourceFile: "src/keys.ts",
      },
    ]);
    try {
      const own = {
        type: "specified_by",
        from: "REQ-key-expiry",
        to: "SCEN-expiry",
      };
      const sent = { sourceFile: "src/audit.ts", symbol: "audit" };
      const retry = await retryFor(
        reversed,
        {
          type: "req",
          id: "REQ-key-expiry",
          implementedBy: [sent],
          relationships: [
            own,
            { type: "implements", from: "SYM-expiry", to: "REQ-key-expiry" },
          ],
        } as unknown as UpsertInput,
        withStore,
      );
      expect(retry?.input).toEqual({
        type: "req",
        id: "REQ-key-expiry",
        implementedBy: [
          sent,
          { sourceFile: "src/keys.ts", symbol: "expireKey" },
        ],
        relationships: [own],
      });
    } finally {
      loaded.mockRestore();
    }
  });

  test("keeps a planned fact's own links and offers nothing for a fact that takes no grounding link", async () => {
    const own = {
      type: "relates_to",
      from: "FACT-expiry",
      to: "ADR-keys",
    };
    const fact = (fact_kind: string, type: string) =>
      ({
        type: "fact",
        id: "FACT-expiry",
        properties: { title: "Expiry", status: "active", fact_kind },
        relationships: [
          own,
          { type, from: "REQ-key-expiry", to: "FACT-expiry" },
        ],
      }) as unknown as UpsertInput;
    const retry = await retryFor(
      reversed,
      fact("property_value", "requires_property"),
    );
    expect(retry?.input.plannedFacts).toMatchObject([
      { id: "FACT-expiry", relationships: [own] },
    ]);
    expect(
      await retryFor(reversed, fact("observation", "constrains")),
    ).toBeUndefined();
  });

  test("says nothing of left out fields when a typed value is only rewritten", async () => {
    const retry = await retryFor("fact_kind_shape", {
      type: "fact",
      id: "FACT-expiry",
      properties: {
        fact_kind: "property_value",
        value_type: "int",
        value_int: "365",
      },
    } as unknown as UpsertInput);
    expect(retry?.input.properties).toMatchObject({ value_int: 365 });
    expect(retry?.reason).toBe(RETRY_REASON);
  });

  test("is not ready when a lone value cannot be read as its type", async () => {
    const retry = await retryFor("fact_kind_shape", {
      type: "fact",
      id: "FACT-expiry",
      properties: {
        fact_kind: "property_value",
        value_int: "three",
      },
    } as unknown as UpsertInput);
    // The value is kept for the caller to correct; only its type is added.
    expect(retry?.input.properties).toEqual({
      fact_kind: "property_value",
      value_type: "int",
      value_int: "three",
    });
    expect(retry?.reason).toBe(
      "Not ready to send: Correct value_int: it must be an integer.",
    );
  });

  test("asks which to keep when several value fields were sent", async () => {
    const retry = await retryFor("fact_kind_shape", {
      type: "fact",
      id: "FACT-expiry",
      properties: {
        fact_kind: "property_value",
        value_int: 1,
        value_string: "x",
      },
    } as unknown as UpsertInput);
    expect(retry?.input.properties).toMatchObject({
      value_int: 1,
      value_string: "x",
    });
    expect(retry?.reason).toBe(
      "Not ready to send: Several value fields were sent (value_string, value_int): keep one and set value_type to its type.",
    );
  });

  test("derives no key from a claim or predicate that was not sent whole", async () => {
    const fact = (properties: Record<string, unknown>) =>
      ({ type: "fact", id: "FACT-x", properties }) as unknown as UpsertInput;
    expect(
      await retryFor("claim_key_mismatch", fact({ claim_text: " " })),
    ).toBeUndefined();
    expect(
      await retryFor(
        "canonical_key_mismatch",
        fact({ predicate_name: "allows", predicate_args: ["a", 1] }),
      ),
    ).toBeUndefined();
  });

  test("offers no retry for an unknown property it cannot fix or strip", async () => {
    for (const type of ["symbol", "fact"])
      expect(
        await retryFor("additionalProperties", {
          type,
          id: "X-1",
          properties: { title: "Keys", colour: "red" },
        } as unknown as UpsertInput),
      ).toBeUndefined();
  });

  test("offers a placeholder fact only when no grounding link was sent", async () => {
    const requirement = (type: string) =>
      ({
        type: "req",
        id: "REQ-key-expiry",
        relationships: [{ type, from: "REQ-key-expiry", to: "FACT-expiry" }],
      }) as unknown as UpsertInput;
    for (const type of [
      "requires_property",
      "requires_predicate",
      "requires_rule",
    ])
      expect(
        await retryFor("grounding_count", requirement(type)),
      ).toBeUndefined();
    const ungrounded = await retryFor(
      "grounding_count",
      requirement("constrains"),
    );
    expect(ungrounded?.input.plannedFacts).toHaveLength(1);
  });
});

describe("a built retry, once offered, names workspace files relative to the workspace", () => {
  const root = "/tmp/unused";
  const document = { path: `${root}/.kb/facts/FACT-cap.md`, body: "Cap.\n" };

  /** The input the result envelope offers for the retry built from `input`. */
  async function offeredInput(rule: string, input: Record<string, unknown>) {
    const retry = await buildUpsertRetryForIssues(
      [{ rule, field: "properties" }],
      { input: input as never, context: EMPTY_CTX, symbolChoice } as never,
    );
    expect(retry).toBeDefined();
    const [action] = toKibiResult(upsertSpec, null, {
      status: "error",
      nextActions: [{ ...retry, required: true }] as never,
      workspaceRoot: root,
    }).nextActions;
    return action?.input as Record<string, unknown>;
  }

  test("in the planned fact of a reversed grounding link", async () => {
    const offered = await offeredInput(
      RELATIONSHIP_SOURCE_MISMATCH_ISSUE.rule,
      {
        type: "fact",
        id: "FACT-cap",
        properties: { title: "Cap", fact_kind: "property_value" },
        document,
        relationships: [
          { type: "requires_property", from: "REQ-cap", to: "FACT-cap" },
        ],
      },
    );
    expect(offered.plannedFacts).toMatchObject([
      { document: { path: ".kb/facts/FACT-cap.md" } },
    ]);
  });

  test("in a call whose typed value was rewritten", async () => {
    const offered = await offeredInput("fact_kind_shape", {
      type: "fact",
      id: "FACT-cap",
      properties: { value_type: "int", value_string: "25" },
      document,
    });
    expect(offered.properties).toEqual({ value_type: "int", value_int: 25 });
    expect(offered.document).toMatchObject({ path: ".kb/facts/FACT-cap.md" });
  });
});

describe("a refused planned fact key", () => {
  test.each([
    [
      "claim_key_mismatch",
      "claim_key",
      {
        fact_kind: "property_value",
        subject_key: "api.key",
        property_key: "lifetime_days",
        operator: "lte",
        value_type: "int",
        value_int: 365,
        claim_text: "API keys must expire within 365 days.",
        claim_key: "CLAIM-AAAAAAAAAAAAAAAA",
      },
    ],
    [
      "canonical_key_mismatch",
      "canonical_key",
      {
        fact_kind: "predicate",
        predicate_name: "expires_after",
        predicate_args: ["api_key", "365_days"],
        canonical_key: "expires_after(api_key,90_days)",
        polarity: "assert",
      },
    ],
  ])("names the planned fact's field for %s", async (rule, field, sent) => {
    const fact = (id: string, properties: Record<string, unknown>) => ({
      type: "fact" as const,
      id,
      properties: { title: id, status: "active", ...properties },
    });
    const { [field]: _wrong, ...correct } = sent as Record<string, unknown>;
    const refusal = stagePlannedFacts(
      {
        type: "req",
        id: "REQ-expiry",
        plannedFacts: [fact("FACT-first", correct), fact("FACT-second", sent)],
      } as unknown as UpsertInput,
      {
        ...(EMPTY_CTX as object),
        prolog: {
          query: async () => ({ success: true, bindings: { Results: "[]" } }),
        },
      } as never,
    );
    await expect(refusal).rejects.toMatchObject({
      code: "ENTITY_VALIDATION_FAILED",
      issues: [{ rule, field: `plannedFacts[1].${field}` }],
    });
  });
});

describe("the retry for a refused planned fact", () => {
  const base = {
    title: "Limit",
    status: "active",
    fact_kind: "property_value",
    subject_key: "api.key",
    property_key: "max_count",
    operator: "lte",
  };
  const retryFor = (
    issues: { rule: string; field?: string }[],
    facts: Record<string, unknown>[],
  ) =>
    buildUpsertRetryForIssues(issues, {
      input: {
        type: "req",
        id: "REQ-planned",
        properties: { value_int: 30 },
        plannedFacts: facts.map((properties, at) => ({
          type: "fact",
          id: `FACT-${at}`,
          properties,
        })),
      } as unknown as UpsertInput,
      context: EMPTY_CTX,
      resolveFileDeclarations: async () => undefined,
      symbolChoice: () => "",
    });
  const planned = (retry: Awaited<ReturnType<typeof retryFor>>) =>
    (retry?.input.plannedFacts as { properties: unknown }[]).map(
      (fact) => fact.properties,
    );

  test("leaves the payload alone and is marked not ready", async () => {
    const sent = { ...base, value_type: "int", value_int: 30 };
    const retry = await retryFor(
      [{ rule: "fact_kind_shape", field: "plannedFacts[0].fact_kind" }],
      [sent],
    );
    expect(retry?.input.properties).toEqual({ value_int: 30 });
    expect(planned(retry)).toEqual([sent]);
    expect(retry?.reason).toStartWith("Not ready to send");
    expect(retry?.reason).toContain("plannedFacts[0]");
    expect(retry?.reason).not.toContain("Not carried");
  });

  test("applies the typed value fixes to the refused fact", async () => {
    const other = { ...base, value_int: 1 };
    const retry = await retryFor(
      [{ rule: "fact_kind_shape", field: "plannedFacts[1].fact_kind" }],
      [other, { ...base, value_type: "int", value_int: 3, value_string: "x" }],
    );
    expect(planned(retry)).toEqual([
      other,
      { ...base, value_type: "int", value_int: 3 },
    ]);
    expect(retry?.reason).toContain(
      "Not carried: plannedFacts[1].value_string.",
    );

    const wrong = await retryFor(
      [{ rule: "fact_kind_shape", field: "plannedFacts[0].fact_kind" }],
      [{ ...base, value_int: "3" }],
    );
    expect(planned(wrong)).toEqual([
      { ...base, value_type: "int", value_int: "<an integer>" },
    ]);
    expect(wrong?.reason).toContain("Not carried: plannedFacts[0].value_int.");
  });

  test("is not ready when no key can be derived for the refused fact", async () => {
    // The fact sends a key without the claim_text the key follows from.
    const unkeyed = { ...base, claim_key: "CLAIM-AAAAAAAAAAAAAAAA" };
    const retry = await retryFor(
      [{ rule: "claim_key_mismatch", field: "plannedFacts[1].claim_key" }],
      [{ ...base, claim_text: "A limit.", claim_key: "CLAIM-B" }, unkeyed],
    );
    expect(retry?.reason).toStartWith("Not ready to send");
    expect(planned(retry)[1]).toEqual({ ...base, claim_key: "<claim_key>" });
  });

  test.each([
    [
      "an operator its value_type cannot take",
      { ...base, operator: "matches", value_type: "int", value_int: 3 },
      { operator: "<one of eq, neq, lt, lte, gt, gte>" },
    ],
    [
      "missing fields",
      { fact_kind: "property_value", value_type: "int", value_int: 3 },
      {
        subject_key: "<fill in subject_key>",
        property_key: "<fill in property_key>",
        operator: expect.stringMatching(/^<one of eq, .*excludes>$/),
      },
    ],
    [
      "a predicate without arguments",
      { fact_kind: "predicate", predicate_name: "p" },
      { predicate_args: "<predicate_args>" },
    ],
    [
      "unequal argument lists",
      {
        fact_kind: "rule_schema",
        rule_name: "r",
        argument_names: ["a", "b"],
        argument_types: ["atom"],
      },
      { argument_types: "<one type for each of argument_names>" },
    ],
  ])("puts a placeholder at %s", async (_case, sent, placed) => {
    const retry = await retryFor(
      [{ rule: "fact_kind_shape", field: "plannedFacts[0].fact_kind" }],
      [sent],
    );
    expect(planned(retry)).toEqual([{ ...sent, ...placed }]);
  });

  test.each([
    ["enum", "operator", { operator: "near" }, /^<one of eq, /],
    ["predicate_vocabulary", "predicate_name", { predicate_name: "x" }, /^<p/],
    ["required", "rule_name", {}, /^<rule_name>$/],
  ])(
    "puts a placeholder at the field of %s",
    async (rule, field, sent, held) => {
      const retry = await retryFor(
        [{ rule, field: `plannedFacts[0].${field}` }],
        [sent],
      );
      expect((planned(retry)[0] as Record<string, unknown>)[field]).toMatch(
        held,
      );
    },
  );

  test("puts a placeholder at a refused id", async () => {
    const retry = await retryFor(
      [{ rule: "id_format", field: "plannedFacts[0].id" }],
      [base],
    );
    expect(retry?.input.plannedFacts).toMatchObject([{ id: "<id>" }]);
    expect(retry?.reason).toContain("Not carried: plannedFacts[0].id.");
  });

  test("fills every failing field of one fact from all its issues", async () => {
    const retry = await retryFor(
      [
        { rule: "enum", field: "plannedFacts[0].status" },
        { rule: "type", field: "plannedFacts[0].value_int" },
      ],
      [{ ...base, status: "bogus", value_type: "int", value_int: "three" }],
    );
    expect(planned(retry)).toEqual([
      {
        ...base,
        status: expect.stringMatching(/^<one of /),
        value_type: "int",
        value_int: "<value_int>",
      },
    ]);
    expect(retry?.reason).toContain(
      "Not carried: plannedFacts[0].status, plannedFacts[0].value_int.",
    );
  });

  test("covers each planned fact the refusal lists", async () => {
    const { title: _title, status: _status, ...bare } = base;
    const retry = await retryFor(
      [
        { rule: "required", field: "plannedFacts[0].title" },
        { rule: "required", field: "plannedFacts[0].status" },
        { rule: "required", field: "plannedFacts[1].title" },
      ],
      [bare, bare],
    );
    const filled = planned(retry) as Record<string, unknown>[];
    expect(Object.keys(filled[0] ?? {})).toEqual(
      expect.arrayContaining(["title", "status"]),
    );
    expect(filled[1]?.title).toBeString();
    expect(retry?.reason).toContain("plannedFacts[0], plannedFacts[1]");
  });

  test("drops an unknown property and names it", async () => {
    const retry = await retryFor(
      [{ rule: "additionalProperties", field: "plannedFacts[0].other" }],
      [{ ...base, value_type: "int", value_int: 3, colour: "red" }],
    );
    expect(planned(retry)).toEqual([
      { ...base, value_type: "int", value_int: 3 },
    ]);
    expect(retry?.reason).toContain("Not carried: plannedFacts[0].colour.");
    // Only the shared lossy opening speaks of placeholders.
    expect(retry?.reason).toContain(
      "Correct plannedFacts[0] as the message says before",
    );
  });

  test("names a replaced value_type and says not ready once", async () => {
    const sent = { ...base, value_type: "string", value_int: 3 };
    const retry = await retryFor(
      [{ rule: "fact_kind_shape", field: "plannedFacts[0].fact_kind" }],
      [sent],
    );
    expect(planned(retry)).toEqual([{ ...sent, value_type: "int" }]);
    expect(retry?.reason).toContain("Not carried: plannedFacts[0].value_type.");
    expect(retry?.reason.split("Not ready to send")).toHaveLength(2);

    // The payload's own retry names it too.
    const own = await buildUpsertRetryForIssues(
      [{ rule: "fact_kind_shape", field: "fact_kind" }],
      {
        input: {
          type: "fact",
          id: "FACT-own",
          properties: sent,
        } as unknown as UpsertInput,
        context: EMPTY_CTX,
        resolveFileDeclarations: async () => undefined,
        symbolChoice: () => "",
      },
    );
    expect(own?.reason).toContain("Not carried: value_type.");
  });

  test("takes the fields an update leaves out from the stored fact", async () => {
    const { operator: _operator, ...held } = base;
    const loaded = spyOn(discovery, "loadEntities").mockResolvedValue([
      { ...held, id: "FACT-0", type: "fact", value_type: "int", value_int: 3 },
    ]);
    const prolog = {};
    try {
      const retry = await buildUpsertRetryForIssues(
        [{ rule: "fact_kind_shape", field: "plannedFacts[0].fact_kind" }],
        {
          input: {
            type: "req",
            id: "REQ-planned",
            plannedFacts: [
              {
                type: "fact",
                id: "FACT-0",
                properties: { fact_kind: "property_value", value_int: 30 },
              },
            ],
          } as unknown as UpsertInput,
          context: { prolog } as unknown as typeof EMPTY_CTX,
          resolveFileDeclarations: async () => undefined,
          symbolChoice: () => "",
        },
      );
      expect(loaded).toHaveBeenCalledWith(prolog, {
        id: "FACT-0",
        type: "fact",
      });
      // Only the operator, which the stored fact lacks too, is asked for.
      expect(planned(retry)).toEqual([
        {
          fact_kind: "property_value",
          value_type: "int",
          value_int: 30,
          operator: expect.stringMatching(/^<one of eq, /),
        },
      ]);
    } finally {
      loaded.mockRestore();
    }
  });

  test("says it cannot fix what no field names, without placeholders", async () => {
    const sent = { ...base, value_type: "int", value_int: 3 };
    const retry = await retryFor(
      [{ rule: "not", field: "plannedFacts[0]" }],
      [sent],
    );
    expect(planned(retry)).toEqual([sent]);
    expect(retry?.reason).toStartWith("Not ready to send");
    expect(retry?.reason).not.toContain("<placeholder>");
  });

  test("offers nothing for a place the input does not have", async () => {
    expect(
      await retryFor(
        [{ rule: "fact_kind_shape", field: "plannedFacts[3].fact_kind" }],
        [base],
      ),
    ).toBeUndefined();
  });
});
