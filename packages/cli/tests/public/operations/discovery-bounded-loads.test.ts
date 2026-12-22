import { describe, expect, test } from "bun:test";
import {
  ENTITY_QUERY_CHUNK_SIZE,
  listSearchCandidates,
  loadEntitiesPaged,
  loadEntityIds,
  loadSearchCandidates,
  queryEntitiesViaQuery,
  queryEntityChunks,
  reloadFullEntities,
} from "../../../src/public/operations/discovery-entities.js";
import type { PrologEntityQueryInput } from "../../../src/public/operations/runtime-types.js";

// Bulk discovery reads must never ask Prolog for an unbounded answer: full
// entities carry receipt histories that exceed the engine's output cap.

function recordingPort(respond: (goal: string) => Record<string, string>): {
  port: {
    query: (
      goal: string,
    ) => Promise<{ success: true; bindings: Record<string, string> }>;
  };
  goals: string[];
} {
  const goals: string[] = [];
  return {
    goals,
    port: {
      query: async (goal: string) => {
        goals.push(goal);
        return { success: true, bindings: respond(goal) };
      },
    },
  };
}

describe("queryEntityChunks", () => {
  test("splits a large page into bounded chunks and keeps the total count", async () => {
    const requests: PrologEntityQueryInput[] = [];
    const result = await queryEntityChunks(
      async (chunk) => {
        requests.push(chunk);
        return {
          entities: Array.from({ length: chunk.limit }, (_, index) => ({
            id: `E-${chunk.offset + index}`,
          })),
          count: 1_000,
        };
      },
      { type: "test", limit: ENTITY_QUERY_CHUNK_SIZE * 2 + 10, offset: 5 },
    );
    expect(requests.map(({ limit, offset }) => [limit, offset])).toEqual([
      [ENTITY_QUERY_CHUNK_SIZE, 5],
      [ENTITY_QUERY_CHUNK_SIZE, 5 + ENTITY_QUERY_CHUNK_SIZE],
      [10, 5 + ENTITY_QUERY_CHUNK_SIZE * 2],
    ]);
    expect(requests.every((request) => request.type === "test")).toBe(true);
    expect(result.count).toBe(1_000);
    expect(result.entities).toHaveLength(ENTITY_QUERY_CHUNK_SIZE * 2 + 10);
    expect(result.entities[0]?.id).toBe("E-5");
  });

  test("stops at the first short chunk and still reports the count for limit 0", async () => {
    let calls = 0;
    const short = await queryEntityChunks(
      async (chunk) => {
        calls += 1;
        return { entities: [{ id: `E-${chunk.offset}` }], count: 1 };
      },
      { limit: 500, offset: 0 },
    );
    expect(calls).toBe(1);
    expect(short).toEqual({ entities: [{ id: "E-0" }], count: 1 });

    const countOnly = await queryEntityChunks(
      async () => ({ entities: [], count: 42 }),
      { limit: 0, offset: 0 },
    );
    expect(countOnly).toEqual({ entities: [], count: 42 });
  });
});

describe("queryEntityChunks page byte budget", () => {
  test("continues after the rows of a chunk the byte budget cut short", async () => {
    const requests: [number, number][] = [];
    const result = await queryEntityChunks(
      async (chunk) => {
        requests.push([chunk.limit, chunk.offset]);
        // Never more than 70 rows an answer, whatever the chunk asked for.
        const length = Math.min(chunk.limit, 70, 150 - chunk.offset);
        return {
          entities: Array.from({ length }, (_, index) => ({
            id: `E-${chunk.offset + index}`,
          })),
          count: 150,
        };
      },
      { limit: 400, offset: 0 },
    );
    expect(requests).toEqual([
      [200, 0],
      [200, 70],
      [200, 140],
    ]);
    expect(result.count).toBe(150);
    expect(result.entities.map((entity) => entity.id)).toEqual(
      Array.from({ length: 150 }, (_, index) => `E-${index}`),
    );
  });

  test("stops without another request once the matches are exhausted", async () => {
    let calls = 0;
    const result = await queryEntityChunks(
      async (chunk) => {
        calls += 1;
        return {
          entities: Array.from({ length: chunk.limit }, (_, index) => ({
            id: `E-${index}`,
          })),
          count: chunk.limit,
        };
      },
      { limit: 1000, offset: 0 },
    );
    expect(calls).toBe(1);
    expect(result.entities).toHaveLength(ENTITY_QUERY_CHUNK_SIZE);
  });

  test("stops at an empty chunk although matches remain", async () => {
    let calls = 0;
    const result = await queryEntityChunks(
      async () => {
        calls += 1;
        return { entities: [], count: 9 };
      },
      { limit: 50, offset: 0 },
    );
    expect(calls).toBe(1);
    expect(result).toEqual({ entities: [], count: 9 });
  });

  test("surfaces an engine failure at once, an overflow included", async () => {
    let calls = 0;
    await expect(
      queryEntityChunks(
        async () => {
          calls += 1;
          throw new Error("Query exceeded bounded Prolog output (ENOBUFS)");
        },
        { limit: 50, offset: 0 },
      ),
    ).rejects.toThrow("ENOBUFS");
    expect(calls).toBe(1);
  });
});

