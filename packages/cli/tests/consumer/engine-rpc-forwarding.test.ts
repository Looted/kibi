import { afterEach, describe, expect, test } from "bun:test";
import { EngineClient } from "../../dist/engine.js";
import {
  type ConsumerWorkspace,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * The engine daemon the built CLI starts answers typed reads from other
 * processes and refuses every typed write, so a write only reaches the KB
 * through the source-first route.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const REQ = "REQ-kept-as-authored";

/** The typed methods that only read. */
const READ_ONLY = [
  "adr_proof_status",
  "derive_obligations",
  "entity_ids",
  "get_entity",
  "list_entities",
  "list_methods",
  "list_relationships",
  "ping",
  "storage_status",
];

type Listed = { ok: boolean; result: { methods: string[] } };
type Found = { ok: boolean; result: { found: boolean } };

async function withDaemon(
  body: (client: EngineClient, ws: ConsumerWorkspace) => Promise<void>,
): Promise<void> {
  const ws = createConsumerWorkspace("kibi-rpc-forwarding-");
  workspace = ws;
  ws.write(
    `.kb/requirements/${REQ}.md`,
    doc(
      `
id: ${REQ}
title: The store keeps what was authored
type: req
status: open
`,
      "The store keeps what was authored.",
    ),
  );
  ws.sync();
  // A query through the built CLI starts this checkout's engine daemon.
  expect(ws.kibi(["query", "req"]).status).toBe(0);
  const client = new EngineClient({
    workspaceRoot: ws.root,
    branch: "main",
    timeout: 30_000,
  });
  try {
    await client.start(false);
    await body(client, ws);
  } finally {
    await client.terminate();
  }
}

describe("engine daemon typed RPC", () => {
  test("answers a typed read", async () => {
    await withDaemon(async (client) => {
      expect(
        (await client.rpc("get_entity", { id: REQ })) as unknown as Found,
      ).toMatchObject({ ok: true, result: { found: true } });
    });
  }, 180_000);

  test("refuses every method that is not a read, and nothing is written", async () => {
    await withDaemon(async (client) => {
      const listed = (await client.rpc(
        "list_methods",
        {},
      )) as unknown as Listed;
      const methods = listed.result.methods;
      const writes = methods.filter((method) => !READ_ONLY.includes(method));
      expect(writes).toContain("save");
      expect(writes).toContain("retract_source");
      for (const method of [...writes, "shutdown", "no_such_method"]) {
        await expect(
          client.rpc(
            method as "save",
            {
              type: "req",
              id: "REQ-smuggled",
              properties: { title: "Written past the sources", status: "open" },
            } as never,
          ),
        ).rejects.toThrow(`does not forward the RPC method '${method}'`);
      }
      for (const method of READ_ONLY) expect(methods).toContain(method);
      expect(
        (await client.rpc("get_entity", {
          id: "REQ-smuggled",
        })) as unknown as Found,
      ).toMatchObject({ ok: true, result: { found: false } });
    });
  }, 180_000);
});
