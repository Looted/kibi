import { describe, expect, test } from "bun:test";
import type { ReplayCandidate } from "../../src/operations/proof/replay-base.js";
import {
  type ReplayRunDeps,
  type ReplayRunOutput,
  replayCandidates,
} from "../../src/operations/proof/replay-base-run.js";
import type { LoadedProofIntegrations } from "../../src/proof/integrations.js";

const file = (path: string, deleted = false) => ({
  path,
  basePath: path,
  deleted,
});

const candidate = (over: Partial<ReplayCandidate> = {}): ReplayCandidate => ({
  testId: "TEST-a",
  requirementIds: ["REQ-a"],
  integration: "self-proof",
  testFiles: [file("tests/a.ts"), file("tests/b.ts")],
  codeFiles: ["src/a.ts"],
  ...over,
});

const integrations = (producer = "command"): LoadedProofIntegrations => ({
  available: true,
  integrations: {
    version: "kibi.proof-integration.v1",
    integrations: [
      { id: "self-proof", producer, command: ["node", "run.mjs"] },
    ],
  },
});

const ran = (over: Partial<ReplayRunOutput> = {}): ReplayRunOutput => ({
  exitCode: 0,
  timedOut: false,
  output: "",
  durationMs: 5,
  ...over,
});

function harness(
  run: (input: {
    testId: string;
    testFiles: readonly string[];
  }) => ReplayRunOutput,
  loaded: LoadedProofIntegrations = integrations(),
  failRestore?: string,
) {
  const events: string[] = [];
  const deps: ReplayRunDeps = {
    integrations: loaded,
    restoreBase: (target) => {
      if (target.path === failRestore) throw new Error("no such blob");
      events.push(`base ${target.path}`);
    },
    restoreHead: (target) => {
      events.push(`head ${target.path}`);
    },
    run: async (input) => {
      events.push(`run ${input.testId}`);
      return run(input);
    },
  };
  return { deps, events };
}

