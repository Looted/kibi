import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { registerAllTools } from "../../src/server/tools.js";

/**
 * MCP checks a catalog operation's input against the same canonical contract
 * as the CLI JSON route, over a real MCP round trip: a field the contract does
 * not define and a value of the wrong type both come back as the coded
 * VALIDATION_FAILED envelope instead of being dropped or refused with a bare
 * protocol message. MCP-native tools keep the SDK's own validation.
 */
type ToolResult = {
  isError?: boolean;
  content?: readonly { type: string; text?: string }[];
  structuredContent?: {
    status?: string;
    error?: { code?: string; message?: string; retryable?: boolean };
    nextActions?: unknown[];
  };
};

async function withClient(
  run: (client: Client) => Promise<void>,
): Promise<void> {
  const server = new McpServer({ name: "kibi-test", version: "0.0.0" });
  registerAllTools(server);
  const client = new Client({ name: "kibi-test-client", version: "0.0.0" });
  const [serverTransport, clientTransport] =
    InMemoryTransport.createLinkedPair();
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  try {
    await run(client);
  } finally {
    await Promise.all([client.close(), server.close()]);
  }
}

describe("MCP canonical input validation", () => {
  test("a refused verdict is retried with those the workspace takes", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-mcp-verdict-"));
    mkdirSync(path.join(root, ".kb/requirements"), { recursive: true });
    writeFileSync(path.join(root, ".kb/manifest.json"), "{}\n");
    writeFileSync(
      path.join(root, ".kb/requirements/REQ-x.md"),
      "---\nid: REQ-x\ntitle: x\ntype: req\nstatus: open\n---\n\nx\n",
    );
    const before = process.env.KIBI_WORKSPACE;
    process.env.KIBI_WORKSPACE = root;
    try {
      await withClient(async (client) => {
        const result = (await client.callTool({
          name: "kb_review_firm_edit",
          arguments: {
            reviews: [
              {
                requirementId: "REQ-x",
                sourceFile: "src/a.ts",
                symbol: "a",
                verdict: "keep",
                note: "n",
              },
            ],
          },
        })) as ToolResult;
        // No such file, so nothing is taken: the refusal says so and why.
        expect(result.structuredContent?.nextActions).toEqual([]);
        expect(JSON.stringify(result)).toContain(
          "there is nothing to send now",
        );
        expect(JSON.stringify(result)).toContain("src/a.ts cannot be read");
      });
    } finally {
      if (before === undefined)
        Reflect.deleteProperty(process.env, "KIBI_WORKSPACE");
      else process.env.KIBI_WORKSPACE = before;
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("a typed value kept as sent comes back marked not ready, naming the field", async () => {
    await withClient(async (client) => {
      const result = (await client.callTool({
        name: "kb_upsert",
        arguments: {
          type: "fact",
          id: "FACT-limit",
          properties: {
            title: "Limit",
            status: "active",
            fact_kind: "property_value",
            subject_key: "api.key",
            property_key: "max_count",
            operator: "lte",
            value_int: "365",
          },
        },
      })) as ToolResult;
      expect(result.structuredContent?.nextActions).toMatchObject([
        {
          input: { properties: { value_type: "int", value_int: "365" } },
          reason:
            "Not ready to send: Correct value_int: it must be an integer.",
        },
      ]);
    });
  });

  test("a field the operation contract does not define is refused, not dropped", async () => {
    await withClient(async (client) => {
      const result = (await client.callTool({
        name: "kb_plan_bootstrap",
        arguments: { maxCandidates: 1, legacyAlias: true },
      })) as ToolResult;
      expect(result.isError).toBe(true);
      expect(result.structuredContent?.status).toBe("error");
      expect(result.structuredContent?.error).toEqual({
        code: "VALIDATION_FAILED",
        message: "/ must NOT have additional properties: legacyAlias",
        retryable: false,
      });
    });
  });

  test("a value of the wrong type gets the coded envelope, not a protocol message", async () => {
    await withClient(async (client) => {
      const result = (await client.callTool({
        name: "kb_plan_bootstrap",
        arguments: { maxCandidates: "many" },
      })) as ToolResult;
      expect(result.isError).toBe(true);
      expect(result.structuredContent?.error?.code).toBe("VALIDATION_FAILED");
      expect(result.structuredContent?.error?.message).toBe(
        "/maxCandidates must be integer: integer",
      );
      expect(result.content?.[0]?.text).not.toContain("MCP error -32602");
    });
  });

  test("every contract violation is reported, separated by semicolons", async () => {
    await withClient(async (client) => {
      const result = (await client.callTool({
        name: "kb_plan_bootstrap",
        arguments: { maxCandidates: "many", legacyAlias: true },
      })) as ToolResult;
      expect(result.structuredContent?.error?.code).toBe("VALIDATION_FAILED");
      expect(result.structuredContent?.error?.message).toBe(
        "/ must NOT have additional properties: legacyAlias; /maxCandidates must be integer: integer",
      );
    });
  });

  test("a refused kb_record lists every failing field and carries the call to send again", async () => {
    await withClient(async (client) => {
      const result = (await client.callTool({
        name: "kb_record",
        arguments: {
          statement: "Keys rotate.",
          type: "req",
          title: "Keys",
          code: [{ file: "a.ts", symbol: "x", line: 3 }],
        },
      })) as ToolResult;
      expect(result.structuredContent?.error?.code).toBe("VALIDATION_FAILED");
      expect(result.structuredContent?.error?.message).toStartWith(
        "/ must have required property 'why': why; / must have required property 'saidBy': saidBy; /code/0 must NOT have additional properties: line",
      );
      expect(result.structuredContent?.error?.message).toContain(
        "or leave it out): code[0].line",
      );
      expect(result.structuredContent?.nextActions).toEqual([
        {
          operation: "kb_record",
          input: {
            statement: "Keys rotate.",
            code: [{ file: "a.ts", symbol: "x" }],
            why: "<why it exists, in their words>",
            saidBy:
              "<user, maintainer or agent: who stated the rule; a person's rule also needs quote, their words>",
          },
          reason: expect.stringContaining("replace each <placeholder>"),
          required: true,
        },
      ]);
    });
  });

  test("says a retry is not ready to send only when it loses a value", async () => {
    await withClient(async (client) => {
      const reasonFor = async (arguments_: Record<string, unknown>) => {
        const result = (await client.callTool({
          name: "kb_upsert",
          arguments: arguments_,
        })) as ToolResult;
        const [next] = result.structuredContent?.nextActions as {
          reason: string;
        }[];
        return next?.reason;
      };
      const fact = { type: "fact", id: "FACT-a", properties: {} };
      expect(await reasonFor({ ...fact, dry_run: true })).not.toStartWith(
        "Not ready to send",
      );
      expect(await reasonFor({ ...fact, extra: 1 })).toStartWith(
        "Not ready to send",
      );
    });
  });

  test("an operation without a recovery contract offers no retry", async () => {
    await withClient(async (client) => {
      const plain = (await client.callTool({
        name: "kb_plan_bootstrap",
        arguments: { maxCandidates: "many" },
      })) as ToolResult;
      expect(plain.structuredContent?.nextActions).toEqual([]);
    });
  });

  test("the MCP request id is not part of the operation contract", async () => {
    await withClient(async (client) => {
      const result = (await client.callTool({
        name: "kb_skills",
        arguments: { action: "list", _requestId: "request-1" },
      })) as ToolResult;
      expect(result.structuredContent?.error?.code).not.toBe(
        "VALIDATION_FAILED",
      );
    });
  });

  test("an MCP-native tool keeps the SDK's own input validation", async () => {
    const previous = process.env.KIBI_MCP_OPTIONAL_TOOLS;
    process.env.KIBI_MCP_OPTIONAL_TOOLS = "kb_job_status";
    try {
      await withClient(async (client) => {
        const result = (await client.callTool({
          name: "kb_job_status",
          arguments: { jobId: 7 },
        })) as ToolResult;
        expect(result.isError).toBe(true);
        expect(result.content?.[0]?.text).toContain("Input validation error");
      });
    } finally {
      if (previous === undefined)
        Reflect.deleteProperty(process.env, "KIBI_MCP_OPTIONAL_TOOLS");
      else process.env.KIBI_MCP_OPTIONAL_TOOLS = previous;
    }
  });
});
