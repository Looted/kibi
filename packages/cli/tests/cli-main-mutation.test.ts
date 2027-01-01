import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { overrideGitLookup } from "@getkibi/agent-core/git-executable";
import { Command } from "commander";
import { isClosedOutputError, main } from "../src/cli";
import * as updateCheck from "../src/update-check";
import * as usageTelemetry from "../src/usage-telemetry";
import { finishCliTelemetry } from "../src/usage-telemetry";
import { LATEST_KB_SCHEMA_VERSION } from "../src/utils/schema-version";

type Stream = NodeJS.WriteStream;

const restores: Array<() => void> = [];
let exits: Array<number | undefined> = [];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Whether `promise` settles within a short wait. */
async function settles(promise: Promise<unknown>): Promise<boolean> {
  return Promise.race([promise.then(() => true), sleep(150).then(() => false)]);
}

function needsDrain(stream: Stream): void {
  const own = Object.getOwnPropertyDescriptor(stream, "writableNeedDrain");
  Object.defineProperty(stream, "writableNeedDrain", {
    configurable: true,
    get: () => true,
  });
  restores.push(() => {
    if (own) Object.defineProperty(stream, "writableNeedDrain", own);
    else Reflect.deleteProperty(stream, "writableNeedDrain");
  });
}

function parseWith(implementation: () => Promise<unknown>): void {
  const parse = spyOn(Command.prototype, "parseAsync").mockImplementation(
    implementation as never,
  );
  restores.push(() => parse.mockRestore());
}

beforeEach(async () => {
  // Forget an error category an earlier test noted without finishing.
  await finishCliTelemetry({
    commandPath: undefined,
    packageVersion: "0.0.0",
    startedAt: new Date(),
    exitCode: 0,
  });
  exits = [];
  const savedEnv = { ...process.env };
  const savedArgv = process.argv;
  const savedCwd = process.cwd();
  const listeners = process.stdout.listeners("error");
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-cli-main-"));
  process.chdir(directory);
  process.argv = [process.execPath, "kibi", "status"];
  for (const key of ["KIBI_WORKSPACE", "KIBI_PROJECT_ROOT", "KIBI_ROOT"])
    delete process.env[key];
  process.env.KIBI_TELEMETRY = "0";
  const exit = spyOn(process, "exit").mockImplementation(((code?: number) => {
    exits.push(code);
  }) as typeof process.exit);
  const stderr = spyOn(process.stderr, "write").mockImplementation(() => true);
  const consoleError = spyOn(console, "error").mockImplementation(
    () => undefined,
  );
  restores.push(() => {
    exit.mockRestore();
    stderr.mockRestore();
    consoleError.mockRestore();
    for (const listener of process.stdout.listeners("error"))
      if (!listeners.includes(listener))
        process.stdout.removeListener("error", listener as () => void);
    process.chdir(savedCwd);
    process.argv = savedArgv;
    for (const key of Object.keys(process.env))
      if (!(key in savedEnv)) delete process.env[key];
    Object.assign(process.env, savedEnv);
    fs.rmSync(directory, { recursive: true, force: true });
  });
});

afterEach(() => {
  for (const restore of restores.splice(0).reverse()) restore();
  process.exitCode = 0;
});

const closed = () => Object.assign(new Error("write EPIPE"), { code: "EPIPE" });

describe("closed output streams", () => {
  test("only an object with a closed-stream code counts", () => {
    expect(isClosedOutputError(null)).toBe(false);
    expect(isClosedOutputError(undefined)).toBe(false);
    expect(isClosedOutputError(Object.assign(() => 0, { code: "EPIPE" }))).toBe(
      false,
    );
    expect(isClosedOutputError({ code: "EPIPE" })).toBe(true);
  });
});

