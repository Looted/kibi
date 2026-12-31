import { afterEach, describe, expect, test } from "bun:test";
import {
  appendFileSync,
  cpSync,
  mkdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from "node:fs";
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
function seed(
  ws: ConsumerWorkspace,
  source: { files?: string; table?: string } = {},
): void {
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
    files: ${source.files ?? "db/*.sql"}${source.table ? `\n    table: ${source.table}` : ""}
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
  extra: Json = {},
): void {
  ws.write(
    "package.json",
    JSON.stringify({
      name: "sample",
      devDependencies: { "@getkibi/plugin-sql": "*" },
      kibi: {
        schemas: [{ files, dialect, ...extra }],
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

function stale(ws: ConsumerWorkspace): unknown {
  ws.git("add", "-A");
  ws.git("commit", "-q", "--allow-empty", "-m", "state");
  ws.sync();
  return (ws.json(["prove", "--stale", "--list"]) as { tests: string[] }).tests;
}

function proved(ws: ConsumerWorkspace): number {
  const report = ws.json(["coverage"], { by: "req" }) as {
    data: { summary: { proofClaims: { proved: number } } };
  };
  return report.data.summary.proofClaims.proved;
}

function install(ws: ConsumerWorkspace): void {
  const scope = path.join(ws.root, "node_modules", "@getkibi");
  mkdirSync(scope, { recursive: true });
  symlinkSync(
    path.resolve(import.meta.dir, "../../../plugin-sql"),
    path.join(scope, "plugin-sql"),
  );
}

function installCopy(ws: ConsumerWorkspace): string {
  const built = path.resolve(import.meta.dir, "../../../plugin-sql");
  const modules = path.join(ws.root, "node_modules");
  const copy = path.join(modules, "@getkibi", "plugin-sql");
  // The approval covers the published files; a node_modules beside them fails it.
  cpSync(built, copy, {
    recursive: true,
    filter: (source) => path.basename(source) !== "node_modules",
  });
  // The plugin's dependencies, where an installed one finds them.
  for (const name of ["@electric-sql/pglite", "@sqlite.org/sqlite-wasm"]) {
    mkdirSync(path.join(modules, path.dirname(name)), { recursive: true });
    symlinkSync(
      realpathSync(path.join(built, "node_modules", name)),
      path.join(modules, name),
    );
  }
  return copy;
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
    const entry = { files: ["db/*.sql"], dialect: "postgresql" };
    const project = JSON.parse(ws.read("package.json"));
    project.kibi.schemas = [entry, entry];
    ws.write("package.json", JSON.stringify(project));
    expect(prove(ws)).toContain(
      "2 entries of package.json#kibi.schemas run these files",
    );
    configure(ws, "mysql");
    expect(prove(ws)).toContain("SQL proofs are refused on MySQL");
    configure(ws, "postgresql");
    ws.write(
      "db/001.sql",
      "CREATE TABLE a (id text PRIMARY KEY, created_at timestamptz NOT NULL);\n",
    );
    expect(prove(ws)).toContain("evidence_level: proved");
    ws.write("db/2.sql", "");
    ws.write("db/10.sql", "");
    expect(prove(ws)).toContain("run db/10.sql before db/2.sql");
  }, 480_000);

  test("kibi prove decides the claim on a SQLite database", () => {
    const ws = createConsumerWorkspace("kibi-sql-source-");
    workspace = ws;
    ws.write(
      "db/001.sql",
      "CREATE TABLE a (id text PRIMARY KEY, created_at text NOT NULL);\n",
    );
    ws.write("db/002.sql", "VACUUM;\n");
    configure(ws, "sqlite");
    install(ws);
    seed(ws);

    // SQLite lets a text primary key hold null.
    expect(prove(ws)).toContain("a.id is nullable");
    ws.write(
      "db/001.sql",
      "CREATE TABLE a (id text NOT NULL PRIMARY KEY, created_at text NOT NULL);\n",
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

  test("kibi prove ages a receipt when a .sql file appears that no entry runs or excludes", () => {
    const ws = createConsumerWorkspace("kibi-sql-source-");
    workspace = ws;
    ws.write(
      "db/001.sql",
      "CREATE TABLE a (id text PRIMARY KEY, created_at timestamptz NOT NULL);\n",
    );
    ws.write("other/001.sql", "CREATE TABLE b (id text);\n");
    ws.write("seeds/a.sql", "INSERT INTO a VALUES ('1', now());\n");
    configure(ws, "postgresql");
    const project = JSON.parse(ws.read("package.json"));
    project.kibi.schemas = [
      { files: ["db/*.sql"], exclude: ["seeds/**"], dialect: "postgresql" },
      { files: ["other/*.sql"], dialect: "postgresql" },
    ];
    ws.write("package.json", JSON.stringify(project));
    install(ws);
    seed(ws);
    expect(prove(ws)).toContain("evidence_level: proved");
    expect(stale(ws)).toEqual([]);

    // A Git-ignored one ages the receipt too.
    ws.write(".git/info/exclude", "build/\n");
    ws.write("build/out.sql", "SELECT 1;\n");
    expect(ws.git("check-ignore", "build/out.sql")).toBe("build/out.sql");
    expect([proved(ws), stale(ws)]).toEqual([0, ["TEST-tables"]]);
    expect(prove(ws)).toContain("build/*.sql");
    rmSync(path.join(ws.root, "build"), { recursive: true });
    expect(prove(ws)).toContain("evidence_level: proved");
    // Neither another database's migration nor an excluded file is read.
    ws.write("other/001.sql", "CREATE TABLE c (id text);\n");
    ws.write("seeds/a.sql", "-- none\n");
    expect(stale(ws)).toEqual([]);

    ws.write("tools/report.sql", "SELECT 1;\n");
    expect(stale(ws)).toEqual(["TEST-tables"]);
    expect(prove(ws)).toContain("tools/*.sql");
  }, 600_000);

  test("kibi prove runs every migration and names a table outside public with its schema", () => {
    const ws = createConsumerWorkspace("kibi-sql-source-");
    workspace = ws;
    ws.write(
      "db/001.sql",
      [
        "CREATE TABLE a (id text PRIMARY KEY, created_at timestamptz NOT NULL);",
        "CREATE SCHEMA auth;",
        "CREATE TABLE auth.sessions (id text PRIMARY KEY);",
      ].join("\n"),
    );
    configure(ws, "postgresql");
    install(ws);
    seed(ws);

    expect(prove(ws)).toContain("auth.sessions");
    ws.write(
      "db/002.sql",
      "ALTER TABLE auth.sessions ADD created_at timestamptz NOT NULL;\n",
    );
    expect(prove(ws)).toContain("evidence_level: proved");
  }, 480_000);

  test("kibi prove reads the whole entry for a claim naming one migration, and the receipt goes stale with it", () => {
    const ws = createConsumerWorkspace("kibi-sql-source-");
    workspace = ws;
    // db/001.sql alone lacks created_at: only the whole entry has it.
    ws.write("db/001.sql", "CREATE TABLE a (id text PRIMARY KEY);\n");
    const second = "ALTER TABLE a ADD created_at timestamptz NOT NULL;\n";
    ws.write("db/002.sql", second);
    configure(ws, "postgresql");
    install(ws);
    seed(ws, { files: "db/001.sql" });

    expect(prove(ws)).toContain("evidence_level: proved");
    expect(stale(ws)).toEqual([]);
    ws.write("notes.txt", "not read by the proof\n");
    expect(stale(ws)).toEqual([]);

    ws.write("db/002.sql", `${second}-- edited\n`);
    expect(stale(ws)).toEqual(["TEST-tables"]);
    prove(ws);
    expect(stale(ws)).toEqual([]);

    configure(ws, "postgresql", ["db/*.sql"], {
      exclude: ["**/*.down.sql"],
    });
    expect(stale(ws)).toEqual(["TEST-tables"]);
  }, 600_000);

  test("kibi prove keeps tables of one name in two schemas apart", () => {
    const ws = createConsumerWorkspace("kibi-sql-source-");
    workspace = ws;
    ws.write(
      "db/001.sql",
      [
        "CREATE TABLE users (id text PRIMARY KEY);",
        "CREATE SCHEMA auth;",
        "CREATE TABLE auth.users (id text PRIMARY KEY, created_at timestamptz NOT NULL);",
      ].join("\n"),
    );
    configure(ws, "postgresql");
    install(ws);
    // The claim is over the public table only.
    seed(ws, { table: "users" });

    const said = prove(ws);
    expect(said).toContain("rejected: users");
    expect(said).not.toContain("evidence_level: proved");
  }, 240_000);

  test("kibi prove does not believe an entry of one folder per migration", () => {
    const ws = createConsumerWorkspace("kibi-sql-source-");
    workspace = ws;
    const init = "prisma/migrations/0001_init/migration.sql";
    const second = "prisma/migrations/0002_opt/migration.sql";
    ws.write(
      init,
      "CREATE TABLE users (id int PRIMARY KEY, created_at timestamptz NOT NULL);\n",
    );
    ws.write(second, "ALTER TABLE users ALTER created_at DROP NOT NULL;\n");
    configure(ws, "postgresql", ["prisma/migrations/0001_init/*.sql"]);
    install(ws);
    seed(ws, { files: init });

    const said = prove(ws);
    expect(said).toContain(
      `"prisma/migrations/0002_opt/*.sql" (1 file, such as ${second})`,
    );
    expect(said).not.toContain("evidence_level: proved");

    configure(ws, "postgresql", ["prisma/migrations/*/*.sql"]);
    expect(prove(ws)).toContain("users.created_at is nullable");

    // The answer follows the migrations: a later one is read without an edit.
    ws.write(second, "-- nothing to change\n");
    expect(prove(ws)).toContain("evidence_level: proved");
    ws.write(
      "prisma/migrations/0003_drop/migration.sql",
      "ALTER TABLE users DROP COLUMN created_at;\n",
    );
    expect(stale(ws)).toEqual(["TEST-tables"]);
    expect(prove(ws)).toContain("rejected: users");
  }, 600_000);

  test("kibi prove refuses a changed plugin, and its receipt goes stale at once", () => {
    const ws = createConsumerWorkspace("kibi-sql-source-");
    workspace = ws;
    ws.write(
      "db/001.sql",
      "CREATE TABLE a (id text PRIMARY KEY, created_at timestamptz NOT NULL);\n",
    );
    configure(ws, "postgresql");
    const installed = installCopy(ws);
    seed(ws);
    expect(prove(ws)).toContain("evidence_level: proved");
    expect(stale(ws)).toEqual([]);

    // The snapshot leaves node_modules out; the receipt's binding does not.
    appendFileSync(path.join(installed, "dist/index.js"), "\n// edited\n");
    expect(proved(ws)).toBe(0);
    expect(stale(ws)).toEqual(["TEST-tables"]);
    const said = prove(ws);
    expect(said).toContain("differs from the qualified bytes");
  }, 480_000);
});
