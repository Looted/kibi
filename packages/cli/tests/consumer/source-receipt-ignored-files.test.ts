import { afterEach, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import path from "node:path";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

type Step = {
  type: string;
  id: string;
  properties: Record<string, unknown>;
  relationships?: Json[];
};

const CLAIMED =
  "Every environment variable the app reads must be one of DATABASE_URL, PORT or SECRET.";
const GENERATED = "build/env.json";

function upsert(ws: ConsumerWorkspace, input: Json): void {
  const result = ws.kibi(["upsert"], { input });
  expect({ status: result.status, out: result.stdout }).toMatchObject({
    status: 0,
  });
}

/** A requirement and a source proof of it over a Git-ignored JSON file. */
function seed(ws: ConsumerWorkspace): void {
  upsert(ws, {
    type: "scenario",
    id: "SCEN-env",
    properties: { title: "Read the variables", status: "active" },
  });
  const model = ws.json(["model"], {
    mode: "analyze",
    type: "req",
    id: "REQ-env",
    text: CLAIMED,
  }) as { data: { receipt: { suggestions: { applyPlan: Step[] }[] } } };
  const plan = model.data.receipt.suggestions[0]?.applyPlan ?? [];
  for (const step of plan)
    upsert(ws, {
      type: step.type,
      id: step.id,
      properties: step.properties,
      relationships: [
        ...(step.relationships ?? []),
        ...(step.type === "req"
          ? [{ type: "specified_by", from: step.id, to: "SCEN-env" }]
          : []),
      ],
    });
  const claim = (
    plan.find((step) => step.type === "req")?.properties.semantic_inventory as {
      claim_key: string;
    }[]
  )[0]?.claim_key;
  ws.write(
    ".kb/tests/TEST-env.md",
    doc(
      `
id: TEST-env
title: The app reads only the allowed variables
type: test
status: active
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: command
  required_proofs:
    - symbol_id: SYM-proofs
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: ${GENERATED}
    select: keys
  proves:
    - ${claim}
links:
  - type: validates
    target: SCEN-env
`,
      "The variables are the allowed ones.",
    ),
  );
  ws.write(
    ".kb/proof/integrations.json",
    JSON.stringify({
      version: "kibi.proof-integration.v1",
      integrations: [
        {
          id: "command",
          producer: "command",
          command: ["node", "proofs.mjs"],
          targets: ["default"],
        },
      ],
    }),
  );
  ws.write("proofs.mjs", "export function runProofs() {}\n");
  ws.write(".gitignore", "node_modules/\nbuild/\n");
  ws.git("add", "-A");
  ws.sync();
  upsert(ws, {
    type: "symbol",
    id: "SYM-proofs",
    properties: {
      title: "runProofs",
      status: "active",
      sourceFile: "proofs.mjs",
      symbol_role: "behavioral",
    },
    relationships: [
      { type: "executable_for", from: "SYM-proofs", to: "TEST-env" },
    ],
  });
}

function commit(ws: ConsumerWorkspace): void {
  ws.git("add", "-A");
  ws.git("commit", "-q", "--allow-empty", "-m", "state");
  ws.sync();
}

function proved(ws: ConsumerWorkspace): number {
  const report = ws.json(["coverage"], { by: "req" }) as {
    data: { summary: { proofClaims: { proved: number } } };
  };
  return report.data.summary.proofClaims.proved;
}

const stale = (ws: ConsumerWorkspace): unknown =>
  (ws.json(["prove", "--stale", "--list"]) as { tests: string[] }).tests;

describe("a source receipt over a file the snapshot does not see", () => {
  for (const mode of ["per-contract", "strict-snapshot"])
    test(`goes stale when the Git-ignored file it read changes (${mode})`, () => {
      const ws = createConsumerWorkspace("kibi-ignored-source-", {
        env: { KIBI_PROOF_BINDING_MODE: mode },
      });
      workspace = ws;
      ws.write(GENERATED, '{"PORT": 1}\n');
      seed(ws);
      commit(ws);
      expect(ws.git("check-ignore", GENERATED)).toBe(GENERATED);
      ws.kibi(["prove", "--test", "TEST-env"]);
      commit(ws);
      expect([proved(ws), stale(ws)]).toEqual([1, []]);

      // Nothing but the ignored file changes: no commit, no other edit.
      ws.write(GENERATED, '{"PORT": 1, "HOME": 2}\n');
      expect([proved(ws), stale(ws)]).toEqual([0, ["TEST-env"]]);
      ws.write(GENERATED, '{"PORT": 1}\n');
      expect([proved(ws), stale(ws)]).toEqual([1, []]);
      rmSync(path.join(ws.root, GENERATED));
      expect([proved(ws), stale(ws)]).toEqual([0, ["TEST-env"]]);
    }, 480_000);
});
