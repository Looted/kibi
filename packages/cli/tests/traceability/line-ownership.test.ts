// executable_for TEST-source-analysis-v2-contract
import { describe, expect, test } from "bun:test";
import {
  type LineHolder,
  lineOwnership,
} from "../../src/traceability/line-ownership.js";

const span = (startLine: number, endLine: number) => ({ startLine, endLine });
const whole = (startLine: number, endLine: number): LineHolder => ({
  spans: [span(startLine, endLine)],
});
/** A declaration of the clauses on these lines. */
const clauses = (...lines: number[]): LineHolder => ({
  spans: [span(lines[0] as number, lines.at(-1) as number)],
  clauses: lines.map((line) => span(line, line)),
});

/** For each holder, the lines of 1..last it owns. */
function owned(holders: LineHolder[], last: number): number[][] {
  const ownership = lineOwnership(holders);
  return holders.map((_, index) =>
    Array.from({ length: last }, (_, offset) => offset + 1).filter((line) =>
      ownership.owns(index, line, line),
    ),
  );
}

function gaps(holders: LineHolder[], index: number, last: number): number[] {
  const ownership = lineOwnership(holders);
  return Array.from({ length: last }, (_, offset) => offset + 1).filter(
    (line) => ownership.ownsGapAfter(index, line),
  );
}

describe("lineOwnership", () => {
  test("gives a nested declaration its lines alone", () => {
    const holders = [whole(1, 6), whole(2, 3), whole(4, 4)];
    expect(owned(holders, 7)).toStrictEqual([[1, 5, 6], [2, 3], [4]]);
    // A removal between two members is the outer one's; one within a member
    // is that member's.
    expect(gaps(holders, 0, 7)).toStrictEqual([1, 3, 4, 5]);
    expect(gaps(holders, 1, 7)).toStrictEqual([2]);
    expect(gaps(holders, 2, 7)).toStrictEqual([]);
  });

  test("shares the lines of two declarations on the same lines", () => {
    expect(owned([whole(1, 2), whole(1, 2)], 2)).toStrictEqual([
      [1, 2],
      [1, 2],
    ]);
  });

  test("gives each clause line to the declaration whose clause holds it", () => {
    const holders = [clauses(1, 3), clauses(2, 4)];
    expect(owned(holders, 5)).toStrictEqual([
      [1, 3],
      [2, 4],
    ]);
  });

  test("leaves a line no clause holds with the spans around it", () => {
    // Lines 2 and 4 are between clauses; line 3 is a one-piece declaration.
    const holders = [clauses(1, 5), whole(3, 3), whole(1, 7)];
    expect(owned(holders, 7)).toStrictEqual([[1, 2, 4, 5], [3], [6, 7]]);
    expect(gaps(holders, 0, 7)).toStrictEqual([1, 2, 3, 4]);
  });

  test("keeps a clause shared by two declarations for both", () => {
    const holders = [clauses(1, 3), clauses(3, 5)];
    expect(owned(holders, 5)).toStrictEqual([
      [1, 2, 3],
      [3, 4, 5],
    ]);
  });

  test("reads a declaration of two parts", () => {
    const pair: LineHolder = { spans: [span(5, 6), span(1, 2)] };
    expect(owned([pair], 7)).toStrictEqual([[1, 2, 5, 6]]);
    expect(gaps([pair], 0, 7)).toStrictEqual([1, 5]);
  });

  test("answers for a range of lines", () => {
    const ownership = lineOwnership([whole(1, 4), whole(2, 3)]);
    expect(ownership.owns(0, 2, 3)).toBe(false);
    expect(ownership.owns(0, 2, 4)).toBe(true);
    expect(ownership.owns(1, 4, 9)).toBe(false);
  });
});

describe("lineOwnership on large files", () => {
  const clauseAt = (line: number) => ({ startLine: line, endLine: line });
  const interleaved = (predicates: number, lines: number) =>
    Array.from({ length: predicates }, (_, index) => {
      const clauses = [];
      for (let line = index + 1; line <= lines; line += predicates)
        clauses.push(clauseAt(line));
      return {
        spans: [
          {
            startLine: index + 1,
            endLine: (clauses.at(-1) as { endLine: number }).endLine,
          },
        ],
        clauses,
      };
    });

  // Generous: each shape takes well under a second, and a cost that grows with
  // holders times lines takes minutes.
  test.each([
    [50, 20_000],
    [4000, 8000],
    [1, 20_000],
  ])("reads %i predicates over %i lines", (predicates, lines) => {
    const started = performance.now();
    const ownership = lineOwnership(interleaved(predicates, lines));
    let owned = 0;
    for (let index = 0; index < predicates; index += 1)
      owned += ownership.linesOf(index).length;
    expect(owned).toBe(lines);
    expect(performance.now() - started).toBeLessThan(10_000);
  });
});
