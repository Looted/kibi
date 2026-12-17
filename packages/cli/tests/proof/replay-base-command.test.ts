import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  parseReplayTimeout,
  proofReplayBaseCommand,
} from "../../src/commands/proof-replay-base.js";
import type { ReplayReport } from "../../src/operations/proof/replay-base.js";
import {
  type ReplayRepo,
  makeReplayRepo,
} from "../helpers/replay-base-repo.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function repo(...args: Parameters<typeof makeReplayRepo>): ReplayRepo {
  const made = makeReplayRepo(...args);
  roots.push(made.root);
  return made;
}

async function runCommand(
  options: Parameters<typeof proofReplayBaseCommand>[0],
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const stdout = spyOn(process.stdout, "write").mockImplementation(
    (chunk: unknown) => {
      out.push(String(chunk));
      return true;
    },
  );
  const stderr = spyOn(process.stderr, "write").mockImplementation(
    (chunk: unknown) => {
      err.push(String(chunk));
      return true;
    },
  );
  try {
    const { exitCode } = await proofReplayBaseCommand(options);
    return { exitCode, stdout: out.join(""), stderr: err.join("") };
  } finally {
    stdout.mockRestore();
    stderr.mockRestore();
  }
}

const SHARED = { baseCode: "1\n", headCode: "2\n" };

