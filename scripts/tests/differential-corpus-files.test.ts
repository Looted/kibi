import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SCENARIOS = path.join(ROOT, "test/hunt-corpus/scenarios");

// The entry point wires the real file system, network and processes into
// runDifferential, so it is exercised as a program: `--list` loads and
// validates every scenario module without installing or running anything.
describe("hunt corpus", () => {
  test("every scenario module loads, validates and is listed once", () => {
    const run = spawnSync(
      "bun",
      [path.join(ROOT, "scripts/differential/run.ts"), "--list"],
      {
        cwd: ROOT,
        encoding: "utf8",
        timeout: 60_000,
      },
    );
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
    const listed = run.stdout
      .trim()
      .split("\n")
      .map((line) => line.split("\t")[0]);
    const files = readdirSync(SCENARIOS)
      .filter((name) => name.endsWith(".scenario.ts"))
      .map((name) => name.replace(".scenario.ts", ""))
      .sort();
    expect(files.length).toBeGreaterThan(10);
    expect(listed).toEqual(files);
  });

  test("the entry point reports a bad argument instead of running", () => {
    const run = spawnSync(
      "bun",
      [path.join(ROOT, "scripts/differential/run.ts"), "--nope"],
      {
        cwd: ROOT,
        encoding: "utf8",
        timeout: 60_000,
      },
    );
    expect(run.status).not.toBe(0);
    expect(run.stderr).toContain("unknown argument --nope");
  });
});
