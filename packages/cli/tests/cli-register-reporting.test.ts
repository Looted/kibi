import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { GitRequired, InputError, OperationError } from "../src/cli-errors.js";
import * as jsonCommand from "../src/cli-json-command.js";
import * as registerJson from "../src/cli-register-json.js";
import {
  registerReportingCommands,
  runChangedCheck,
} from "../src/cli-register-reporting.js";
import * as checkCertificates from "../src/commands/check-certificates.js";
import * as checkDiff from "../src/commands/check-diff.js";
import * as checkGenerated from "../src/commands/check-generated.js";
import * as check from "../src/commands/check.js";
import * as coverage from "../src/commands/coverage.js";
import * as deriveTestPlan from "../src/commands/derive-test-plan.js";
import * as gaps from "../src/commands/gaps.js";
import * as graph from "../src/commands/graph.js";
import * as report from "../src/commands/report.js";
import * as signoff from "../src/commands/signoff.js";
import * as kbDependency from "../src/dependencies/kb-dependency-cli.js";
import * as baseRangeCheck from "../src/traceability/base-range-check.js";
import * as changedIndex from "../src/traceability/changed-index.js";
import * as usageTelemetry from "../src/usage-telemetry.js";
import {
  goldenSurface,
  plainCalls,
  programWith,
  stubExports,
} from "./helpers/command-surface.js";

const restores: Array<() => void> = [];
afterEach(() => {
  for (const restore of restores.splice(0)) restore();
  process.exitCode = 0;
});

function stub(
  module: Record<string, unknown>,
  name: string,
  result: unknown = undefined,
) {
  const stubbed = stubExports(module, [name], result);
  restores.push(stubbed.restore);
  return stubbed.spies[name] as Parameters<typeof plainCalls>[0];
}

const run = (...args: string[]) =>
  programWith(registerReportingCommands).parseAsync(args, { from: "user" });

