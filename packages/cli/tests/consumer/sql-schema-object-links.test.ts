/*
 * A requirement is linked to objects of a SQL schema through the real CLI and
 * the real SQL plugin, in a project of its own.
 */
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { existsSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import path from "node:path";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

const STATEMENT = "Documents must be isolated by tenant.";

const PLUGINS = [
  {
    package: "@getkibi/plugin-sql",
    capabilities: { "kibi.schema-objects.v1": { mode: "augment" } },
  },
];

const INIT = `create table documents (
  id int primary key,
  tenant_id int not null,
  body text
);
alter table documents enable row level security;
create policy tenant_isolation on documents
  using (tenant_id = current_setting('app.tenant')::int);
alter table documents
  add constraint tenant_isolation check (tenant_id > 0);
`;

let ws: ConsumerWorkspace;

function manifest(kibi: Json): string {
  return `${JSON.stringify(
    {
      name: "consumer",
      private: true,
      devDependencies: { "@getkibi/plugin-sql": "*" },
      kibi,
    },
    null,
    2,
  )}\n`;
}

const CONFIGURED = manifest({
  schemas: [{ files: ["migrations/*.sql"], dialect: "postgresql" }],
  plugins: PLUGINS,
});

function install(): void {
  mkdirSync(path.join(ws.root, "node_modules/@getkibi"), { recursive: true });
  symlinkSync(
    path.resolve(import.meta.dir, "../../../plugin-sql"),
    path.join(ws.root, "node_modules/@getkibi/plugin-sql"),
  );
}

function link(symbol: string, sourceFile = "migrations/001_init.sql"): Json {
  return ws.json(["upsert"], {
    type: "req",
    id: "REQ-tenant-isolation",
    properties: {
      title: "Documents are isolated by tenant",
      status: "open",
      semantic_text: STATEMENT,
    },
    implementedBy: [{ sourceFile, symbol }],
  });
}

function refusal(result: Json): string {
  expect(result.status, JSON.stringify(result)).toBe("error");
  return String((result.error as Json).message);
}

/** The input of the call a refusal offers to send again. */
function retryInput(result: Json): Json {
  expect(result.status, JSON.stringify(result)).toBe("error");
  const [next] = (result.nextActions ?? []) as { input: Json }[];
  expect(next, JSON.stringify(result)).toBeDefined();
  return structuredClone((next as { input: Json }).input);
}

type Linked = { sourceFile: string; symbolId: string; created: boolean };

function linked(result: Json): Linked {
  expect(result.status, JSON.stringify(result.error)).toBe("success");
  return ((result.data as Json).implementedBy as Linked[])[0] as Linked;
}

/** What `kibi check` says about the symbol records. */
function check(): string {
  const run = ws.kibi([
    "check",
    "--rules",
    "symbol-coordinates-missing,symbol-granularity",
    "--format",
    "json",
  ]);
  return run.stdout;
}

/** The gone files `kibi check` asks to reconcile. */
function missingSources(): string[] {
  const report = JSON.parse(check()) as {
    structuredContent: {
      migrationPlan: {
        actions: { code: string; affectedFiles: string[] }[];
      };
    };
  };
  return report.structuredContent.migrationPlan.actions
    .filter((action) => action.code === "indexed_source_missing")
    .flatMap((action) => action.affectedFiles);
}

beforeAll(() => {
  ws = createConsumerWorkspace("kibi-sql-links-");
  install();
  ws.write(".gitignore", `${ws.read(".gitignore")}node_modules\n`);
  ws.write("package.json", CONFIGURED);
  ws.write("migrations/001_init.sql", INIT);
  ws.write(
    "src/keys.ts",
    "export function expireKey(age: number): boolean {\n  return age > 90;\n}\n",
  );
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "base");
  ws.git("tag", "base");
}, 180_000);

