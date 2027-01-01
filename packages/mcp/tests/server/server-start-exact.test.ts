import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { overrideGitLookup } from "@getkibi/agent-core/git-executable";
import * as kibiLevel from "@getkibi/agent-core/kibi-level";
import * as pluginOffers from "@getkibi/agent-core/plugin-offers";
import { SESSION_BRIEF } from "@getkibi/agent-core/session-brief";
import { operationInputShapeLines } from "@getkibi/runtime";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import * as diagnostics from "../../src/diagnostics.js";
import * as environment from "../../src/env.js";
import { serverInstructions, startServer } from "../../src/server.js";
import * as docs from "../../src/server/docs.js";
import { KIBI_ICONS } from "../../src/server/icons.js";
import * as tools from "../../src/server/tools.js";
import * as transport from "../../src/server/transport.js";
import * as router from "../../src/server/workspace-router.js";
import { REMEMBER_UNLISTED_TOOLS, TOOLS } from "../../src/tools-config.js";
import * as telemetry from "../../src/usage-telemetry.js";
import { resolveWorkspaceRoot } from "../../src/workspace.js";

const spies: { mockRestore: () => void }[] = [];
// The checkout's own plugin offer depends on what was already shown in it.
beforeEach(() => {
  spies.push(
    spyOn(pluginOffers, "pluginOfferSessionNote").mockReturnValue(null),
  );
});
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
  router.setWorkspaceRouter(undefined);
});

describe("startServer", () => {
  test("names the server, gives its instructions and wires every part once", async () => {
    const order: string[] = [];
    const track = <T extends object, K extends keyof T>(target: T, key: K) =>
      spies.push(
        spyOn(target, key as never).mockImplementation((() => {
          order.push(String(key));
          return undefined;
        }) as never),
      );
    track(transport, "keepStdoutForProtocol");
    track(environment, "loadDefaultEnvFile");
    track(diagnostics, "initializeDiagnosticMode");
    track(telemetry, "startMcpTelemetry");
    track(docs, "setupDocsAndPrompts");
    track(tools, "registerAllTools");
    track(transport, "setupTransportHandlers");
    const connect = spyOn(transport, "connectTransport").mockImplementation(
      async () => {
        order.push("connectTransport");
      },
    );
    spies.push(connect);
    const setRouter = spyOn(router, "setWorkspaceRouter");
    spies.push(setRouter);

    // An installed Git that is not on PATH: starting the server adds it.
    const gitHome = mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-git-"));
    const git = path.join(gitHome, "git");
    writeFileSync(git, "#!/bin/sh\necho git version 9.9.9\n", { mode: 0o755 });
    overrideGitLookup({ locations: () => [git] });
    const savedPath = process.env.PATH;
    const empty = path.join(gitHome, "empty");
    process.env.PATH = empty;
    let startedPath: string | undefined;

    const profile = process.env.KIBI_MCP_TOOLS;
    process.env.KIBI_MCP_TOOLS = "core";
    try {
      await startServer();
      startedPath = process.env.PATH;
    } finally {
      overrideGitLookup({});
      process.env.PATH = savedPath;
      rmSync(gitHome, { recursive: true, force: true });
      if (profile === undefined)
        Reflect.deleteProperty(process.env, "KIBI_MCP_TOOLS");
      else process.env.KIBI_MCP_TOOLS = profile;
    }

    expect(startedPath).toBe(`${empty}${path.delimiter}${gitHome}`);
    expect(order).toStrictEqual([
      "keepStdoutForProtocol",
      "loadDefaultEnvFile",
      "initializeDiagnosticMode",
      "startMcpTelemetry",
      "setupDocsAndPrompts",
      "registerAllTools",
      "setupTransportHandlers",
      "connectTransport",
    ]);
    const server = connect.mock.calls[0]?.[0] as McpServer;
    const inner = server.server as unknown as {
      _serverInfo: unknown;
      _instructions: unknown;
    };
    const version = JSON.parse(
      readFileSync(
        path.join(import.meta.dir, "..", "..", "package.json"),
        "utf8",
      ),
    ).version;
    const releaseManifest = JSON.parse(
      readFileSync(
        path.join(import.meta.dir, "..", "..", "..", "core", "release.json"),
        "utf8",
      ),
    ) as { release: string };
    expect(inner._serverInfo).toStrictEqual({
      name: "kibi-mcp",
      title: `Kibi MCP (Kibi ${releaseManifest.release})`,
      description:
        "Requirements framework for AI coding agents: branch-local knowledge base for requirements, scenarios, tests, facts, and code-symbol traceability.",
      websiteUrl: "https://github.com/Looted/kibi",
      version,
      icons: KIBI_ICONS,
    });
    // This repository's knowledge base is not empty: the core profile
    // lists the seven core tools and the receipt tool, and the instructions
    // say where the rest is.
    const listed = new Set([
      "kb_search",
      "kb_query",
      "kb_record",
      "kb_upsert",
      "kb_check",
      "kb_status",
      "kb_skills",
      "kb_review_firm_edit",
    ]);
    expect(inner._instructions).toBe(serverInstructions(listed));
    expect(inner._instructions).toBe(
      [
        SESSION_BRIEF,
        "kb_search answers a question with the governing requirements, facts, ADRs and tests; kb_query looks up an exact id or sourceFile; kb_record records a stated rule; kb_upsert writes and models; kb_check validates; kb_status reports freshness.",
        ...operationInputShapeLines(),
        "Workflow guidance: kb_skills with action load and id kibi-usage. For first-time repository setup, use the kibi-bootstrap prompt.",
        "This server lists kb_search, kb_query, kb_record, kb_upsert, kb_check, kb_status, kb_skills, kb_review_firm_edit. The other Kibi operations (kb_find_gaps, kb_coverage, kb_graph, kb_model, kb_delete, kb_prepare_impact_review, kb_author_impact_review, kb_plan_bootstrap, kb_compile_intent, kb_apply_plan, kb_supersede, kb_ingest_proof) run through the project CLI with the same input: npx --no-install kibi <command> (kibi --help lists them; JSON routes read --input -).",
      ].join("\n"),
    );
    expect(
      (tools.registerAllTools as unknown as { mock: { calls: unknown[][] } })
        .mock.calls[0]?.[2],
    ).toStrictEqual(listed);
    expect(setRouter).toHaveBeenCalledTimes(1);
    const installed = setRouter.mock.calls[0]?.[0];
    expect(installed).toBeInstanceOf(router.WorkspaceRouter);
    expect(
      (installed as unknown as { attachedRoot: string }).attachedRoot,
    ).toBe(realpathSync(resolveWorkspaceRoot()));
    for (const spy of [
      tools.registerAllTools,
      docs.setupDocsAndPrompts,
      transport.setupTransportHandlers,
    ] as unknown as { mock: { calls: unknown[][] } }[]) {
      expect(spy.mock.calls[0]?.[0]).toBe(server);
    }
    const transportArg = (
      transport.setupTransportHandlers as unknown as {
        mock: { calls: unknown[][] };
      }
    ).mock.calls[0]?.[1];
    expect(connect.mock.calls[0]?.[1] as unknown).toBe(transportArg);
    expect(transportArg).toBeDefined();
  });
});