describe("registerReportingCommands", () => {
  test("registers the documented command surface", () => {
    const { actual, expected } = goldenSurface(
      "reporting",
      registerReportingCommands,
    );
    expect(actual).toStrictEqual(expected);
  });

  test("check-generated and check-diff set the exit code", async () => {
    const generated = stub(checkGenerated, "checkGeneratedManifests", {
      exitCode: 3,
    });
    await run("check-generated", "--staged", "--changed-only");
    expect(plainCalls(generated)).toStrictEqual([
      [{ staged: true, changedOnly: true }],
    ]);
    expect(process.exitCode).toBe(3);
    const diff = stub(checkDiff, "checkDiffCommand", { exitCode: 4 });
    await run("check-diff");
    expect(diff.mock.calls.length).toBe(1);
    expect(process.exitCode).toBe(4);
  });

  test("derive-test-plan passes its options, unless the --kb scope is refused", async () => {
    const derive = stub(deriveTestPlan, "deriveTestPlanCommand", {
      exitCode: 5,
    });
    await run("derive-test-plan", "REQ-1", "--uncovered-only");
    expect(plainCalls(derive)).toStrictEqual([
      [
        "REQ-1",
        { lang: "typescript", limit: "12", offset: "0", uncoveredOnly: true },
      ],
    ]);
    expect(process.exitCode).toBe(5);
    const scope = spyOn(kbDependency, "applyKbOption").mockImplementation(
      () => false,
    );
    restores.push(() => scope.mockRestore());
    await run("derive-test-plan", "REQ-1", "--kb", "dep");
    expect(derive.mock.calls).toHaveLength(1);
    expect(process.exitCode).toBe(1);
  });

  test("report and signoff pass their options", async () => {
    const reportSpy = stub(report, "reportCommand");
    const signoffSpy = stub(signoff, "signoffCommand");
    await run("report");
    await run("signoff", "--staged");
    expect(plainCalls(reportSpy)).toStrictEqual([
      [{ output: "kibi-report", open: false, limit: "10000" }],
    ]);
    expect(plainCalls(signoffSpy)).toStrictEqual([
      [{ staged: true, open: false, proof: true }],
    ]);
  });

  test("signoff --approve records the approvals and shows no view", async () => {
    const signoffSpy = stub(signoff, "signoffCommand");
    const approveSpy = stub(signoff, "approveDecisionsCommand", []);
    await run("signoff", "--approve", "-");
    expect(plainCalls(approveSpy)).toStrictEqual([["-"]]);
    expect(signoffSpy.mock.calls.length).toBe(0);
  });

  test("signoff --assume records the assumptions and shows no view", async () => {
    const signoffSpy = stub(signoff, "signoffCommand");
    const assumeSpy = stub(signoff, "assumeDecisionsCommand", []);
    await run("signoff", "--assume", "-");
    expect(plainCalls(assumeSpy)).toStrictEqual([["-"]]);
    expect(signoffSpy.mock.calls.length).toBe(0);
  });

  test("find-gaps, coverage and graph take the human path or the JSON route", async () => {
    const gapsSpy = stub(gaps, "gapsCommand");
    const coverageSpy = stub(coverage, "coverageCommand");
    const graphSpy = stub(graph, "graphCommand");
    const json = stub(jsonCommand, "runJsonInvocation");
    await run("gaps", "req");
    await run("find-gaps", "req", "--input", "-");
    await run("coverage");
    await run("coverage", "--input", "-");
    await run("graph");
    await run("graph", "--input", "g.json");
    expect(plainCalls(gapsSpy)).toStrictEqual([
      ["req", { limit: "100", offset: "0", format: "table" }],
    ]);
    expect(coverageSpy.mock.calls.length).toBe(1);
    expect(graphSpy.mock.calls.length).toBe(1);
    expect(plainCalls(json)).toStrictEqual([
      [
        {
          operationName: "kb_find_gaps",
          inputPath: "-",
          command: "<command find-gaps>",
          positionals: [{ name: "type", value: "req" }],
        },
      ],
      [
        {
          operationName: "kb_coverage",
          inputPath: "-",
          command: "<command coverage>",
        },
      ],
      [
        {
          operationName: "kb_graph",
          inputPath: "g.json",
          command: "<command graph>",
        },
      ],
    ]);
  });

  test("find-gaps, coverage and graph stop when the --kb scope is refused", async () => {
    const scope = spyOn(kbDependency, "applyKbOption").mockImplementation(
      () => false,
    );
    restores.push(() => scope.mockRestore());
    const gapsSpy = stub(gaps, "gapsCommand");
    const coverageSpy = stub(coverage, "coverageCommand");
    const graphSpy = stub(graph, "graphCommand");
    const json = stub(jsonCommand, "runJsonInvocation");
    await run("gaps", "req", "--kb", "dep");
    await run("coverage", "--kb", "dep", "--input", "-");
    await run("graph", "--kb", "dep");
    expect(scope.mock.calls.length).toBe(3);
    expect(gapsSpy.mock.calls.length).toBe(0);
    expect(coverageSpy.mock.calls.length).toBe(0);
    expect(graphSpy.mock.calls.length).toBe(0);
    expect(json.mock.calls.length).toBe(0);
  });

  test("find-gaps, coverage, graph and check print their input schema on --schema", async () => {
    const schemaSpy = stub(registerJson, "printOperationInputSchema");
    const scope = spyOn(kbDependency, "applyKbOption").mockImplementation(
      () => false,
    );
    restores.push(() => scope.mockRestore());
    const gapsSpy = stub(gaps, "gapsCommand");
    const coverageSpy = stub(coverage, "coverageCommand");
    const graphSpy = stub(graph, "graphCommand");
    const checkSpy = stub(check, "checkCommand");
    const json = stub(jsonCommand, "runJsonInvocation");

    await run("find-gaps", "--schema");
    await run("gaps", "--schema");
    await run("coverage", "--schema");
    await run("graph", "--schema");
    await run("check", "--schema");

    expect(plainCalls(schemaSpy)).toStrictEqual([
      ["kb_find_gaps"],
      ["kb_find_gaps"],
      ["kb_coverage"],
      ["kb_graph"],
      ["kb_check"],
    ]);
    expect(scope.mock.calls.length).toBe(0);
    expect(gapsSpy.mock.calls.length).toBe(0);
    expect(coverageSpy.mock.calls.length).toBe(0);
    expect(graphSpy.mock.calls.length).toBe(0);
    expect(checkSpy.mock.calls.length).toBe(0);
    expect(json.mock.calls.length).toBe(0);
  });

  test("--json resolves to format: json on find-gaps, signoff, coverage, graph and check", async () => {
    const gapsSpy = stub(gaps, "gapsCommand");
    const signoffSpy = stub(signoff, "signoffCommand");
    const coverageSpy = stub(coverage, "coverageCommand");
    const graphSpy = stub(graph, "graphCommand");
    const checkSpy = stub(check, "checkCommand", { exitCode: 0 });
    const recheckSpy = stub(checkCertificates, "checkCertificatesCommand", {
      exitCode: 0,
    });

    await run("find-gaps", "req", "--json");
    await run("signoff", "--staged", "--json");
    await run("coverage", "--json");
    await run("graph", "--from", "REQ-1", "--json");
    await run("check", "--json");
    await run("check", "--certificates", "b.json", "--json");

    expect(plainCalls(gapsSpy)).toStrictEqual([
      ["req", { limit: "100", offset: "0", format: "json" }],
    ]);
    expect(plainCalls(signoffSpy)).toStrictEqual([
      [{ staged: true, open: false, proof: true, format: "json" }],
    ]);
    expect(plainCalls(coverageSpy)).toStrictEqual([
      [expect.objectContaining({ format: "json" })],
    ]);
    expect(
      (coverageSpy.mock.calls[0]?.[0] as Record<string, unknown>).json,
    ).toBeUndefined();
    expect(plainCalls(graphSpy)).toStrictEqual([
      [expect.objectContaining({ from: "REQ-1", format: "json" })],
    ]);
    expect(
      (graphSpy.mock.calls[0]?.[0] as Record<string, unknown>).json,
    ).toBeUndefined();
    expect(plainCalls(checkSpy)).toStrictEqual([
      [{ minLinks: "1", format: "json" }],
    ]);
    expect(plainCalls(recheckSpy)).toStrictEqual([
      [{ certificates: "b.json", json: true }],
    ]);
  });
});

