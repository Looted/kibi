import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrologProcess } from "../../src/prolog.js";
import { escapeAtom } from "../../src/prolog/codec.js";
import { classifyKibiErrorCode } from "../../src/prolog/error-terms.js";
import {
  decodeJsonRpcSegment,
  encodeJsonRpcFrame,
} from "../../src/prolog/frame-protocol.js";
import {
  KIBI_ERROR_CODES,
  isKibiErrorCode,
  isMutatingRpcMethod,
} from "../../src/prolog/rpc-protocol.js";

const tempDirs: string[] = [];
const processes: PrologProcess[] = [];

afterEach(async () => {
  while (processes.length > 0) {
    const proc = processes.pop();
    if (proc) {
      await proc.terminate();
    }
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("JSON-RPC frame protocol & error codes", () => {
  test("encodes J frames with exact UTF-8 byte lengths and decodes json segments", () => {
    const frame = encodeJsonRpcFrame(2, 42, "get_entity", {
      id: "REQ-unicode-π-\n-quote'",
    });
    const text = frame.toString("utf8");
    const newline = text.indexOf("\n");
    const header = text.slice(0, newline);
    const body = text.slice(newline + 1);
    expect(header).toBe(`J 2 42 ${Buffer.byteLength(body, "utf8")}`);
    expect(JSON.parse(body)).toEqual({
      method: "get_entity",
      params: { id: "REQ-unicode-π-\n-quote'" },
    });

    expect(
      decodeJsonRpcSegment(["", "json", '{"ok":true,"result":{"pong":true}}']),
    ).toEqual({ ok: true, result: { pong: true } });
    expect(decodeJsonRpcSegment([""])).toBeNull();
  });

  test("classifies structured KibiErrorCode without scraping error prose", () => {
    for (const code of KIBI_ERROR_CODES) {
      expect(isKibiErrorCode(code)).toBe(true);
    }
    expect(isKibiErrorCode("not_a_real_code")).toBe(false);
    expect(
      classifyKibiErrorCode(new Error("opaque message"), {
        code: "stale_snapshot",
        message: "stale",
      }),
    ).toBe("stale_snapshot");
    expect(classifyKibiErrorCode({ code: "unknown_method" })).toBe(
      "unknown_method",
    );
    expect(classifyKibiErrorCode(new Error("unstructured prose"))).toBeNull();
    expect(isMutatingRpcMethod("save")).toBe(true);
    expect(isMutatingRpcMethod("compact_audit")).toBe(true);
    expect(isMutatingRpcMethod("retract_source")).toBe(true);
    expect(isMutatingRpcMethod("list_entities")).toBe(false);
  });
});

describe("PrologProcess.rpc live SWI-Prolog J-frame transport", () => {
  test("round-trips typed RPCs, paginates summary entities, compacts audits, and refuses goal injection", async () => {
    const kbDir = mkdtempSync(path.join(os.tmpdir(), "kibi-rpc-transport-"));
    tempDirs.push(kbDir);
    writeFileSync(
      path.join(kbDir, "storage.json"),
      JSON.stringify({ format: "kibi.rdf-journal.v1" }),
      "utf8",
    );

    const prolog = new PrologProcess({ oneShot: false, readConnections: 2 });
    processes.push(prolog);
    await prolog.start();

    const ping = await prolog.rpc("ping", {});
    expect(ping.ok).toBe(true);
    if (!ping.ok) return;
    expect(ping.result.pong).toBe(true);
    expect(ping.result.protocol).toBe("kibi.rpc.v1");
    expect(ping.result.methods).toContain("list_entities");
    expect(ping.result.methods).toContain("compact_audit");

    // Attach temp KB and seed two requirements + one scenario via Q frame
    const attach = await prolog.query(`kb_attach('${escapeAtom(kbDir)}')`);
    expect(attach.success).toBe(true);

    const seed = await prolog.queryBatch([
      `kb_assert_entity(req, [id='REQ-rpc-1', title="First", status=open, priority=must, created_at="2026-12-22T00:00:00Z", updated_at="2026-12-22T00:00:00Z", source=".kb/requirements/REQ-rpc-1.md", tags=[rpc], semantic_inventory='[{"claim_key":"CLAIM-A"}]'])`,
      `kb_assert_entity(req, [id='REQ-rpc-2', title="Second", status=open, priority=must, created_at="2026-12-22T00:00:00Z", updated_at="2026-12-22T00:00:00Z", source=".kb/requirements/REQ-rpc-2.md", tags=[rpc]])`,
      `kb_assert_entity(scenario, [id='SCEN-rpc-1', title="Scenario 1", status=active, created_at="2026-12-22T00:00:00Z", updated_at="2026-12-22T00:00:00Z", source=".kb/scenarios/SCEN-rpc-1.md"])`,
      `kb_assert_relationship(specified_by, 'REQ-rpc-1', 'SCEN-rpc-1', [])`,
    ]);
    expect(seed.success).toBe(true);

    // Concurrent read-only RPCs: list_entities (summary) + list_relationships + entity_ids
    const [page1, rels, ids] = await Promise.all([
      prolog.rpc("list_entities", { type: "req", limit: 1, offset: 0 }),
      prolog.rpc("list_relationships", {
        type: "specified_by",
        from: "REQ-rpc-1",
      }),
      prolog.rpc("entity_ids", { type: "req" }),
    ]);

    expect(page1.ok).toBe(true);
    if (page1.ok) {
      expect(page1.result.total).toBe(2);
      expect(page1.result.hasMore).toBe(true);
      expect(page1.result.entities).toHaveLength(1);
      expect(page1.result.entities[0]?.id).toBe("REQ-rpc-1");
      // Default includeHeavy=false omits heavy JSON blobs
      expect(page1.result.entities[0]?.props.semantic_inventory).toBeUndefined();
    }

    expect(rels.ok).toBe(true);
    if (rels.ok) {
      expect(rels.result.total).toBe(1);
      expect(rels.result.relationships[0]).toEqual({
        type: "specified_by",
        from: "REQ-rpc-1",
        to: "SCEN-rpc-1",
      });
    }

    expect(ids.ok).toBe(true);
    if (ids.ok) {
      expect(ids.result.ids).toEqual(["REQ-rpc-1", "REQ-rpc-2"]);
    }

    // get_entity with includeHeavy=true returns semantic_inventory
    const full = await prolog.rpc("get_entity", {
      id: "REQ-rpc-1",
      includeHeavy: true,
    });
    expect(full.ok).toBe(true);
    if (full.ok && full.result.found) {
      expect(full.result.entity.props.semantic_inventory).toBeDefined();
    }

    // Goal-injection attempt via unregistered method name is refused and never halts SWI-Prolog
    const injected = await prolog.rpc(
      "halt(1)" as unknown as "ping",
      {} as Record<string, never>,
    );
    expect(injected.ok).toBe(false);
    if (!injected.ok) {
      expect(injected.error.code).toBe("unknown_method");
    }

    // Process is still healthy after refused injection
    const pingAfter = await prolog.rpc("ping", {});
    expect(pingAfter.ok).toBe(true);

    // Compact audit triples and save
    const compacted = await prolog.rpc("compact_audit", { maxEntries: 1 });
    expect(compacted.ok).toBe(true);
    if (compacted.ok) {
      expect(compacted.result.pruned).toBeGreaterThanOrEqual(2);
    }

    const saved = await prolog.rpc("save", {});
    expect(saved.ok).toBe(true);

    const retracted = await prolog.rpc("retract_source", {
      source: ".kb/requirements/REQ-rpc-2.md",
    });
    expect(retracted.ok).toBe(true);
    if (retracted.ok) {
      expect(retracted.result.retracted).toBe(1);
    }

    const obligations = await prolog.rpc("derive_obligations", {
      entityId: "REQ-rpc-1",
      limit: 12,
      offset: 0,
    });
    expect(obligations.ok).toBe(true);
    if (obligations.ok) {
      expect(obligations.result.entityId).toBe("REQ-rpc-1");
      expect(obligations.result.limit).toBe(12);
      expect(obligations.result.totalObligations).toBe(0);
      expect(obligations.result.previewLimitReached).toBe(false);
    }
  });

  test("derive_obligations covers an order obligation only from the pair a scenario assumes", async () => {
    const kbDir = mkdtempSync(path.join(os.tmpdir(), "kibi-rpc-obligations-"));
    tempDirs.push(kbDir);
    writeFileSync(
      path.join(kbDir, "storage.json"),
      JSON.stringify({ format: "kibi.rdf-journal.v1" }),
      "utf8",
    );
    const prolog = new PrologProcess({ oneShot: false, readConnections: 2 });
    processes.push(prolog);
    await prolog.start();
    const attach = await prolog.query(`kb_attach('${escapeAtom(kbDir)}')`);
    expect(attach.success).toBe(true);

    const fact = (id: string, operator: string, members: string) =>
      `kb_assert_entity(fact, [id='${id}', title="F", status=active, fact_kind=property_value, subject_key="job", property_key="transitions", operator=${operator}, value_type=set, value_set=[${members}], claim_key="${id}", claim_text="t", created_at="2026-12-22T00:00:00Z", updated_at="2026-12-22T00:00:00Z", source="test://${id}"])`;
    const entity = (type: string, id: string, extra: string) =>
      `kb_assert_entity(${type}, [id='${id}', title="E", ${extra}, created_at="2026-12-22T00:00:00Z", updated_at="2026-12-22T00:00:00Z", source="test://${id}"])`;
    const seed = await prolog.queryBatch([
      entity("req", "REQ-order", "status=open"),
      fact("FACT-order", "eq", '"open -> in-review"'),
      fact("FACT-reverse", "includes", '"in-review -> open"'),
      entity("scenario", "SCEN-reverse", "status=active, expects=rejection"),
      "kb_assert_relationship(requires_property, 'REQ-order', 'FACT-order', [])",
      "kb_assert_relationship(specified_by, 'REQ-order', 'SCEN-reverse', [])",
      "kb_assert_relationship(assumes, 'SCEN-reverse', 'FACT-reverse', [])",
    ]);
    expect(seed.success).toBe(true);

    const response = await prolog.rpc("derive_obligations", {
      entityId: "REQ-order",
      dimensions: ["state_order"],
    });
    expect(response.ok).toBe(true);
    if (response.ok) {
      expect(
        response.result.obligations.map((o) => [o.generator, o.coverage]),
      ).toEqual([
        ["state_allowed_transition", "uncovered"],
        ["state_forbidden_transition", "covered"],
      ]);
    }

    const unknown = await prolog.rpc("derive_obligations", {
      entityId: "REQ-absent",
    });
    expect(unknown.ok).toBe(false);
  });
});
