import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, symlinkSync } from "node:fs";
import path from "node:path";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
  doc,
} from "./workspace.js";

/**
 * Consumer view of a SQL source proof: `kibi prove` decides a required_fields
 * claim on the database the SQL plugin builds from the project's migrations,
 * and says why when it cannot.
 */

let workspace: ConsumerWorkspace | undefined;

afterEach(() => {
  workspace?.cleanup();
  workspace = undefined;
});

const CLAIMED = "Every table must have id and created_at.";

type Step = {
  type: string;
  id: string;
  properties: Record<string, unknown>;
  relationships?: Json[];
};

function upsert(ws: ConsumerWorkspace, input: Json): void {
  const result = ws.kibi(["upsert"], { input });
  expect({ status: result.status, out: result.stdout }).toMatchObject({
    status: 0,
  });
}

/** A requirement about table fields and a source proof of it over db/. */
function seed(ws: ConsumerWorkspace): void {
  upsert(ws, {
    type: "scenario",
    id: "SCEN-tables",
    properties: { title: "Read the tables", status: "active" },
  });
  const model = ws.json(["model"], {
    mode: "analyze",
    type: "req",
    id: "REQ-tables",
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
          ? [{ type: "specified_by", from: step.id, to: "SCEN-tables" }]
          : []),
      ],
    });
  const claim = (
    plan.find((step) => step.type === "req")?.properties.semantic_inventory as {
      claim_key: string;
    }[]
  )[0]?.claim_key;
  ws.write(
    ".kb/tests/TEST-tables.md",
    doc(
      `
id: TEST-tables
title: The migrations give every table id and created_at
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
    reader: schema
    format: sql
    files: db/*.sql
  proves:
    - ${claim}
links:
  - type: validates
    target: SCEN-tables
`,
      "Every table has the two columns.",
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
  ws.write(".gitignore", "node_modules/\n");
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
      { type: "executable_for", from: "SYM-proofs", to: "TEST-tables" },
    ],
  });
}

/** What `kibi prove` says about the migrations as they are now. */
function prove(ws: ConsumerWorkspace): string {
  ws.git("add", "-A");
  ws.git("commit", "-q", "--allow-empty", "-m", "state");
  ws.sync();
  const result = ws.kibi(["prove", "--test", "TEST-tables"]);
  return `${result.stdout}\n${result.stderr}\n${ws.read(".kb/tests/TEST-tables.md")}`;
}

function configure(
  ws: ConsumerWorkspace,
  dialect: string,
  files = ["db/*.sql"],
): void {
  ws.write(
    "package.json",
    JSON.stringify({
      name: "sample",
      devDependencies: { "@getkibi/plugin-sql": "*" },
      kibi: {
        schemas: [{ files, dialect }],
        plugins: [
          {
            package: "@getkibi/plugin-sql",
            capabilities: { "kibi.schema-objects.v1": { mode: "augment" } },
          },
        ],
      },
    }),
  );
}

/** The plugin this checkout built, installed by link. */
function install(ws: ConsumerWorkspace): void {
  const scope = path.join(ws.root, "node_modules", "@getkibi");
  mkdirSync(scope, { recursive: true });
  symlinkSync(
    path.resolve(import.meta.dir, "../../../plugin-sql"),
    path.join(scope, "plugin-sql"),
  );
}

describe("SQL source proofs through the kibi CLI", () => {
  test("kibi prove refuses format sql without the plugin and says what to add", () => {
    const ws = createConsumerWorkspace("kibi-sql-source-");
    workspace = ws;
    ws.write(
      "db/001.sql",
      "CREATE TABLE a (id text, created_at timestamptz);\n",
    );
    seed(ws);

    const said = prove(ws);
    expect(said).toContain("the SQL plugin, which is not active here");
    expect(said).toContain("npm install --save-dev @getkibi/plugin-sql@");
    expect(said).toContain("to package.json#kibi.plugins");
    expect(said).toContain("no entry of package.json#kibi.schemas runs");
    expect(said).not.toContain("evidence_level: proved");
  }, 240_000);

  test("kibi prove decides the claim on the built database, or says why not", () => {
    const ws = createConsumerWorkspace("kibi-sql-source-");
    workspace = ws;
    ws.write("db/001.sql", "CREATE TYPE mood AS ENUM ('ok');\n");
    configure(ws, "postgresql");
    install(ws);
    seed(ws);

    expect(prove(ws)).toContain("the migrations leave no table (1 file run)");
    ws.write("db/001.sql", "CREATE TABLE a (id text REFERENCES missing);\n");
    expect(prove(ws)).toContain("the migrations do not run at db/001.sql");
    configure(ws, "mysql");
    expect(prove(ws)).toContain("SQL proofs are refused on MySQL");
    configure(ws, "postgresql");
    ws.write(
      "db/001.sql",
      "CREATE TABLE a (id text PRIMARY KEY, created_at timestamptz NOT NULL);\n",
    );
    expect(prove(ws)).toContain("evidence_level: proved");
  }, 480_000);

  test("kibi prove refuses an entry that leaves a migration of a folder out", () => {
    const ws = createConsumerWorkspace("kibi-sql-source-");
    workspace = ws;
    ws.write(
      "db/001.sql",
      "CREATE TABLE a (id text, created_at timestamptz);\n",
    );
    ws.write("db/002.sql", "ALTER TABLE a DROP COLUMN created_at;\n");
    configure(ws, "postgresql", ["db/001.sql"]);
    install(ws);
    seed(ws);

    const said = prove(ws);
    expect(said).toContain("db/002.sql");
    expect(said).not.toContain("evidence_level: proved");
  }, 240_000);
});
