import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrologProcess } from "../../src/prolog.js";
import {
  loadEntitiesPaged,
  queryEntitiesViaQuery,
} from "../../src/public/operations/discovery-entities.js";
import type { PrologPort } from "../../src/public/operations/runtime-types.js";

// A page of entities with large receipt histories must stop below the bound on
// one query's output instead of overflowing it, which ends the session.

const OUTPUT_BOUND = 64 * 1024;
const ENTITY_COUNT = 12;
const processes: PrologProcess[] = [];
const roots: string[] = [];

afterEach(async () => {
  for (const prolog of processes.splice(0)) {
    await prolog.terminate().catch(() => undefined);
  }
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function testFields(index: number): string {
  const id = `TEST-PAGE-${String(index).padStart(2, "0")}`;
  const receipts = JSON.stringify(
    Array.from({ length: 300 }, (_, n) => ({
      receipt_id: `PR-${index}-${n}`,
      n,
    })),
  );
  return [
    `id='${id}'`,
    `title="${id} budget"`,
    "status=active",
    `created_at="2026-09-26T00:00:00.000Z"`,
    `updated_at="2026-09-26T00:00:00.000Z"`,
    `source=".kb/tests/${id}.md"`,
    "verification_scope=end_to_end",
    `proof_receipts=${JSON.stringify(receipts)}`,
  ].join(", ");
}

async function seededProcess(
  options: { oneShot: boolean } = { oneShot: false },
): Promise<PrologProcess> {
  const prolog = new PrologProcess({
    oneShot: options.oneShot,
    timeout: 60_000,
    maxOutputBytes: OUTPUT_BOUND,
  });
  processes.push(prolog);
  await prolog.start();
  const root = mkdtempSync(path.join(tmpdir(), "kibi-page-budget-"));
  roots.push(root);
  expect((await prolog.query(`kb_attach('${root}')`)).success).toBe(true);
  for (let index = 0; index < ENTITY_COUNT; index += 1) {
    const asserted = await prolog.query(
      `kb_assert_entity(test, [${testFields(index)}])`,
    );
    expect(asserted.error).toBeUndefined();
  }
  return prolog;
}

describe("kb_query_entities page byte budget", () => {
  test("the process hands the KB half its output bound", async () => {
    const prolog = await seededProcess();
    const flag = await prolog.query(
      "current_prolog_flag(kibi_query_page_bytes, Bytes)",
    );
    expect(flag.bindings.Bytes).toBe(String(OUTPUT_BOUND / 2));
  }, 60_000);

  test("a one-shot query sees the same budget", async () => {
    const prolog = new PrologProcess({
      oneShot: true,
      timeout: 60_000,
      maxOutputBytes: OUTPUT_BOUND,
    });
    const flag = await prolog.query(
      "current_prolog_flag(kibi_query_page_bytes, Bytes)",
    );
    expect(flag.bindings.Bytes).toBe(String(OUTPUT_BOUND / 2));
  }, 60_000);

  test("pages whose rows exceed the output bound return fewer rows, never overflow", async () => {
    const prolog = await seededProcess();
    const page = await prolog.query(
      "kb_query_entities(test, none, [], none, 100, 0, Rows, Count)",
    );
    expect(page.success).toBe(true);
    expect(page.bindings.Count).toBe(String(ENTITY_COUNT));
    expect(page.bindings.Rows?.length).toBeLessThan(OUTPUT_BOUND);
    expect(
      page.bindings.Rows?.match(/TEST-PAGE-\d\d',test/g)?.length,
    ).toBeLessThan(ENTITY_COUNT);
    expect(prolog.needsRestart()).toBe(false);
  }, 60_000);

  test("the pagers return each entity once over an index id without an entity", async () => {
    const prolog = await seededProcess();
    const port = prolog as unknown as PrologPort;
    // The index lists a ghost id between the stored entities.
    expect(
      (
        await prolog.query(
          "kb_query_entities(test, none, [], none, 1, 0, _, _)",
        )
      ).success,
    ).toBe(true);
    const swapped = await prolog.query(
      "kb:kb_query_ids_memo(Key, Filters, Ids), Ids = [First|Rest], retractall(kb:kb_query_ids_memo(_, _, _)), assertz(kb:kb_query_ids_memo(Key, Filters, [First, 'TEST-GHOST'|Rest]))",
    );
    expect(swapped.success).toBe(true);
    const expected = Array.from(
      { length: ENTITY_COUNT },
      (_, index) => `TEST-PAGE-${String(index).padStart(2, "0")}`,
    );
    const viaQuery = await queryEntitiesViaQuery(port, {
      type: "test",
      limit: 100,
      offset: 0,
    });
    expect(viaQuery.count).toBe(ENTITY_COUNT + 1);
    expect(viaQuery.entities.map((entity) => entity.id)).toEqual(expected);
    const paged = await loadEntitiesPaged(port, "test", 100);
    expect(paged.map((entity) => entity.id)).toEqual(expected);
  }, 60_000);

  test("every pager reads all entities through the same session", async () => {
    const prolog = await seededProcess();
    const port = prolog as unknown as PrologPort;
    const viaQuery = await queryEntitiesViaQuery(port, {
      type: "test",
      limit: 100,
      offset: 0,
    });
    expect(viaQuery.count).toBe(ENTITY_COUNT);
    expect(viaQuery.entities.map((entity) => entity.id)).toEqual(
      Array.from(
        { length: ENTITY_COUNT },
        (_, index) => `TEST-PAGE-${String(index).padStart(2, "0")}`,
      ),
    );
    const paged = await loadEntitiesPaged(port, "test", 100);
    expect(paged).toHaveLength(ENTITY_COUNT);
    expect(prolog.needsRestart()).toBe(false);
  }, 60_000);
});
