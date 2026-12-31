import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  derivedFieldReport,
  inheritStoredIdentity,
  withDerivedFactFields,
  withStoredIdentity,
  withoutDerivedContract,
} from "../../../src/operations/mutation/derived-fields.js";
import type { StoredEntityLookup } from "../../../src/operations/mutation/stored-entity.js";
import type { UpsertInput } from "../../../src/operations/mutation/types.js";
import {
  canonicalPredicateKey,
  semanticClaimKey,
} from "../../../src/operations/semantic-advisor/clauses.js";
import { nodeFilesystem } from "../../../src/public/operations/node-ports.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";

const upsert = (
  properties: Record<string, unknown>,
  type = "req",
): UpsertInput => ({ type, id: "REQ-1", properties }) as UpsertInput;

describe("withoutDerivedContract", () => {
  test("takes the contract fields a requirement sends out of the write and returns them", () => {
    const result = withoutDerivedContract(
      upsert({
        title: "T",
        semantic_inventory_version: "v0",
        semantic_source_field: "title",
        semantic_source_hash: "x",
        logic_claims: ["CLAIM-1"],
        semantic_inventory: [{ claim_key: "CLAIM-1", status: "missing" }],
      }),
    );
    expect(result.input.properties).toEqual({
      title: "T",
      semantic_inventory: [{ claim_key: "CLAIM-1", status: "missing" }],
    });
    expect(result.sent).toEqual({
      semantic_inventory_version: "v0",
      semantic_source_field: "title",
      semantic_source_hash: "x",
      logic_claims: ["CLAIM-1"],
    });
  });

  test("leaves a write without them, a missing properties object and any other type alone", () => {
    const plain = upsert({ title: "T" });
    expect(withoutDerivedContract(plain)).toEqual({ input: plain, sent: {} });
    const bare = { type: "req", id: "REQ-1" } as UpsertInput;
    expect(withoutDerivedContract(bare).input).toBe(bare);
    const fact = upsert({ semantic_source_hash: "x" }, "fact");
    expect(withoutDerivedContract(fact)).toEqual({ input: fact, sent: {} });
  });
});

describe("withStoredIdentity", () => {
  test("fills the title and status an update leaves out, never one it sends", () => {
    expect(
      withStoredIdentity(upsert({}), {
        type: "req",
        title: "Old",
        status: "open",
      }),
    ).toEqual({
      input: upsert({ title: "Old", status: "open" }),
      filled: ["title", "status"],
    });
    const result = withStoredIdentity(upsert({ title: "New" }), {
      type: "req",
      title: "Old",
      status: "open",
    });
    expect(result.input.properties).toEqual({ title: "New", status: "open" });
    expect(result.filled).toEqual(["status"]);
    expect(
      withStoredIdentity({ type: "req", id: "REQ-1" } as UpsertInput, {
        title: "Old",
      }).input.properties,
    ).toEqual({ title: "Old" });
  });

  test("returns the write itself when the stored entity has nothing to inherit", () => {
    const bare = { type: "req", id: "REQ-1" } as UpsertInput;
    const result = withStoredIdentity(bare, { type: "req", title: "" });
    expect(result.input).toBe(bare);
    expect(result.filled).toEqual([]);
    const sent = upsert({ title: "T", status: "open" });
    expect(
      withStoredIdentity(sent, { title: "Old", status: "old" }).input,
    ).toBe(sent);
  });

  test("fills nothing for a create, an unreadable entity, another type or empty stored values", () => {
    const input = upsert({});
    expect(withStoredIdentity(input, undefined)).toEqual({ input, filled: [] });
    expect(withStoredIdentity(input, null)).toEqual({ input, filled: [] });
    expect(withStoredIdentity(input, { type: "fact", title: "T" })).toEqual({
      input,
      filled: [],
    });
    expect(withStoredIdentity(input, { title: "", status: 3 })).toEqual({
      input,
      filled: [],
    });
  });
});

