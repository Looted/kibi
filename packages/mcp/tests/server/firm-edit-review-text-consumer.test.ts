import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { isolatedMcpSandboxEnv } from "../helpers/isolated-env.js";

/**
 * The text kibi-mcp returns for a firm-edit review of a firm requirement with
 * no recorded reason: the ask to record the person's reason is its first
 * line, ahead of the receipts, and the structured result names that step
 * before its data.
 */

const REPO_ROOT = path.resolve(import.meta.dir, "../../../..");
const KIBI_CLI = path.join(REPO_ROOT, "packages/cli/bin/kibi");
const KIBI_MCP = path.join(REPO_ROOT, "packages/mcp/bin/kibi-mcp");

const STATEMENT = "API keys must expire ninety days after they are created.";
const SOURCE = `export function expireKey(createdAt: number, now: number): boolean {
  return now - createdAt > 90 * 86_400_000;
}
`;

const workspaces: string[] = [];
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

function write(root: string, relativePath: string, content: string): void {
  const target = path.join(root, relativePath);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function firmWorkspace(): string {
  const dir = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-firm-review-")),
  );
  workspaces.push(dir);
  const run = (command: string, args: string[]) =>
    execFileSync(command, args, {
      cwd: dir,
      env: sandboxEnv(),
      stdio: "pipe",
      timeout: 120_000,
    });
  run("git", ["init", "-q", "-b", "main"]);
  run("node", [KIBI_CLI, "init"]);
  write(dir, "src/keys.ts", SOURCE);
  write(
    dir,
    ".kb/requirements/REQ-key-expiry.md",
    `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  write(
    dir,
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-expire-key",
      "    title: expireKey",
      "    sourceFile: src/keys.ts",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-key-expiry",
      "",
    ].join("\n"),
  );
  run("git", ["add", "-A"]);
  run("git", [
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.com",
    "commit",
    "--no-verify",
    "-q",
    "-m",
    "base",
  ]);
  run("node", [KIBI_CLI, "sync"]);
  return dir;
}

describe("kb_review_firm_edit text through kibi-mcp", () => {
  test("the ask to record the person's reason is the first line, before the receipts", async () => {
    const workspace = firmWorkspace();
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
      name: "kb_review_firm_edit",
      arguments: {
        reviews: [
          {
            requirementId: "REQ-key-expiry",
            sourceFile: "src/keys.ts",
            symbol: "expireKey",
            verdict: "keeps",
            note: "The constant is written another way; still ninety days.",
            statementVersion: firmEditStatementVersion(STATEMENT),
          },
        ],
      },
    });
    expect(result.isError ?? false).toBe(false);
    const content = result.content as { type: string; text: string }[];
    const ask =
      "No reason is recorded for REQ-key-expiry. Ask the person why, then record the reason they gave as why (kb_upsert or kb_record), in their words, or, only if they say they gave none, record that with their words.";
    const [first] = content;
    expect(first?.type).toBe("text");
    expect(first?.text.split("\n")[0]).toBe(ask);
    // The receipts follow the ask.
    expect(first?.text.indexOf("Recorded 1 firm-edit review")).toBeGreaterThan(
      first?.text.indexOf(ask) as number,
    );
    // The structured result names the step before its data.
    const keys = Object.keys(result.structuredContent as object);
    expect(keys.indexOf("nextActions")).toBeLessThan(keys.indexOf("data"));
  }, 180_000);
});
