import { describe, expect, test } from "bun:test";
import type { HostSourceAnalysisResultV2 } from "../../src/plugins/source-analysis-service.js";
import type { StagedPath } from "../../src/traceability/git-staged.js";
import {
  changedMacroPlaces,
  describeMacroPlaces,
} from "../../src/traceability/unread-macro-places.js";

type Lines = readonly [number, number, number?];
const at = (...lines: number[]): Lines[] => lines.map((line) => [line, line]);

const analysis = (places: readonly Lines[], codes: readonly string[] = []) =>
  ({
    providerId: "p",
    providerFingerprint: "f",
    diagnostics: [
      ...places.map(([startLine, endLine, endColumn = 1]) => ({
        code: "TREESITTER_MACRO_UNREAD",
        message: "a macro",
        range: { startLine, startColumn: 0, endLine, endColumn },
      })),
      ...codes.map((code) => ({ code, message: code })),
    ],
  }) as unknown as HostSourceAnalysisResultV2;

const text = (lines: string) => lines.split("").join("\n");

/**
 * The places of `after` a change of `before` changes: each side is one letter
 * a line, with the lines of its places.
 */
function changed(
  [before, was]: readonly [string | undefined, readonly Lines[]],
  [after, now]: readonly [string, readonly Lines[]],
  hunks: readonly (readonly [number, number])[],
  diffText?: string,
): string[] {
  const file = {
    path: "a.cpp",
    content: text(after),
    ...(before === undefined ? {} : { previousContent: text(before) }),
    hunkRanges: hunks.map(([start, end]) => ({ start, end })),
    ...(diffText === undefined ? {} : { diffText }),
  } as unknown as StagedPath;
  return changedMacroPlaces(
    [file],
    new Map([
      [
        "a.cpp",
        {
          path: "a.cpp",
          before: before === undefined ? null : analysis(was),
          after: analysis(now),
        },
      ],
    ]),
  ).map((place) => `${place.path}:${place.startLine}-${place.endLine}`);
}

describe("the macro places a change changes", () => {
  const before = ["abcde", [[2, 4]]] as const;

  test("are those a staged line stands in, first and last too", () => {
    for (const line of [2, 3, 4]) {
      const after = `${"abcde".slice(0, line - 1)}x${"abcde".slice(line)}`;
      expect(changed(before, [after, [[2, 4]]], [[line, line]])).toEqual([
        "a.cpp:2-4",
      ]);
    }
    for (const line of [1, 5]) {
      const after = `${"abcde".slice(0, line - 1)}x${"abcde".slice(line)}`;
      expect(changed(before, [after, [[2, 4]]], [[line, line]])).toEqual([]);
    }
  });

  test("end above a range that stops before a line", () => {
    expect(changed(before, ["abcdx", [[2, 5, 0]]], [[5, 5]])).toEqual([]);
    const one = changed(before, ["abxde", [[3, 3, 0]]], [[3, 3]]);
    expect(one).toEqual(["a.cpp:3-3"]);
  });

  test("are new ones, and not ones that only moved", () => {
    expect(changed([undefined, []], ["abc", [[2, 2]]], [[1, 3]])).toEqual([
      "a.cpp:2-2",
    ]);
    // Moved down: its lines are staged, and it stands already.
    expect(changed(before, ["aebcd", [[3, 5]]], [[3, 5]])).toEqual([]);
    // A copy of a place that stays is new.
    const copy = changed(["ab", at(2)], ["abb", at(2, 3)], [[3, 3]]);
    expect(copy).toEqual(["a.cpp:3-3"]);
    // Two places that swap stand already, each once.
    expect(changed(["ab", at(1, 2)], ["ba", at(1, 2)], [[1, 2]])).toEqual([]);
  });

  test("lose a line that is removed inside them or at an end", () => {
    const hunk = (old: string, after: number) => `@@ -${old} +${after},0 @@`;
    // Inside the place, known from the new file alone.
    expect(
      changed([undefined, []], ["abde", [[2, 3]]], [], hunk("3", 2)),
    ).toEqual(["a.cpp:2-3"]);
    // Its first and its last line, known from the committed place.
    expect(changed(before, ["acde", [[2, 3]]], [], hunk("2", 1))).toEqual([
      "a.cpp:2-3",
    ]);
    expect(changed(before, ["abce", [[2, 3]]], [], hunk("4", 3))).toEqual([
      "a.cpp:2-3",
    ]);
    // The line above it and the line below it were not in it.
    for (const [after, place, removed] of [
      ["bcde", [1, 3], hunk("1", 0)],
      ["abcd", [2, 4], hunk("5", 4)],
      ["abcd", [2, 4], hunk("5,1", 4)],
    ] as const)
      expect(changed(before, [after, [place]], [], removed)).toEqual([]);
    // A removal elsewhere is none of the place's.
    expect(changed(before, ["bcde", [[3, 4]]], [], hunk("2", 1))).toEqual([]);
  });

  test("are none for a file with no analysis, content or place", () => {
    const file = { path: "a.cpp", hunkRanges: [{ start: 1, end: 1 }] };
    const after = analysis([[1, 1]]);
    for (const [staged, analyses] of [
      [file, new Map()],
      [file, new Map([["a.cpp", { path: "a.cpp", before: null, after }]])],
      [
        { ...file, content: "a" },
        new Map([["a.cpp", { path: "a.cpp", before: null, after: null }]]),
      ],
      [
        { ...file, content: "a" },
        new Map([
          [
            "a.cpp",
            { path: "a.cpp", before: null, after: analysis([], ["OTHER"]) },
          ],
        ]),
      ],
    ] as const)
      expect(
        changedMacroPlaces([staged as unknown as StagedPath], analyses),
      ).toEqual([]);
  });

  test("are told with their lines and the allowances a review needs", () => {
    const of = (startLine: number, endLine: number) => ({
      path: "a.cpp",
      startLine,
      endLine,
      message: "a macro",
      text: "",
      analysis: analysis([[1, 1]], ["OTHER"]),
    });
    expect(describeMacroPlaces([of(3, 3), of(5, 7)])).toBe(
      [
        "This change edits code Kibi cannot read because of a macro:",
        "  a.cpp line 3: a macro",
        "  a.cpp lines 5-7: a macro",
        "Leave those lines as they are, or write them so that Kibi can read them, or have the change reviewed:",
        "an authored impact review (kb_prepare_impact_review, then kb_author_impact_review) under the .kibi/impact-policy.json of the base branch,",
        "whose allowedPartial lists each of these with the same limitationClass:",
        '  {"providerId":"p","providerFingerprint":"sha256:f","diagnosticCode":"TREESITTER_MACRO_UNREAD"}',
        '  {"providerId":"p","providerFingerprint":"sha256:f","diagnosticCode":"OTHER"}',
      ].join("\n"),
    );
  });
});