describe("derivedFieldReport", () => {
  const written = {
    semantic_inventory_version: "kibi.semantic-inventory.v1",
    semantic_source_field: "title",
    semantic_source_hash: "a".repeat(64),
    logic_claims: ["CLAIM-1"],
  };

  test("reports what was filled, replaced and ignored, and nothing the write sent right", () => {
    expect(
      derivedFieldReport(
        {
          semantic_inventory_version: "kibi.semantic-inventory.v1",
          semantic_source_hash: "old",
        },
        written,
        ["title"],
        true,
      ),
    ).toEqual([
      { field: "title", action: "filled" },
      { field: "semantic_source_field", action: "filled" },
      { field: "semantic_source_hash", action: "replaced" },
      { field: "logic_claims", action: "filled" },
    ]);
    expect(
      derivedFieldReport(
        { logic_claims: ["CLAIM-1"] },
        { logic_claims: ["CLAIM-1"] },
        [],
        false,
      ),
    ).toEqual([]);
    expect(
      derivedFieldReport({ semantic_source_hash: "x" }, {}, [], false),
    ).toEqual([{ field: "semantic_source_hash", action: "ignored" }]);
  });

  test("does not call a ledger the store kept a fill-in", () => {
    expect(derivedFieldReport({}, written, [], false)).toEqual([]);
  });
});

