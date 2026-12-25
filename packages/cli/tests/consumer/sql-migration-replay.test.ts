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

/** A migration Kibi reads exactly, holding each case the changeset names. */
const MIGRATION = `CREATE TABLE settings (id serial PRIMARY KEY, key text NOT NULL, trigger int, begin int, note text DEFAULT '--' CHECK (note IS NOT NULL));
CREATE TEMP TABLE scratch (x int);
CREATE TABLE IF NOT EXISTS settings (id int);
CREATE TABLE flags (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, key text NOT NULL, setting int, owner int REFERENCES settings);
GO
ALTER TABLE IF EXISTS never_created ADD COLUMN x int;
DO $$ BEGIN
  ALTER TABLE "flags" ADD CONSTRAINT "flags_setting_fk" FOREIGN KEY ("setting") REFERENCES "settings"("id");
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
`;

/** The same for MySQL, which its backtick names mark. */
const DUMP = `CREATE TABLE \`pages\` (id int, key text NOT NULL, body text, g geometry NOT NULL); # pages
/*!40000 ALTER TABLE \`pages\` DISABLE KEYS */;
/*!40000 ALTER TABLE \`pages\` ENABLE KEYS */;
CREATE FULLTEXT INDEX body_text ON pages (body);
CREATE SPATIAL INDEX g_at ON pages (g);
ALTER TABLE pages MODIFY id bigint NOT NULL;
ALTER TABLE pages CHANGE body content text NOT NULL;
`;

/** What the changeset says a read refuses, and the reason's words. */
const REFUSED: [migration: string, reason: string][] = [
  [
    "DO $$ BEGIN IF true THEN ALTER TABLE flags DROP COLUMN key; END IF; END $$;",
    "Kibi cannot read this statement (DO $$ BEGIN IF true THEN",
  ],
  ["CREATE TABLE copy (LIKE flags);", 'Kibi cannot read "LIKE"'],
  ["CREATE TABLE child () INHERITS (flags);", 'Kibi cannot read "INHERITS"'],
  ["ALTER TABLE flags ADD a int ALTER TABLE flags ADD b int;", "cannot read"],
  ["BEGIN; ALTER TABLE flags ADD a int; ROLLBACK;", "ROLLBACK"],
  ["CREATE TEMP TABLE flags (x int);", "temporary table"],
  [
    "CREATE FUNCTION f() RETURNS void AS $$ BEGIN EXECUTE 'ALTER TABLE ' || 'flags DROP key'; END $$ LANGUAGE plpgsql; SELECT f();",
    "may run here",
  ],
  ["SELECT AddGeometryColumn('flags', 'g', 4326, 'POINT', 2);", "may run here"],
  ["SELECT 'x' \\gexec", "client command"],
  ["DROP INDEX some_index CASCADE;", "DROP INDEX some_index CASCADE"],
  [
    "CREATE TABLE d (f int, FOREIGN KEY (f) REFERENCES flags (id)) ENGINE=MyISAM;",
    "ignores foreign keys",
  ],
  ["CREATE TABLE other.flags (x int);", "two schemas"],
  ['ALTER TABLE flags DROP COLUMN IF EXISTS "Key";', "differ only in case"],
  [
    "ALTER TABLE flags ALTER key SET DEFAULT 'a\\'; ALTER TABLE flags DROP setting; -- '",
    "Kibi cannot tell what a backslash",
  ],
  [
    "ALTER TABLE flags ADD COLUMN extra int # , DROP COLUMN setting\n;",
    "Kibi cannot tell what a backslash in a string, a #",
  ],
];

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
    ws.write("migrations/0002_dump.sql", DUMP);
    seed(ws, MIGRATION);
    const { receipt, output } = prove(ws);
    expect({ receipt, output }).toMatchObject({
      receipt: expect.stringContaining("evidence_level: proved"),
    });
    expect(receipt).toContain("flags.setting->settings.id");
    expect(receipt).toContain("flags.owner->settings.id");
    expect(receipt).toContain("binding: derived");
    expect(receipt.match(/- name: key\n/g)).toHaveLength(3);
    expect(receipt).toContain("- name: content\n");
    expect(receipt).not.toContain("scratch");
    expect(receipt).not.toContain("never_created");
  }, 240_000);

  test("refuse a migration Kibi cannot read, naming the file and statement", () => {
    const ws = createConsumerWorkspace("kibi-sql-refuse-");
    workspace = ws;
    seed(ws, MIGRATION);
    for (const [migration, reason] of REFUSED) {
      ws.write("migrations/0002_change.sql", `${migration}\n`);
      ws.git("add", "-A");
      ws.git("commit", "-q", "-m", "change");
      ws.sync();
      const { receipt, output } = prove(ws);
      const printed = `${receipt}${output}`;
      expect(printed).toContain("0002_change.sql");
      expect(printed).toContain(reason);
      expect(receipt).not.toContain("evidence_level: proved");
    }
    // Version numbers that put the files in another order than their paths.
    ws.write("migrations/0002_change.sql", "SELECT 1;\n");
    ws.write("migrations/10_late.sql", "SELECT 1;\n");
    ws.write("migrations/9_early.sql", "SELECT 1;\n");
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "order");
    ws.sync();
    const { receipt, output } = prove(ws);
    expect(`${receipt}${output}`).toContain(
      "10_late.sql and migrations/9_early.sql",
    );
    // Flyway would run the repeatable after the versioned file.
    ws.git("rm", "-qf", "migrations/10_late.sql", "migrations/9_early.sql");
    ws.write(
      "migrations/R__rebuild.sql",
      "DROP TABLE IF EXISTS flags CASCADE; CREATE TABLE flags (id int);\n",
    );
    ws.write("migrations/V1__more.sql", "ALTER TABLE flags ADD extra int;\n");
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "repeatable");
    ws.sync();
    const repeated = prove(ws);
    expect(`${repeated.receipt}${repeated.output}`).toContain(
      "R__rebuild.sql and migrations/V1__more.sql: Flyway runs repeatable",
    );
  }, 600_000);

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
