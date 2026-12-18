import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import {
  type ReplayRepo,
  makeReplayRepo,
} from "../helpers/replay-base-repo.js";
import { KIBI_CLI } from "./workspace.js";

/**
 * Consumer view of `kibi proof replay-base`: the built binary, run in a
 * repository whose head commit edits firm requirements' tests together with
 * the code they cover, runs each test as it was at the base commit against
 * the head code and reports what it finds without ever failing the command.
 */

const repos: ReplayRepo[] = [];
afterEach(() => {
  for (const repo of repos.splice(0))
    rmSync(repo.root, { recursive: true, force: true });
});

type Row = {
  testId: string;
  outcome: string;
  verdict: string;
  reasonCode?: string;
  exitCode?: number;
};
type Report = {
  version: string;
  counts: Record<string, number>;
  results: Row[];
};

function replay(repo: ReplayRepo, ...extra: string[]) {
  const run = spawnSync(
    "node",
    [KIBI_CLI, "proof", "replay-base", "--base", repo.base, ...extra],
    {
      cwd: repo.root,
      encoding: "utf8",
      timeout: 120_000,
      env: { ...process.env, KIBI_TELEMETRY: "0" },
    },
  );
  if (run.error) throw run.error;
  return run;
}

function makeRepo(): ReplayRepo {
  const repo = makeReplayRepo([
    {
      name: "weakened",
      baseTest: "grep -q 1 src/weakened.txt\n",
      headTest: "true\n",
    },
    {
      name: "kept",
      baseTest: "grep -q . src/kept.txt\n",
      headTest: "grep -q . src/kept.txt # tightened wording\n",
    },
    {
      name: "renamed",
      baseTest: "node -e \"require('./gone.js')\"\n",
      headTest: "true\n",
    },
  ]);
  repos.push(repo);
  return repo;
}

describe("kibi proof replay-base", () => {
  test("runs the base version of each edited test on the head code and classifies it", () => {
    const repo = makeRepo();
    const run = replay(repo, "--json");
    expect(run.status).toBe(0);
    const report = JSON.parse(run.stdout) as Report;
    expect(report.version).toBe("kibi.proof-replay-base.v2");
    const outcome = Object.fromEntries(
      report.results.map((row) => [row.testId, row.outcome]),
    );
    expect(outcome).toStrictEqual({
      "TEST-kept": "passes",
      "TEST-renamed": "not_runnable",
      "TEST-weakened": "fails",
    });
    expect(
      report.results.find((row) => row.testId === "TEST-renamed")?.reasonCode,
    ).toBe("build_or_load_error");
    expect(
      Object.fromEntries(
        report.results.map((row) => [row.testId, row.verdict]),
      ),
    ).toStrictEqual({
      "TEST-kept": "passes",
      "TEST-renamed": "not_runnable",
      "TEST-weakened": "possible_weakening",
    });
  });

  test("a weakened test fails on the new code and the command still exits zero", () => {
    const repo = makeRepo();
    const before = repo.git("status", "--porcelain", "--ignored");
    const run = replay(repo);
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("POSSIBLE WEAKENING  TEST-weakened");
    expect(run.stdout).toContain("assertions 1 -> 0");
    expect(run.stdout).toContain(
      "Replayed 3: 1 passes, 1 fails, 1 not runnable",
    );
    // Nothing in the workspace changed: no receipt, no file, no worktree.
    expect(repo.git("status", "--porcelain", "--ignored")).toBe(before);
    expect(repo.git("worktree", "list").split("\n")).toHaveLength(1);
  });

  test("lists what it would replay without running anything", () => {
    const repo = makeRepo();
    const run = replay(repo, "--dry-run", "--json");
    expect(run.status).toBe(0);
    const report = JSON.parse(run.stdout) as Report & {
      planned: { testId: string }[];
    };
    expect(report.planned.map((row) => row.testId)).toStrictEqual([
      "TEST-kept",
      "TEST-renamed",
      "TEST-weakened",
    ]);
    expect(report.results).toStrictEqual([]);
  });

  test("--staged replays the staged change against HEAD", () => {
    const repo = makeRepo();
    repo.git("reset", "--soft", repo.base);
    const run = spawnSync(
      "node",
      [KIBI_CLI, "proof", "replay-base", "--staged", "--json"],
      {
        cwd: repo.root,
        encoding: "utf8",
        timeout: 120_000,
        env: { ...process.env, KIBI_TELEMETRY: "0" },
      },
    );
    expect(run.status).toBe(0);
    const report = JSON.parse(run.stdout) as Report & { head: string };
    expect(report.head).toBe("index");
    expect(
      Object.fromEntries(
        report.results.map((row) => [row.testId, row.verdict]),
      ),
    ).toStrictEqual({
      "TEST-kept": "passes",
      "TEST-renamed": "not_runnable",
      "TEST-weakened": "possible_weakening",
    });
    expect(repo.git("rev-parse", "HEAD")).toBe(repo.base);
  });
});
