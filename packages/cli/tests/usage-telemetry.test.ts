import { afterEach, describe, expect, spyOn, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";

import { doctorFailureCategory } from "../src/commands/doctor";
import { telemetryCommand } from "../src/commands/telemetry";
import {
  finishCliTelemetry,
  noteCliDetail,
  noteCliErrorCategory,
  noteCliResultError,
  trackCommandPath,
} from "../src/usage-telemetry";

const temporaryRoots: string[] = [];

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function telemetryEnv(extra: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-cli-telem-"));
  temporaryRoots.push(directory);
  return { KIBI_TELEMETRY_DIR: directory, ...extra };
}

function queued(env: NodeJS.ProcessEnv): Record<string, unknown>[] {
  const file = path.join(
    env.KIBI_TELEMETRY_DIR as string,
    "telemetry-queue.jsonl",
  );
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line).properties);
}

describe("CLI anonymous usage telemetry", () => {
  test("names the registered command path, never its arguments", async () => {
    const program = new Command().name("kibi").exitOverride();
    const storage = program.command("storage");
    storage
      .command("compact")
      .option("--path <path>")
      .action(() => undefined);
    const commandPath = trackCommandPath(program);
    await program.parseAsync(
      ["storage", "compact", "--path", "/private/repo"],
      { from: "user" },
    );
    expect(commandPath()).toBe("storage compact");
  });

  test("records one event per command and prints the notice once", async () => {
    const env = telemetryEnv({ CLAUDECODE: "1", KIBI_TELEMETRY: "1" });
    const stderr = spyOn(process.stderr, "write").mockImplementation(
      () => true,
    );
    try {
      for (const exitCode of [0, 2]) {
        await finishCliTelemetry({
          commandPath: "sync",
          packageVersion: "1.2.3",
          startedAt: new Date(Date.now() - 5),
          exitCode,
          env,
        });
      }
      const notices = stderr.mock.calls.filter((call) =>
        String(call[0]).includes("anonymous usage statistics"),
      );
      expect(notices).toHaveLength(1);
    } finally {
      stderr.mockRestore();
    }
    expect(queued(env)).toMatchObject([
      {
        package: "kibi-cli",
        package_version: "1.2.3",
        host: "claude-code",
        interface: "cli",
        operation: "sync",
        status: "success",
        exit_code: 0,
      },
      { operation: "sync", status: "error", exit_code: 2 },
    ]);
  });

  test("names why a command failed with a fixed category, never its message", async () => {
    const env = telemetryEnv({ KIBI_TELEMETRY: "1" });
    const finish = (exitCode: number, error?: unknown) =>
      finishCliTelemetry({
        commandPath: "doctor",
        packageVersion: "1.2.3",
        startedAt: new Date(),
        exitCode,
        error,
        env,
      });
    noteCliErrorCategory(
      doctorFailureCategory([
        { name: "Git hooks", passed: false },
        { name: ".kb/ manifest", passed: true },
        { name: "Capability plugins", passed: false },
      ]),
    );
    await finish(1);
    noteCliResultError(
      JSON.stringify({
        status: "error",
        error: { code: "UPSERT_DRY_RUN_INVALID", message: "/private/x.md" },
      }),
    );
    await finish(1);
    noteCliResultError("not json");
    const failure = Object.assign(new Error("ENOENT: /private/repo"), {
      code: "ENOENT",
    });
    await finish(1, failure);
    await finish(1, new Error("boom at /private/repo"));
    // A successful command after a noted failure carries no category.
    noteCliErrorCategory("migrate:plan_hash_changed");
    await finish(0);
    const events = queued(env);
    expect(events.map((event) => event.error_category)).toEqual([
      "doctor:git_hooks+capability_plugins",
      "upsert_dry_run_invalid",
      "enoent",
      "uncaught_error",
      null,
    ]);
    expect(JSON.stringify(events)).not.toContain("/private");
    expect(
      doctorFailureCategory([{ name: "SWI-Prolog", passed: true }]),
    ).toBeUndefined();
  });

  test("sends the fixed details a command noted, once, and never a free-text value", async () => {
    const env = telemetryEnv({ KIBI_TELEMETRY: "1" });
    noteCliDetail({ level: "remember" });
    await finishCliTelemetry({
      commandPath: "init",
      packageVersion: "1.2.3",
      startedAt: new Date(),
      exitCode: 0,
      env,
    });
    noteCliDetail({ failureKind: "runner_missing" });
    noteCliDetail({ level: "/private/repo" });
    await finishCliTelemetry({
      commandPath: "prove",
      packageVersion: "1.2.3",
      startedAt: new Date(),
      exitCode: 1,
      env,
    });
    // Nothing noted: the next event carries no detail.
    await finishCliTelemetry({
      commandPath: "init",
      packageVersion: "1.2.3",
      startedAt: new Date(),
      exitCode: 0,
      env,
    });
    const events = queued(env);
    expect(events.map((event) => [event.level, event.failure_kind])).toEqual([
      ["remember", null],
      ["other", "runner_missing"],
      [null, null],
    ]);
    expect(JSON.stringify(events)).not.toContain("/private");
  });

  test("sends how many sources a sync quarantined and why, never which", async () => {
    const env = telemetryEnv({ KIBI_TELEMETRY: "1" });
    noteCliDetail({
      quarantineCount: 500,
      quarantineCategory: "pending_source_missing",
    });
    await finishCliTelemetry({
      commandPath: "sync",
      packageVersion: "1.2.3",
      startedAt: new Date(),
      exitCode: 0,
      env,
    });
    noteCliDetail({
      quarantineCount: 2,
      quarantineCategory: ".kb/requirements/REQ-X.md",
    });
    await finishCliTelemetry({
      commandPath: "sync",
      packageVersion: "1.2.3",
      startedAt: new Date(),
      exitCode: 0,
      env,
    });
    const events = queued(env);
    expect(
      events.map((event) => [
        event.quarantine_count,
        event.quarantine_category,
      ]),
    ).toEqual([
      [100, "pending_source_missing"],
      [2, "other"],
    ]);
    expect(JSON.stringify(events)).not.toContain("REQ-X");
  });

  test("does not record telemetry management or unmatched commands", async () => {
    const env = telemetryEnv({ KIBI_TELEMETRY: "1" });
    for (const commandPath of ["telemetry", undefined]) {
      await finishCliTelemetry({
        commandPath,
        packageVersion: "1.2.3",
        startedAt: new Date(),
        exitCode: 0,
        env,
      });
    }
    expect(queued(env)).toEqual([]);
  });

  test("kibi telemetry status names the channel, its source and the host its events carry", async () => {
    const env = telemetryEnv({
      KIBI_TELEMETRY_CHANNEL: "agent-test",
      CURSOR_AGENT: "1",
    });
    const log = spyOn(console, "log").mockImplementation(() => undefined);
    try {
      await telemetryCommand("status", { format: "json" }, env);
      expect(JSON.parse(String(log.mock.calls.at(-1)?.[0]))).toMatchObject({
        channel: "agent-test",
        channelSource: "KIBI_TELEMETRY_CHANNEL",
        host: "cursor",
      });
      await telemetryCommand("status", {}, { ...env, KIBI_HOST: "codex" });
      expect(log.mock.calls.map((call) => String(call[0]))).toContain(
        "Channel: agent-test (set by KIBI_TELEMETRY_CHANNEL). Host: codex (set KIBI_HOST to override).",
      );
      // This suite runs from a checkout of the Kibi repository.
      const { KIBI_TELEMETRY_CHANNEL: _, ...unset } = env;
      await telemetryCommand("status", {}, unset);
      expect(log.mock.calls.map((call) => String(call[0]))).toContain(
        "Channel: source (Kibi runs from a checkout of its own repository). Host: cursor (set KIBI_HOST to override).",
      );
    } finally {
      log.mockRestore();
    }
  });

  test("kibi telemetry disable and enable persist the choice", async () => {
    const env = telemetryEnv();
    const log = spyOn(console, "log").mockImplementation(() => undefined);
    const lastJson = () => JSON.parse(String(log.mock.calls.at(-1)?.[0]));
    try {
      await telemetryCommand("disable", { format: "json" }, env);
      expect(lastJson()).toMatchObject({
        enabled: false,
        reason: "disabled with `kibi telemetry disable`",
      });
      await telemetryCommand("enable", {}, env);
      expect(String(log.mock.calls.at(-4)?.[0])).toContain("telemetry is");
      // CI runs stay off even after an explicit enable.
      await telemetryCommand(
        "status",
        { format: "json" },
        { ...env, CI: "true" },
      );
      expect(lastJson()).toMatchObject({
        enabled: false,
        reason: "CI environment (CI)",
      });
    } finally {
      log.mockRestore();
    }
    const error = spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect((await telemetryCommand("maybe", {}, env)).exitCode).toBe(1);
    } finally {
      error.mockRestore();
    }
  });
});
