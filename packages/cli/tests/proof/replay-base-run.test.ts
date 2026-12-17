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

type RunContext = { call: number; onHead: boolean };

/** A run that fails on the base version of the test and passes on head's. */
const failsOld =
  (over: Partial<ReplayRunOutput> = {}) =>
  (_input: unknown, ctx: RunContext): ReplayRunOutput =>
    ctx.onHead ? ran() : ran({ exitCode: 1, ...over });

function harness(
  run: (
    input: { testId: string; testFiles: readonly string[] },
    ctx: RunContext,
  ) => ReplayRunOutput,
  loaded: LoadedProofIntegrations = integrations(),
  failRestore?: string,
  sources: { base: string; head: string } = { base: "", head: "" },
) {
  const events: string[] = [];
  let call = 0;
  let onHead = false;
  const deps: ReplayRunDeps = {
    integrations: loaded,
    restoreBase: (target) => {
      if (target.path === failRestore) throw new Error("no such blob");
      onHead = false;
      events.push(`base ${target.path}`);
    },
    restoreHead: (target) => {
      onHead = true;
      events.push(`head ${target.path}`);
    },
    readSources: () => sources,
    run: async (input) => {
      events.push(`run ${input.testId}`);
      call += 1;
      return run(input, { call, onHead });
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
        verdict: "passes",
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
    const { deps } = harness(failsOld({ output: "1 fail" }));
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({
      outcome: "fails",
      verdict: "behaviour_changed",
      attempts: 2,
      control: "passes",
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
    const { deps } = harness(failsOld({ report }));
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
    const failing = harness(failsOld({ report }));
    const [kept] = await replayCandidates([candidate()], failing.deps);
    expect(kept).toMatchObject({ outcome: "fails" });
  });

  test("an unusable report falls back to the exit code", async () => {
    const { deps } = harness(failsOld({ report: { nope: 1 } }));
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
    const { deps } = harness(failsOld({ exitCode: 0, report }));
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

  test("a failure that passes on the retry passes, and the retry is counted", async () => {
    const { deps, events } = harness((_input, ctx) =>
      ctx.call === 1 ? ran({ exitCode: 1, output: "1 fail" }) : ran(),
    );
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({
      outcome: "passes",
      verdict: "passes",
      attempts: 2,
    });
    expect(result).not.toHaveProperty("control");
    expect(events.filter((event) => event.startsWith("run"))).toHaveLength(2);
  });

  test("an environment error is retried and stays not runnable when it repeats", async () => {
    const { deps } = harness(() =>
      ran({ exitCode: 1, output: "Error: ENOENT: no such file or directory" }),
    );
    const messages: string[] = [];
    const [result] = await replayCandidates([candidate()], deps, (message) =>
      messages.push(message),
    );
    expect(result).toMatchObject({
      outcome: "not_runnable",
      verdict: "not_runnable",
      reasonCode: "environment_error",
      attempts: 2,
    });
    expect(messages).toContain("retrying TEST-a");
  });

  test("a timeout or a build error is not retried", async () => {
    const timed = harness(() => ran({ exitCode: 143, timedOut: true }));
    const [first] = await replayCandidates([candidate()], timed.deps);
    expect(first).not.toHaveProperty("attempts");
    const built = harness(() =>
      ran({ exitCode: 1, output: "Cannot find module './gone'" }),
    );
    const [second] = await replayCandidates([candidate()], built.deps);
    expect(second).toMatchObject({ reasonCode: "build_or_load_error" });
    expect(second).not.toHaveProperty("attempts");
  });

  test("a head test that also fails means the replay tree is broken", async () => {
    const { deps, events } = harness(() => ran({ exitCode: 1 }));
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({
      outcome: "not_runnable",
      verdict: "not_runnable",
      reasonCode: "replay_env_broken",
      reason: "the head version of the test also fails in the replay tree",
      control: "fails",
      attempts: 2,
    });
    expect(result).not.toHaveProperty("checks");
    expect(events.filter((event) => event.startsWith("run"))).toHaveLength(3);
  });

  test("a head test that cannot run also breaks the replay tree", async () => {
    const { deps } = harness((_input, ctx) =>
      ctx.onHead
        ? ran({ exitCode: 143, timedOut: true })
        : ran({ exitCode: 1 }),
    );
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({
      reasonCode: "replay_env_broken",
      control: "not_runnable",
      reason:
        "the head version of the test also cannot run in the replay tree (the run timed out)",
    });
  });

  test("a failure on a restated requirement is an expected change", async () => {
    const { deps } = harness(failsOld());
    const [result] = await replayCandidates(
      [candidate({ restatedRequirementIds: ["REQ-a"] })],
      deps,
    );
    expect(result).toMatchObject({
      outcome: "fails",
      verdict: "expected_change",
    });
    const retired = await replayCandidates(
      [candidate({ retiredRequirementIds: ["REQ-old"] })],
      harness(failsOld()).deps,
    );
    expect(retired[0]).toMatchObject({
      verdict: "expected_change",
      retiredRequirementIds: ["REQ-old"],
    });
  });

  test("a failure with lost checks in the head test is a possible weakening", async () => {
    const { deps } = harness(failsOld(), integrations(), undefined, {
      base: 'test("a", () => { expect(1).toBe(1); expect(2).toBe(2); });',
      head: 'test("a", () => { expect(1).toBe(1); });',
    });
    const [result] = await replayCandidates([candidate()], deps);
    expect(result).toMatchObject({
      verdict: "possible_weakening",
      checks: { weakened: true, baseChecks: 4, headChecks: 2 },
    });
  });

  test("restores the companion files with the test and puts them back", async () => {
    const { deps, events } = harness(() => ran());
    await replayCandidates(
      [candidate({ companionFiles: [file("proof/steps/TEST-a.json")] })],
      deps,
    );
    expect(events).toStrictEqual([
      "base tests/a.ts",
      "base tests/b.ts",
      "base proof/steps/TEST-a.json",
      "run TEST-a",
      "head tests/a.ts",
      "head tests/b.ts",
      "head proof/steps/TEST-a.json",
    ]);
  });
});
