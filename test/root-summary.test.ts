import { describe, expect, it } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import {
  BATCH_CONCURRENCY,
  BATCH_TIMEOUT_MINUTES,
  CLI_ENGINE_BATCH_TIMEOUT_MS,
  type SuiteSummary,
  batchConcurrency,
  createCliUnitBatches,
  createIsolateBatches,
  getBatchFailureMessage,
  isCuratedSuiteEntryPoint,
  isolatedUnitBatchEnv,
  listCuratedUnitBatches,
  parseSuiteSummaries,
  runBatch,
} from "./root.test.ts";

// executable_for TEST-root-suite-batch-diagnostics
describe("getBatchFailureMessage", () => {
  it("bounds package-process parallelism", () => {
    expect(BATCH_CONCURRENCY).toBe(2);
    expect(BATCH_TIMEOUT_MINUTES).toBe(25);
  });

  it("runs every coverage isolate in a process of its own", () => {
    const isolates = createIsolateBatches();
    expect(isolates.length).toBeGreaterThan(1);
    for (const batch of isolates) {
      expect(batch.args.filter((arg) => arg.endsWith(".test.ts"))).toHaveLength(
        1,
      );
    }
    // No shared batch may name the isolate directory or one of its files.
    const shared = listCuratedUnitBatches()
      .filter((batch) => !batch.label.startsWith("isolate "))
      .flatMap((batch) => batch.args)
      .filter((arg) => arg.includes("skillopt-eval/coverage-isolates"));
    expect(shared).toEqual([]);
  });

  it("lets KIBI_TEST_CONCURRENCY raise the worker count, ignoring junk", () => {
    expect(batchConcurrency({})).toBe(BATCH_CONCURRENCY);
    expect(batchConcurrency({ KIBI_TEST_CONCURRENCY: "6" })).toBe(6);
    for (const junk of ["0", "-1", "2.5", "many", ""]) {
      expect(batchConcurrency({ KIBI_TEST_CONCURRENCY: junk })).toBe(
        BATCH_CONCURRENCY,
      );
    }
  });

  it("gives journaled-engine and SkillOpt batches 120s isolates", () => {
    expect(CLI_ENGINE_BATCH_TIMEOUT_MS).toBe(120_000);
  });

  it("strips host KIBI_BRANCH from unit-batch child env", () => {
    const original = process.env.KIBI_BRANCH;
    process.env.KIBI_BRANCH = "feat/host-branch";
    try {
      const env = isolatedUnitBatchEnv("/tmp/kibi-unit-runtime");
      expect(env.KIBI_BRANCH).toBeUndefined();
      expect("KIBI_BRANCH" in env).toBe(false);
      expect(env.KIBI_RUNTIME_DIR).toBe("/tmp/kibi-unit-runtime");
      expect(env.CODEX_HOME).toBe("/tmp/kibi-unit-runtime/codex-home");
    } finally {
      if (original === undefined) {
        Reflect.deleteProperty(process.env, "KIBI_BRANCH");
      } else {
        process.env.KIBI_BRANCH = original;
      }
    }
  });

  it("strips the host usage-telemetry opt-in from unit-batch child env", () => {
    const keys = ["KIBI_DIAGNOSTIC_MODE", "KIBI_CLI_DIAGNOSTIC_MODE"];
    const originals = keys.map((key) => process.env[key]);
    try {
      for (const key of keys) process.env[key] = "1";
      const env = isolatedUnitBatchEnv("/tmp/kibi-unit-runtime");
      for (const key of keys) expect(key in env).toBe(false);
    } finally {
      keys.forEach((key, index) => {
        const original = originals[index];
        if (original === undefined) Reflect.deleteProperty(process.env, key);
        else process.env[key] = original;
      });
    }
  });

  it("pins curated unit children to test-mode Prolog semantics", () => {
    const original = process.env.NODE_ENV;
    try {
      for (const value of [undefined, "production"]) {
        if (value === undefined)
          Reflect.deleteProperty(process.env, "NODE_ENV");
        else process.env.NODE_ENV = value;
        expect(isolatedUnitBatchEnv("/tmp/kibi-unit-runtime").NODE_ENV).toBe(
          "test",
        );
      }
    } finally {
      if (original === undefined)
        Reflect.deleteProperty(process.env, "NODE_ENV");
      else process.env.NODE_ENV = original;
    }
  });

  it("reports a killed batch timeout before a missing summary", () => {
    expect(
      getBatchFailureMessage("cli", {
        timedOut: true,
        status: null,
        summaryCount: 0,
      }),
    ).toBe(
      `cli timed out after ${BATCH_TIMEOUT_MINUTES} minutes (status null; 0 summaries).`,
    );
  });
});