describe("replayCandidates", () => {
  test("restores base, runs the test, then puts head back", async () => {
    const { deps, events } = harness(() => ran());
    const messages: string[] = [];
    const results = await replayCandidates([candidate()], deps, (message) =>
      messages.push(message),
    );
    expect(events).toStrictEqual([
      "base tests/a.ts",
      "base tests/b.ts",
      "run TEST-a",
      "head tests/a.ts",
      "head tests/b.ts",
    ]);
    expect(messages).toStrictEqual(["replaying TEST-a (1/1)"]);
    expect(results).toStrictEqual([
      {
        testId: "TEST-a",
        requirementIds: ["REQ-a"],
        integration: "self-proof",
        testFiles: ["tests/a.ts", "tests/b.ts"],
        codeFiles: ["src/a.ts"],
        outcome: "passes",
        exitCode: 0,
        durationMs: 5,
      },
    ]);
  });

  test("carries the restated requirements onto every result", async () => {
    const { deps } = harness(() => ran());
    const restated = { restatedRequirementIds: ["REQ-a"] };
    const results = await replayCandidates(
      [
        candidate(restated),
        candidate({ ...restated, testId: "TEST-2", integration: "other" }),
      ],
      deps,
    );
    expect(
      results.map((result) => result.restatedRequirementIds),
    ).toStrictEqual([["REQ-a"], ["REQ-a"]]);
  });

  test("works without a progress callback", async () => {
    const { deps } = harness(() => ran());
    expect(await replayCandidates([candidate()], deps)).toHaveLength(1);
  });

  test("a failing run fails and keeps the end of its output", async () => {
    const { deps } = harness(() => ran({ exitCode: 1, output: "1 fail" }));
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({
      outcome: "fails",
      exitCode: 1,
      outputTail: "1 fail",
    });
  });

  test("a per-test report names the failing step", async () => {
    const report = {
      version: "kibi.proof-test-report.v1",
      tests: [
        {
          test_id: "TEST-a",
          outcome: "failed",
          steps: [
            {
              step_index: 1,
              command: ["bun", "test"],
              outcome: "failed",
              exit_code: 1,
            },
            {
              step_index: 2,
              command: ["bun", "x"],
              outcome: "timed_out",
              exit_code: null,
            },
          ],
        },
      ],
    };
    const { deps } = harness(() => ran({ exitCode: 1, report }));
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({
      outcome: "fails",
      failedSteps: [
        "step 1 failed (exit 1): bun test",
        "step 2 timed_out: bun x",
      ],
    });
  });

  test("a report that passes the test passes it", async () => {
    const report = {
      version: "kibi.proof-test-report.v1",
      tests: [
        {
          test_id: "TEST-a",
          outcome: "passed",
          steps: [
            {
              step_index: 1,
              command: ["bun", "test"],
              outcome: "passed",
              exit_code: 0,
            },
          ],
        },
      ],
    };
    const { deps } = harness(() => ran({ exitCode: 0, report }));
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({ outcome: "passes" });
    expect(result).not.toHaveProperty("failedSteps");
    // A failing process whose report blames no test keeps the failure.
    const failing = harness(() => ran({ exitCode: 1, report }));
    const [kept] = await replayCandidates([candidate()], failing.deps);
    expect(kept).toMatchObject({ outcome: "fails" });
  });

  test("an unusable report falls back to the exit code", async () => {
    const { deps } = harness(() => ran({ exitCode: 1, report: { nope: 1 } }));
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({ outcome: "fails" });
  });

  test("a report that omits the run's partition falls back to the exit code", async () => {
    const report = {
      version: "kibi.proof-test-report.v1",
      tests: [
        {
          test_id: "TEST-a",
          outcome: "failed",
          steps: [
            { step_index: 1, command: ["x"], outcome: "failed", exit_code: 2 },
          ],
        },
      ],
    };
    const { deps } = harness(() => ran({ exitCode: 0, report }));
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({ outcome: "fails" });
  });

  test("a timeout is not runnable", async () => {
    const { deps } = harness(() => ran({ exitCode: 143, timedOut: true }));
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({
      outcome: "not_runnable",
      reasonCode: "timed_out",
    });
  });

  test("skips tests without a contract, an integration or a command producer", async () => {
    const { deps, events } = harness(() => ran());
    const results = await replayCandidates(
      [
        candidate({ testId: "TEST-1", integration: undefined as never }),
        candidate({ testId: "TEST-2", integration: "other" }),
      ],
      deps,
    );
    expect(
      results.map((result) => [result.testId, result.reasonCode]),
    ).toStrictEqual([
      ["TEST-1", "no_proof_contract"],
      ["TEST-2", "integration_not_configured"],
    ]);
    expect(results[0]).not.toHaveProperty("integration");
    expect(events).toStrictEqual([]);

    const native = harness(() => ran(), integrations("zcode-native"));
    const [skippedNative] = await replayCandidates([candidate()], native.deps);
    expect(skippedNative).toMatchObject({
      outcome: "skipped",
      reasonCode: "producer_unsupported",
      reason:
        "integration 'self-proof' uses the 'zcode-native' producer; only 'command' integrations are replayed",
    });

    const missing = harness(() => ran(), {
      available: false,
      error: "no integrations here",
    });
    const [unavailable] = await replayCandidates([candidate()], missing.deps);
    expect(unavailable).toMatchObject({
      reasonCode: "integration_not_configured",
      reason: "no integrations here",
    });
  });

  test("a file that cannot be restored is not runnable, and head is put back", async () => {
    const { deps, events } = harness(() => ran(), integrations(), "tests/b.ts");
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({
      outcome: "not_runnable",
      reasonCode: "restore_failed",
      reason: "could not restore tests/b.ts from base: no such blob",
    });
    expect(events).toStrictEqual([
      "base tests/a.ts",
      "head tests/a.ts",
      "head tests/b.ts",
    ]);
  });

  test("describes a restore failure that is not an Error", async () => {
    const { deps } = harness(() => ran());
    const results = await replayCandidates([candidate()], {
      ...deps,
      restoreBase: () => {
        throw "boom";
      },
    });
    expect(results[0]?.reason).toBe(
      "could not restore tests/a.ts from base: boom",
    );
  });

  test("puts head back when the run itself throws", async () => {
    const { deps, events } = harness(() => {
      throw new Error("spawn failed");
    });
    await expect(replayCandidates([candidate()], deps)).rejects.toThrow(
      "spawn failed",
    );
    expect(events.slice(-2)).toStrictEqual([
      "head tests/a.ts",
      "head tests/b.ts",
    ]);
  });
});
