import { describe, expect, test } from "bun:test";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import {
  type LineRange,
  SPLIT_PART_LINES,
  cutLines,
  lineCount,
  splitModule,
  splitRanges,
} from "../staged-mutation.js";

const ROOT = path.resolve(import.meta.dirname, "../..");
const ENGINE = "packages/cli/src/engine.ts";
const engine = readFileSync(path.join(ROOT, ENGINE), "utf8");

/** Each line of 1..lines exactly once, in order. */
function expectCover(ranges: LineRange[], lines: number) {
  expect(ranges[0]?.start).toBe(1);
  expect(ranges.at(-1)?.end).toBe(lines);
  ranges.forEach((range, at) => {
    expect(range.end).toBeGreaterThanOrEqual(range.start);
    if (at > 0) expect(range.start).toBe((ranges[at - 1] as LineRange).end + 1);
  });
}

describe("cutLines", () => {
  const source = [
    "// header",
    'import a from "a";',
    "const x = 1; const y = 2;",
    "const z =",
    "  3; const w = 4;",
    "/** doc */",
    "export class C {",
    "  one = 1;",
    "  two() {",
    "    if (x) {",
    "    }",
    "  } three = 3;",
    "  four = 4;",
    "}",
    "function f() {",
    "  const inside = 1;",
    "  return inside;",
    "}",
    "",
  ].join("\n");

  test("cuts before top-level statements and class members that start their own line", () => {
    // No cut inside a line two nodes share (3, 5, 12), nor inside a function.
    expect(cutLines("a.ts", source)).toEqual([3, 4, 6, 9, 13, 15]);
  });

  test("counts lines with and without a final newline", () => {
    expect(lineCount(source)).toBe(18);
    expect(lineCount("a\nb")).toBe(2);
    expect(lineCount("a\n")).toBe(1);
  });
});

describe("splitRanges", () => {
  test("balances the ranges over the allowed cuts", () => {
    expect(splitRanges(9, [4, 7], 3)).toEqual([
      { start: 1, end: 3 },
      { start: 4, end: 6 },
      { start: 7, end: 9 },
    ]);
    expect(splitRanges(9, [2, 3, 4], 2)).toEqual([
      { start: 1, end: 3 },
      { start: 4, end: 9 },
    ]);
  });

  test("keeps a stretch without a cut whole", () => {
    expect(splitRanges(10, [9], 4)).toEqual([
      { start: 1, end: 8 },
      { start: 9, end: 10 },
    ]);
    expect(splitRanges(10, [], 4)).toEqual([{ start: 1, end: 10 }]);
  });
});

describe("a part of a few lines", () => {
  const long = (name: string, lines: number) =>
    [
      `function ${name}() {`,
      ...Array.from({ length: lines - 2 }, () => "  run();"),
      "}",
    ].join("\n");
  const joinedAt = SPLIT_PART_LINES / 10;

  test.each([
    ["after a long function", [long("a", 600), long("b", 1400), "export {};"]],
    ["before one", ["export {};", long("b", 1400), long("a", 600)]],
  ])("%s joins its neighbour", (_label, blocks) => {
    const source = `${blocks.join("\n")}\n`;
    const ranges = splitModule("a.ts", source, 8);
    expectCover(ranges, lineCount(source));
    expect(ranges).toHaveLength(2);
  });

  test("starts at a tenth of the lines of a part", () => {
    const tail = (lines: number) =>
      splitModule("a.ts", `${long("a", 1000)}\n${long("b", lines)}\n`, 8)
        .length;
    expect(tail(joinedAt - 1)).toBe(1);
    expect(tail(joinedAt)).toBe(2);
  });
});

describe("splitting engine.ts for the sharded plan", () => {
  const ranges = splitModule(ENGINE, engine, 8);

  test("cuts it into parts that cover every line once", () => {
    expect(ranges.length).toBe(Math.ceil(lineCount(engine) / SPLIT_PART_LINES));
    expectCover(ranges, lineCount(engine));
    for (const { start, end } of ranges) {
      expect(end - start + 1).toBeLessThanOrEqual(SPLIT_PART_LINES);
    }
  });

  test("leaves a short module, or a single shard, whole", () => {
    expect(splitModule("a.ts", "const a = 1;\n", 8)).toEqual([
      { start: 1, end: 1 },
    ]);
    expect(splitModule(ENGINE, engine, 1)).toEqual([
      { start: 1, end: lineCount(engine) },
    ]);
  });

  // The installed Stryker instrumenter is the judge: it drops a mutant whose
  // node is not wholly inside a range, so the parts must add up to the whole.
  test("loses no mutant: the parts instrument exactly the mutants of the whole file", async () => {
    const fromCore = createRequire(
      realpathSync(
        path.join(ROOT, "node_modules/@stryker-mutator/core/package.json"),
      ),
    );
    const { Instrumenter } = await import(
      fromCore.resolve("@stryker-mutator/instrumenter")
    );
    const silent = new Proxy(
      {},
      { get: (_, name) => () => !String(name).startsWith("is") && undefined },
    );
    const mutants = async (mutate: true | object[]) => {
      const result = await new Instrumenter(silent).instrument(
        [{ name: path.join(ROOT, ENGINE), content: engine, mutate }],
        { plugins: null, excludedMutations: [], ignorers: [] },
      );
      return (result.mutants as Record<string, unknown>[]).map(
        ({ mutatorName, location, replacement, statusReason }) =>
          JSON.stringify([mutatorName, location, replacement, statusReason]),
      );
    };
    const whole = await mutants(true);
    const parts: string[] = [];
    for (const { start, end } of ranges) {
      // Stryker's reading of `path:start-end`.
      parts.push(
        ...(await mutants([
          {
            start: { line: start - 1, column: 0 },
            end: { line: end - 1, column: Number.MAX_SAFE_INTEGER },
          },
        ])),
      );
    }
    expect(whole.length).toBeGreaterThan(1000);
    expect(parts.length).toBe(whole.length);
    expect(parts.sort()).toEqual(whole.sort());
  }, 60_000);
});