describe("loadEntitiesPaged page byte budget", () => {
  const row = (id: string) => `['${id}',req,[id='${id}']]`;

  test("continues after the rows of a page the byte budget cut short", async () => {
    const { port, goals } = recordingPort((goal) => {
      const offset = Number(
        /, (\d+), Results, Count, Consumed\)$/.exec(goal)?.[1],
      );
      const ids = ["R-0", "R-1", "R-2", "R-3", "R-4"].slice(offset, offset + 2);
      return { Results: `[${ids.map(row).join(",")}]`, Count: "5" };
    });
    const loaded = await loadEntitiesPaged(port, "req", 4);
    expect(loaded.map((entity) => entity.id)).toEqual([
      "R-0",
      "R-1",
      "R-2",
      "R-3",
      "R-4",
    ]);
    expect(goals).toEqual([
      "kb_query_entities('req', none, [], none, 4, 0, Results, Count, Consumed)",
      "kb_query_entities('req', none, [], none, 4, 2, Results, Count, Consumed)",
      "kb_query_entities('req', none, [], none, 4, 4, Results, Count, Consumed)",
    ]);
  });

  test("stops at an empty page although matches remain", async () => {
    const { port, goals } = recordingPort(() => ({
      Results: "[]",
      Count: "9",
    }));
    expect(await loadEntitiesPaged(port, "req", 4)).toEqual([]);
    expect(goals).toHaveLength(1);
  });

  test("without a match count a short page ends the load", async () => {
    const { port, goals } = recordingPort(() => ({
      Results: `[${row("R-0")}]`,
    }));
    expect(await loadEntitiesPaged(port, "req", 4)).toHaveLength(1);
    expect(goals).toHaveLength(1);
  });

  test("without a match count a full page asks for the next", async () => {
    const pages = [`[${row("R-0")},${row("R-1")}]`, `[${row("R-2")}]`];
    const { port, goals } = recordingPort(() => ({
      Results: pages.shift() as string,
    }));
    expect(await loadEntitiesPaged(port, "req", 2)).toHaveLength(3);
    expect(goals).toHaveLength(2);
  });

  test("a failed page query throws its error", async () => {
    const port = {
      query: async () => ({
        success: false as const,
        bindings: {},
        error: "boom",
      }),
    };
    await expect(loadEntitiesPaged(port, "req", 2)).rejects.toThrow("boom");
  });
});

// An index that lists ids with no entity: a page passes them without
// returning a row, and a client must continue after the ids passed.
const GHOST_IDS = ["E-0", "E-1", "GHOST-A", "E-2", "GHOST-B", "E-3", "E-4"];
const GHOST_ENTITIES = ["E-0", "E-1", "E-2", "E-3", "E-4"];

function ghostPage(
  offset: number,
  limit: number,
  maxRows: number,
): { entities: { id: string }[]; count: number; consumed: number } {
  const entities: { id: string }[] = [];
  let consumed = 0;
  for (const id of GHOST_IDS.slice(offset, offset + limit)) {
    if (!id.startsWith("GHOST")) {
      if (entities.length === maxRows) break;
      entities.push({ id });
    }
    consumed += 1;
  }
  return { entities, count: GHOST_IDS.length, consumed };
}

describe("pagers over an index that lists an id without an entity", () => {
  for (const [name, maxRows] of [
    ["a full page", 100],
    ["a page cut at its byte budget", 2],
  ] as const) {
    test(`queryEntityChunks returns each entity once over ${name}`, async () => {
      const result = await queryEntityChunks(
        async (chunk) => ghostPage(chunk.offset, chunk.limit, maxRows),
        { limit: 50, offset: 0 },
      );
      expect(result.entities.map((entity) => entity.id)).toEqual(
        GHOST_ENTITIES,
      );
      expect(result.count).toBe(GHOST_IDS.length);
      expect(result.consumed).toBe(GHOST_IDS.length);
    });

    test(`queryEntityChunks honours an offset over ${name}`, async () => {
      const result = await queryEntityChunks(
        async (chunk) => ghostPage(chunk.offset, chunk.limit, maxRows),
        { limit: 50, offset: 3 },
      );
      expect(result.entities.map((entity) => entity.id)).toEqual([
        "E-2",
        "E-3",
        "E-4",
      ]);
    });

    test(`loadEntitiesPaged returns each entity once over ${name}`, async () => {
      const { port } = recordingPort((goal) => {
        const match = /, (\d+), (\d+), Results, Count, Consumed\)$/.exec(goal);
        const page = ghostPage(Number(match?.[2]), Number(match?.[1]), maxRows);
        return {
          Results: `[${page.entities.map((entity) => `['${entity.id}',req,[id='${entity.id}']]`).join(",")}]`,
          Count: String(page.count),
          Consumed: String(page.consumed),
        };
      });
      const loaded = await loadEntitiesPaged(port, "req", 4);
      expect(loaded.map((entity) => entity.id)).toEqual(GHOST_ENTITIES);
    });
  }

  test("a page of only missing ids still moves the pager on", async () => {
    const ids = ["GHOST-A", "GHOST-B", "E-0"];
    const result = await queryEntityChunks(
      async (chunk) => {
        const window = ids.slice(chunk.offset, chunk.offset + 2);
        return {
          entities: window.filter((id) => id === "E-0").map((id) => ({ id })),
          count: ids.length,
          consumed: window.length,
        };
      },
      { limit: 10, offset: 0 },
    );
    expect(result.entities).toEqual([{ id: "E-0" }]);
    expect(result.consumed).toBe(3);
  });
});

