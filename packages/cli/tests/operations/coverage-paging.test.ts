import { describe, expect, test } from "bun:test";
import type { PrologPort } from "../../src/public/operations/runtime-types.js";
import {
  COVERAGE_ROW_PAGE_SIZE,
  readCoveragePages,
} from "../../src/public/operations/specs/reporting.js";

// Whole-KB coverage reports are read in bounded row pages so no single
// engine answer approaches the Prolog output cap.

function fakePort(totalRows: number): {
  port: NonNullable<Parameters<typeof readCoveragePages>[0]>;
  requests: Array<{ limit: number; offset: number }>;
} {
  const requests: Array<{ limit: number; offset: number }> = [];
  const port = {
    oneShotMode: true,
    query: async (goal: string) => {
      const match = goal.match(/cov\((\d+),(\d+)\)/);
      const limit = Number(match?.[1]);
      const offset = Number(match?.[2]);
      requests.push({ limit, offset });
      const rows = Array.from(
        { length: Math.max(0, Math.min(limit, totalRows - offset)) },
        (_, index) => ({ id: `REQ-${offset + index}` }),
      );
      const payload = {
        summary: { total: totalRows },
        rows,
        meta: { page: requests.length },
      };
      return {
        success: true,
        bindings: { JsonString: JSON.stringify(JSON.stringify(payload)) },
      };
    },
    nextSolution: async () => null,
    save: async () => ({ success: true, bindings: {} }),
  } as unknown as PrologPort;
  return { port, requests };
}

const goalFor = (limit: number, offset: number): string =>
  `cov(${limit},${offset})`;