describe("a server at Kibi level remember", () => {
  test("does not name the tools that level leaves out as reachable through the CLI", async () => {
    for (const [target, key] of [
      [transport, "keepStdoutForProtocol"],
      [environment, "loadDefaultEnvFile"],
      [diagnostics, "initializeDiagnosticMode"],
      [telemetry, "startMcpTelemetry"],
      [docs, "setupDocsAndPrompts"],
      [tools, "registerAllTools"],
      [transport, "setupTransportHandlers"],
    ] as const) {
      spies.push(
        spyOn(target as never, key as never).mockImplementation(
          (() => undefined) as never,
        ),
      );
    }
    const connect = spyOn(transport, "connectTransport").mockImplementation(
      async () => undefined,
    );
    spies.push(connect);
    spies.push(
      spyOn(kibiLevel, "readKibiLevel").mockReturnValue({
        level: "remember",
        source: "package.json",
      } as never),
    );
    const profile = process.env.KIBI_MCP_TOOLS;
    process.env.KIBI_MCP_TOOLS = "full";
    try {
      await startServer();
    } finally {
      if (profile === undefined)
        Reflect.deleteProperty(process.env, "KIBI_MCP_TOOLS");
      else process.env.KIBI_MCP_TOOLS = profile;
    }
    const server = connect.mock.calls[0]?.[0] as McpServer;
    const instructions = (server.server as unknown as { _instructions: string })
      ._instructions;
    const listed = (
      tools.registerAllTools as unknown as { mock: { calls: unknown[][] } }
    ).mock.calls[0]?.[2] as ReadonlySet<string>;
    expect(listed.has("kb_ingest_proof")).toBe(false);
    expect(instructions).toBe(
      serverInstructions(listed, TOOLS, REMEMBER_UNLISTED_TOOLS, "remember"),
    );
    expect(instructions).not.toContain("kb_ingest_proof");
  });
});

