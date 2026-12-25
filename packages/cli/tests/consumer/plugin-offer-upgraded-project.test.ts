// executable_for TEST-kibi-plugin-offer-upgraded-project
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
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
function sessionStart(): string {
  const run = spawnSync("node", [CLAUDE_HOOK], {
    cwd: ws.root,
    encoding: "utf8",
    input: JSON.stringify({
      hook_event_name: "SessionStart",
      source: "startup",
      session_id: "offer",
      cwd: ws.root,
    }),
  });
  const output = JSON.parse(run.stdout) as {
    hookSpecificOutput: { additionalContext: string };
  };
  return output.hookSpecificOutput.additionalContext;
}

/** The instructions the MCP server answers `initialize` with. */
function initializeInstructions(): string {
  const run = spawnSync("node", [MCP_SERVER], {
    cwd: ws.root,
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
