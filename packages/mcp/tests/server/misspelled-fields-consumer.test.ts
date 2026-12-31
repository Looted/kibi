import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { loadOperationSpec } from "../../../cli/src/cli-operation-loader.js";
import { isolatedMcpSandboxEnv } from "../helpers/isolated-env.js";

/**
 * A misspelled root field of every tool, sent through kibi-mcp: the refusal
 * names it, and no structured retry loses its value without saying so.
 */

const REPO_ROOT = path.resolve(import.meta.dir, "../../../..");
const KIBI_CLI = path.join(REPO_ROOT, "packages/cli/bin/kibi");
const KIBI_MCP = path.join(REPO_ROOT, "packages/mcp/bin/kibi-mcp");

type Json = Record<string, unknown>;

function sandboxEnv(): Record<string, string> {
  const env = isolatedMcpSandboxEnv({ KIBI_MCP_TOOLS: "full" });
  for (const key of Object.keys(env)) {
    if (
      key.startsWith("KIBI_PROOF_") ||
      key === "KIBI_WORKSPACE" ||
      key === "KIBI_PROJECT_ROOT" ||
      key === "KIBI_ROOT" ||
      key === "KIBI_DIAGNOSTIC_MODE"
    )
      Reflect.deleteProperty(env, key);
  }
  return Object.fromEntries(
    Object.entries(env).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

let root: string;
let client: Client;

beforeAll(async () => {
  root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "kibi-misspelled-")));
  const run = (command: string, args: string[]) =>
    execFileSync(command, args, {
      cwd: root,
      env: sandboxEnv(),
      stdio: "pipe",
      timeout: 180_000,
    });
  run("git", ["init", "-q", "-b", "main"]);
  run("node", [KIBI_CLI, "init"]);
  client = await connect();
}, 600_000);

async function connect(): Promise<Client> {
  const connected = new Client({ name: "kibi-consumer", version: "1.0.0" });
  await connected.connect(
    new StdioClientTransport({
      command: "node",
      args: [KIBI_MCP],
      cwd: root,
      env: sandboxEnv(),
      stderr: "pipe",
    }),
  );
  return connected;
}

/** The tool names, on a connection of its own: listing makes a client judge every later result by the success schema. */
async function toolNames(): Promise<string[]> {
  const listing = await connect();
  const { tools } = await listing.listTools();
  await listing.close();
  return tools.map((tool) => tool.name);
}

afterAll(async () => {
  await client.close();
  spawnSync("node", [KIBI_CLI, "engine", "stop"], {
    cwd: root,
    env: sandboxEnv(),
    timeout: 60_000,
  });
  rmSync(root, { recursive: true, force: true });
}, 180_000);

async function call(name: string, args: Json) {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as { type: string; text: string }[];
  return {
    failed: result.isError === true,
    text: content.map((part) => part.text).join("\n"),
    envelope: (result.structuredContent ?? {}) as Json,
  };
}

/** A value the schema accepts, with every field it requires. */
function sample(schema: Json): unknown {
  if (schema.const !== undefined) return schema.const;
  if (Array.isArray(schema.enum)) return schema.enum[0];
  const choice = (schema.anyOf ?? schema.oneOf) as Json[] | undefined;
  if (choice?.[0] !== undefined && schema.type === undefined)
    return sample(choice[0]);
  if (schema.type === "boolean") return true;
  if (schema.type === "integer" || schema.type === "number")
    return schema.minimum ?? 1;
  if (schema.type === "array") return [sample((schema.items ?? {}) as Json)];
  const properties = (schema.properties ?? {}) as Record<string, Json>;
  if (schema.type === "object" || schema.properties !== undefined)
    return Object.fromEntries(
      ((schema.required ?? []) as string[]).map((name) => [
        name,
        sample(properties[name] ?? {}),
      ]),
    );
  return "REQ-sample";
}

const otherCase = (name: string) =>
  /[A-Z]/.test(name)
    ? name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase()
    : name.replace(/_(\w)/g, (_all, letter: string) => letter.toUpperCase());

describe("a misspelled root field of any tool", () => {
  test("is named, and the structured retry keeps its value or names it", async () => {
    let refusals = 0;
    let renamed = 0;
    let leftOut = 0;
    for (const tool of await toolNames()) {
      const spec = await loadOperationSpec(tool as never);
      const schema = spec.businessInputSchema as unknown as Json;
      const properties = (schema.properties ?? {}) as Record<string, Json>;
      const base = sample({ ...schema, type: "object" }) as Json;
      for (const [field, fieldSchema] of Object.entries(properties)) {
        const value = sample(fieldSchema);
        const { [field]: _sent, ...rest } = base;
        for (const name of new Set([
          otherCase(field),
          field.slice(0, -1),
          `${field}s`,
          `${field}_x`,
        ])) {
          if (name in properties) continue;
          const answer = await call(tool, { ...rest, [name]: value });
          const what = `${tool} ${name}: ${answer.text.slice(0, 900)}`;
          // A spelling Kibi reads gets past the input check, to fail, if at
          // all, on the rest of the sample.
          // A refused entity shape carries the same code: the input check let
          // the spelling through.
          if (
            !answer.failed ||
            !answer.text.includes("[VALIDATION_FAILED]") ||
            answer.text.includes("Entity validation failed")
          )
            continue;
          refusals += 1;
          expect(answer.text, what).toContain(name);
          const [next] = (answer.envelope.nextActions ?? []) as Json[];
          const retried = next?.input as Json | undefined;
          if (retried === undefined || next?.operation !== tool) continue;
          const kept = JSON.stringify(value);
          if (name === otherCase(field)) {
            expect(JSON.stringify(retried[field]), what).toBe(kept);
            renamed += 1;
          } else if (
            JSON.stringify(retried[field]) !== kept &&
            JSON.stringify(retried[name]) !== kept
          ) {
            expect(next.reason, what).toStartWith("Not ready to send");
            // A list or object is named leaf by leaf.
            expect(answer.text, what).toMatch(
              new RegExp(`leave it out\\): (.*; )?${name}( =|\\[|\\.)`),
            );
            leftOut += 1;
          }
        }
      }
    }
    expect(refusals).toBeGreaterThan(20);
    expect(renamed).toBeGreaterThan(5);
    expect(leftOut).toBeGreaterThan(2);
  }, 600_000);

  test("a preview stays a preview when the structured retry is sent", async () => {
    const input = {
      type: "req",
      id: "REQ-preview",
      properties: { title: "preview only", status: "open" },
      why: "w",
      document: { body: "Preview holds." },
    };
    const refused = await call("kb_upsert", { ...input, dry_run: true });
    const [next] = refused.envelope.nextActions as Json[];
    expect((next?.input as Json).dryRun, refused.text).toBe(true);
    const followed = await call("kb_upsert", next?.input as Json);
    expect(followed.failed, followed.text).toBe(false);
    expect(existsSync(path.join(root, ".kb/requirements/REQ-preview.md"))).toBe(
      false,
    );
  }, 600_000);

  test("a near miss names the declared field", async () => {
    const refused = await call("kb_upsert", {
      type: "fact",
      id: "FACT-near",
      properties: { title: "Near", status: "active" },
      relationship: [{ type: "relates_to", from: "FACT-near", to: "FACT-x" }],
    });
    expect(refused.text).toContain(
      "relationship is not a field; the declared field is relationships",
    );
    const [next] = refused.envelope.nextActions as Json[];
    expect(next?.reason).toStartWith("Not ready to send");
  }, 600_000);
});