describe("kibi check", () => {
  test("--input takes the JSON route and leaves the exit code", async () => {
    const checkSpy = stub(check, "checkCommand", { exitCode: 9 });
    const json = stub(jsonCommand, "runJsonInvocation");
    await run("check", "--input", "-");
    expect(plainCalls(json)).toStrictEqual([
      [
        {
          operationName: "kb_check",
          inputPath: "-",
          command: "<command check>",
        },
      ],
    ]);
    expect(checkSpy.mock.calls.length).toBe(0);
    expect(process.exitCode).toBe(0);
  });

  test("runs the check with its options and sets the exit code", async () => {
    const checkSpy = stub(check, "checkCommand", { exitCode: 2 });
    const write = stub(checkCertificates, "writeCertificates");
    await run("check", "--rules", "a,b");
    await run("check", "--staged");
    expect(plainCalls(checkSpy)).toStrictEqual([
      [{ rules: "a,b", minLinks: "1", format: "text" }],
      [{ staged: true, minLinks: "1", format: "text" }],
    ]);
    expect(write.mock.calls.length).toBe(0);
    expect(process.exitCode).toBe(2);
  });

  test("--changed runs the generated-manifest check, as the hook does, and fails when it fails", async () => {
    const checkSpy = stub(check, "checkCommand", { exitCode: 0 });
    const generated = stub(checkGenerated, "checkGeneratedManifests", {
      exitCode: 0,
    });
    const wrap = spyOn(changedIndex, "withChangedIndex").mockImplementation(
      (async (_root: string, _paths: unknown, fn: () => Promise<unknown>) =>
        fn()) as never,
    );
    restores.push(() => wrap.mockRestore());
    await run("check", "--changed");
    expect(process.exitCode).toBe(0);
    (
      generated as unknown as { mockImplementation: (fn: unknown) => void }
    ).mockImplementation(async () => ({ exitCode: 1 }));
    await run("check", "--changed", "--format", "json");
    expect(process.exitCode).toBe(1);
    expect(plainCalls(generated)).toStrictEqual([
      [{ changedOnly: true, quiet: true }],
      [{ changedOnly: true, quiet: true }],
    ]);
    // The staged check still runs, so its findings are listed too.
    expect(checkSpy.mock.calls.length).toBe(2);
  });

  test("--changed names the code of a path it cannot judge", async () => {
    const wrap = spyOn(changedIndex, "withChangedIndex").mockImplementation(
      (async () => {
        throw new InputError("VALIDATION_FAILED", "nope.ts is untracked");
      }) as never,
    );
    restores.push(() => wrap.mockRestore());
    const errors = spyOn(console, "error").mockImplementation(() => {});
    restores.push(() => errors.mockRestore());
    await run("check", "--changed", "nope.ts", "--format", "json");
    expect(errors.mock.calls).toStrictEqual([
      ["Error [VALIDATION_FAILED]: nope.ts is untracked"],
    ]);
    expect(process.exitCode).toBe(1);
    // A workspace without a usable Git is named by its code too.
    errors.mockClear();
    wrap.mockImplementation((async () => {
      throw new GitRequired("kibi check --changed needs a Git repository");
    }) as never);
    await run("check", "--changed");
    wrap.mockImplementation((async () => {
      throw new OperationError("GIT_NOT_AVAILABLE", "Install Git.", false);
    }) as never);
    await run("check", "--changed");
    expect(errors.mock.calls).toStrictEqual([
      ["Error [GIT_REQUIRED]: kibi check --changed needs a Git repository"],
      ["Error [GIT_NOT_AVAILABLE]: Install Git."],
    ]);
    expect(process.exitCode).toBe(1);
    // Anything else is not a refusal and still surfaces.
    wrap.mockImplementation((async () => {
      throw new Error("boom");
    }) as never);
    await expect(run("check", "--changed")).rejects.toThrow("boom");
  });

  test("--changed outside a Git repository refuses without building an index", async () => {
    const wrap = spyOn(changedIndex, "withChangedIndex");
    restores.push(() => wrap.mockRestore());
    const previous = process.cwd();
    const plain = mkdtempSync(path.join(tmpdir(), "kibi-no-git-"));
    const saved = { ...process.env };
    // A parent directory's repository must not count as this workspace.
    process.env.GIT_CEILING_DIRECTORIES = path.dirname(plain);
    process.chdir(plain);
    const errors = spyOn(console, "error").mockImplementation(() => {});
    restores.push(() => errors.mockRestore());
    try {
      await run("check", "--changed", "a.ts");
    } finally {
      process.chdir(previous);
      rmSync(plain, { recursive: true, force: true });
      process.env.GIT_CEILING_DIRECTORIES = saved.GIT_CEILING_DIRECTORIES;
      if (saved.GIT_CEILING_DIRECTORIES === undefined)
        Reflect.deleteProperty(process.env, "GIT_CEILING_DIRECTORIES");
    }
    expect(process.exitCode).toBe(1);
    expect(wrap.mock.calls.length).toBe(0);
    expect(String(errors.mock.calls[0]?.[0])).toStartWith(
      "Error [GIT_REQUIRED]: kibi check --changed needs a Git repository: ",
    );
  });

  test("--changed --base judges the commit range as one staged commit, not the working tree", async () => {
    const generated = stub(checkGenerated, "checkGeneratedManifests", {
      exitCode: 0,
    });
    const checkSpy = stub(check, "checkCommand", { exitCode: 1 });
    const index = spyOn(changedIndex, "withChangedIndex");
    restores.push(() => index.mockRestore());
    const seen: unknown[] = [];
    const range = spyOn(baseRangeCheck, "withBaseRange").mockImplementation(
      (async (root: string, base: string, fn: () => Promise<unknown>) => {
        seen.push([root, base]);
        return fn();
      }) as never,
    );
    restores.push(() => range.mockRestore());
    await run("check", "--changed", "--base", "origin/develop", "--json");
    expect(seen).toStrictEqual([[process.cwd(), "origin/develop"]]);
    expect(index.mock.calls.length).toBe(0);
    expect(plainCalls(generated)).toStrictEqual([
      [{ changedOnly: true, quiet: true }],
    ]);
    expect(plainCalls(checkSpy)).toStrictEqual([
      [{ minLinks: "1", format: "json", staged: true }],
    ]);
    expect(process.exitCode).toBe(1);
  });

  test("--changed --base passes when both the generated-manifest and the staged check do", async () => {
    stub(checkGenerated, "checkGeneratedManifests", { exitCode: 0 });
    stub(check, "checkCommand", { exitCode: 0 });
    const range = spyOn(baseRangeCheck, "withBaseRange").mockImplementation(
      (async (_root: string, _base: string, fn: () => Promise<unknown>) =>
        fn()) as never,
    );
    restores.push(() => range.mockRestore());
    await run("check", "--changed", "--base", "main");
    expect(process.exitCode).toBe(0);
  });

  test("an empty path list with --base judges the whole range, as no list does", async () => {
    stub(checkGenerated, "checkGeneratedManifests", { exitCode: 0 });
    stub(check, "checkCommand", { exitCode: 0 });
    const range = spyOn(baseRangeCheck, "withBaseRange").mockImplementation(
      (async (_root: string, _base: string, fn: () => Promise<unknown>) =>
        fn()) as never,
    );
    restores.push(() => range.mockRestore());
    const errors = spyOn(console, "error").mockImplementation(() => {});
    restores.push(() => errors.mockRestore());
    const result = await runChangedCheck(
      [],
      { minLinks: "1", format: "json" } as never,
      "main",
    );
    expect(result).toStrictEqual({ exitCode: 0 });
    expect(range.mock.calls.length).toBe(1);
    expect(errors.mock.calls).toStrictEqual([]);
  });

  test("--changed --base fails when the generated-manifest check does", async () => {
    stub(checkGenerated, "checkGeneratedManifests", { exitCode: 1 });
    stub(check, "checkCommand", { exitCode: 0 });
    const range = spyOn(baseRangeCheck, "withBaseRange").mockImplementation(
      (async (_root: string, _base: string, fn: () => Promise<unknown>) =>
        fn()) as never,
    );
    restores.push(() => range.mockRestore());
    await run("check", "--changed", "--base", "main");
    expect(process.exitCode).toBe(1);
  });

  test("--changed --base names the code of a range it cannot judge", async () => {
    const range = spyOn(baseRangeCheck, "withBaseRange").mockImplementation(
      (async () => {
        throw new InputError("VALIDATION_FAILED", "no common history");
      }) as never,
    );
    restores.push(() => range.mockRestore());
    const errors = spyOn(console, "error").mockImplementation(() => {});
    restores.push(() => errors.mockRestore());
    const noted = spyOn(usageTelemetry, "noteCliErrorCategory");
    restores.push(() => noted.mockRestore());
    await run("check", "--changed", "--base", "main", "--json");
    expect(errors.mock.calls).toStrictEqual([
      ["Error [VALIDATION_FAILED]: no common history"],
    ]);
    expect(noted.mock.calls).toStrictEqual([["VALIDATION_FAILED"]]);
    expect(process.exitCode).toBe(1);
  });

  test("--base cannot be limited to paths, and needs --changed", async () => {
    const range = spyOn(baseRangeCheck, "withBaseRange");
    restores.push(() => range.mockRestore());
    const errors = spyOn(console, "error").mockImplementation(() => {});
    restores.push(() => errors.mockRestore());
    await run("check", "--changed", "a.ts", "--base", "main");
    expect(errors.mock.calls).toStrictEqual([
      [
        "Error [VALIDATION_FAILED]: check --changed --base judges the whole commit range; it cannot be limited to paths.",
      ],
    ]);
    expect(process.exitCode).toBe(1);
    expect(range.mock.calls.length).toBe(0);
    await expect(run("check", "--base", "main")).rejects.toThrow(
      "check: --base names the commit range --changed judges",
    );
  });

  test("--changed runs the staged check over the changed index", async () => {
    stub(checkGenerated, "checkGeneratedManifests", { exitCode: 0 });
    const checkSpy = stub(check, "checkCommand", { exitCode: 1 });
    const seen: unknown[] = [];
    const wrap = spyOn(changedIndex, "withChangedIndex").mockImplementation(
      (async (root: string, paths: unknown, fn: () => Promise<unknown>) => {
        seen.push([root, paths]);
        return fn();
      }) as never,
    );
    restores.push(() => wrap.mockRestore());
    await run("check", "--changed");
    await run("check", "--changed", "a.ts", "b.ts", "--format", "json");
    expect(seen).toStrictEqual([
      [process.cwd(), undefined],
      [process.cwd(), ["a.ts", "b.ts"]],
    ]);
    expect(plainCalls(checkSpy)).toStrictEqual([
      [{ minLinks: "1", format: "text", staged: true }],
      [{ minLinks: "1", format: "json", staged: true }],
    ]);
    expect(process.exitCode).toBe(1);
  });

  test("--write-certificates saves the bundle after the check", async () => {
    const checkSpy = stub(check, "checkCommand", { exitCode: 0 });
    const write = stub(checkCertificates, "writeCertificates", {
      certificates: 12,
      path: "/abs/bundle.json",
    });
    const stderr: string[] = [];
    const spy = spyOn(process.stderr, "write").mockImplementation(
      (chunk: unknown) => {
        stderr.push(String(chunk));
        return true;
      },
    );
    try {
      await run("check", "--write-certificates", "bundle.json");
    } finally {
      spy.mockRestore();
    }
    expect(plainCalls(checkSpy)).toStrictEqual([
      [{ minLinks: "1", format: "text" }],
    ]);
    expect(plainCalls(write)).toStrictEqual([["bundle.json"]]);
    expect(stderr).toStrictEqual([
      "Saved 12 certificate(s) to /abs/bundle.json\n",
    ]);
  });

  test("--certificates re-checks a saved bundle only", async () => {
    const checkSpy = stub(check, "checkCommand");
    const recheck = stub(checkCertificates, "checkCertificatesCommand", {
      exitCode: 6,
    });
    await run("check", "--certificates", "b.json");
    await run("check", "--certificates", "b.json", "--format", "json");
    expect(plainCalls(recheck)).toStrictEqual([
      [{ certificates: "b.json", json: false }],
      [{ certificates: "b.json", json: true }],
    ]);
    expect(checkSpy.mock.calls.length).toBe(0);
    expect(process.exitCode).toBe(6);
  });

  test("refuses option combinations it cannot honour", async () => {
    const checkSpy = stub(check, "checkCommand");
    const recheck = stub(checkCertificates, "checkCertificatesCommand");
    const certificatesOnly = new Error(
      "check: --certificates only re-checks a saved bundle; it cannot be combined with --write-certificates, --staged or --rules",
    );
    for (const extra of [
      ["--write-certificates", "w.json"],
      ["--staged"],
      ["--rules", "a"],
    ])
      await expect(
        run("check", "--certificates", "b.json", ...extra),
      ).rejects.toThrow(certificatesOnly);
    for (const extra of [["--staged"], ["--changed"], ["--changed", "a.ts"]])
      await expect(
        run("check", "--write-certificates", "w.json", ...extra),
      ).rejects.toThrow(
        new Error(
          "check: --write-certificates saves the full KB's bundle; it cannot be combined with --staged or --changed",
        ),
      );
    await expect(
      run("check", "--certificates", "b.json", "--changed"),
    ).rejects.toThrow(certificatesOnly);
    expect(checkSpy.mock.calls.length).toBe(0);
    expect(recheck.mock.calls.length).toBe(0);
  });
});
