import { afterEach, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * The files a test's proof names are judged and written in plain form only
 * when a call sends them. A stored path is carried over as written: an update
 * that leaves it out neither refuses it nor rewrites it.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const DOCUMENT = `---
title: A stored proof
status: pending
verification_scope: unit
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-a
      target: default
  success_policy: all_required_first_attempt
  kind: typecheck
  domain_source:
    symbol_id: SYM-a
  witness:
    path: ../shared/witness.ts
  proves:
    - CLAIM-0123456789ABCDEF
proof_bindings:
  - symbol_id: SYM-a
    target: default
    source_file: ../shared/a.test.ts
  - symbol_id: SYM-b
    target: default
    source_file: ./tests/b.test.ts
id: TEST-stored
type: test
---
Stored with paths the call below never sends.
`;

function bindingLines(text: string): string[] {
  return text.split("\n").filter((line) => /source_file:|path:/.test(line));
}

test("a status-only update keeps the stored proof paths as written", () => {
  const ws = createConsumerWorkspace("kibi-stored-proof-paths-");
  workspace = ws;
  ws.write(".kb/tests/TEST-stored.md", DOCUMENT);
  ws.sync();
  const before = bindingLines(ws.read(".kb/tests/TEST-stored.md"));
  expect(before).toHaveLength(3);

  const result = ws.json(["upsert"], {
    type: "test",
    id: "TEST-stored",
    properties: { status: "failing" },
  });
  expect(result.status).toBe("success");
  expect((result.data as Json).updated).toBe(1);
  const text = ws.read(".kb/tests/TEST-stored.md");
  expect(text).toContain("status: failing");
  expect(bindingLines(text)).toEqual(before);
});

test("a path the call sends is still refused and written plain", () => {
  const ws = createConsumerWorkspace("kibi-sent-proof-paths-");
  workspace = ws;
  ws.write(".kb/tests/TEST-stored.md", DOCUMENT);
  ws.sync();
  const refused = ws.json(["upsert"], {
    type: "test",
    id: "TEST-stored",
    properties: {
      proof_bindings: [
        { symbol_id: "SYM-a", target: "default", source_file: "../x.test.ts" },
      ],
    },
  });
  expect(refused.status).toBe("error");
  const plain = ws.json(["upsert"], {
    type: "test",
    id: "TEST-stored",
    properties: {
      proof_bindings: [
        { symbol_id: "SYM-a", target: "default", source_file: "./t/a.test.ts" },
      ],
    },
  });
  expect(plain.status).toBe("success");
  expect(ws.read(".kb/tests/TEST-stored.md")).toContain(
    "source_file: t/a.test.ts",
  );
});
