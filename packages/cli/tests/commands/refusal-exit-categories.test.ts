import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { assumptionGuardCommand } from "../../src/commands/assumption-guard.js";
import { graphCommand } from "../../src/commands/graph.js";
import { hooksInstallCommand } from "../../src/commands/hooks-install.js";
import { mergeDriverCommand } from "../../src/commands/merge-driver.js";
import { usageMetricsCommand } from "../../src/commands/usage-metrics.js";
import * as telemetry from "../../src/usage-telemetry.js";
import * as gitContext from "../../src/utils/git-repository-context.js";
import {
  createGitWorkspace,
  createTempDir,
  removeTempDir,
  withCwd,
} from "../helpers/in-process-workspace.js";

// A command that refuses exits non-zero without throwing, so it has to name
// why for the event recorded at exit.

let categories: string[];
let restores: Array<() => void>;
let roots: string[];

function track<T extends { mockRestore(): void }>(spy: T): T {
  restores.push(() => spy.mockRestore());
  return spy;
}

function root(prefix = "kibi-refusal-"): string {
  const created = createTempDir(prefix);
  roots.push(created);
  return created;
}

beforeEach(() => {
  categories = [];
  restores = [];
  roots = [];
  track(
    spyOn(telemetry, "noteCliErrorCategory").mockImplementation((category) => {
      if (category) categories.push(category);
    }),
  );
  track(spyOn(console, "error").mockImplementation(() => {}));
  track(spyOn(console, "log").mockImplementation(() => {}));
});

afterEach(() => {
  for (const restore of restores.reverse()) restore();
  for (const each of roots) removeTempDir(each);
  process.exitCode = 0;
});

describe("refusing commands name their category", () => {
  test("merge-driver left a conflict", async () => {
    const dir = root();
    const files = ["base", "ours", "theirs"].map((name) => {
      const file = path.join(dir, name);
      writeFileSync(file, `symbols:\n  - id: A\n    title: ${name}\n`);
      return file;
    }) as [string, string, string];
    expect(await mergeDriverCommand(...files)).toEqual({ exitCode: 1 });
    expect(categories).toEqual(["MERGE_CONFLICT"]);
  });

  test("hooks guard with an unknown hook", async () => {
    expect(await assumptionGuardCommand("pre-rebase")).toEqual({ exitCode: 2 });
    expect(categories).toEqual(["VALIDATION_FAILED"]);
  });

  test("usage-metrics with a bad limit or no log", async () => {
    await usageMetricsCommand({ limit: "0" });
    await withCwd(root(), () => usageMetricsCommand({}));
    expect(categories).toEqual(["VALIDATION_FAILED", "MISSING_INPUT"]);
  });

  test("graph without --from", async () => {
    await graphCommand({});
    expect(categories).toEqual(["MISSING_INPUT"]);
  });

  test.each([
    ["not-a-repository", "GIT_REQUIRED"],
    ["git-unavailable", "GIT_NOT_AVAILABLE"],
    ["git-refused", "GIT_REPOSITORY_UNREADABLE"],
    ["unsupported", "GIT_REQUIRED"],
  ])("hooks install when Git answers %s", async (status, category) => {
    const repo = createGitWorkspace("main");
    roots.push(repo);
    track(spyOn(gitContext, "resolveGitRepository")).mockReturnValue({
      status,
    } as never);
    await withCwd(repo, () => hooksInstallCommand({}, {}));
    expect(categories).toEqual([category]);
  });

  test("hooks install before kibi init", async () => {
    const repo = createGitWorkspace("main");
    roots.push(repo);
    await withCwd(repo, () => hooksInstallCommand({}, {}));
    expect(categories).toEqual(["KIBI_NOT_INITIALIZED"]);
  });
});
