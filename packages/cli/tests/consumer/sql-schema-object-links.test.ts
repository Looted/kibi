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
import { mkdirSync, rmSync, symlinkSync } from "node:fs";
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

  test("a later migration gives the record its place, and it stays one record", () => {
    linked(link("table documents"));
    ws.write(
      "migrations/002_body.sql",
      "alter table documents alter column body set not null;\n",
    );
    ws.git("add", "-A");
    expect(linked(link("column documents.body"))).toMatchObject({
      sourceFile: "migrations/002_body.sql",
      created: true,
    });
    // The record already filed under the first migration is found again.
    const again = linked(link("table documents", "migrations/002_body.sql"));
    expect(again).toMatchObject({
      sourceFile: "migrations/001_init.sql",
      created: false,
    });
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
