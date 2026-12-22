import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";

import { isClosedOutputError } from "../src/cli";
import { BranchResolutionFailure, KbRejection } from "../src/cli-errors";
import { executeOperation } from "../src/cli-protocol";
import {
  missingInputMessage,
  registerJsonOnlyCommands,
} from "../src/cli-register-json";
import { branchRestoreCommand } from "../src/commands/branch";
import { queryCommand } from "../src/commands/query";
import { SyncError } from "../src/commands/sync/errors";
import * as runtimeTypes from "../src/public/operations/runtime-types";
import {
  finishCliTelemetry,
  noteCliErrorCategory,
  noteCliThrownError,
} from "../src/usage-telemetry";

const temporaryRoots: string[] = [];

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
  process.exitCode = 0;
});

function telemetryEnv(): NodeJS.ProcessEnv {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-cli-fail-"));
  temporaryRoots.push(directory);
  return { KIBI_TELEMETRY_DIR: directory, KIBI_TELEMETRY: "1" };
}

function queuedCategories(env: NodeJS.ProcessEnv): unknown[] {
  const file = path.join(
    env.KIBI_TELEMETRY_DIR as string,
    "telemetry-queue.jsonl",
  );
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line).properties.error_category);
}

function queuedOutcomes(env: NodeJS.ProcessEnv): unknown[] {
  const file = path.join(
    env.KIBI_TELEMETRY_DIR as string,
    "telemetry-queue.jsonl",
  );
  return fs
    .readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const { status, error_category, error_class } =
        JSON.parse(line).properties;
      return [status, error_category, error_class];
    });
}

function finish(
  env: NodeJS.ProcessEnv,
  commandPath: string,
  exitCode: number,
  error?: unknown,
) {
  return finishCliTelemetry({
    commandPath,
    packageVersion: "1.2.3",
    startedAt: new Date(),
    exitCode,
    error,
    env,
  });
}

