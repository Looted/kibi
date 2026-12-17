import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * kb_upsert with plannedFacts and removeRelationships is one atomic write:
 * every fact and the payload land together, or a refusal leaves no file, no
 * store entity and no pending-source receipt. A removed relationship leaves
 * the compiled store, the relationship shard and the authored document, so
 * the next sync cannot bring it back.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const PENDING = ".kb/recovery/pending-sources";

function fact(id: string, extra: Json = {}): Json {
  return {
    type: "fact",
    id,
    properties: {
      title: id,
      status: "active",
      fact_kind: "observation",
    },
    ...extra,
  };
}

function pendingCount(ws: ConsumerWorkspace): number {
  const dir = path.join(ws.root, PENDING);
  return existsSync(dir) ? readdirSync(dir).length : 0;
}

function upsert(ws: ConsumerWorkspace, input: Json) {
  const run = ws.kibi(["upsert"], { input });
  const parsed = JSON.parse(run.stdout) as Json;
  return { status: run.status, parsed, data: (parsed.data ?? null) as Json };
}

function stored(ws: ConsumerWorkspace, id: string): Json[] {
  return (ws.json(["query"], { id }).data as { entities: Json[] }).entities;
}

function edges(ws: ConsumerWorkspace, from: string): string[] {
  const rows = (
    ws.json(["graph"], { seedIds: [from] }) as { data?: { edges?: Json[] } }
  ).data?.edges;
  return (rows ?? []).map((row) => `${row.type}:${row.from}->${row.to}`);
}

describe("batch upsert", () => {
  test("writes the planned fact and the payload together, with their relationship in a shard", () => {
    const ws = createConsumerWorkspace("kibi-batch-upsert-");
    workspace = ws;
    const { status, data } = upsert(
      ws,
      fact("FACT-batch-b", {
        relationships: [
          {
            type: "relates_to",
            from: "FACT-batch-b",
            to: "FACT-batch-a",
          },
        ],
        plannedFacts: [
          fact("FACT-batch-a", {
            document: { body: "Batch fact A says what it observed.\n" },
          }),
        ],
      }),
    );
    expect(status).toBe(0);
    expect(data.stagedFacts).toEqual(["FACT-batch-a"]);
    expect(data.created).toBe(2);
    expect(stored(ws, "FACT-batch-a")).toHaveLength(1);
    expect(stored(ws, "FACT-batch-b")).toHaveLength(1);
    expect(ws.read(".kb/facts/FACT-batch-a.md")).toContain("FACT-batch-a");
    // A planned fact keeps its document, as kb_model's applyPlan entries carry it.
    expect(ws.read(".kb/facts/FACT-batch-a.md")).toContain(
      "Batch fact A says what it observed.",
    );
    expect(readdirSync(path.join(ws.root, ".kb/relationships")).length).toBe(1);
  }, 300_000);

  test("a refused batch writes no file, no store entity and no pending-source receipt", () => {
    const ws = createConsumerWorkspace("kibi-batch-upsert-");
    workspace = ws;
    const before = pendingCount(ws);
    // The payload links a target that exists nowhere in the batch.
    const { status } = upsert(
      ws,
      fact("FACT-batch-b", {
        relationships: [
          { type: "relates_to", from: "FACT-batch-b", to: "FACT-missing" },
        ],
        plannedFacts: [fact("FACT-batch-a")],
      }),
    );
    expect(status).not.toBe(0);
    expect(existsSync(path.join(ws.root, ".kb/facts/FACT-batch-a.md"))).toBe(
      false,
    );
    expect(existsSync(path.join(ws.root, ".kb/facts/FACT-batch-b.md"))).toBe(
      false,
    );
    expect(stored(ws, "FACT-batch-a")).toEqual([]);
    expect(stored(ws, "FACT-batch-b")).toEqual([]);
    expect(pendingCount(ws)).toBe(before);

    // A planned fact that is itself invalid refuses the batch the same way.
    const invalid = upsert(
      ws,
      fact("FACT-batch-b", {
        plannedFacts: [
          fact("FACT-batch-a"),
          { type: "fact", id: "FACT-batch-c", properties: { title: "c" } },
        ],
      }),
    );
    expect(invalid.status).not.toBe(0);
    expect(existsSync(path.join(ws.root, ".kb/facts/FACT-batch-a.md"))).toBe(
      false,
    );
    expect(pendingCount(ws)).toBe(before);
  }, 300_000);

  test("removeRelationships cleans the relationship shard, so the edge cannot come back at sync", () => {
    const ws = createConsumerWorkspace("kibi-batch-upsert-");
    workspace = ws;
    expect(
      upsert(
        ws,
        fact("FACT-batch-b", {
          relationships: [
            {
              type: "relates_to",
              from: "FACT-batch-b",
              to: "FACT-batch-a",
            },
          ],
          plannedFacts: [fact("FACT-batch-a")],
        }),
      ).status,
    ).toBe(0);
    const shardPath = `.kb/relationships/${readdirSync(path.join(ws.root, ".kb/relationships"))[0]}`;
    expect(ws.read(shardPath)).toContain("FACT-batch-a");
    expect(edges(ws, "FACT-batch-b")).toContain(
      "relates_to:FACT-batch-b->FACT-batch-a",
    );

    // A removal of something that does not exist refuses the whole call.
    const unknown = upsert(ws, {
      ...fact("FACT-batch-b"),
      removeRelationships: [
        { type: "relates_to", from: "FACT-batch-b", to: "FACT-nowhere" },
      ],
    });
    expect(unknown.status).not.toBe(0);
    expect(ws.read(shardPath)).toContain("FACT-batch-a");

    // The preview names the removal and writes nothing.
    const preview = upsert(ws, {
      ...fact("FACT-batch-b"),
      dryRun: true,
      removeRelationships: [
        { type: "relates_to", from: "FACT-batch-b", to: "FACT-batch-a" },
      ],
    });
    expect(preview.data.valid).toBe(true);
    expect(ws.read(shardPath)).toContain("FACT-batch-a");

    const removed = upsert(ws, {
      ...fact("FACT-batch-b"),
      removeRelationships: [
        { type: "relates_to", from: "FACT-batch-b", to: "FACT-batch-a" },
      ],
    });
    expect(removed.status).toBe(0);
    expect(removed.data.removedRelationships).toEqual([
      { type: "relates_to", from: "FACT-batch-b", to: "FACT-batch-a" },
    ]);
    expect(ws.read(shardPath)).not.toContain("FACT-batch-a");
    expect(edges(ws, "FACT-batch-b")).not.toContain(
      "relates_to:FACT-batch-b->FACT-batch-a",
    );
    // A recompile from the authored files and shards keeps it removed.
    ws.sync();
    expect(edges(ws, "FACT-batch-b")).not.toContain(
      "relates_to:FACT-batch-b->FACT-batch-a",
    );
    expect(stored(ws, "FACT-batch-a")).toHaveLength(1);
  }, 300_000);

  test("a batch that adds and removes the same relationship is refused", () => {
    const ws = createConsumerWorkspace("kibi-batch-upsert-");
    workspace = ws;
    const edge = {
      type: "relates_to",
      from: "FACT-batch-b",
      to: "FACT-batch-a",
    };
    const { status, parsed } = upsert(
      ws,
      fact("FACT-batch-b", {
        relationships: [edge],
        removeRelationships: [edge],
        plannedFacts: [fact("FACT-batch-a")],
      }),
    );
    expect(status).not.toBe(0);
    expect(JSON.stringify(parsed)).toContain("also added by this batch");
    expect(stored(ws, "FACT-batch-a")).toEqual([]);
  }, 300_000);
});