describe("kibi proof replay-base", () => {
  test("replays each old test on the new code and never fails the command", async () => {
    const made = repo([
      {
        name: "weakened",
        baseTest: "grep -q 1 src/weakened.txt\n",
        headTest: "true\n",
        ...SHARED,
      },
      {
        name: "kept",
        baseTest: "grep -q . src/kept.txt\n",
        headTest: "grep -q . src/kept.txt # edited\n",
        ...SHARED,
      },
      {
        name: "renamed",
        baseTest: "node -e \"require('./gone.js')\"\n",
        headTest: "true\n",
        ...SHARED,
      },
      {
        name: "reported",
        baseTest: "grep -q 1 src/reported.txt\n",
        headTest: "true\n",
        integration: "reporting",
        ...SHARED,
      },
      {
        name: "rewritten",
        baseTest: "grep -q 1 src/rewritten.txt\n",
        headTest: "grep -q 2 src/rewritten.txt\n",
        ...SHARED,
      },
      {
        name: "restated",
        baseTest: "grep -q 1 src/restated.txt\n",
        headTest: "true\n",
        headTitle: "Rule restated is reworded",
        ...SHARED,
      },
    ]);
    const { exitCode, stdout, stderr } = await runCommand({
      base: made.base,
      head: made.head,
      json: true,
      workspaceRoot: made.root,
    });
    expect(exitCode).toBe(0);
    expect(stderr).toContain("replaying TEST-kept (");
    const report = JSON.parse(stdout) as ReplayReport;
    expect(report.version).toBe("kibi.proof-replay-base.v2");
    expect(report.baseCommit).toBe(made.base);
    expect(report.headCommit).toBe(made.head);
    expect(report.firmTests).toBe(6);
    expect(report.testsChanged).toBe(6);
    expect(report.counts).toStrictEqual({
      passes: 1,
      fails: 4,
      not_runnable: 1,
      skipped: 0,
    });
    expect(report.verdicts).toStrictEqual({
      passes: 1,
      expected_change: 1,
      possible_weakening: 2,
      behaviour_changed: 1,
      not_runnable: 1,
      skipped: 0,
    });
    const byId = Object.fromEntries(
      report.results.map((result) => [result.testId, result]),
    );
    expect(byId["TEST-kept"]?.outcome).toBe("passes");
    expect(byId["TEST-weakened"]).toMatchObject({
      outcome: "fails",
      verdict: "possible_weakening",
      attempts: 2,
      control: "passes",
      checks: { baseChecks: 1, headChecks: 0, weakened: true },
    });
    expect(byId["TEST-rewritten"]?.verdict).toBe("behaviour_changed");
    expect(byId["TEST-restated"]).toMatchObject({
      verdict: "expected_change",
      restatedRequirementIds: ["REQ-restated"],
    });
    expect(byId["TEST-renamed"]).toMatchObject({
      outcome: "not_runnable",
      reasonCode: "build_or_load_error",
    });
    expect(byId["TEST-reported"]).toMatchObject({
      outcome: "fails",
      failedSteps: ["step 1 failed (exit 1): sh tests/TEST-reported.sh"],
    });
    expect(report.results.map((result) => result.testId)).toStrictEqual([
      "TEST-kept",
      "TEST-renamed",
      "TEST-reported",
      "TEST-restated",
      "TEST-rewritten",
      "TEST-weakened",
    ]);
    // The workspace and its worktree list are left as they were.
    expect(made.git("status", "--porcelain")).toBe("");
    expect(made.git("worktree", "list").split("\n")).toHaveLength(1);
  });

  test("prints the human report and defaults head to HEAD", async () => {
    const made = repo([
      {
        name: "weakened",
        baseTest: "grep -q 1 src/weakened.txt\n",
        headTest: "true\n",
        ...SHARED,
      },
    ]);
    const { exitCode, stdout } = await runCommand({
      base: made.base,
      tests: ["TEST-weakened", "TEST-unrelated"],
      timeoutMinutes: 5,
      workspaceRoot: made.root,
    });
    expect(exitCode).toBe(0);
    expect(stdout).toContain(
      "POSSIBLE WEAKENING  TEST-weakened  (REQ-weakened)",
    );
    expect(stdout).toContain(`${made.base}..HEAD`);
  });

  test("--test narrows the replay and a dry run runs nothing", async () => {
    const made = repo([
      {
        name: "one",
        baseTest: "false\n",
        headTest: "true\n",
        ...SHARED,
      },
      {
        name: "two",
        baseTest: "false\n",
        headTest: "true\n",
        ...SHARED,
      },
    ]);
    const narrowed = await runCommand({
      base: made.base,
      head: made.head,
      tests: ["TEST-two"],
      dryRun: true,
      json: true,
      workspaceRoot: made.root,
    });
    const report = JSON.parse(narrowed.stdout) as ReplayReport;
    expect(report.planned?.map((candidate) => candidate.testId)).toStrictEqual([
      "TEST-two",
    ]);
    expect(report.results).toStrictEqual([]);
    expect(narrowed.stderr).toBe("");
    const dry = await runCommand({
      base: made.base,
      head: made.head,
      dryRun: true,
      workspaceRoot: made.root,
    });
    expect(dry.stdout).toContain("Dry run: 2 test(s) would be replayed.");
  });

  test("reports tests whose source the range adds as skipped", async () => {
    const made = repo([
      { name: "kept", baseTest: "true\n", headTest: "true\n", ...SHARED },
    ]);
    made.git("rm", "-q", "tests/TEST-kept.sh");
    made.git("commit", "-qm", "drop the test source");
    made.write("tests/TEST-kept.sh", "true\n");
    made.write("src/kept.txt", "3\n");
    made.git("add", "-A");
    made.git("commit", "-qm", "add it again with new code");
    const { stdout } = await runCommand({
      base: "HEAD~1",
      head: "HEAD",
      json: true,
      workspaceRoot: made.root,
    });
    const report = JSON.parse(stdout) as ReplayReport;
    expect(report.counts).toStrictEqual({
      passes: 0,
      fails: 0,
      not_runnable: 0,
      skipped: 1,
    });
    expect(report.results[0]).toMatchObject({
      testId: "TEST-kept",
      reasonCode: "test_added",
    });
    const filtered = await runCommand({
      base: "HEAD~1",
      head: "HEAD",
      tests: ["TEST-other"],
      json: true,
      workspaceRoot: made.root,
    });
    expect(JSON.parse(filtered.stdout).results).toStrictEqual([]);
  });

  test("names a requirement the range restates, and survives an unreadable base", async () => {
    const made = repo([
      {
        name: "kept",
        baseTest: "true\n",
        headTest: "true # edited\n",
        ...SHARED,
      },
    ]);
    made.write(
      ".kb/requirements/REQ-kept.md",
      "---\nid: REQ-kept\ntype: req\ntitle: Rule kept, restated\nstatus: open\nfirmness: firm\n---\nRule kept, restated.\n",
    );
    made.git("add", "-A");
    made.git("commit", "-qm", "restate the rule");
    const restated = await runCommand({
      base: made.head,
      head: "HEAD",
      dryRun: true,
      json: true,
      workspaceRoot: made.root,
    });
    expect(JSON.parse(restated.stdout).firmTests).toBe(1);
    // Nothing else changed in that commit, so the same range with the test
    // edit and the new statement shows the restated requirement.
    const wide = await runCommand({
      base: made.base,
      head: "HEAD",
      dryRun: true,
      json: true,
      workspaceRoot: made.root,
    });
    expect(
      (JSON.parse(wide.stdout) as ReplayReport).planned?.[0]
        ?.restatedRequirementIds,
    ).toStrictEqual(["REQ-kept"]);
    // A base whose knowledge cannot be read only drops that note.
    made.write(".kb/relationships/00.yaml", "relationships: [nonsense]\n");
    made.git("add", "-A");
    made.git("commit", "-qm", "break the knowledge");
    made.write(".kb/relationships/00.yaml", "relationships: []\n");
    made.write("src/kept.txt", "9\n");
    made.write("tests/TEST-kept.sh", "true # again\n");
    made.git("add", "-A");
    made.git("commit", "-qm", "repair it, edit test and code");
    const unreadable = await runCommand({
      base: "HEAD~1",
      head: "HEAD",
      dryRun: true,
      json: true,
      workspaceRoot: made.root,
    });
    expect(unreadable.exitCode).toBe(0);
  });

  test("replays nothing when no test changed with its code", async () => {
    const made = repo([
      { name: "kept", baseTest: "true\n", headTest: "true\n", ...SHARED },
    ]);
    const { stdout } = await runCommand({
      base: made.head,
      head: made.head,
      workspaceRoot: made.root,
    });
    expect(stdout).toContain("No test changed together with the code");
  });

  test("a signal stops the run, removes the worktree and exits with the signal's code", async () => {
    const made = repo([
      { name: "slow", baseTest: "sleep 30\n", headTest: "true\n", ...SHARED },
    ]);
    const exit = spyOn(process, "exit").mockImplementation(
      (() => undefined) as never,
    );
    try {
      const running = runCommand({
        base: made.base,
        head: made.head,
        workspaceRoot: made.root,
      });
      await new Promise((resolve) => setTimeout(resolve, 1500));
      process.emit("SIGTERM");
      // A real exit ends the process here; with it stubbed, the replay goes
      // on into the removed tree and fails.
      await running.catch(() => undefined);
      expect(exit).toHaveBeenCalledWith(143);
      process.emit("SIGINT" as never);
      // The handlers are gone once the command ends.
      expect(exit).toHaveBeenCalledTimes(1);
    } finally {
      exit.mockRestore();
    }
    expect(made.git("worktree", "list").split("\n")).toHaveLength(1);
  });

  test("a SIGINT exits with 130", async () => {
    const made = repo([
      { name: "slow", baseTest: "sleep 30\n", headTest: "true\n", ...SHARED },
    ]);
    const exit = spyOn(process, "exit").mockImplementation(
      (() => undefined) as never,
    );
    try {
      const running = runCommand({
        base: made.base,
        head: made.head,
        workspaceRoot: made.root,
      });
      await new Promise((resolve) => setTimeout(resolve, 1500));
      process.emit("SIGINT" as never);
      await running.catch(() => undefined);
      expect(exit).toHaveBeenCalledWith(130);
    } finally {
      exit.mockRestore();
    }
  });

  test("refuses outside a Git repository", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "kibi-replay-nogit-"));
    roots.push(dir);
    const out: string[] = [];
    const spy = spyOn(console, "error").mockImplementation((...args) => {
      out.push(args.join(" "));
    });
    const err = spyOn(process.stderr, "write").mockImplementation(
      (chunk: unknown) => {
        out.push(String(chunk));
        return true;
      },
    );
    try {
      const result = await proofReplayBaseCommand({
        base: "main",
        workspaceRoot: dir,
      });
      expect(result.exitCode).toBe(1);
    } finally {
      spy.mockRestore();
      err.mockRestore();
    }
    expect(out.join("")).toContain(
      "kibi proof replay-base needs a Git repository",
    );
  });

  test("refuses a revision that is not a commit", async () => {
    const made = repo([
      { name: "kept", baseTest: "true\n", headTest: "true\n", ...SHARED },
    ]);
    await expect(
      proofReplayBaseCommand({ base: "no-such-ref", workspaceRoot: made.root }),
    ).rejects.toThrow("proof replay-base: 'no-such-ref' is not a commit");
  });

  test("parses the timeout in whole minutes", () => {
    expect(parseReplayTimeout(" 45 ")).toBe(45);
    for (const bad of ["0", "-1", "1.5", "soon", "", "100000"])
      expect(() => parseReplayTimeout(bad)).toThrow(
        `proof replay-base: --timeout must be a whole number of minutes from 1 to 99999 (got '${bad}')`,
      );
  });

  test("--staged judges the index against HEAD and leaves refs and index alone", async () => {
    const made = repo([
      {
        name: "weakened",
        baseTest: "grep -q 1 src/weakened.txt\n",
        headTest: "true\n",
        ...SHARED,
      },
      {
        name: "kept",
        baseTest: "grep -q . src/kept.txt\n",
        headTest: "grep -q . src/kept.txt # edited\n",
        ...SHARED,
      },
    ]);
    // Turn the head commit into a staged change on top of the base.
    made.git("reset", "--soft", made.base);
    const before = made.git("status", "--porcelain");
    const { exitCode, stdout } = await runCommand({
      staged: true,
      json: true,
      workspaceRoot: made.root,
    });
    expect(exitCode).toBe(0);
    const report = JSON.parse(stdout) as ReplayReport;
    expect(report).toMatchObject({
      base: "HEAD",
      head: "index",
      baseCommit: made.base,
      verdicts: { passes: 1, possible_weakening: 1 },
    });
    expect(report.headCommit).not.toBe(made.base);
    expect(report.timings?.planMs).toBeGreaterThanOrEqual(0);
    expect(report.timings?.replayMs).toBeGreaterThan(0);
    expect(made.git("rev-parse", "HEAD")).toBe(made.base);
    expect(made.git("status", "--porcelain")).toBe(before);
    expect(made.git("worktree", "list").split("\n")).toHaveLength(1);
  });

  test("--staged excludes --base and --head, and a range needs --base", async () => {
    const made = repo([
      { name: "kept", baseTest: "true\n", headTest: "true\n", ...SHARED },
    ]);
    for (const options of [
      { staged: true, base: made.base },
      { staged: true, head: "HEAD" },
    ])
      await expect(
        runCommand({ ...options, workspaceRoot: made.root }),
      ).rejects.toThrow("--staged judges the index against HEAD");
    await expect(runCommand({ workspaceRoot: made.root })).rejects.toThrow(
      "pass --base <ref> or --staged",
    );
  });
});