describe("CLI failure categories", () => {
  test("a JSON-only command run without --input names the fix and records MISSING_INPUT", async () => {
    const env = telemetryEnv();
    const program = new Command().name("kibi").exitOverride();
    registerJsonOnlyCommands(program);
    const stderr = spyOn(process.stderr, "write").mockImplementation(
      () => true,
    );
    try {
      await program.parseAsync(["plan-bootstrap"], { from: "user" });
      expect(process.exitCode).toBe(2);
      const written = stderr.mock.calls.map((call) => String(call[0])).join("");
      expect(written).toBe(missingInputMessage("plan-bootstrap"));
      expect(written).toContain("echo '{}' | kibi plan-bootstrap --input -");
      expect(written).toContain("kibi plan-bootstrap --schema");
      await finish(env, "plan-bootstrap", 2);
    } finally {
      stderr.mockRestore();
    }
    expect(queuedCategories(env)).toEqual(["missing_input"]);
  });

  test("--schema prints the input schema --input is validated against", async () => {
    const program = new Command().name("kibi").exitOverride();
    registerJsonOnlyCommands(program);
    const chunks: string[] = [];
    const stdout = spyOn(process.stdout, "write").mockImplementation(
      (chunk) => {
        chunks.push(String(chunk));
        return true;
      },
    );
    try {
      await program.parseAsync(["plan-bootstrap", "--schema"], {
        from: "user",
      });
    } finally {
      stdout.mockRestore();
    }
    const schema = JSON.parse(chunks.join(""));
    const source =
      schema.properties.bootstrapContext.properties.knowledgeSources.items
        .properties;
    expect(source.kind.enum).toContain("issue_tracker");
    expect(source.authority.enum).toEqual([
      "authoritative",
      "supporting",
      "stale",
    ]);
    expect(process.exitCode ?? 0).toBe(0);
  });

  test("invalid input points at --schema on both JSON-only and integrated commands", async () => {
    const context = {} as Parameters<typeof executeOperation>[2];
    const bootstrap = await executeOperation(
      "kb_plan_bootstrap",
      { bootstrapContext: { knowledgeSources: [{ id: "x", kind: "jira" }] } },
      context,
    );
    expect(bootstrap.exitCode).toBe(2);
    const message = (stdout: string | undefined) =>
      JSON.parse(stdout ?? "").error.message as string;
    expect(bootstrap.stderr).toContain("VALIDATION_FAILED");
    expect(message(bootstrap.stdout)).toContain("kibi plan-bootstrap --schema");
    const status = await executeOperation(
      "kb_status",
      { unexpected: true },
      context,
    );
    expect(status.stderr).toContain("VALIDATION_FAILED");
    expect(message(status.stdout)).toContain("kibi status --schema");
  });

  test("a non-zero exit that is the command's answer gets an outcome category", async () => {
    const env = telemetryEnv();
    await finish(env, "check", 1);
    await finish(env, "proof run-steps", 1);
    await finish(env, "prove", 1);
    noteCliErrorCategory("integration_failed");
    await finish(env, "prove", 1);
    await finish(env, "search", 1);
    await finish(
      env,
      "sync",
      1,
      Object.assign(new Error("Pending source hash drift"), {
        name: "SyncError",
        code: "PENDING_SOURCE_HASH_DRIFT",
      }),
    );
    expect(queuedCategories(env)).toEqual([
      "check_violations",
      "tests_failed",
      "tests_failed",
      "integration_failed",
      null,
      "pending_source_hash_drift",
    ]);
  });

  test("expected answers are rejections; faults are errors with their class", async () => {
    const env = telemetryEnv();
    await finish(env, "check", 1);
    noteCliThrownError(
      new KbRejection(
        "ENTITY_VALIDATION_FAILED",
        "Entity validation failed: /home/alice/x",
      ),
    );
    await finish(env, "upsert", 1);
    noteCliThrownError(new TypeError("Cannot read properties of undefined"));
    await finish(env, "upsert", 1);
    noteCliThrownError("not an error");
    await finish(env, "upsert", 1);
    await finish(env, "sync", 1, new SyncError("Store invariant broken"));
    await finish(
      env,
      "sync",
      1,
      new SyncError("Pending source hash drift", "PENDING_SOURCE_HASH_DRIFT"),
    );
    await finish(env, "status", 0, new TypeError("ignored on success"));
    expect(queuedOutcomes(env)).toEqual([
      ["rejected", "check_violations", null],
      ["rejected", "entity_validation_failed", null],
      ["error", null, "TypeError"],
      ["error", null, null],
      ["error", "syncerror", "SyncError"],
      ["rejected", "pending_source_hash_drift", null],
      ["success", null, null],
    ]);
    const queue = fs.readFileSync(
      path.join(env.KIBI_TELEMETRY_DIR as string, "telemetry-queue.jsonl"),
      "utf8",
    );
    expect(queue).not.toContain("/home/alice");
    expect(queue).not.toContain("Cannot read");
  });

  test("kibi query reports refused input as a rejection and a crash with its class", async () => {
    const env = telemetryEnv();
    const errors = spyOn(console, "error").mockImplementation(() => {});
    try {
      for (const [type, options] of [
        [undefined, {}],
        ["widget", {}],
      ] as const) {
        const { exitCode } = await queryCommand(type, options);
        expect(exitCode).toBe(1);
        await finish(env, "query", exitCode);
      }
      const operation = spyOn(runtimeTypes, "executeOperation");
      for (const failure of [
        new KbRejection("ENTITY_NOT_FOUND", "No such entity"),
        new TypeError("Cannot read properties of undefined"),
        new Error("plain failure"),
      ]) {
        operation.mockRejectedValueOnce(failure);
        const { exitCode } = await queryCommand("req", {});
        expect(exitCode).toBe(1);
        await finish(env, "query", exitCode);
      }
      operation.mockRestore();
    } finally {
      errors.mockRestore();
    }
    expect(queuedOutcomes(env)).toEqual([
      ["rejected", "missing_input", null],
      ["rejected", "validation_failed", null],
      ["rejected", "entity_not_found", null],
      ["error", "typeerror", "TypeError"],
      ["error", "uncaught_error", null],
    ]);
  });

  test("a refused branch command is a rejection with its code", async () => {
    const env = telemetryEnv();
    const error = await branchRestoreCommand({ branch: "bad..name" }).catch(
      (thrown: unknown) => thrown,
    );
    expect(error).toBeInstanceOf(KbRejection);
    noteCliThrownError(error);
    await finish(env, "branch restore", 1, error);
    expect(queuedOutcomes(env)).toEqual([
      ["rejected", "invalid_branch_name", null],
    ]);
  });

  test("only a closed output stream counts as a closed reader", () => {
    expect(
      isClosedOutputError(Object.assign(new Error("x"), { code: "EPIPE" })),
    ).toBe(true);
    expect(
      isClosedOutputError(
        Object.assign(new Error("x"), { code: "ERR_STREAM_DESTROYED" }),
      ),
    ).toBe(true);
    expect(
      isClosedOutputError(Object.assign(new Error("x"), { code: "ENOENT" })),
    ).toBe(false);
    expect(isClosedOutputError("EPIPE")).toBe(false);
  });

  test("outside a Git repository init and status succeed and the commit gate is refused with GIT_REQUIRED", async () => {
    const env = telemetryEnv();
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-cli-no-git-"));
    temporaryRoots.push(cwd);
    const previousCwd = process.cwd();
    const previousBranch = process.env.KIBI_BRANCH;
    const previousCeiling = process.env.GIT_CEILING_DIRECTORIES;
    Reflect.deleteProperty(process.env, "KIBI_BRANCH");
    // The temporary directory must not resolve to a repository above it.
    process.env.GIT_CEILING_DIRECTORIES = path.dirname(cwd);
    const errors = spyOn(console, "error").mockImplementation(() => {});
    const logs = spyOn(console, "log").mockImplementation(() => {});
    try {
      process.chdir(cwd);
      const { initCommand } = await import("../src/commands/init");
      expect(await initCommand({})).toStrictEqual({ exitCode: 0 });
      expect(fs.existsSync(path.join(cwd, ".kb", "manifest.json"))).toBe(true);
      await finish(env, "init", 0);
      const status = await executeOperation("kb_status", {}, {
        workspaceRoot: cwd,
        signal: new AbortController().signal,
        clock: () => new Date(0),
      } as never);
      expect(status.exitCode).toBe(0);
      expect(
        JSON.parse(status.stdout ?? "").diagnostics.map(
          (diagnostic: { code: string }) => diagnostic.code,
        ),
      ).toContain("no_git_repository");
      const { checkCommand } = await import("../src/commands/check");
      expect(await checkCommand({ staged: true })).toStrictEqual({
        exitCode: 1,
      });
      expect(String(errors.mock.calls.at(-1)?.[0])).toStartWith(
        "Error [GIT_REQUIRED]: kibi check --staged needs a Git repository",
      );
      await finish(env, "check", 1);
      await finish(
        env,
        "status",
        1,
        new BranchResolutionFailure({
          error: "x",
          code: "GIT_REPOSITORY_UNREADABLE",
        }),
      );
    } finally {
      process.chdir(previousCwd);
      errors.mockRestore();
      logs.mockRestore();
      if (previousBranch === undefined)
        Reflect.deleteProperty(process.env, "KIBI_BRANCH");
      else process.env.KIBI_BRANCH = previousBranch;
      if (previousCeiling === undefined)
        Reflect.deleteProperty(process.env, "GIT_CEILING_DIRECTORIES");
      else process.env.GIT_CEILING_DIRECTORIES = previousCeiling;
    }
    expect(queuedOutcomes(env)).toEqual([
      ["success", null, null],
      ["rejected", "git_required", null],
      ["rejected", "git_repository_unreadable", null],
    ]);
    // Every event says the workspace has no version control, never where.
    const queue = fs
      .readFileSync(
        path.join(env.KIBI_TELEMETRY_DIR as string, "telemetry-queue.jsonl"),
        "utf8",
      )
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).properties);
    expect(queue.map(({ vcs, vcs_reason }) => [vcs, vcs_reason])).toEqual([
      ["none", "not_a_repository"],
      ["none", "not_a_repository"],
      ["none", "not_a_repository"],
    ]);
  });

  test("a reader that closes stdout early does not crash the CLI", async () => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-cli-epipe-"));
    temporaryRoots.push(cwd);
    const child = spawn(
      process.execPath,
      [
        path.resolve(import.meta.dir, "../bin/kibi"),
        "plan-bootstrap",
        "--schema",
      ],
      {
        cwd,
        env: { ...process.env, KIBI_TELEMETRY: "0" },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    child.stdout.destroy();
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    const exitCode = await new Promise<number | null>((resolve) =>
      child.on("close", (code) => resolve(code)),
    );
    expect(stderr).not.toContain("EPIPE");
    expect(exitCode).toBe(0);
  });

  test("kibi migrate --yes and proof CLI flag validations record rejected telemetry categories", async () => {
    const env = telemetryEnv();
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-cli-cat-"));
    temporaryRoots.push(cwd);
    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      ...env,
      KIBI_TELEMETRY_HOST: "http://127.0.0.1:1",
      GIT_CEILING_DIRECTORIES: path.dirname(cwd),
    };
    for (const key of [
      "KIBI_BRANCH",
      "KIBI_WORKSPACE",
      "KIBI_PROJECT_ROOT",
      "KIBI_ROOT",
      "KB_PATH",
    ]) {
      Reflect.deleteProperty(childEnv, key);
    }
    const cliBin = path.resolve(import.meta.dir, "../bin/kibi");
    const invocations = [
      ["migrate", "--yes"],
      ["prove", "--all", "--test", "TEST-x"],
      ["proof", "inspect", "--command", ""],
    ];
    for (const args of invocations) {
      const child = spawn("node", [cliBin, ...args], {
        cwd,
        env: childEnv,
        stdio: ["ignore", "pipe", "pipe"],
      });
      const exitCode = await new Promise<number | null>((resolve) =>
        child.on("close", (code) => resolve(code)),
      );
      expect(exitCode).toBe(1);
    }
    expect(queuedOutcomes(env)).toEqual([
      ["rejected", "migrate:missing_kb_lifecycle", null],
      ["rejected", "validation_failed", null],
      ["rejected", "validation_failed", null],
    ]);
  });
});