// Each test starts from the committed base, so each one also runs alone.
beforeEach(() => {
  ws.git("reset", "-q", "--hard", "base");
  // Ignored files too: the compiled store would keep the earlier writes.
  ws.git("clean", "-qfdx", "-e", "node_modules");
  ws.sync();
}, 180_000);

afterAll(() => ws?.cleanup());

describe("schema objects as link targets through the real CLI", () => {
  test("an unknown object name is refused with the nearest names", () => {
    expect(refusal(link("policy documents.tenant_isolaton"))).toContain(
      "Nearest names: policy documents.tenant_isolation,",
    );
    expect(ws.read(".kb/symbols.yaml")).not.toContain("tenant_isolaton");
  }, 120_000);

  test("a name that several kinds go by is refused with each full name", () => {
    const message = refusal(link("documents.tenant_isolation"));
    expect(message).toContain("constraint documents.tenant_isolation");
    expect(message).toContain("policy documents.tenant_isolation");
  }, 120_000);

  test("kb_record links a rule to a schema object", () => {
    const recorded = ws.json(["record"], {
      statement: "Document rows must keep row level security enabled.",
      why: "Without it any tenant reads every document of the others.",
      saidBy: "user",
      quote: "Keep row level security enabled on documents, always.",
      code: [{ file: "migrations/001_init.sql", symbol: "table documents" }],
    });
    expect(recorded.status, JSON.stringify(recorded.error)).toBe("success");
    const manifestText = ws.read(".kb/symbols.yaml");
    expect(manifestText).toContain("title: table documents");
    expect(manifestText).toContain(
      `target: ${String((recorded.data as Json).id)}`,
    );
  }, 120_000);

  test("implementedBy links an object, and sync and check accept the record", () => {
    const first = linked(link("policy documents.tenant_isolation"));
    expect(first).toMatchObject({
      sourceFile: "migrations/001_init.sql",
      created: true,
    });
    ws.git("add", "-A");
    // The requirement names no subject, which is all the staged check finds.
    const staged = ws.kibi(["check", "--staged"]).stdout;
    expect(
      [...staged.matchAll(/^\[([a-z-]+)\]/gm)].map((match) => match[1]),
    ).toEqual(["claim-subject-missing"]);
    ws.git("commit", "-q", "-m", "link");
    ws.sync();
    const refreshed = ws.kibi(["sync", "--refresh-symbol-coordinates"]);
    expect(refreshed.status, refreshed.stderr).toBe(0);
    expect(`${refreshed.stdout}${refreshed.stderr}`).not.toContain(
      "no coordinates",
    );
    expect(ws.read(".kb/symbol-coordinates.yaml")).toContain(first.symbolId);
    const report = check();
    expect(report).not.toContain("symbol-coordinates-missing:");
    expect(report).not.toContain(first.symbolId);
  }, 180_000);

  test("linking again moves the one record to the migration that last changed the object", () => {
    const before = linked(link("policy documents.tenant_isolation"));
    ws.write(
      "migrations/002_policy.sql",
      "drop policy tenant_isolation on documents;\ncreate policy tenant_isolation on documents using (true);\n",
    );
    ws.git("add", "-A");
    // Named through the old migration: the record follows the object anyway.
    expect(linked(link("policy documents.tenant_isolation"))).toEqual({
      ...before,
      created: false,
      sourceFile: "migrations/002_policy.sql",
    });
    expect(
      ws.read(".kb/symbols.yaml").split("title: policy documents.tenant_"),
    ).toHaveLength(2);
    expect(ws.read(".kb/symbols.yaml")).not.toContain("001_init.sql");
  }, 180_000);

  test("two names of one object in one call make one record", () => {
    const result = ws.json(["upsert"], {
      type: "req",
      id: "REQ-tenant-isolation",
      properties: {
        title: "Documents are isolated by tenant",
        status: "open",
        semantic_text: STATEMENT,
      },
      implementedBy: ["table documents", "documents"].map((symbol) => ({
        sourceFile: "migrations/001_init.sql",
        symbol,
      })),
    });
    expect(result.status, JSON.stringify(result.error)).toBe("success");
    expect((result.data as Json).implementedBy).toHaveLength(1);
    expect(
      ws.read(".kb/symbols.yaml").split("title: table documents"),
    ).toHaveLength(2);
  }, 120_000);

  test("a squash of one database never takes the record of another", () => {
    const users = "create table users(id int primary key);\n";
    rmSync(path.join(ws.root, "migrations/001_init.sql"));
    ws.write("migrations/pg_1.sql", users);
    ws.write("migrations/lite_1.sql", users);
    ws.write(
      "package.json",
      manifest({
        schemas: ["pg", "lite"].map((database) => ({
          files: [`migrations/${database}_*.sql`],
          dialect: "postgresql",
        })),
        plugins: PLUGINS,
      }),
    );
    ws.git("add", "-A");
    ws.sync();
    const lite = linked(link("table users", "migrations/lite_1.sql"));
    rmSync(path.join(ws.root, "migrations/lite_1.sql"));
    ws.write("migrations/lite_9.sql", users);
    ws.git("add", "-A");
    ws.sync();

    const pg = linked(link("table users", "migrations/pg_1.sql"));
    expect(pg.created).toBe(true);
    expect(pg.symbolId).not.toBe(lite.symbolId);
    expect(linked(link("table users", "migrations/lite_9.sql"))).toEqual({
      ...lite,
      created: false,
      sourceFile: "migrations/lite_9.sql",
    });
  }, 180_000);

  test("a migration that two databases now run identifies neither record", () => {
    const users = "create table users(id int primary key);\n";
    rmSync(path.join(ws.root, "migrations/001_init.sql"));
    ws.write("common/1.sql", users);
    ws.write("a/2.sql", "create table a(x int);\n");
    const configure = (...folders: string[]) =>
      ws.write(
        "package.json",
        manifest({
          schemas: folders.map((folder) => ({
            files: ["common/*.sql", `${folder}/*.sql`],
            dialect: "postgresql",
          })),
          plugins: PLUGINS,
        }),
      );
    configure("a");
    ws.git("add", "-A");
    ws.sync();
    const first = linked(link("table users", "a/2.sql"));
    expect(first.sourceFile).toBe("common/1.sql");

    ws.write("b/2.sql", "create table b(x int);\n");
    configure("a", "b");
    ws.git("add", "-A");
    ws.sync();
    const second = linked(link("table users", "b/2.sql"));
    expect(second.created).toBe(true);
    expect(second.symbolId).not.toBe(first.symbolId);
    expect(second.sourceFile).toBe("b/2.sql");
  }, 180_000);

  test("a link that two records could take is refused and writes nothing", () => {
    ws.write("migrations/002_more.sql", "create table other(id int);\n");
    ws.git("add", "-A");
    ws.sync();
    for (const [id, sourceFile] of [
      ["SYM-documents-first", "migrations/001_init.sql"],
      ["SYM-documents-second", "migrations/002_more.sql"],
    ]) {
      const written = ws.json(["upsert"], {
        type: "symbol",
        id,
        properties: {
          title: "table documents",
          status: "active",
          sourceFile,
        },
      });
      expect(written.status, JSON.stringify(written.error)).toBe("success");
    }
    const records = ws.read(".kb/symbols.yaml");

    const message = refusal(link("table documents"));
    expect(message).toContain("has several symbol entities");
    expect(message).toContain("SYM-documents-first");
    expect(message).toContain("SYM-documents-second");
    expect(ws.read(".kb/symbols.yaml")).toBe(records);
    expect(
      existsSync(
        path.join(ws.root, ".kb/requirements/REQ-tenant-isolation.md"),
      ),
    ).toBe(false);
  }, 180_000);

  test.each([
    ["two entries take in its path", ["**/a_*.sql"], true],
    [
      "only an exclude keeps the other entry off",
      ["**/a_*.sql", "**/s_*.sql"],
      false,
    ],
  ])(
    "a deleted migration's record when %s",
    (_, otherExclude, created) => {
      const users = "create table users(id int primary key);\n";
      rmSync(path.join(ws.root, "migrations/001_init.sql"));
      ws.write("migrations/s_1.sql", users);
      ws.write("migrations/b_1.sql", "create table b(x int);\n");
      // Two entries of the same patterns, which only "exclude" tells apart.
      const configure = (exclude: string[]) =>
        ws.write(
          "package.json",
          manifest({
            schemas: [["**/b_*.sql"], exclude].map((left) => ({
              files: ["migrations/*.sql"],
              exclude: left,
              dialect: "postgresql",
            })),
            plugins: PLUGINS,
          }),
        );
      configure(["**/a_*.sql", "**/s_*.sql"]);
      ws.git("add", "-A");
      ws.sync();
      const first = linked(link("table users", "migrations/s_1.sql"));

      rmSync(path.join(ws.root, "migrations/s_1.sql"));
      ws.write("migrations/a_2.sql", users);
      configure(otherExclude);
      ws.git("add", "-A");
      ws.sync();
      const second = linked(link("table users", "migrations/a_2.sql"));
      expect(second.created).toBe(created);
      expect(second.symbolId === first.symbolId).toBe(!created);
    },
    180_000,
  );

  test("a squash of migrations in folders of their own moves the record", () => {
    const users = "create table users(id int primary key);\n";
    rmSync(path.join(ws.root, "migrations"), { recursive: true });
    ws.write("prisma/2020_init/migration.sql", users);
    ws.write(
      "package.json",
      manifest({
        schemas: [{ files: ["prisma/*/*.sql"], dialect: "postgresql" }],
        plugins: PLUGINS,
      }),
    );
    ws.git("add", "-A");
    ws.sync();
    const before = linked(
      link("table users", "prisma/2020_init/migration.sql"),
    );
    rmSync(path.join(ws.root, "prisma"), { recursive: true });
    ws.write("prisma/2022_squash/migration.sql", users);
    ws.git("add", "-A");
    ws.sync();
    expect(
      linked(link("table users", "prisma/2022_squash/migration.sql")),
    ).toEqual({
      ...before,
      created: false,
      sourceFile: "prisma/2022_squash/migration.sql",
    });
  }, 180_000);

  test("the retry kb_record offers for a planned object is accepted", () => {
    for (const symbol of ["table documents", "table nothing"]) {
      const refused = ws.json(["record"], {
        statement: "Document rows must keep row level security enabled.",
        why: "Without it any tenant reads every document of the others.",
        saidBy: "agent",
        code: [{ file: "migrations/001_init.sql", symbol, planned: true }],
      });
      const retry = retryInput(refused);
      const [entry] = retry.code as Json[];
      expect(entry).not.toHaveProperty("planned");
      if (symbol === "table nothing") {
        expect(String(entry?.symbol)).toStartWith("<");
        Object.assign(entry as Json, { symbol: "table documents" });
      }
      const again = ws.json(["record"], { ...retry, dryRun: true });
      expect((again.data as Json | null)?.valid, JSON.stringify(again)).toBe(
        true,
      );
    }
  }, 180_000);

  test("the retry kb_upsert offers for a planned object is accepted", () => {
    for (const symbol of ["table documents", "table nothing"]) {
      const refused = ws.json(["upsert"], {
        type: "req",
        id: "REQ-tenant-isolation",
        properties: {
          title: "Documents are isolated by tenant",
          status: "open",
          semantic_text: STATEMENT,
        },
        implementedBy: [
          { sourceFile: "migrations/001_init.sql", symbol, planned: true },
        ],
      });
      const retry = retryInput(refused);
      const [entry] = retry.implementedBy as Json[];
      expect(entry).not.toHaveProperty("planned");
      if (symbol === "table nothing")
        Object.assign(entry as Json, { symbol: "table documents" });
      const again = ws.json(["upsert"], { ...retry, dryRun: true });
      expect((again.data as Json | null)?.valid, JSON.stringify(again)).toBe(
        true,
      );
    }
  }, 180_000);

  test("after a squash check names the gone file and linking moves the record", () => {
    const before = linked(link("policy documents.tenant_isolation"));
    ws.write("migrations/100_squash.sql", INIT);
    rmSync(path.join(ws.root, "migrations/001_init.sql"));
    ws.git("add", "-A");
    ws.sync();
    // As for any source file that has gone: the plan of `kibi check` names it
    // with the records filed under it.
    expect(missingSources()).toContain("migrations/001_init.sql");

    const after = linked(
      link("policy documents.tenant_isolation", "migrations/100_squash.sql"),
    );
    expect(after).toEqual({
      ...before,
      created: false,
      sourceFile: "migrations/100_squash.sql",
    });
    ws.sync();
    expect(check()).not.toContain(before.symbolId);
    expect(
      ws.read(".kb/symbols.yaml").split("title: policy documents.tenant_"),
    ).toHaveLength(2);
  }, 180_000);

  test("a migration that does not run is refused, naming file and message", () => {
    ws.write("migrations/101_broken.sql", "alter table missing add a int;\n");
    const message = refusal(link("table documents"));
    expect(message).toContain("migrations/101_broken.sql");
    expect(message).toContain('relation "missing" does not exist');
  }, 120_000);

  test("a SQLite schema links, relinks after a squash and refuses a wrong name", () => {
    const init = `create table documents (id integer primary key, slug text);
create unique index documents_slug on documents (slug);
create trigger touch after update on documents begin select 1; end;
`;
    const names = [
      "table documents",
      "unique index documents_slug",
      "trigger documents.touch",
    ];
    ws.write("migrations/001_init.sql", init);
    ws.write(
      "package.json",
      manifest({
        schemas: [{ files: ["migrations/*.sql"], dialect: "sqlite" }],
        plugins: PLUGINS,
      }),
    );
    ws.git("add", "-A");
    ws.sync();
    const before = names.map((name) => linked(link(name)));
    for (const record of before) expect(record.created).toBe(true);
    expect(refusal(link("trigger documents.tuch"))).toContain(
      "Nearest names: trigger documents.touch",
    );

    // On SQLite a table is its whole CREATE TABLE text, so a column added to
    // it changes the table; the index and the trigger stay as they were.
    ws.write(
      "migrations/002_body.sql",
      "alter table documents add column body text;\n",
    );
    ws.git("add", "-A");
    ws.sync();
    expect(names.map((name) => linked(link(name)).sourceFile)).toEqual([
      "migrations/002_body.sql",
      "migrations/001_init.sql",
      "migrations/001_init.sql",
    ]);

    rmSync(path.join(ws.root, "migrations/001_init.sql"));
    rmSync(path.join(ws.root, "migrations/002_body.sql"));
    ws.write(
      "migrations/100_squash.sql",
      init.replace("slug text", "slug text, body text"),
    );
    ws.git("add", "-A");
    ws.sync();
    expect(
      names.map((name) => linked(link(name, "migrations/100_squash.sql"))),
    ).toEqual(
      before.map((record) => ({
        ...record,
        created: false,
        sourceFile: "migrations/100_squash.sql",
      })),
    );
    for (const name of names)
      expect(
        ws.read(".kb/symbols.yaml").split(`title: ${name}\n`),
      ).toHaveLength(2);
  }, 240_000);

  test("without the plugin a schema link is refused and a code link works", () => {
    ws.write(
      "package.json",
      manifest({
        schemas: [{ files: ["migrations/*.sql"], dialect: "postgresql" }],
      }),
    );
    expect(refusal(link("table documents"))).toContain("@getkibi/plugin-sql");
    expect(linked(link("expireKey", "src/keys.ts")).created).toBe(true);
  }, 120_000);
});
