import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { isolatedMcpSandboxEnv } from "../helpers/isolated-env.js";

/**
 * Consumer view of the consolidated MCP surface: the shipped kibi-mcp binary
 * is started over stdio in a fresh `kibi init` workspace and driven by a
 * standard MCP client, exactly as a host would.
 */

const REPO_ROOT = path.resolve(import.meta.dir, "../../../..");
const KIBI_CLI = path.join(REPO_ROOT, "packages/cli/bin/kibi");
const KIBI_MCP = path.join(REPO_ROOT, "packages/mcp/bin/kibi-mcp");

const AGENT_FACING_TOOLS = [
  "kb_query",
  "kb_search",
  "kb_status",
  "kb_skills",
  "kb_find_gaps",
  "kb_coverage",
  "kb_graph",
  "kb_model",
  "kb_upsert",
  "kb_record",
  "kb_delete",
  "kb_check",
  "kb_review_firm_edit",
  "kb_prepare_impact_review",
  "kb_author_impact_review",
  "kb_plan_bootstrap",
  "kb_compile_intent",
  "kb_apply_plan",
  "kb_supersede",
  "kb_ingest_proof",
];

/** The core profile: the core seven and the receipt tool, in catalog order. */
const CORE_TOOLS = [
  "kb_query",
  "kb_search",
  "kb_status",
  "kb_skills",
  "kb_upsert",
  "kb_record",
  "kb_check",
  "kb_review_firm_edit",
];

/** A freshly initialized KB is empty, so the bootstrap tools are listed too. */
const EMPTY_KB_TOOLS = [...CORE_TOOLS, "kb_plan_bootstrap", "kb_apply_plan"];

const FULL = { KIBI_MCP_TOOLS: "full" };
const CORE = { KIBI_MCP_TOOLS: "core" };

type Json = Record<string, unknown>;

const workspaces: string[] = [];
const clients: Client[] = [];

