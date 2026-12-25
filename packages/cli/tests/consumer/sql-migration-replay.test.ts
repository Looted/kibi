import { afterEach, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * A source proof of a set claim over SQL migrations reads the schema as the
 * database would end up, or refuses: the proof never decides a claim over a
 * schema Kibi only partly read.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const PROSE = "Every table must have id and key.";
const TEST = "TEST-tables";

/** A migration Kibi reads exactly: a key column, a DO block, a temp table. */
const MIGRATION = `CREATE TABLE settings (id serial, key text NOT NULL, note text DEFAULT '--');
CREATE TEMP TABLE scratch (x int);
CREATE TABLE IF NOT EXISTS settings (id int);
CREATE TABLE flags (id int PRIMARY KEY, key text NOT NULL, setting int);
DO $$ BEGIN
  ALTER TABLE "flags" ADD CONSTRAINT "flags_setting_fk" FOREIGN KEY ("setting") REFERENCES "settings"("id");
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
`;

function seed(ws: ConsumerWorkspace, migration: string): void {
  ws.write("migrations/0001_init.sql", migration);
  ws.write("proofs.mjs", "export function runProofs() {}\n");
  ws.write(
    ".kb/scenarios/SCEN-SETTINGS.md",
    doc(`
id: SCEN-SETTINGS
title: Settings are stored by key
type: scenario
status: active
expects: success
`),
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
  ws.git("add", "-A");
  ws.sync();

  const model = ws.json(["model"], {
    mode: "analyze",
    type: "req",
    id: "REQ-TABLES",
    text: PROSE,
  });
  const plan = (
    (model.data as Json).receipt as { suggestions: { applyPlan: Json[] }[] }
  ).suggestions[0]?.applyPlan as (Json & {
    type: string;
    id: string;
    properties: Json;
    relationships?: Json[];
  })[];
  for (const step of plan)
    ws.json(["upsert"], {
      type: step.type,
      id: step.id,
      properties: step.properties,
      relationships: [
        ...(step.relationships ?? []),
        ...(step.type === "req"
          ? [{ type: "specified_by", from: step.id, to: "SCEN-SETTINGS" }]
          : []),
      ],
    });
  const claim = (
    plan.find((step) => step.type === "req")?.properties.semantic_inventory as
      | { claim_key: string }[]
      | undefined
  )?.[0]?.claim_key;

  ws.write(
    `.kb/tests/${TEST}.md`,
    doc(
      `
id: ${TEST}
title: Tables carry id and key
type: test
status: passing
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: command
  required_proofs:
    - symbol_id: SYM-PROOFS
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: schema
    format: sql
    files: migrations/*.sql
  proves:
    - ${claim}
links:
  - type: validates
    target: SCEN-SETTINGS
`,
      "Reads the migrations.",
    ),
  );
  ws.write(
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-PROOFS",
      "    title: runProofs",
      "    sourceFile: proofs.mjs",
      "    symbol_role: behavioral",
      "    relationships:",
      "      - type: executable_for",
      `        target: ${TEST}`,
      "",
    ].join("\n"),
  );
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "settings");
  ws.sync();
}

/** The receipt kibi prove wrote for the test, and what it printed. */
function prove(ws: ConsumerWorkspace): { receipt: string; output: string } {
  const run = ws.kibi(["prove", "--all"]);
  const receipt = ws.read(`.kb/tests/${TEST}.md`).split(/^---$/m)[1] ?? "";
  return { receipt, output: `${run.stdout}${run.stderr}` };
}

describe("source proofs over SQL migrations", () => {
  test("prove a claim on the schema the migrations end with", () => {
    const ws = createConsumerWorkspace("kibi-sql-read-");
    workspace = ws;
    seed(ws, MIGRATION);
    const { receipt, output } = prove(ws);
    expect({ receipt, output }).toMatchObject({
      receipt: expect.stringContaining("evidence_level: proved"),
    });
    expect(receipt).toContain("flags.setting->settings.id");
    expect(receipt).toContain("binding: derived");
    expect(receipt.match(/- name: key\n/g)).toHaveLength(2);
    expect(receipt).not.toContain("scratch");
  }, 240_000);

  test("refuse a migration Kibi cannot read, naming the file and statement", () => {
    const ws = createConsumerWorkspace("kibi-sql-refuse-");
    workspace = ws;
    seed(
      ws,
      `${MIGRATION}DO $$ BEGIN IF true THEN ALTER TABLE flags DROP COLUMN key; END IF; END $$;\n`,
    );
    const { receipt, output } = prove(ws);
    expect(`${receipt}${output}`).toContain(
      "0001_init.sql: Kibi cannot read this statement (DO $$ BEGIN IF true THEN ALTER TABLE flags DROP COLUMN key;",
    );
    expect(receipt).not.toContain("evidence_level: proved");
  }, 240_000);

  test("replay only the up part of a migration that holds its down part", () => {
    const ws = createConsumerWorkspace("kibi-sql-down-");
    workspace = ws;
    seed(
      ws,
      `-- +goose Up\n${MIGRATION}-- +goose Down\nALTER TABLE flags DROP COLUMN key;\nDROP TABLE settings;\n`,
    );
    const { receipt, output } = prove(ws);
    expect({ receipt, output }).toMatchObject({
      receipt: expect.stringContaining("evidence_level: proved"),
    });
    expect(receipt.match(/- name: key\n/g)).toHaveLength(2);
  }, 240_000);
});
