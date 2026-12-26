// executable_for TEST-kibi-plugin-offer-upgraded-project
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "../helpers/isolated-env.js";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

const REPOSITORY = path.resolve(import.meta.dir, "../../../..");
const CLAUDE_HOOK = path.join(
  REPOSITORY,
  "packages/claude/lib/hook-runner.mjs",
);
const OPENCLAW_PLUGIN = path.join(
  REPOSITORY,
  "packages/openclaw/dist/plugin.js",
);
const CLI = path.join(REPOSITORY, "packages/cli/bin/kibi");
const MCP_SERVER = path.join(REPOSITORY, "packages/mcp/bin/kibi-mcp");
const UI = "@getkibi/plugin-ui";

let ws: ConsumerWorkspace;

// A project that was set up before the plugins existed: it has a knowledge
// base, components nothing was offered for, and no bootstrap left to plan.
beforeAll(() => {
  ws = createConsumerWorkspace("kibi-plugin-offer-");
  ws.write("src/Button.tsx", "export const Button = () => null;\n");
  ws.git("add", ".");
  ws.git("commit", "-m", "Add a component");
  ws.sync();
});

afterAll(() => ws.cleanup());

function status(): Json {
  return ws.json(["status"], {}).data as Json;
}

function doctorRow(): Json {
  const run = ws.kibi(["doctor", "--format", "json"]);
  const checks = (JSON.parse(run.stdout) as Json).checks as Json[];
  return checks.find((check) => check.name === "Plugin offers") as Json;
}

/** The context Claude Code's session-start hook adds. */
function sessionStart(root = ws.root): string {
  const run = spawnSync("node", [CLAUDE_HOOK], {
    cwd: root,
    encoding: "utf8",
    input: JSON.stringify({
      hook_event_name: "SessionStart",
      source: "startup",
      session_id: "offer",
      cwd: root,
    }),
  });
  const output = JSON.parse(run.stdout) as {
    hookSpecificOutput: { additionalContext: string };
  };
  return output.hookSpecificOutput.additionalContext;
}

/** What the OpenClaw plugin adds to a new session's first tool result. */
function openClawBrief(root = ws.root): string {
  const script = `
    import { createKibiOpenClaw } from ${JSON.stringify(OPENCLAW_PLUGIN)};
    let middleware;
    createKibiOpenClaw({ env: {} }).register({
      on() {},
      registerAgentToolResultMiddleware(fn) { middleware = fn; },
    });
    const post = middleware(
      { toolCallId: "1", toolName: "read", args: { path: "package.json" }, cwd: process.cwd(), result: { content: [] } },
      { sessionKey: "agent:main:offer" },
    );
    process.stdout.write(post.result.content[0].text);
  `;
  const run = spawnSync("node", ["--input-type=module", "-e", script], {
    cwd: root,
    encoding: "utf8",
  });
  return run.stdout;
}

/**
 * The instructions the MCP server answers `initialize` with, started directly
 * or, with `fromPlugin`, by a Kibi plugin's launcher.
 */
function initializeInstructions(root = ws.root, fromPlugin = false): string {
  const run = spawnSync("node", [MCP_SERVER], {
    cwd: root,
    env: {
      ...process.env,
      KIBI_OFFER_IN_SESSION_START: fromPlugin ? "1" : "",
    },
    encoding: "utf8",
    input: `${JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "1" },
      },
    })}\n`,
    timeout: 60_000,
  });
  const line = run.stdout.split("\n").find((row) => row.includes('"id":1'));
  return (JSON.parse(line as string) as { result: { instructions: string } })
    .result.instructions;
}