describe("inheritStoredIdentity", () => {
  const context = (root: string): OperationContext =>
    ({ workspaceRoot: root, fs: nodeFilesystem }) as OperationContext;
  const lookupOf = (
    stored: Awaited<ReturnType<StoredEntityLookup["entity"]>>,
  ) => {
    const lookup = {
      reads: 0,
      exists: async () => stored !== undefined,
      entity: async () => {
        lookup.reads += 1;
        return stored;
      },
    };
    return lookup;
  };

  test("reads nothing when the write sends both", async () => {
    const lookup = lookupOf({ title: "Old", status: "open" });
    const input = upsert({ title: "T", status: "open" });
    expect(
      await inheritStoredIdentity(input, context("/none"), lookup, undefined),
    ).toEqual({
      input,
      filled: [],
    });
    expect(lookup.reads).toBe(0);
  });

  test("reads nothing for a write that names no entity", async () => {
    const lookup = lookupOf({ title: "Old", status: "open" });
    const input = { type: "", id: "", properties: {} } as UpsertInput;
    expect(
      await inheritStoredIdentity(input, context("/none"), lookup, undefined),
    ).toEqual({ input, filled: [] });
    const noType = { type: "", id: "REQ-1", properties: {} } as UpsertInput;
    expect(
      (await inheritStoredIdentity(noType, context("/none"), lookup, undefined))
        .filled,
    ).toEqual([]);
    expect(lookup.reads).toBe(0);
  });

  test("takes the stored entity's, or the one an earlier plan step stages", async () => {
    const stored = await inheritStoredIdentity(
      upsert({}),
      context("/none"),
      lookupOf({ type: "req", title: "Stored", status: "open" }),
      undefined,
    );
    expect(stored.input.properties).toEqual({
      title: "Stored",
      status: "open",
    });
    const lookup = lookupOf({ title: "Stored", status: "open" });
    const staged = await inheritStoredIdentity(
      upsert({}),
      context("/none"),
      lookup,
      {
        entities: new Map([
          ["REQ-1", { type: "req", title: "Staged", status: "draft" }],
        ]),
        relationships: [],
      } as never,
    );
    expect(staged.input.properties).toEqual({
      title: "Staged",
      status: "draft",
    });
    expect(lookup.reads).toBe(0);
  });

  test("reads the store when the write sends only one of title and status", async () => {
    const stored = { type: "req", title: "Stored", status: "open" };
    const onlyTitle = lookupOf(stored);
    expect(
      (
        await inheritStoredIdentity(
          upsert({ title: "T" }),
          context("/none"),
          onlyTitle,
          undefined,
        )
      ).input.properties,
    ).toEqual({ title: "T", status: "open" });
    expect(onlyTitle.reads).toBe(1);
    const onlyStatus = lookupOf(stored);
    expect(
      (
        await inheritStoredIdentity(
          upsert({ status: "draft" }),
          context("/none"),
          onlyStatus,
          undefined,
        )
      ).input.properties,
    ).toEqual({ title: "Stored", status: "draft" });
    expect(onlyStatus.reads).toBe(1);
  });

  test("gives an unreadable stored entity nothing to inherit", async () => {
    const input = upsert({});
    expect(
      await inheritStoredIdentity(
        input,
        context("/none"),
        lookupOf(null),
        undefined,
      ),
    ).toEqual({ input, filled: [] });
  });

  test("reads the authored file of an entity the store does not hold yet, if there is one", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-identity-"));
    try {
      const input = {
        type: "req",
        id: "REQ-FILE",
        properties: {},
      } as UpsertInput;
      expect(
        await inheritStoredIdentity(
          input,
          context(root),
          lookupOf(undefined),
          undefined,
        ),
      ).toEqual({ input, filled: [] });
      mkdirSync(path.join(root, ".kb", "requirements"), { recursive: true });
      writeFileSync(
        path.join(root, ".kb", "requirements", "REQ-FILE.md"),
        "---\nid: REQ-FILE\ntitle: From file\nstatus: open\ntype: req\nsource: .kb/requirements/REQ-FILE.md\ncreated_at: 2026-01-01T00:00:00.000Z\nupdated_at: 2026-01-01T00:00:00.000Z\n---\n\nBody.\n",
      );
      const result = await inheritStoredIdentity(
        input,
        context(root),
        lookupOf(undefined),
        undefined,
      );
      expect(result.filled).toEqual(["title", "status"]);
      expect(result.input.properties).toEqual({
        title: "From file",
        status: "open",
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("withDerivedFactFields", () => {
  const claim = { fact_kind: "property_value", claim_text: "Keys expire" };
  const predicate = {
    fact_kind: "predicate",
    predicate_name: "retains",
    predicate_args: ["customer", "record"],
  };

  test("fills an omitted claim_key and canonical_key and reports each", () => {
    expect(withDerivedFactFields(upsert(claim, "fact"))).toStrictEqual({
      input: upsert(
        { ...claim, claim_key: semanticClaimKey("Keys expire") },
        "fact",
      ),
      derived: [{ field: "claim_key", action: "filled" }],
    });
    expect(withDerivedFactFields(upsert(predicate, "fact"))).toStrictEqual({
      input: upsert(
        {
          ...predicate,
          canonical_key: canonicalPredicateKey("retains", [
            "customer",
            "record",
          ]),
        },
        "fact",
      ),
      derived: [{ field: "canonical_key", action: "filled" }],
    });
  });

  test("returns the input itself when there is nothing to derive", () => {
    for (const input of [
      upsert(claim, "req"),
      upsert(predicate, "req"),
      upsert({ ...claim, claim_key: "CLAIM-SENT" }, "fact"),
      upsert({ fact_kind: "property_value" }, "fact"),
      upsert({ ...claim, claim_text: "  " }, "fact"),
      upsert({ ...claim, claim_text: 5 }, "fact"),
      upsert({ ...claim, fact_kind: "observation" }, "fact"),
      upsert({ ...claim, fact_kind: "meta" }, "fact"),
      upsert({ ...predicate, canonical_key: "sent()" }, "fact"),
      upsert({ ...predicate, fact_kind: "property_value" }, "fact"),
      upsert({ ...predicate, predicate_name: "  " }, "fact"),
      upsert({ ...predicate, predicate_name: 5 }, "fact"),
      upsert({ ...predicate, predicate_args: [] }, "fact"),
      upsert({ ...predicate, predicate_args: "customer" }, "fact"),
      upsert({ ...predicate, predicate_args: ["customer", 2] }, "fact"),
      { type: "fact", id: "FACT-1" } as UpsertInput,
    ]) {
      const result = withDerivedFactFields(input);
      expect(result.input).toBe(input);
      expect(result.derived).toStrictEqual([]);
    }
  });
});
