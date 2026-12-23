import { afterEach, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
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
}, 60_000);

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
}, 60_000);

const PROOF_COMMAND = `import { writeFileSync } from "node:fs";
const selected = JSON.parse(process.env.KIBI_PROOF_TEST_IDS ?? "[]");
const reportPath = process.env.KIBI_PROOF_TEST_REPORT;
if (reportPath) {
  writeFileSync(reportPath, JSON.stringify({
    version: "kibi.proof-test-report.v1",
    tests: selected.map((testId) => ({
      test_id: testId,
      outcome: "passed",
      steps: [{ step_index: 1, command: ["node", "scripts/out-proof.mjs"], outcome: "passed", exit_code: 0 }],
    })),
  }));
}
`;

test("kibi prove writes its receipt on a test whose stored bindings are outside or ./", () => {
  const ws = createConsumerWorkspace("kibi-prove-stored-paths-");
  workspace = ws;
  ws.write(
    ".kb/tests/TEST-out.md",
    doc(
      `
id: TEST-out
title: A test whose stored bindings name other spellings
type: test
status: active
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: out-proof
  required_proofs:
    - symbol_id: SYM-a
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-a
    target: default
    source_file: ../shared/a.test.ts
  - symbol_id: SYM-b
    target: default
    source_file: ./tests/b.test.ts
`,
      "Stored with paths the proof run never sends.",
    ),
  );
  ws.write(
    ".kb/proof/integrations.json",
    `${JSON.stringify({
      version: "kibi.proof-integration.v1",
      integrations: [
        {
          id: "out-proof",
          producer: "command",
          command: ["node", "scripts/out-proof.mjs"],
          targets: ["default"],
        },
      ],
    })}\n`,
  );
  ws.write("scripts/out-proof.mjs", PROOF_COMMAND);
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "stored paths fixture");
  ws.sync();
  const before = bindingLines(ws.read(".kb/tests/TEST-out.md"));
  expect(before).toHaveLength(2);

  const prove = ws.kibi(["prove", "--test", "TEST-out"]);
  expect({ status: prove.status, stderr: prove.stderr }).toMatchObject({
    status: 0,
  });
  const summary = JSON.parse(
    prove.stdout.trim().split("\n").at(-1) ?? "{}",
  ) as Json;
  expect(summary).toMatchObject({ passed: 1, failed: 0 });
  const text = ws.read(".kb/tests/TEST-out.md");
  expect(text).toContain("proof_receipts");
  expect(bindingLines(text)).toEqual(before);
}, 300_000);
