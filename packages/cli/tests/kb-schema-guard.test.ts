import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";
import { runJsonInvocation } from "../src/cli-json-command.js";
import { applyKbOption } from "../src/dependencies/kb-dependency-cli.js";
import * as kbDependencyScope from "../src/dependencies/kb-dependency-scope.js";
import {
  KB_SCHEMA_EXEMPT_COMMANDS,
  isKbSchemaExemptOperation,
  kbSchemaRefusalFor,
  registerKbSchemaGuard,
} from "../src/kb-schema-guard.js";
import { LATEST_KB_SCHEMA_VERSION } from "../src/utils/schema-version.js";
import {
  captureIo,
  isolateKibiEnv,
  restoreWorkspaceCwd,
  withCwd,
} from "./helpers/in-process-workspace.js";

const NEWER = LATEST_KB_SCHEMA_VERSION + 1;
const MESSAGE = `This knowledge base uses Kibi schema ${NEWER}, but this Kibi supports schema ${LATEST_KB_SCHEMA_VERSION} at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.`;

const roots: string[] = [];
const restores: Array<() => void> = [];

afterEach(() => {
  for (const restore of restores.splice(0)) restore();
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function workspace(manifest: object | null): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-schema-guard-"));
  roots.push(root);
  if (manifest !== null) {
    mkdirSync(path.join(root, ".kb"), { recursive: true });
    writeFileSync(
      path.join(root, ".kb", "manifest.json"),
      JSON.stringify(manifest),
    );
  }
  return root;
}

const newerManifest = {
  manifestVersion: 1,
  schemaVersion: NEWER,
  semanticAdvisorBackfill: "not_applicable",
};

function buildGuardedProgram(ran: string[]): Command {
  const program = new Command()
    .exitOverride()
    .configureOutput({ writeErr: () => undefined });
  for (const name of [
    "sync",
    "init",
    "doctor",
    "skills",
    "engine",
    "usage-metrics",
  ]) {
    program.command(name).action(() => {
      ran.push(name);
    });
  }
  program
    .command("status")
    .option("--input <path>")
    .option("--schema")
    .action(() => {
      ran.push("status");
    });
  const hooks = program.command("hooks");
  hooks.command("install").action(() => {
    ran.push("hooks install");
  });
  const engine = program.commands.find(
    (command) => command.name() === "engine",
  );
  engine?.command("status").action(() => {
    ran.push("engine status");
  });
  registerKbSchemaGuard(program);
  return program;
}

function run(
  cwd: string,
  args: string[],
): { ran: string[]; error?: string; code?: number } {
  const ran: string[] = [];
  const program = buildGuardedProgram(ran);
  try {
    withCwdSync(cwd, () => program.parse(["node", "kibi", ...args]));
    return { ran };
  } catch (error) {
    const failure = error as { message: string; exitCode: number };
    return { ran, error: failure.message, code: failure.exitCode };
  }
}

function withCwdSync(cwd: string, fn: () => void): void {
  const previous = process.cwd();
  const env = isolateKibiEnv();
  process.chdir(cwd);
  try {
    fn();
  } finally {
    process.chdir(previous);
    env();
  }
}

describe("kbSchemaRefusalFor", () => {
  test("refuses with the shared message and passes older KBs", () => {
    expect(kbSchemaRefusalFor(workspace(newerManifest))?.message).toBe(MESSAGE);
    expect(
      kbSchemaRefusalFor(
        workspace({
          ...newerManifest,
          schemaVersion: LATEST_KB_SCHEMA_VERSION,
        }),
      ),
    ).toBeNull();
    expect(kbSchemaRefusalFor(workspace(null))).toBeNull();
  });
});

describe("registerKbSchemaGuard", () => {
  test("stops commands that work on the KB before their action runs", () => {
    const root = workspace(newerManifest);
    for (const args of [["sync"], ["status"], ["hooks", "install"], ["init"]]) {
      expect(run(root, args)).toEqual({
        ran: [],
        error: `Error [KB_SCHEMA_NEWER]: ${MESSAGE}`,
        code: 1,
      });
    }
  });

  test("resolves the KB from a subdirectory of the workspace", () => {
    const root = workspace(newerManifest);
    const nested = path.join(root, "packages", "app");
    mkdirSync(nested, { recursive: true });
    expect(run(nested, ["sync"]).code).toBe(1);
    // init acts on the directory itself, not on the enclosing KB.
    expect(run(nested, ["init"]).ran).toEqual(["init"]);
  });

  test("lets exempt commands run, nested ones included", () => {
    const root = workspace(newerManifest);
    for (const name of ["doctor", "skills", "usage-metrics", "engine"]) {
      expect(run(root, [name])).toEqual({ ran: [name] });
    }
    expect(run(root, ["engine", "status"])).toEqual({ ran: ["engine status"] });
  });

  test("leaves --input routes and --schema to their own handling", () => {
    const root = workspace(newerManifest);
    expect(run(root, ["status", "--input", "-"]).ran).toEqual(["status"]);
    expect(run(root, ["status", "--schema"]).ran).toEqual(["status"]);
  });

  test("lets every command run on a current KB or without a KB", () => {
    for (const root of [
      workspace({ ...newerManifest, schemaVersion: LATEST_KB_SCHEMA_VERSION }),
      workspace(null),
    ]) {
      expect(run(root, ["sync"])).toEqual({ ran: ["sync"] });
    }
  });

  test("honors the workspace environment override", () => {
    const kb = workspace(newerManifest);
    const elsewhere = workspace(null);
    const ran: string[] = [];
    const program = buildGuardedProgram(ran);
    const env = isolateKibiEnv();
    const previous = process.cwd();
    process.chdir(elsewhere);
    process.env.KIBI_WORKSPACE = kb;
    try {
      expect(() => program.parse(["node", "kibi", "sync"])).toThrow(
        "KB_SCHEMA_NEWER",
      );
    } finally {
      process.chdir(previous);
      env();
    }
    expect(ran).toEqual([]);
  });

  test("exempts exactly the commands that never read the KB", () => {
    expect([...KB_SCHEMA_EXEMPT_COMMANDS].sort()).toEqual([
      "doctor",
      "engine",
      "skills",
      "telemetry",
      "usage-metrics",
      "usage-remediation",
    ]);
    expect(isKbSchemaExemptOperation("kb_skills_list")).toBe(true);
    expect(isKbSchemaExemptOperation("kb_status")).toBe(false);
  });
});

describe("runJsonInvocation on a KB from a newer Kibi", () => {
  function inputCommand(): Command {
    const program = new Command().exitOverride();
    program.option("--diagnostic-mode");
    const command = program.command("status").option("--input <path>");
    program.parse(["status"], { from: "user" });
    return command;
  }

  test("answers with the JSON error envelope and exit code 1", async () => {
    restores.push(isolateKibiEnv());
    const root = workspace(newerManifest);
    const input = path.join(root, "input.json");
    writeFileSync(input, "{}\n");
    const io = captureIo({ stdio: true });
    restores.push(io.restore);

    await withCwd(root, () =>
      runJsonInvocation({
        operationName: "kb_status",
        inputPath: input,
        command: inputCommand(),
      }),
    );

    expect(process.exitCode).toBe(1);
    const envelope = JSON.parse(io.stdout.join("")) as {
      status: string;
      error: { code: string; message: string; retryable: boolean };
    };
    expect(envelope.status).toBe("error");
    expect(envelope.error).toMatchObject({
      code: "KB_SCHEMA_NEWER",
      message: MESSAGE,
      retryable: false,
    });
    expect(io.stderr.join("")).toContain("KB_SCHEMA_NEWER");
    process.exitCode = 0;
  });

  test("still lists bundled skills", async () => {
    restores.push(isolateKibiEnv());
    const root = workspace(newerManifest);
    const input = path.join(root, "input.json");
    writeFileSync(input, "{}\n");
    const io = captureIo({ stdio: true });
    restores.push(io.restore);

    await withCwd(root, () =>
      runJsonInvocation({
        operationName: "kb_skills_list",
        inputPath: input,
        command: inputCommand(),
      }),
    );

    expect(process.exitCode ?? 0).toBe(0);
    expect(io.stdout.join("")).not.toContain("KB_SCHEMA_NEWER");
    process.exitCode = 0;
  });
});

describe("KB dependencies from a newer Kibi", () => {
  test("a dependency whose KB is newer is refused as an input error", () => {
    restores.push(isolateKibiEnv());
    const checkout = workspace(newerManifest);
    const enter = spyOn(
      kbDependencyScope,
      "enterKbDependency",
    ).mockImplementation(() => {
      process.chdir(checkout);
      return {} as never;
    });
    const previous = process.cwd();
    restores.push(() => {
      enter.mockRestore();
      process.chdir(previous);
    });
    const io = captureIo({ stdio: true });
    restores.push(io.restore);

    expect(applyKbOption({ kb: "provider" })).toBe(false);
    expect(process.exitCode).toBe(2);
    expect(io.stderr.join("")).toContain(`Error [KB_SCHEMA_NEWER]: ${MESSAGE}`);
    process.exitCode = 0;
  });
});
