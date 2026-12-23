import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { checkDiffCommand } from "../../src/commands/check-diff.js";
import * as maintenance from "../../src/plugins/maintenance-source-analysis.js";
import * as sourceChange from "../../src/plugins/source-change-analysis.js";
import * as siblingRange from "../../src/public/impact/sibling-rules-range.js";
import * as snapshotModule from "../../src/traceability/git-change-snapshot.js";
import * as evaluator from "../../src/traceability/impact-evaluator.js";
import * as prDiff from "../../src/traceability/impact-pr-diff.js";
import * as trusted from "../../src/traceability/trusted-pr-event.js";
import { finishCliTelemetry } from "../../src/usage-telemetry.js";
import * as boundary from "../../src/vcs/git-boundary.js";

// A refusal notes its category for the exit event; drain it as the CLI's
// exit does, so it never reaches the next test file in this process.
afterEach(async () => {
  await finishCliTelemetry({
    commandPath: undefined,
    packageVersion: "0.0.0",
    startedAt: new Date(),
    exitCode: 0,
  });
});

const event = {
  repository: "owner/repo",
  targetRef: "refs/heads/main",
  targetCommit: "t1",
  targetTree: "tt1",
  headCommit: "h1",
  headTree: "ht1",
  mergeBaseCommit: "m1",
  mergeBaseTree: "mt1",
};

afterEach(() => {
  mock.restore();
});

function stubPipeline(inventory: unknown[], passed = true) {
  // The fake workspace stands in for a repository.
  spyOn(boundary, "refuseWithoutGit").mockReturnValue(null);
  const events = [event, event];
  spyOn(trusted, "resolveTrustedPullRequestSnapshot").mockImplementation(
    () => (events.shift() ?? { ...event, headCommit: "moved" }) as never,
  );
  spyOn(snapshotModule, "captureDiffSnapshot").mockReturnValue({
    inventory,
  } as never);
  spyOn(prDiff, "assertTrustedPullRequestBaseline").mockReturnValue(
    undefined as never,
  );
  spyOn(maintenance, "readSnapshotSourceConfig").mockReturnValue({} as never);
  spyOn(maintenance, "fingerprintMaintenanceSourceSet").mockReturnValue(
    "providers" as never,
  );
  spyOn(maintenance, "createMaintenanceSourceAnalysisService").mockReturnValue(
    {} as never,
  );
  spyOn(sourceChange, "analyzeSourceChanges").mockResolvedValue([] as never);
  spyOn(evaluator, "fingerprintImpactEvaluator").mockReturnValue(
    "evaluator" as never,
  );
  spyOn(siblingRange, "assertRangeSiblingRules").mockResolvedValue(undefined);
  spyOn(evaluator, "evaluateImpactReview").mockReturnValue({
    passed,
    diagnostics: [{ code: "IMPACT_X", message: "needs review" }],
    scopeFingerprint: "scope",
    reviewerAuthority: "owner",
  } as never);
  return events;
}

function captureLog(): string[] {
  const logs: string[] = [];
  spyOn(console, "log").mockImplementation((...args: unknown[]) => {
    logs.push(args.join(" "));
  });
  return logs;
}

describe("checkDiffCommand", () => {
  test("outside a Git repository it is refused before reading any event", async () => {
    const refusal = spyOn(boundary, "refuseWithoutGit").mockReturnValue({
      exitCode: 1,
    });
    const read = spyOn(trusted, "resolveTrustedPullRequestSnapshot");
    expect(await checkDiffCommand("/ws")).toStrictEqual({ exitCode: 1 });
    expect(refusal).toHaveBeenCalledWith(
      "/ws",
      "check_diff",
      "kibi check-diff",
    );
    expect(read).not.toHaveBeenCalled();
  });

  test("reports the evaluated scope when a non-empty diff passes", async () => {
    stubPipeline([{ path: "src/a.ts" }]);
    const logs = captureLog();
    expect(await checkDiffCommand("/ws")).toStrictEqual({ exitCode: 0 });
    expect(logs).toStrictEqual([
      JSON.stringify({
        status: "passed",
        ...event,
        scopeFingerprint: "scope",
        reviewerAuthority: "owner",
      }),
    ]);
  });

  test("fails with the evaluator diagnostics", async () => {
    stubPipeline([{ path: "src/a.ts" }], false);
    await expect(checkDiffCommand("/ws")).rejects.toThrow(
      "IMPACT_X: needs review",
    );
  });

  test("refuses when the event changes during a non-empty evaluation", async () => {
    const events = stubPipeline([{ path: "src/a.ts" }]);
    events.pop();
    await expect(checkDiffCommand("/ws")).rejects.toThrow(
      "Verified PR event or Git ancestry changed during impact evaluation",
    );
  });

  test("refuses when the event changes during an empty evaluation", async () => {
    const events = stubPipeline([]);
    events.pop();
    await expect(checkDiffCommand("/ws")).rejects.toThrow(
      "Verified PR event or Git ancestry changed during impact evaluation",
    );
  });

  test("refuses an untrusted baseline before analysing anything", async () => {
    stubPipeline([{ path: "src/a.ts" }]);
    spyOn(prDiff, "assertTrustedPullRequestBaseline").mockImplementation(() => {
      throw new Error("baseline not trusted");
    });
    await expect(checkDiffCommand("/ws")).rejects.toThrow(
      "baseline not trusted",
    );
    expect(sourceChange.analyzeSourceChanges).not.toHaveBeenCalled();
  });

  test("evaluates the snapshot with the provider, evaluator and analyses", async () => {
    stubPipeline([{ path: "src/a.ts" }]);
    captureLog();
    const analyses = [{ path: "src/a.ts", kind: "changed" }];
    spyOn(sourceChange, "analyzeSourceChanges").mockResolvedValue(
      analyses as never,
    );
    await checkDiffCommand("/ws");
    expect(evaluator.evaluateImpactReview).toHaveBeenCalledWith(
      { inventory: [{ path: "src/a.ts" }] } as never,
      {
        providerSetFingerprint: "providers",
        evaluatorFingerprint: "evaluator",
        analyses,
      } as never,
    );
  });

  test("joins every diagnostic on its own line", async () => {
    stubPipeline([{ path: "src/a.ts" }], false);
    spyOn(evaluator, "evaluateImpactReview").mockReturnValue({
      passed: false,
      diagnostics: [
        { code: "IMPACT_X", message: "needs review" },
        { code: "IMPACT_Y", message: "stale" },
      ],
    } as never);
    await expect(checkDiffCommand("/ws")).rejects.toThrow(
      "IMPACT_X: needs review\nIMPACT_Y: stale",
    );
  });

  test("refuses a passing impact review when the range leaves a sibling rule unreviewed", async () => {
    stubPipeline([{ path: "src/a.ts" }]);
    captureLog();
    spyOn(siblingRange, "assertRangeSiblingRules").mockRejectedValue(
      new Error("sibling_rule_unreviewed: bulk needs a verdict"),
    );
    await expect(checkDiffCommand("/ws")).rejects.toThrow(
      "sibling_rule_unreviewed",
    );
  });
});