describe("readCoveragePages", () => {
  test("reads a small request in one query", async () => {
    const { port, requests } = fakePort(100);
    const payload = await readCoveragePages(port, goalFor, 5, 3);
    expect(requests).toEqual([{ limit: 5, offset: 3 }]);
    expect(payload.rows.map((row) => row.id)).toEqual([
      "REQ-3",
      "REQ-4",
      "REQ-5",
      "REQ-6",
      "REQ-7",
    ]);
  });

  test("pages a whole-KB request and keeps the first page's summary and meta", async () => {
    const total = COVERAGE_ROW_PAGE_SIZE * 3 + 4;
    const { port, requests } = fakePort(total);
    const payload = await readCoveragePages(port, goalFor, 100_000, 0);
    expect(payload.rows).toHaveLength(total);
    expect(payload.rows.map((row) => row.id)).toEqual(
      Array.from({ length: total }, (_, index) => `REQ-${index}`),
    );
    expect(payload.summary).toEqual({ total });
    expect(payload.meta).toEqual({ page: 1 });
    expect(
      requests.every((request) => request.limit <= COVERAGE_ROW_PAGE_SIZE),
    ).toBe(true);
    // Stops after the first short page instead of probing further.
    expect(requests).toHaveLength(4);
  });

  test("honors the requested limit and offset across pages", async () => {
    const { port, requests } = fakePort(1_000);
    const limit = COVERAGE_ROW_PAGE_SIZE * 2 + 3;
    const payload = await readCoveragePages(port, goalFor, limit, 7);
    expect(payload.rows).toHaveLength(limit);
    expect(payload.rows[0]?.id).toBe("REQ-7");
    expect(payload.rows.at(-1)?.id).toBe(`REQ-${7 + limit - 1}`);
    expect(requests.at(-1)).toEqual({
      limit: 3,
      offset: 7 + COVERAGE_ROW_PAGE_SIZE * 2,
    });
  });

  test("an exactly page-aligned report issues one empty trailing read", async () => {
    const total = COVERAGE_ROW_PAGE_SIZE * 2;
    const { port, requests } = fakePort(total);
    const payload = await readCoveragePages(port, goalFor, 100_000, 0);
    expect(payload.rows).toHaveLength(total);
    expect(requests).toHaveLength(3);
  });

  test("uses memoPageGoalFor on pages 2..N for long-lived ports and falls back on miss", async () => {
    const total = COVERAGE_ROW_PAGE_SIZE * 3 + 2;
    const seen: string[] = [];
    let memoMissAfter = 1;
    const port = {
      oneShotMode: false,
      storageStatus: async () => ({}),
      query: async (goal: string) => {
        if (goal.startsWith("use_module(")) {
          return { success: true, bindings: {} };
        }
        seen.push(goal);
        const memoMatch = goal.match(/memo\((\d+),(\d+)\)/);
        if (memoMatch) {
          if (memoMissAfter <= 0) {
            return {
              success: true,
              bindings: {
                JsonString: JSON.stringify(JSON.stringify({ memoHit: false })),
              },
            };
          }
          memoMissAfter--;
          const limit = Number(memoMatch[1]);
          const offset = Number(memoMatch[2]);
          const rows = Array.from(
            { length: Math.max(0, Math.min(limit, total - offset)) },
            (_, index) => ({ id: `REQ-${offset + index}` }),
          );
          return {
            success: true,
            bindings: {
              JsonString: JSON.stringify(
                JSON.stringify({
                  memoHit: true,
                  summary: { total },
                  rows,
                }),
              ),
            },
          };
        }
        const fullMatch = goal.match(/cov\((\d+),(\d+)\)/);
        const limit = Number(fullMatch?.[1]);
        const offset = Number(fullMatch?.[2]);
        const rows = Array.from(
          { length: Math.max(0, Math.min(limit, total - offset)) },
          (_, index) => ({ id: `REQ-${offset + index}` }),
        );
        return {
          success: true,
          bindings: {
            JsonString: JSON.stringify(
              JSON.stringify({ summary: { total }, rows, meta: { page: 1 } }),
            ),
          },
        };
      },
      nextSolution: async () => null,
      save: async () => ({ success: true, bindings: {} }),
    } as unknown as PrologPort;

    const payload = await readCoveragePages(
      port,
      goalFor,
      100_000,
      0,
      undefined,
      (limit, offset) => `memo(${limit},${offset})`,
    );
    expect(payload.rows).toHaveLength(total);
    expect(payload.rows.map((r) => r.id)).toEqual(
      Array.from({ length: total }, (_, index) => `REQ-${index}`),
    );
    // Core module is loaded once for the long-lived port (not repeated per page);
    // page 1 uses full goal, page 2 hits memo, page 3 misses memo and falls
    // back to full goal, page 4 stays on full goal.
    expect(seen).toEqual([
      "kb:kb_use_core_module('discovery.pl')",
      "cov(10,0)",
      "memo(10,10)",
      "memo(10,20)",
      "cov(10,20)",
      "cov(10,30)",
    ]);
  });

  test("skips memoPageGoalFor on one-shot ports", async () => {
    const total = COVERAGE_ROW_PAGE_SIZE * 2 + 1;
    const { port, requests } = fakePort(total);
    let memoCalls = 0;
    const payload = await readCoveragePages(
      port,
      goalFor,
      100_000,
      0,
      undefined,
      (limit, offset) => {
        memoCalls++;
        return `memo(${limit},${offset})`;
      },
    );
    expect(payload.rows).toHaveLength(total);
    expect(memoCalls).toBe(0);
    expect(requests).toHaveLength(3);
  });

  test("falls back to full goal and disables memo when memoPageGoalFor throws", async () => {
    const total = COVERAGE_ROW_PAGE_SIZE * 2 + 2;
    const seen: string[] = [];
    const port = {
      oneShotMode: false,
      storageStatus: async () => ({}),
      query: async (goal: string) => {
        if (goal.startsWith("kb:kb_use_core_module(")) {
          return { success: true, bindings: {} };
        }
        seen.push(goal);
        if (goal.startsWith("memo(")) {
          return {
            success: false,
            bindings: {},
            error: "memo_unavailable",
          };
        }
        const fullMatch = goal.match(/cov\((\d+),(\d+)\)/);
        const limit = Number(fullMatch?.[1]);
        const offset = Number(fullMatch?.[2]);
        const rows = Array.from(
          { length: Math.max(0, Math.min(limit, total - offset)) },
          (_, index) => ({ id: `REQ-${offset + index}` }),
        );
        return {
          success: true,
          bindings: {
            JsonString: JSON.stringify(
              JSON.stringify({ summary: { total }, rows, meta: { page: 1 } }),
            ),
          },
        };
      },
      nextSolution: async () => null,
      save: async () => ({ success: true, bindings: {} }),
    } as unknown as PrologPort;

    const payload = await readCoveragePages(
      port,
      goalFor,
      100_000,
      0,
      undefined,
      (limit, offset) => `memo(${limit},${offset})`,
    );
    expect(payload.rows).toHaveLength(total);
    expect(seen).toEqual([
      "cov(10,0)",
      "memo(10,10)",
      "cov(10,10)",
      "cov(10,20)",
    ]);
  });
});
