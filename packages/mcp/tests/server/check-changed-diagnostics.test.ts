import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { isolatedMcpSandboxEnv } from "../helpers/isolated-env.js";

/**
 * kb_check changed:true over MCP with a staged-file diagnostic in the gate's
 * answer. The gate names such a diagnostic by id and path; the envelope's
 * diagnostic schema allows neither, so the result must carry them as code
 * and file, with the gate's other fields (blocks among them) under detail,
 * instead of failing the tool's output schema.
 */

const REPO_ROOT = path.resolve(import.meta.dir, "../../../..");
const KIBI_CLI = path.join(REPO_ROOT, "packages/cli/bin/kibi");
const KIBI_MCP = path.join(REPO_ROOT, "packages/mcp/bin/kibi-mcp");

type Json = Record<string, unknown>;

const workspaces: string[] = [];
const NO_GIT_OUTSIDE_PATH = path.join(
  REPO_ROOT,
  "packages/cli/tests/helpers/git-locations-preload.ts",
);
const clients: Client[] = [];

afterEach(async () => {
  for (const client of clients.splice(0)) await client.close();
  for (const dir of workspaces.splice(0)) {
    try {
      execFileSync("node", [KIBI_CLI, "engine", "stop"], {
        cwd: dir,
        env: sandboxEnv(),
        stdio: "pipe",
        timeout: 60_000,
      });
    } catch {
      // Best effort: the temp tree is removed regardless.
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

function sandboxEnv(): Record<string, string> {
  const env = isolatedMcpSandboxEnv();
  for (const key of Object.keys(env)) {
    if (
      key.startsWith("KIBI_PROOF_") ||
      key === "KIBI_WORKSPACE" ||
      key === "KIBI_PROJECT_ROOT" ||
      key === "KIBI_ROOT" ||
      key === "KIBI_DIAGNOSTIC_MODE" ||
      key === "KIBI_MCP_OPTIONAL_TOOLS"
    ) {
      Reflect.deleteProperty(env, key);
    }
  }
  return Object.fromEntries(
    Object.entries(env).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

/** A committed, initialized repository with one new, unowned text file. */
function workspaceWithUnownedTextFile(): string {
  const dir = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-changed-diagnostics-")),
  );
  workspaces.push(dir);
  const run = (command: string, args: string[]) =>
    execFileSync(command, args, {
      cwd: dir,
      env: sandboxEnv(),
      stdio: "pipe",
      timeout: 120_000,
    });
  const git = (...args: string[]) =>
    run("git", [
      "-c",
      "user.email=consumer@example.com",
      "-c",
      "user.name=Kibi Consumer",
      "-c",
      "commit.gpgsign=false",
      "-c",
      "core.hooksPath=/dev/null",
      ...args,
    ]);
  git("init", "-q", "-b", "main");
  run("node", [KIBI_CLI, "init"]);
  git("add", "-A");
  git("commit", "-qm", "init");
  mkdirSync(path.join(dir, "src"), { recursive: true });
  writeFileSync(path.join(dir, "src/notes.txt"), "hello\n");
  return dir;
}

describe("kb_check changed:true over MCP", () => {
  test("returns a staged-file diagnostic in the envelope's diagnostic shape", async () => {
    const workspace = workspaceWithUnownedTextFile();
    const client = new Client({ name: "kibi-consumer", version: "1.0.0" });
    await client.connect(
      new StdioClientTransport({
        command: "node",
        args: [KIBI_MCP],
        cwd: workspace,
        env: sandboxEnv(),
        stderr: "pipe",
      }),
    );
    clients.push(client);

    const result = await client.callTool({
      name: "kb_check",
      arguments: { changed: true, sourceFiles: ["src/notes.txt"] },
    });
    expect(result.isError ?? false).toBe(false);
    const envelope = result.structuredContent as Json & {
      status: string;
      diagnostics: Json[];
    };
    expect(envelope.status).toBe("success");
    const ownership = envelope.diagnostics.find(
      (row) => row.code === "staged_file_ownership_missing",
    );
    expect(ownership).toBeDefined();
    expect(ownership).toMatchObject({
      severity: "warning",
      file: "src/notes.txt",
      detail: { blocking: false, blocks: "none" },
    });
    expect(ownership).not.toHaveProperty("id");
    expect(ownership).not.toHaveProperty("path");
  }, 240_000);

  test("answers GIT_REQUIRED, GIT_NOT_AVAILABLE and GIT_REPOSITORY_UNREADABLE for a changed check without a usable Git, not retryable", async () => {
    const emptyPath = mkdtempSync(
      path.join(os.tmpdir(), "kibi-mcp-empty-path-"),
    );
    workspaces.push(emptyPath);
    // A PATH with Node (and SWI-Prolog, when the host has one) and no Git.
    symlinkSync(process.execPath, path.join(emptyPath, "node"));
    const swipl = Bun.which("swipl");
    if (swipl) symlinkSync(swipl, path.join(emptyPath, "swipl"));
    for (const code of [
      "GIT_REQUIRED",
      "GIT_NOT_AVAILABLE",
      "GIT_REPOSITORY_UNREADABLE",
    ]) {
      const dir = realpathSync(
        mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-changed-no-git-")),
      );
      workspaces.push(dir);
      execFileSync("node", [KIBI_CLI, "init"], {
        cwd: dir,
        env: sandboxEnv(),
        stdio: "pipe",
        timeout: 120_000,
      });
      if (code !== "GIT_REQUIRED") mkdirSync(path.join(dir, ".git"));
      const client = new Client({ name: "kibi-consumer", version: "1.0.0" });
      await client.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: [KIBI_MCP],
          cwd: dir,
          env: {
            ...sandboxEnv(),
            ...(code === "GIT_NOT_AVAILABLE" ? { PATH: emptyPath } : {}),
            // Nor may the server, or the CLI it starts for a changed check,
            // find the installed Git outside PATH.
            BUN_OPTIONS: `--preload ${NO_GIT_OUTSIDE_PATH}`,
            KIBI_BRANCH: "main",
            GIT_CEILING_DIRECTORIES: path.dirname(dir),
          },
          stderr: "pipe",
        }),
      );
      clients.push(client);

      const result = await client.callTool({
        name: "kb_check",
        arguments: { changed: true },
      });
      expect(result.isError).toBe(true);
      const envelope = result.structuredContent as Json & {
        status: string;
        error: { code: string; retryable: boolean };
      };
      expect(envelope.status).toBe("error");
      expect(envelope.error).toMatchObject({
        code,
        retryable: false,
      });
    }
  }, 240_000);

  test("kb_query in an unreadable repository keeps the GIT_REPOSITORY_UNREADABLE code instead of wrapping it", async () => {
    const dir = realpathSync(
      mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-query-no-git-")),
    );
    workspaces.push(dir);
    execFileSync("node", [KIBI_CLI, "init"], {
      cwd: dir,
      env: sandboxEnv(),
      stdio: "pipe",
      timeout: 120_000,
    });
    mkdirSync(path.join(dir, ".git"));
    const client = new Client({ name: "kibi-consumer", version: "1.0.0" });
    await client.connect(
      new StdioClientTransport({
        command: "node",
        args: [KIBI_MCP],
        cwd: dir,
        env: {
          ...sandboxEnv(),
          GIT_CEILING_DIRECTORIES: path.dirname(dir),
        },
        stderr: "pipe",
      }),
    );
    clients.push(client);

    const result = await client.callTool({
      name: "kb_query",
      arguments: {},
    });
    expect(result.isError).toBe(true);
    const envelope = result.structuredContent as Json & {
      error: { code: string; message: string };
    };
    expect(envelope.error.code).toBe("GIT_REPOSITORY_UNREADABLE");
    expect(envelope.error.message).not.toContain("Query execution failed");
  }, 240_000);

  test("kb_query answers an input it cannot answer with VALIDATION_FAILED, not retryable", async () => {
    const dir = realpathSync(
      mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-query-refusal-")),
    );
    workspaces.push(dir);
    execFileSync("node", [KIBI_CLI, "init"], {
      cwd: dir,
      env: sandboxEnv(),
      stdio: "pipe",
      timeout: 120_000,
    });
    const client = new Client({ name: "kibi-consumer", version: "1.0.0" });
    await client.connect(
      new StdioClientTransport({
        command: "node",
        args: [KIBI_MCP],
        cwd: dir,
        env: sandboxEnv(),
        stderr: "pipe",
      }),
    );
    clients.push(client);

    for (const [args, field] of [
      [{ includeBody: true }, "includeBody"],
      [{ offset: -1 }, "offset"],
      [{ type: "nope" }, "type"],
    ] as const) {
      const result = await client.callTool({
        name: "kb_query",
        arguments: args,
      });
      expect(result.isError).toBe(true);
      const envelope = result.structuredContent as Json & {
        error: { code: string; message: string; retryable: boolean };
      };
      expect(envelope.error).toMatchObject({
        code: "VALIDATION_FAILED",
        retryable: false,
      });
      expect(envelope.error.message).toContain(field);
    }
  }, 240_000);
});
