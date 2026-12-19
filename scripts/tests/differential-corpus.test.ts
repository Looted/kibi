import { describe, expect, test } from "bun:test";
import { loadCorpus, validateScenario } from "../differential/corpus";
import type { Scenario } from "../differential/types";

const good: Scenario = {
  id: "gates-one",
  findings: [1],
  summary: "does a thing",
  expect: { includes: ["x"] },
  async run() {},
};

describe("validateScenario", () => {
  test("accepts a well-formed scenario", () => {
    expect(validateScenario(good, "/c/gates-one.scenario.ts")).toEqual([]);
  });

  test("names each problem", () => {
    const bad = {
      id: "Bad_Id",
      findings: [],
      summary: " ",
      expect: {},
      candidateOnly: true,
      knownBugInRelease: true,
      run: "no",
    } as unknown as Scenario;
    const problems = validateScenario(bad, "/c/x.scenario.ts").join("\n");
    expect(problems).toContain("id must be lowercase words");
    expect(problems).toContain("findings must list");
    expect(problems).toContain("summary is empty");
    expect(problems).toContain("expect must assert at least one thing");
    expect(problems).toContain("candidate-only scenario has no release");
    expect(problems).toContain("run is not a function");
  });

  test("the id must match the file name", () => {
    expect(validateScenario(good, "/c/other.scenario.ts")[0]).toContain(
      'must match the file name "other"',
    );
    const missing = {
      ...good,
      findings: undefined,
      expect: undefined,
    } as unknown as Scenario;
    expect(validateScenario(missing, "/c/gates-one.scenario.ts").length).toBe(
      2,
    );
  });
});

describe("loadCorpus", () => {
  test("loads files in order and reports duplicate ids", async () => {
    const modules: Record<string, Scenario> = {
      "/c/b.scenario.ts": { ...good, id: "gates-one" },
      "/c/a.scenario.ts": { ...good, id: "gates-one" },
    };
    const corpus = await loadCorpus(Object.keys(modules), async (file) => ({
      default: modules[file] as Scenario,
    }));
    expect(corpus.scenarios).toHaveLength(2);
    expect(
      corpus.problems.some((problem) =>
        problem.includes('duplicate scenario id "gates-one"'),
      ),
    ).toBe(true);
    expect(
      corpus.problems.some((problem) =>
        problem.includes("must match the file name"),
      ),
    ).toBe(true);
  });
});