describe("query-backed bounded loaders", () => {
  test("queryEntitiesViaQuery pages kb_query_entities instead of an all-entities findall", async () => {
    const { port, goals } = recordingPort(() => ({
      Rows: "[['TEST-1',test,[title=\"One\"]]]",
      Count: "1",
    }));
    const result = await queryEntitiesViaQuery(port, {
      type: "test",
      tags: ["proof"],
      sourceFile: "docs/a.md",
      limit: 100,
      offset: 0,
    });
    expect(goals).toEqual([
      "kb_query_entities('test', none, ['proof'], 'docs/a.md', 100, 0, Rows, Count, Consumed)",
    ]);
    expect(result).toMatchObject({ count: 1, entities: [{ id: "TEST-1" }] });
  });

  test("loadSearchCandidates runs the bounded Prolog search when the port has no engine method", async () => {
    const { port, goals } = recordingPort(() => ({
      Rows: "[['REQ-1',req,[title=\"Needle\"]]]",
      Count: "1",
    }));
    const candidates = await loadSearchCandidates(port, {
      query: "needle's eye",
      type: "req",
    });
    expect(goals).toEqual([
      "kb_search_entities('req', 'needle''s eye', 500, 0, Rows, Count)",
    ]);
    expect(candidates).toMatchObject([{ id: "REQ-1", title: "Needle" }]);
  });

  test("listSearchCandidates pages projected rows up to the candidate bound", async () => {
    const { port, goals } = recordingPort((goal) => {
      const offset = Number(goal.match(/, (\d+), Rows/)?.[1] ?? 0);
      return {
        Rows: `[${Array.from({ length: 500 }, (_, index) => `['E-${offset + index}',fact,[]]`).join(",")}]`,
        Count: "5000",
      };
    });
    const candidates = await listSearchCandidates(port, {
      maxCandidates: 700,
    });
    expect(goals).toEqual([
      "kb_list_search_candidates(none, 500, 0, Rows, Count)",
      "kb_list_search_candidates(none, 500, 500, Rows, Count)",
    ]);
    expect(candidates).toHaveLength(700);
  });

  test("loadEntityIds enumerates ids without entity properties", async () => {
    const { port, goals } = recordingPort(() => ({
      Ids: "['REQ-1','TEST-2']",
    }));
    expect(await loadEntityIds(port)).toEqual(["REQ-1", "TEST-2"]);
    expect(goals).toEqual(["kb_entity_ids(Ids)"]);
  });

  test("bounded loaders surface engine failures", async () => {
    const failing = {
      query: async () => ({
        success: false,
        bindings: {},
        error: "Query exceeded bounded Prolog output capacity (ENOBUFS)",
      }),
    };
    await expect(
      queryEntitiesViaQuery(failing, { limit: 1, offset: 0 }),
    ).rejects.toThrow(/ENOBUFS/);
    await expect(loadSearchCandidates(failing, { query: "x" })).rejects.toThrow(
      /ENOBUFS/,
    );
    await expect(loadEntityIds(failing)).rejects.toThrow(/ENOBUFS/);
  });
});

describe("reloadFullEntities", () => {
  test("replaces projected candidates with complete entities by id", async () => {
    const { port, goals } = recordingPort((goal) =>
      goal.includes("'TEST-1'")
        ? {
            Results:
              '[[\'TEST-1\',test,[title="One",proof_receipts="[{\\"receipt_id\\":\\"PR-1\\"}]"]]]',
          }
        : { Results: "[]" },
    );
    const reloaded = await reloadFullEntities(port, [
      { score: 3, entity: { id: "TEST-1", type: "test", title: "One" } },
      { score: 1, entity: { id: "TEST-GONE", type: "test" } },
    ]);
    expect(goals).toHaveLength(2);
    expect(reloaded[0]?.score).toBe(3);
    expect(
      (reloaded[0]?.entity as Record<string, unknown>).proof_receipts,
    ).toBeDefined();
    // An entity removed between ranking and reload keeps its projected row.
    expect(reloaded[1]?.entity).toEqual({ id: "TEST-GONE", type: "test" });
  });
});