describe("a project that never plans a bootstrap again", () => {
  test("kibi status names the plugin, why it fits and both answers", () => {
    expect(status().pluginOffers).toEqual([
      {
        package: UI,
        reason: "1 UI component file(s) found",
        enable: `Install ${UI} as dev dependencies with the project's package manager and add ${UI} to package.json kibi.plugins with "kibi.check-policy.v1": { "mode": "augment" }.`,
        decline: `Add "${UI}" to package.json kibi.declinedPlugins.`,
      },
    ]);
    expect(ws.text(["status"])).toContain("Ask the person once");
  });

  test("kibi doctor warns without failing", () => {
    const row = doctorRow();
    expect(row.passed).toBe(true);
    expect(row.warning).toBe(true);
    expect(row.message).toBe(`${UI} fits (1 UI component file(s) found)`);
    expect(row.remediation).toContain("kibi.declinedPlugins");
  });

  test("the first session hears it, and no later one of the same release", () => {
    expect(sessionStart()).toContain(`- ${UI} (1 UI component file(s) found)`);
    expect(sessionStart()).not.toContain(UI);
    expect(initializeInstructions()).not.toContain(UI);
    expect(ws.git("status", "--porcelain", ".kb")).toBe("");
  });

  test("the MCP instructions carry it to a client without hooks, once", () => {
    ws.write(
      "node_modules/@getkibi/core/release.json",
      '{"release":"2099.1.0"}',
    );
    expect(initializeInstructions()).toContain(`- ${UI} (`);
    expect(initializeInstructions()).not.toContain(UI);
    expect(sessionStart()).not.toContain(UI);
  });

  test("an OpenClaw Gateway's first brief carries it, once", () => {
    ws.write(
      "node_modules/@getkibi/core/release.json",
      '{"release":"2099.1.5"}',
    );
    expect(openClawBrief()).toContain(`- ${UI} (`);
    expect(openClawBrief()).not.toContain(UI);
  });

  test("a package.json that cannot be read offers nothing and records nothing", () => {
    ws.write(
      "node_modules/@getkibi/core/release.json",
      '{"release":"2099.1.7"}',
    );
    for (const text of [
      "<<<<<<< HEAD\n{}\n=======\n{}\n>>>>>>> other\n",
      `\uFEFF{"kibi":{"declinedPlugins":["${UI}"]}}\n`,
      `{"kibi":{"declinedPlugins":"${UI}"}}\n`,
    ]) {
      ws.write("package.json", text);
      expect(status().pluginOffers).toBeUndefined();
      expect(doctorRow().warning).toBeUndefined();
      expect(sessionStart()).not.toContain(UI);
      expect(initializeInstructions()).not.toContain(UI);
    }
    expect(
      existsSync(path.join(ws.root, ".git/kibi/plugin-offer/2099.1.7")),
    ).toBe(false);
    ws.write("package.json", "{}\n");
    expect(sessionStart()).toContain(`- ${UI} (`);
  }, 120_000);

  test("an answered offer is not shown again", () => {
    ws.write("package.json", `{"kibi":{"declinedPlugins":["${UI}"]}}\n`);
    ws.write(
      "node_modules/@getkibi/core/release.json",
      '{"release":"2099.2.0"}',
    );
    expect(status().pluginOffers).toBeUndefined();
    expect(doctorRow().warning).toBeUndefined();
    expect(sessionStart()).not.toContain(UI);
    expect(initializeInstructions()).not.toContain(UI);
  });
});

// Go sources nothing reads yet: the tree-sitter plugin fits.
describe("a project the tree-sitter plugin fits", () => {
  const TREESITTER = "@getkibi/plugin-treesitter";
  const offered = `- ${TREESITTER} (1 Go source file(s); \`kibi status\` lists the grammar packs to install)`;
  let go: ConsumerWorkspace;
  const release = (value: string) =>
    go.write(
      "node_modules/@getkibi/core/release.json",
      `{"release":"${value}"}`,
    );

  beforeAll(() => {
    go = createConsumerWorkspace("kibi-plugin-offer-go-");
    go.write("main.go", "package main\n");
    go.git("add", ".");
    go.git("commit", "-m", "Add a Go source");
    go.sync();
  });

  afterAll(() => go.cleanup());

  test("hears it at session start, after a plugin's server started first", () => {
    release("2099.1.0");
    expect(initializeInstructions(go.root, true)).not.toContain(TREESITTER);
    expect(sessionStart(go.root)).toContain(offered);
    expect(sessionStart(go.root)).not.toContain(TREESITTER);
  });

  test("hears it from a directly configured server's instructions", () => {
    release("2099.2.0");
    const instructions = initializeInstructions(go.root);
    expect(instructions).toContain(offered);
    // Kept within what clients that cut long instructions still show.
    expect(
      instructions.indexOf("Either answer stops this offer."),
    ).toBeLessThan(2000);
    expect(sessionStart(go.root)).not.toContain(TREESITTER);
  });

  test("the server records its own release where the workspace has none", () => {
    for (const made of ["node_modules", ".git/kibi/plugin-offer"])
      rmSync(path.join(go.root, made), { recursive: true, force: true });
    expect(initializeInstructions(go.root)).toContain(offered);
    const own = JSON.parse(
      readFileSync(path.join(REPOSITORY, "packages/core/release.json"), "utf8"),
    ) as { release: string };
    expect(readdirSync(path.join(go.root, ".git/kibi/plugin-offer"))).toEqual([
      own.release,
    ]);
  });

  test("status lists the grammar pack to install", () => {
    const status = go.json(["status"], {}).data as Json;
    expect((status.pluginOffers as Json[])[0]).toMatchObject({
      package: TREESITTER,
      reason: "1 Go source file(s)",
    });
    expect((status.pluginOffers as Json[])[0]?.enable).toContain(
      "@getkibi/lang-go",
    );
  });

  test("kibi status in a subdirectory prints the same offer", () => {
    go.write("docs/a.md", "# a\n");
    const run = spawnSync("node", [CLI, "status"], {
      cwd: path.join(go.root, "docs"),
      encoding: "utf8",
      timeout: 60_000,
    });
    expect(run.stdout).toContain(`- ${TREESITTER} (1 Go source file(s))`);
    expect(run.stdout).toContain("Ask the person once");
  });
});