describe("a server started with no workspace", () => {
  function stubStart() {
    for (const [target, key] of [
      [transport, "keepStdoutForProtocol"],
      [environment, "loadDefaultEnvFile"],
      [diagnostics, "initializeDiagnosticMode"],
      [telemetry, "startMcpTelemetry"],
      [docs, "setupDocsAndPrompts"],
      [tools, "registerAllTools"],
      [transport, "setupTransportHandlers"],
      [transport, "connectTransport"],
    ] as const) {
      spies.push(
        spyOn(target as never, key as never).mockImplementation(
          (() => undefined) as never,
        ),
      );
    }
    const setRouter = spyOn(router, "setWorkspaceRouter");
    spies.push(setRouter);
    return setRouter;
  }

  test("routes every call and tells the agent to pass workspaceRoot", async () => {
    const setRouter = stubStart();
    process.env[router.NO_WORKSPACE_ENV] = "1";
    try {
      await startServer();
    } finally {
      Reflect.deleteProperty(process.env, router.NO_WORKSPACE_ENV);
    }
    const installed = setRouter.mock.calls[0]?.[0] as router.WorkspaceRouter;
    expect(installed.unattached).toBe(true);
  });

  test("the switch may be padded with spaces", async () => {
    const setRouter = stubStart();
    process.env[router.NO_WORKSPACE_ENV] = " 1 ";
    try {
      await startServer();
    } finally {
      Reflect.deleteProperty(process.env, router.NO_WORKSPACE_ENV);
    }
    const installed = setRouter.mock.calls[0]?.[0] as router.WorkspaceRouter;
    expect(installed.unattached).toBe(true);
  });

  test("a server without the switch keeps its workspace", async () => {
    const setRouter = stubStart();
    await startServer();
    const installed = setRouter.mock.calls[0]?.[0] as router.WorkspaceRouter;
    expect(installed.unattached).toBe(false);
  });

  test("its instructions name workspaceRoot", () => {
    const plain = serverInstructions();
    const unattached = serverInstructions(
      undefined,
      undefined,
      undefined,
      undefined,
      true,
    );
    expect(plain).not.toContain("not attached to a project");
    expect(unattached).toContain(
      "This server is not attached to a project: pass workspaceRoot (the absolute path of the Kibi project) on every call; a call without it is refused.",
    );
  });
});

describe("the plugin offer in the instructions", () => {
  async function started(
    env: Readonly<Record<string, string>>,
  ): Promise<{ instructions: string; asked: unknown[][] }> {
    for (const [target, key] of [
      [transport, "keepStdoutForProtocol"],
      [environment, "loadDefaultEnvFile"],
      [diagnostics, "initializeDiagnosticMode"],
      [telemetry, "startMcpTelemetry"],
      [docs, "setupDocsAndPrompts"],
      [tools, "registerAllTools"],
      [transport, "setupTransportHandlers"],
    ] as const) {
      spies.push(
        spyOn(target as never, key as never).mockImplementation(
          (() => undefined) as never,
        ),
      );
    }
    const connect = spyOn(transport, "connectTransport").mockImplementation(
      async () => undefined,
    );
    const offer = spyOn(pluginOffers, "pluginOfferSessionNote").mockReturnValue(
      "THE OFFER",
    );
    spies.push(connect, offer);
    const saved = new Map(
      [pluginOffers.PLUGIN_OFFER_HOOK_ENV, router.NO_WORKSPACE_ENV].map(
        (name) => [name, process.env[name]],
      ),
    );
    for (const name of saved.keys()) Reflect.deleteProperty(process.env, name);
    Object.assign(process.env, env);
    try {
      await startServer();
    } finally {
      for (const [name, value] of saved)
        if (value === undefined) Reflect.deleteProperty(process.env, name);
        else process.env[name] = value;
    }
    const server = connect.mock.calls[0]?.[0] as McpServer;
    return {
      instructions: (server.server as unknown as { _instructions: string })
        ._instructions,
      asked: offer.mock.calls,
    };
  }

  test("a server configured directly carries its workspace's offer", async () => {
    const { release } = JSON.parse(
      readFileSync(
        path.join(import.meta.dir, "..", "..", "..", "core", "release.json"),
        "utf8",
      ),
    ) as { release: string };
    const { instructions, asked } = await started({});
    expect(instructions.split("\n")).toContain("THE OFFER");
    // With its own release, for a workspace that has no Kibi installed.
    expect(asked).toEqual([[realpathSync(resolveWorkspaceRoot()), release]]);
  });

  test("a server whose launcher's hook carries it neither asks for it nor says it", async () => {
    const { instructions, asked } = await started({
      [pluginOffers.PLUGIN_OFFER_HOOK_ENV]: "1",
    });
    expect(instructions).not.toContain("THE OFFER");
    expect(asked).toEqual([]);
  });

  test("a server with no workspace has none to ask about", async () => {
    const { instructions, asked } = await started({
      [router.NO_WORKSPACE_ENV]: "1",
    });
    expect(instructions).not.toContain("THE OFFER");
    expect(asked).toEqual([]);
  });
});