// executable_for TEST-root-suite-batch-diagnostics
describe("CLI process partition", () => {
  it("executes every CLI file exactly once across private process batches", async () => {
    const workspace = mkdtempSync(join(tmpdir(), "kibi-unit-partition-"));
    const previousCwd = process.cwd();
    const recordsPath = join(workspace, "executed.jsonl");
    const files = [
      "packages/cli/tests/commands/graph.test.ts",
      "packages/cli/tests/operations/check.test.ts",
      "packages/cli/tests/operations/apply-plan-recovery.test.ts",
      "packages/cli/tests/operations/apply-plan-coverage.test.ts",
      "packages/cli/tests/operations/proof-impact.test.ts",
      "packages/cli/tests/public/source-changes.test.ts",
      "packages/cli/tests/commands/discovery-shared-remaining.coverage.test.ts",
      "packages/cli/tests/engine-read-limits.test.ts",
      "packages/cli/tests/engine-daemon-inprocess.test.ts",
      // Discovery also includes similarly named tests and tests outside tests/.
      "packages/cli/tests/commands/check.test.ts",
      "packages/cli/src/runtime/cli-runtime.test.ts",
    ];
    try {
      for (const file of files) {
        const filePath = join(workspace, file);
        mkdirSync(dirname(filePath), { recursive: true });
        writeFileSync(
          filePath,
          `
import { expect, test } from "bun:test";
import { appendFileSync, existsSync } from "node:fs";
test(${JSON.stringify(file)}, () => {
  expect(process.env.NODE_ENV).toBe("test");
  expect(process.env.KIBI_BRANCH).toBeUndefined();
  const runtime = process.env.KIBI_RUNTIME_DIR;
  expect(runtime).toContain("kibi-unit-engine-runtime-");
  expect(existsSync(runtime)).toBe(true);
  appendFileSync(${JSON.stringify(recordsPath)}, JSON.stringify({file: ${JSON.stringify(file)}, runtime}) + "\\n");
});
`,
        );
      }
      process.chdir(workspace);
      const unpartitioned = await runBatch({
        label: "unpartitioned CLI fixture",
        args: [
          "test",
          "--timeout",
          String(CLI_ENGINE_BATCH_TIMEOUT_MS),
          "--isolate",
          "--max-concurrency=1",
          "./packages/cli",
        ],
      });
      const before = readFileSync(recordsPath, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as { file: string; runtime: string });
      rmSync(recordsPath);

      const batches = createCliUnitBatches();
      const summaries: SuiteSummary[] = [];
      for (const batch of batches) {
        expect(batch.args).toContain("--isolate");
        expect(batch.args).toContain("--max-concurrency=1");
        expect(batch.args[batch.args.indexOf("--timeout") + 1]).toBe("120000");
        summaries.push(await runBatch(batch));
      }
      const after = readFileSync(recordsPath, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as { file: string; runtime: string });
      expect(after.map((record) => record.file).sort()).toEqual(
        before.map((record) => record.file).sort(),
      );
      expect(new Set(after.map((record) => record.file)).size).toBe(
        files.length,
      );
      expect(after).toHaveLength(files.length);
      const graphRecords = after.filter(
        (record) => record.file === "packages/cli/tests/commands/graph.test.ts",
      );
      expect(graphRecords).toHaveLength(1);
      expect(graphRecords[0]?.runtime).not.toBe(
        after.find(
          (record) =>
            record.file === "packages/cli/tests/commands/check.test.ts",
        )?.runtime,
      );
      expect(new Set(batches.map((batch) => batch.label)).size).toBe(
        batches.length,
      );
      expect(
        summaries.reduce((total, summary) => total + summary.pass, 0),
      ).toBe(unpartitioned.pass);
      expect(
        summaries.reduce((total, summary) => total + summary.files, 0),
      ).toBe(unpartitioned.files);
      expect(
        summaries.every((summary) => summary.fail === 0 && summary.pass > 0),
      ).toBe(true);
      expect(new Set(after.map((record) => record.runtime)).size).toBe(
        batches.length,
      );
      expect(
        after.every((record) =>
          basename(record.runtime).startsWith("kibi-unit-engine-runtime-"),
        ),
      ).toBe(true);
    } finally {
      process.chdir(previousCwd);
      rmSync(workspace, { recursive: true, force: true });
    }
  });

  it("rejects a successful process that produced no test summary", async () => {
    await expect(
      runBatch({ label: "empty partition", args: ["-e", "void 0"] }),
    ).rejects.toThrow("Expected one Bun summary for empty partition, got 0.");
  });

  it("stops an engine a batch left running and removes its runtime before returning", async () => {
    const workspace = mkdtempSync(join(tmpdir(), "kibi-unit-leak-"));
    const previousCwd = process.cwd();
    const recordPath = join(workspace, "leaked.json");
    writeFileSync(
      join(workspace, "leak.test.ts"),
      `
import { expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
test("leaves a detached engine behind", () => {
  const runtime = process.env.KIBI_RUNTIME_DIR ?? "";
  const engine = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {
    detached: true,
    stdio: "ignore",
  });
  engine.unref();
  writeFileSync(join(runtime, "engine.pid"), String(engine.pid));
  writeFileSync(${JSON.stringify(recordPath)}, JSON.stringify({ pid: engine.pid, runtime }));
  expect(engine.pid).toBeGreaterThan(0);
});
`,
    );
    let leaked: { pid: number; runtime: string } | undefined;
    try {
      process.chdir(workspace);
      const summary = await runBatch({
        label: "leaking batch",
        args: ["test", "./leak.test.ts"],
      });
      expect(summary).toMatchObject({ pass: 1, fail: 0 });
      leaked = JSON.parse(readFileSync(recordPath, "utf8")) as {
        pid: number;
        runtime: string;
      };
      expect(basename(leaked.runtime)).toStartWith("kibi-unit-engine-runtime-");
      expect(existsSync(leaked.runtime)).toBe(false);
      let running = true;
      try {
        process.kill(leaked.pid, 0);
      } catch {
        running = false;
      }
      expect(running).toBe(false);
    } finally {
      process.chdir(previousCwd);
      if (leaked !== undefined) {
        try {
          process.kill(leaked.pid, "SIGKILL");
        } catch {
          // Already stopped by the batch cleanup.
        }
      }
      rmSync(workspace, { recursive: true, force: true });
    }
  });
});