describe("the CLI entry", () => {
  test("a run that names no command traces an empty route name", async () => {
    const traces = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-cli-route-"));
    restores.push(() => fs.rmSync(traces, { recursive: true, force: true }));
    process.env.KIBI_ROUTE_TRACE = traces;
    process.argv = [process.execPath, "kibi"];
    const out = spyOn(process.stdout, "write").mockImplementation(() => true);
    restores.push(() => out.mockRestore());
    await main();
    const [file] = fs.readdirSync(traces);
    expect(
      JSON.parse(fs.readFileSync(path.join(traces, file as string), "utf8")),
    ).toMatchObject({ route: "cli", name: "" });
  });

  test("finds an installed Git that is not on PATH", async () => {
    const installed = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-cli-git-"));
    restores.push(() => {
      overrideGitLookup({});
      fs.rmSync(installed, { recursive: true, force: true });
    });
    const git = path.join(installed, "git");
    fs.writeFileSync(git, "#!/bin/sh\necho git version 9.9.9\n", {
      mode: 0o755,
    });
    overrideGitLookup({ locations: () => [git] });
    const empty = path.join(installed, "empty");
    process.env.PATH = empty;
    process.argv = [process.execPath, "kibi", "plan-bootstrap"];
    await main();
    expect(process.env.PATH).toBe(`${empty}${path.delimiter}${installed}`);
  });

  test("records the command and its exit code, then exits with it", async () => {
    const telemetry = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-cli-tel-"));
    restores.push(() => fs.rmSync(telemetry, { recursive: true, force: true }));
    process.env.KIBI_TELEMETRY = "1";
    process.env.KIBI_TELEMETRY_DIR = telemetry;
    process.argv = [process.execPath, "kibi", "plan-bootstrap"];
    await main();
    expect(exits).toEqual([2]);
    const events = fs
      .readFileSync(path.join(telemetry, "telemetry-queue.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).properties);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      operation: "plan-bootstrap",
      exit_code: 2,
      error_category: "missing_input",
    });
  });

  test("waits for stdout and stderr to drain before exiting", async () => {
    parseWith(async () => undefined);
    needsDrain(process.stdout);
    const run = main();
    expect(await settles(run)).toBe(false);
    expect(exits).toEqual([]);
    process.stdout.emit("drain");
    await run;
    expect(exits).toEqual([0]);
  });

  test("a telemetry failure never changes the exit code", async () => {
    parseWith(async () => {
      process.exitCode = 3;
    });
    const telemetry = spyOn(
      usageTelemetry,
      "finishCliTelemetry",
    ).mockRejectedValue(new Error("disk full"));
    restores.push(() => telemetry.mockRestore());
    await main();
    expect(telemetry).toHaveBeenCalledTimes(1);
    expect(exits).toEqual([3]);
  });

  test("hands the command and this CLI's version to the update check", async () => {
    const finish = spyOn(updateCheck, "finishUpdateCheck").mockReturnValue(
      null,
    );
    restores.push(() => finish.mockRestore());
    process.argv = [process.execPath, "kibi", "plan-bootstrap"];
    await main();
    const version = JSON.parse(
      fs.readFileSync(path.join(import.meta.dir, "..", "package.json"), "utf8"),
    ).version;
    expect(finish).toHaveBeenCalledTimes(1);
    expect(finish.mock.calls[0]?.[0]).toEqual({
      context: { commandPath: "plan-bootstrap", machineOutput: false },
      currentVersion: version,
      currentKbSchema: LATEST_KB_SCHEMA_VERSION,
    });
    expect(exits).toEqual([2]);
  });

  test("an update check failure never changes the exit code", async () => {
    parseWith(async () => {
      process.exitCode = 4;
    });
    const finish = spyOn(updateCheck, "finishUpdateCheck").mockImplementation(
      () => {
        throw new Error("disk full");
      },
    );
    restores.push(() => finish.mockRestore());
    await main();
    expect(finish).toHaveBeenCalledTimes(1);
    expect(exits).toEqual([4]);
  });

  test("a stream that errors instead of draining still lets the run exit", async () => {
    parseWith(async () => undefined);
    needsDrain(process.stdout);
    const run = main();
    expect(await settles(run)).toBe(false);
    process.stdout.emit("error", closed());
    await run;
    expect(exits).toEqual([0]);
  });

  test("a closed reader ends the run with the command's exit code, waiting on stderr only", async () => {
    parseWith(async () => {
      process.exitCode = 4;
      throw closed();
    });
    needsDrain(process.stdout);
    needsDrain(process.stderr);
    const run = main();
    expect(await settles(run)).toBe(false);
    process.stderr.emit("drain");
    expect(await settles(run)).toBe(true);
    expect(exits).toEqual([4]);
    expect(console.error).not.toHaveBeenCalled();
  });

  test("any other failure prints its message and exits 1", async () => {
    parseWith(async () => {
      process.exitCode = 4;
      throw new Error("boom");
    });
    await main();
    expect(exits).toEqual([1]);
    expect(console.error).toHaveBeenCalledWith("boom");
  });

  test("a stdout error while the command runs finishes once if the reader closed, and rethrows otherwise", async () => {
    let release: () => void = () => undefined;
    parseWith(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const run = main();
    await sleep(10);
    expect(() =>
      process.stdout.emit(
        "error",
        Object.assign(new Error("bad"), { code: "EIO" }),
      ),
    ).toThrow("bad");
    expect(exits).toEqual([]);
    needsDrain(process.stdout);
    process.exitCode = 3;
    process.stdout.emit("error", closed());
    await sleep(10);
    expect(exits).toEqual([3]);
    release();
    await run;
    expect(exits).toEqual([3]);
  });
});
