import { describe, expect, test } from "bun:test";
import {
  describeDifference,
  judge,
  unmetExpectations,
} from "../differential/judge";
import type { Scenario } from "../differential/types";

function scenario(overrides: Partial<Scenario> & { id: string }): Scenario {
  return {
    findings: [1],
    summary: "a thing works",
    expect: { includes: ["fixed"], excludes: ["broken"] },
    async run() {},
    ...overrides,
  };
}

function verdict(
  scenarios: Scenario[],
  baseline: Record<string, string>,
  candidate: Record<string, string>,
  declared: string[] = [],
  markerProblems: { file: string; message: string }[] = [],
) {
  return judge({
    scenarios,
    baseline: new Map(Object.entries(baseline)),
    candidate: new Map(Object.entries(candidate)),
    declared: declared.map((id) => ({ file: ".changeset/a.md", id })),
    markerProblems,
    release: "2026.12.3",
  });
}

describe("unmetExpectations", () => {
  test("checks strings and patterns on both sides", () => {
    expect(
      unmetExpectations(
        { includes: ["a", /b+/], excludes: ["c", /d+/] },
        "a bb",
      ),
    ).toEqual([]);
    expect(
      unmetExpectations(
        { includes: ["z", /q/], excludes: ["a", /b+/] },
        "a bb",
      ),
    ).toEqual([
      "output lacks z",
      "output lacks /q/",
      "output still shows a",
      "output still shows /b+/",
    ]);
    expect(unmetExpectations({}, "anything")).toEqual([]);
  });
});

describe("describeDifference", () => {
  test("lists lines only one side has, and the lines beyond the limit", () => {
    expect(describeDifference("a\nb\nb", "a\nb\nc")).toBe("    - b\n    + c");
    const many = describeDifference(
      "x",
      Array.from({ length: 5 }, (_, i) => `l${i}`).join("\n"),
      2,
    );
    expect(many).toContain("... 4 more lines");
    expect(describeDifference("a\nb", "b\na")).toBe(
      "    (same lines in a different order)",
    );
  });
});

describe("judge", () => {
  test("passes when both sides agree and show the fixed behaviour", () => {
    expect(
      verdict([scenario({ id: "one" })], { one: "fixed" }, { one: "fixed" }),
    ).toEqual({ failures: [], notes: [] });
  });

  test("fails an undeclared difference from the release, and names the marker", () => {
    const result = verdict(
      [scenario({ id: "one" })],
      { one: "fixed old" },
      { one: "fixed new" },
    );
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toContain(
      "one: output differs from release 2026.12.3",
    );
    expect(result.failures[0]).toContain("<!-- differential: one -->");
    expect(result.failures[0]).toContain("- fixed old");
  });

  test("accepts a declared difference", () => {
    const result = verdict(
      [scenario({ id: "one" })],
      { one: "broken" },
      { one: "fixed" },
      ["one"],
    );
    expect(result.failures).toEqual([]);
  });

  test("fails a declaration of a scenario that does not differ", () => {
    const result = verdict(
      [scenario({ id: "one" })],
      { one: "fixed" },
      { one: "fixed" },
      ["one"],
    );
    expect(result.failures[0]).toContain(
      "declared as different from release 2026.12.3 (.changeset/a.md), but the output is identical",
    );
  });

  test("fails a declaration that names no scenario, and marker problems", () => {
    const result = verdict(
      [],
      {},
      {},
      ["ghost"],
      [{ file: "b.md", message: "bad marker" }],
    );
    expect(result.failures).toEqual([
      "b.md: bad marker",
      '.changeset/a.md: differential marker names "ghost", which is not a corpus scenario',
    ]);
  });

  test("fails a candidate that does not show the fixed behaviour, declared or not", () => {
    const result = verdict(
      [scenario({ id: "one" })],
      { one: "broken" },
      { one: "broken" },
    );
    expect(result.failures[0]).toContain(
      "the candidate does not show the fixed behaviour (a thing works)",
    );
    const declared = verdict(
      [scenario({ id: "one" })],
      { one: "x" },
      { one: "broken" },
      ["one"],
    );
    expect(declared.failures).toHaveLength(1);
  });

  test("a known bug in the release must be fixed in the candidate and declared", () => {
    const known = scenario({ id: "one", knownBugInRelease: true });
    expect(
      verdict([known], { one: "broken" }, { one: "fixed" }, ["one"]).failures,
    ).toEqual([]);
    expect(
      verdict([known], { one: "broken" }, { one: "fixed" }).failures[0],
    ).toContain("no changeset declares it");
    expect(
      verdict([known], { one: "broken" }, { one: "broken" }).failures[0],
    ).toContain("does not show the fixed behaviour");
  });

  test("a stale knownBugInRelease flag is a note, not a failure", () => {
    const result = verdict(
      [scenario({ id: "one", knownBugInRelease: true })],
      { one: "fixed" },
      { one: "fixed" },
    );
    expect(result.failures).toEqual([]);
    expect(result.notes[0]).toContain(
      "already shows the fixed behaviour; drop the flag",
    );
  });

  test("a pending fix is a note while open and a failure once it holds", () => {
    const pending = scenario({ id: "one", pendingFix: "finding 9" });
    expect(verdict([pending], { one: "broken" }, { one: "broken" })).toEqual({
      failures: [],
      notes: ["one: still open (finding 9)"],
    });
    const fixed = verdict([pending], { one: "broken" }, { one: "fixed" }, [
      "one",
    ]);
    expect(fixed.failures).toEqual([
      'one: the candidate now shows the fixed behaviour; remove pendingFix ("finding 9")',
    ]);
  });

  test("a candidate-only scenario is checked against its expectation and cannot be declared", () => {
    const only = scenario({ id: "one", candidateOnly: true });
    expect(verdict([only], {}, { one: "fixed" }).failures).toEqual([]);
    expect(
      verdict([only], {}, { one: "fixed" }, ["one"]).failures[0],
    ).toContain("candidate-only scenario has no release output");
    expect(verdict([only], {}, { one: "broken" }).failures[0]).toContain(
      "does not show the fixed behaviour",
    );
  });

  test("a scenario with no transcript on either side is compared as empty", () => {
    expect(
      verdict([scenario({ id: "one", expect: { excludes: ["x"] } })], {}, {})
        .failures,
    ).toEqual([]);
  });
});
