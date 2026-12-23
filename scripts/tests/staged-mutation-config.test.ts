import { describe, expect, test } from "bun:test";

import {
  STAGED_IGNORE_PATTERNS,
  STAGED_LANE_CONFIGS,
  STAGED_REPORT_DIR,
  stagedConcurrency,
  stagedConfig,
} from "../../stryker.staged.conf.mjs";

const BASE = {
  testRunner: "bun",
  coverageAnalysis: "perTest",
  mutate: ["everything"],
  bun: { testFiles: ["./x"], timeout: 5, bunArgs: ["--timeout=1"] },
  ignorePatterns: ["plugins/**"],
  buildCommand: "sh build.sh",
  thresholds: { high: 90, low: 80, break: 70 },
  reporters: ["html"],
};

const ENV = {
  KIBI_STAGED_MUTATION_MUTATE: '["a.ts:1-2"]',
  KIBI_STAGED_MUTATION_TESTS: '["t/a.test.ts"]',
  KIBI_STAGED_MUTATION_TEMP_DIR: ".stryker-tmp-staged-1",
};

describe("stryker.staged.conf.mjs", () => {
  test("narrows the lane config and keeps its other settings", () => {
    const config = stagedConfig(BASE, ENV);
    expect(config).toMatchObject({
      testRunner: "bun",
      coverageAnalysis: "perTest",
      buildCommand: "sh build.sh",
      mutate: ["a.ts:1-2"],
      bun: {
        testFiles: ["./t/a.test.ts"],
        timeout: 5,
        bunArgs: ["--timeout=1"],
      },
      thresholds: { high: 100, low: 100, break: 100 },
      reporters: ["clear-text", "json"],
      jsonReporter: { fileName: `${STAGED_REPORT_DIR}/mutation.json` },
      tempDirName: ".stryker-tmp-staged-1",
    });
    expect(config.ignorePatterns).toEqual([
      "plugins/**",
      ...STAGED_IGNORE_PATTERNS,
    ]);
    expect(STAGED_IGNORE_PATTERNS).toContain(".kb/branches/**");
    expect(STAGED_IGNORE_PATTERNS).toContain(".stryker-tmp*/**");
  });

  test("a lane config without ignore patterns still ignores sandboxes", () => {
    const { ignorePatterns: _drop, ...bare } = BASE;
    expect(stagedConfig(bare, ENV).ignorePatterns).toEqual(
      STAGED_IGNORE_PATTERNS,
    );
  });

  test("takes Stryker's worker count from KIBI_STAGED_MUTATION_CONCURRENCY when it is a positive integer", () => {
    expect(stagedConfig(BASE, ENV)).not.toHaveProperty("concurrency");
    expect(
      stagedConfig(BASE, { ...ENV, KIBI_STAGED_MUTATION_CONCURRENCY: "2" })
        .concurrency,
    ).toBe(2);
    for (const bad of ["", "0", "-1", "1.5", "two"]) {
      expect(
        stagedConcurrency({ KIBI_STAGED_MUTATION_CONCURRENCY: bad }),
      ).toEqual({});
    }
  });

  test("refuses a missing or malformed scope", () => {
    expect(() =>
      stagedConfig(BASE, { ...ENV, KIBI_STAGED_MUTATION_TEMP_DIR: "" }),
    ).toThrow("TEMP_DIR");
    expect(() =>
      stagedConfig(BASE, { ...ENV, KIBI_STAGED_MUTATION_MUTATE: undefined }),
    ).toThrow("MUTATE is not set");
    expect(() =>
      stagedConfig(BASE, { ...ENV, KIBI_STAGED_MUTATION_TESTS: "" }),
    ).toThrow("TESTS is not set");
    expect(() =>
      stagedConfig(BASE, { ...ENV, KIBI_STAGED_MUTATION_TESTS: "[]" }),
    ).toThrow("non-empty");
    expect(() =>
      stagedConfig(BASE, { ...ENV, KIBI_STAGED_MUTATION_TESTS: '"a"' }),
    ).toThrow("non-empty");
    expect(() =>
      stagedConfig(BASE, { ...ENV, KIBI_STAGED_MUTATION_TEMP_DIR: undefined }),
    ).toThrow("TEMP_DIR");
  });

  test("every lane config loads with a scope and keeps the lane settings", async () => {
    const saved = { ...process.env };
    try {
      Object.assign(process.env, ENV);
      for (const lane of Object.keys(STAGED_LANE_CONFIGS)) {
        process.env.KIBI_STAGED_MUTATION_LANE = lane;
        const loaded = (
          await import(`../../stryker.staged.conf.mjs?lane=${lane}`)
        ).default;
        expect(loaded.mutate).toEqual(["a.ts:1-2"]);
        expect(loaded.coverageAnalysis).toBe("perTest");
        expect(loaded.buildCommand).toContain("scripts/mutation-sandbox");
        expect(loaded.bun.testFiles).toEqual(["./t/a.test.ts"]);
      }
      process.env.KIBI_STAGED_MUTATION_LANE = "none";
      const noneConfigUrl = "../../stryker.staged.conf.mjs?lane=none";
      expect((await import(noneConfigUrl)).default).toEqual({});
    } finally {
      for (const key of Object.keys(process.env)) delete process.env[key];
      Object.assign(process.env, saved);
    }
  });
});