describe("isCuratedSuiteEntryPoint", () => {
  const modulePath = "/workspace/test/root.test.ts";

  it("runs only as a direct script, not under bun test", () => {
    expect(
      isCuratedSuiteEntryPoint(["bun", modulePath], modulePath, true),
    ).toBe(true);
    expect(
      isCuratedSuiteEntryPoint(["bun", modulePath], modulePath, false),
    ).toBe(false);
    expect(
      isCuratedSuiteEntryPoint(
        ["bun", "test", "--timeout", "120000", modulePath],
        modulePath,
        true,
      ),
    ).toBe(false);
    expect(isCuratedSuiteEntryPoint(["bun"], modulePath, true)).toBe(false);
  });
});

describe("parseSuiteSummaries", () => {
  it("parses summary without skip line (legacy format)", () => {
    const output = [
      "  some stuff",
      "  42 pass",
      "  3 fail",
      "  128 expect() calls",
      "Ran 42 tests across 12 files.",
      "  trailing",
    ].join("\n");

    const result = parseSuiteSummaries(output);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ pass: 42, fail: 3, files: 12 });
  });

  it("parses summary with skip line (new Bun format)", () => {
    const output = [
      "",
      "  1561 pass",
      "  1 skip",
      "  1 fail",
      "  4268 expect() calls",
      "Ran 1563 tests across 123 files.",
    ].join("\n");

    const result = parseSuiteSummaries(output);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ pass: 1561, fail: 1, files: 123 });
  });

  it("parses summary with zero skip", () => {
    const output = [
      "",
      "  5 pass",
      "  0 skip",
      "  0 fail",
      "  25 expect() calls",
      "Ran 5 tests across 2 files.",
    ].join("\n");

    const result = parseSuiteSummaries(output);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ pass: 5, fail: 0, files: 2 });
  });

  it("rejects unrelated text with no match", () => {
    const result = parseSuiteSummaries("no numbers here\njust some text");
    expect(result).toHaveLength(0);
  });

  it("rejects output missing the fail line", () => {
    const output = ["  10 pass", "Ran 10 tests across 1 file."].join("\n");
    const result = parseSuiteSummaries(output);
    expect(result).toHaveLength(0);
  });

  it("rejects output missing the pass line", () => {
    const output = ["  5 fail", "Ran 5 tests across 1 file."].join("\n");
    const result = parseSuiteSummaries(output);
    expect(result).toHaveLength(0);
  });

  it("matches singular 'file' and plural 'files'", () => {
    const withSingular = [
      "",
      "  1 pass",
      "  0 fail",
      "Ran 1 test across 1 file.",
    ].join("\n");
    const withPlural = [
      "",
      "  2 pass",
      "  0 fail",
      "Ran 2 tests across 2 files.",
    ].join("\n");

    // Ensure old test runner output with known bun summary around it still works
    const resultSingular = parseSuiteSummaries(withSingular);
    expect(resultSingular).toHaveLength(1);
    expect(resultSingular[0]).toEqual({ pass: 1, fail: 0, files: 1 });

    const resultPlural = parseSuiteSummaries(withPlural);
    expect(resultPlural).toHaveLength(1);
    expect(resultPlural[0]).toEqual({ pass: 2, fail: 0, files: 2 });
  });

  it("extracts multiple summaries from concatenated output", () => {
    const output = [
      "",
      "  10 pass",
      "  0 skip",
      "  1 fail",
      "  50 expect() calls",
      "Ran 11 tests across 2 files.",
      "  --- separator --- ",
      "  20 pass",
      "  2 skip",
      "  0 fail",
      "  100 expect() calls",
      "Ran 22 tests across 3 files.",
    ].join("\n");

    const result = parseSuiteSummaries(output);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ pass: 10, fail: 1, files: 2 });
    expect(result[1]).toEqual({ pass: 20, fail: 0, files: 3 });
  });

  it("handles mixed format (some with skip, some without) in same output", () => {
    const output = [
      "",
      "  5 pass",
      "  1 fail",
      "  20 expect() calls",
      "Ran 6 tests across 1 file.",
      "  --- ",
      "  100 pass",
      "  2 skip",
      "  0 fail",
      "  300 expect() calls",
      "Ran 102 tests across 10 files.",
    ].join("\n");

    const result = parseSuiteSummaries(output);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ pass: 5, fail: 1, files: 1 });
    expect(result[1]).toEqual({ pass: 100, fail: 0, files: 10 });
  });
});

// executable_for TEST-root-suite-isolate-processes
describe("coverage isolate processes", () => {
  it("passes two files that pollute each other when they share a process", async () => {
    const workspace = mkdtempSync(join(tmpdir(), "kibi-unit-isolates-"));
    const previousCwd = process.cwd();
    try {
      mkdirSync(join(workspace, "isolates"));
      for (const name of ["a.coverage.test.ts", "b.coverage.test.ts"]) {
        writeFileSync(
          join(workspace, "isolates", name),
          [
            'import { expect, test } from "bun:test";',
            'test("owns the process global", () => {',
            '  expect(Reflect.get(globalThis, "owner")).toBeUndefined();',
            `  Reflect.set(globalThis, "owner", "${name}");`,
            "});",
          ].join("\n"),
        );
      }
      process.chdir(workspace);
      await expect(
        runBatch({ label: "shared", args: ["test", "./isolates"] }),
      ).rejects.toThrow("shared exited with status 1");
      for (const batch of createIsolateBatches("isolates")) {
        expect((await runBatch(batch)).fail).toBe(0);
      }
    } finally {
      process.chdir(previousCwd);
      rmSync(workspace, { recursive: true, force: true });
    }
  }, 60000);
});