afterEach(async () => {
  for (const client of clients.splice(0)) await client.close();
  for (const dir of workspaces.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function sandboxEnv(
  extra: Record<string, string> = {},
): Record<string, string> {
  const env = isolatedMcpSandboxEnv(extra);
  for (const key of Object.keys(env)) {
    if (
      key.startsWith("KIBI_PROOF_") ||
      key === "KIBI_WORKSPACE" ||
      key === "KIBI_PROJECT_ROOT" ||
      key === "KIBI_ROOT" ||
      key === "KIBI_DIAGNOSTIC_MODE" ||
      (key === "KIBI_MCP_OPTIONAL_TOOLS" && extra[key] === undefined)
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

function kibi(cwd: string, args: string[], input?: Json): Json {
  const stdout = execFileSync(
    "node",
    [KIBI_CLI, ...args, ...(input ? ["--input", "-"] : [])],
    {
      cwd,
      env: sandboxEnv(),
      encoding: "utf8",
      input: input ? `${JSON.stringify(input)}\n` : undefined,
      timeout: 120_000,
    },
  );
  return JSON.parse(stdout) as Json;
}

function initWorkspace(): string {
  const dir = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-mcp-surface-")),
  );
  workspaces.push(dir);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: dir, env: sandboxEnv(), stdio: "pipe" });
  git("init", "-q", "-b", "main");
  execFileSync("node", [KIBI_CLI, "init"], {
    cwd: dir,
    env: sandboxEnv(),
    stdio: "pipe",
    timeout: 120_000,
  });
  execFileSync("node", [KIBI_CLI, "sync"], {
    cwd: dir,
    env: sandboxEnv(),
    stdio: "pipe",
    timeout: 120_000,
  });
  return dir;
}

async function connect(cwd: string, extra: Record<string, string> = {}) {
  const client = new Client({ name: "kibi-consumer", version: "1.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: "node",
      args: [KIBI_MCP],
      cwd,
      env: sandboxEnv(extra),
      stderr: "pipe",
    }),
  );
  clients.push(client);
  return client;
}

async function call(client: Client, name: string, args: Json): Promise<Json> {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError ?? false).toBe(false);
  const envelope = result.structuredContent as Json;
  return (envelope.data ?? envelope) as Json;
}

function requirementFiles(workspace: string): string[] {
  const dir = path.join(workspace, ".kb", "requirements");
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

describe("kibi-mcp consolidated tool surface", () => {
  test("lists all 20 tools by default and the core tools in the core profile, routes composites to the CLI operation payload, and dry-run upserts write nothing", async () => {
    const workspace = initWorkspace();
    const listed = await connect(workspace);
    expect((await listed.listTools()).tools.map((tool) => tool.name)).toEqual(
      AGENT_FACING_TOOLS,
    );
    const core = await connect(workspace, CORE);
    // The KB is empty after kibi init, so the bootstrap tools are listed.
    expect((await core.listTools()).tools.map((tool) => tool.name)).toEqual(
      EMPTY_KB_TOOLS,
    );
    const instructions = String(core.getInstructions());
    expect(instructions).toContain(
      `This server lists ${[
        "kb_search",
        "kb_query",
        "kb_record",
        "kb_upsert",
        "kb_check",
        "kb_status",
        "kb_skills",
        "kb_review_firm_edit",
        "kb_plan_bootstrap",
        "kb_apply_plan",
      ].join(", ")}.`,
    );
    expect(instructions).not.toContain("KIBI_MCP_TOOLS");
    const client = await connect(workspace, FULL);

    const { tools } = await client.listTools();
    const names = tools.map((tool) => tool.name);
    expect(names).toEqual(AGENT_FACING_TOOLS);
    expect(names).not.toContain("kb_sparql_remote");
    expect(names).not.toContain("kb_job_status");
    expect(String(client.getInstructions())).not.toContain("This server lists");

    // Composite kb_skills returns the routed kb_skills_list payload plus
    // the selector; the narrower operation stays on the CLI.
    const skills = await call(client, "kb_skills", { action: "list" });
    const cliSkills = kibi(workspace, ["skills-list"], {});
    expect(skills).toEqual({
      action: "list",
      ...(cliSkills.data as Json),
    });

    // Composite kb_model mode:analyze returns the semantic advisor receipt.
    const text = "Every client call must carry an API key.";
    const model = await call(client, "kb_model", { mode: "analyze", text });
    const cliAdvisor = kibi(workspace, ["semantic-advisor"], { text });
    expect(model).toEqual({ mode: "analyze", ...(cliAdvisor.data as Json) });

    // kb_upsert with dryRun validates and writes nothing.
    const before = requirementFiles(workspace);
    const dryRun = await call(client, "kb_upsert", {
      dryRun: true,
      type: "req",
      id: "REQ-consumer-dry-run",
      properties: {
        title: "Consumer dry run",
        status: "open",
        priority: "should",
      },
    });
    expect(dryRun.dryRun).toBe(true);
    expect(dryRun.skippedEffects).toEqual(["kb-write", "workspace-write"]);
    expect(requirementFiles(workspace)).toEqual(before);
    const query = await call(client, "kb_query", {
      id: "REQ-consumer-dry-run",
    });
    expect(query.entities).toEqual([]);

    // kb_record with dryRun returns the one kb_upsert payload it stands for
    // and kb_upsert's dry run of it, and writes nothing; the CLI agrees.
    writeFileSync(
      path.join(workspace, "src-quota.ts"),
      "export function capCalls(calls: string[]): string[] {\n  return calls.slice(0, 20);\n}\n",
    );
    const recordInput = {
      statement: "The quota page must list at most twenty client calls.",
      why: "Reason not stated",
      saidBy: "agent",
      code: [{ file: "src-quota.ts", symbol: "capCalls" }],
      dryRun: true,
    };
    const recorded = await call(client, "kb_record", recordInput);
    expect(recorded.dryRun).toBe(true);
    expect(recorded.valid).toBe(true);
    expect((recorded.upsert as Json).type).toBe("req");
    expect(recorded.skippedEffects).toEqual(["kb-write", "workspace-write"]);
    expect(requirementFiles(workspace)).toEqual(before);
    const cliRecord = kibi(workspace, ["record"], recordInput);
    expect((cliRecord.data as Json).upsert).toEqual(recorded.upsert);
  }, 180_000);

  test("a rejected input keeps its Kibi error code on MCP, as on the CLI JSON route", async () => {
    const workspace = initWorkspace();
    const client = await connect(workspace, FULL);
    const input = {
      intent: "Refunds must not exceed the original charge.",
      mode: "create",
      context: "Reason not stated.",
      clauses: ["Refunds are capped at the charge."],
    };

    const result = (await client.callTool({
      name: "kb_compile_intent",
      arguments: input,
    })) as {
      isError?: boolean;
      content: { type: string; text: string }[];
      structuredContent?: Json;
    };
    expect(result.isError).toBe(true);
    const envelope = result.structuredContent as Json;
    expect(envelope.status).toBe("error");
    const error = envelope.error as Json;
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.retryable).toBe(false);
    expect(String(error.message)).toContain(
      'this clause does not occur in it: "Refunds are capped at the charge"',
    );
    expect(result.content[0]?.text).toBe(
      `Tool kb_compile_intent failed: [VALIDATION_FAILED] ${error.message}`,
    );

    // The CLI JSON route answers the same input with the same error.
    let cliStdout = "";
    try {
      kibi(workspace, ["compile-intent"], input);
    } catch (failure) {
      cliStdout = String((failure as { stdout?: string }).stdout ?? "");
    }
    const cli = JSON.parse(cliStdout) as Json;
    expect(cli.status).toBe("error");
    expect(cli.error).toEqual(error);
  }, 180_000);

  test("advertises each tool within its size budget and spells out a stubbed field when it rejects one", async () => {
    const workspace = initWorkspace();
    const client = await connect(workspace, FULL);

    // Every session loads these definitions, so their size is a cost every
    // host pays. kb_upsert advertises its capture fields only, and every
    // field description is one short line.
    const { tools } = await client.listTools();
    const budget = (name: string) => (name === "kb_upsert" ? 16_000 : 15_000);
    for (const tool of tools) {
      expect({
        name: tool.name,
        size: JSON.stringify(tool).length <= budget(tool.name),
      }).toEqual({ name: tool.name, size: true });
    }
    const size = (list: typeof tools) =>
      list.reduce((total, tool) => total + JSON.stringify(tool).length, 0);
    // What a model reads of a tool: its description and input schema.
    const modelFacing = (list: typeof tools) =>
      list.reduce(
        (total, tool) =>
          total +
          (tool.description ?? "").length +
          JSON.stringify(tool.inputSchema).length,
        0,
      );
    expect(size(tools)).toBeLessThanOrEqual(133_000);
    expect(modelFacing(tools)).toBeLessThanOrEqual(67_000);
    // The core profile of an empty KB lists ten tools at about half.
    const core = (await (await connect(workspace, CORE)).listTools()).tools;
    expect(core.map((tool) => tool.name)).toEqual(EMPTY_KB_TOOLS);
    expect(size(core)).toBeLessThanOrEqual(64_000);
    expect(modelFacing(core)).toBeLessThanOrEqual(35_000);
    const longDescriptions: string[] = [];
    const walk = (name: string, value: unknown): void => {
      if (Array.isArray(value)) {
        for (const child of value) walk(name, child);
        return;
      }
      if (value === null || typeof value !== "object") return;
      for (const [key, child] of Object.entries(value)) {
        if (key === "description" && typeof child === "string") {
          if (child.length > 120) longDescriptions.push(`${name}: ${child}`);
        } else walk(name, child);
      }
    };
    for (const tool of tools) walk(tool.name, tool.inputSchema);
    expect(longDescriptions).toEqual([]);
    const upsert = tools.find((tool) => tool.name === "kb_upsert");
    const fields = (
      (upsert?.inputSchema.properties as Json).properties as {
        properties: Record<string, Json>;
      }
    ).properties;
    expect(JSON.stringify(upsert?.inputSchema).length).toBeLessThanOrEqual(
      9_000,
    );
    expect(Object.keys(fields)).toHaveLength(15);
    expect(fields.proof_contract).toBeUndefined();
    expect(fields.proof_receipts).toBeUndefined();
    // The fields that carry the person's intent stay advertised in full.
    expect(fields.origin?.properties).toBeDefined();
    expect(String(fields.firmness?.description)).toContain("origin.ref");

    // The full contract still validates: a malformed proof contract is
    // refused, and the refusal carries the field's full schema.
    const input = {
      type: "test",
      id: "TEST-consumer-bad-contract",
      dryRun: true,
      properties: {
        title: "Bad contract",
        status: "open",
        proof_contract: { version: "kibi.proof-contract.v1" },
      },
    };
    // A raw request: the SDK's callTool checks an error envelope against
    // the tool's success output schema.
    const result = (await client.request(
      { method: "tools/call", params: { name: "kb_upsert", arguments: input } },
      CallToolResultSchema,
    )) as { isError?: boolean; structuredContent?: Json };
    expect(result.isError).toBe(true);
    const error = (result.structuredContent as Json).error as Json;
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(String(error.message)).toContain(
      "/properties/proof_contract must have required property 'integration'",
    );
    expect(String(error.message)).toContain(
      '/properties/proof_contract full schema: {"type":"object"',
    );

    let cliStdout = "";
    try {
      kibi(workspace, ["upsert"], input);
    } catch (failure) {
      cliStdout = String((failure as { stdout?: string }).stdout ?? "");
    }
    // The CLI route adds its own `--schema` pointer after the same message.
    const cliError = (JSON.parse(cliStdout) as Json).error as Json;
    expect(cliError.code).toBe(error.code);
    expect(String(cliError.message).startsWith(String(error.message))).toBe(
      true,
    );
  }, 180_000);

  test("registers optional tools only when KIBI_MCP_OPTIONAL_TOOLS names them", async () => {
    const workspace = initWorkspace();
    const jobOnly = await connect(workspace, {
      ...FULL,
      KIBI_MCP_OPTIONAL_TOOLS: "kb_job_status",
    });
    const jobNames = (await jobOnly.listTools()).tools.map((t) => t.name);
    expect(jobNames).toEqual([...AGENT_FACING_TOOLS, "kb_job_status"]);

    const all = await connect(workspace, {
      ...FULL,
      KIBI_MCP_OPTIONAL_TOOLS: "all",
    });
    const allNames = (await all.listTools()).tools.map((t) => t.name);
    expect(allNames.sort()).toEqual(
      [...AGENT_FACING_TOOLS, "kb_job_status", "kb_sparql_remote"].sort(),
    );
  }, 180_000);
});
