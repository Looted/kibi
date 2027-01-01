/*
 * The commit gate for linked schema objects, through the real CLI and the real
 * SQL plugin, in a project of its own.
 */
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { chmodSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import path from "node:path";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import {
  type ConsumerWorkspace,
  type Json,
  KIBI_CLI,
  createConsumerWorkspace,
} from "./workspace.js";

const STATEMENT = "A tenant must read only the documents of that tenant.";
const REQ = "REQ-tenant-isolation";
const POLICY = "policy documents.tenant_isolation";
const INIT_FILE = "migrations/001_init.sql";

const INIT = `create table documents (id int primary key, tenant_id int not null, body text);
alter table documents enable row level security;
create policy tenant_isolation on documents
  using (tenant_id = current_setting('app.tenant')::int);
`;

const FUNCTION = "function tenant_total(tenant integer)";
const counted = (comment: string) =>
  `create or replace function tenant_total(tenant int) returns bigint
language sql as $$
  ${comment}
  select count(*) from documents where tenant_id = tenant;
$$;
`;

const WIDENED =
  "alter policy tenant_isolation on documents using (tenant_id is not null);\n";

const DROPPED = "drop policy tenant_isolation on documents;\n";

const SCHEMA = { files: ["migrations/*.sql"], dialect: "postgresql" };
const PLUGINS = [
  {
    package: "@getkibi/plugin-sql",
    capabilities: { "kibi.schema-objects.v1": { mode: "augment" } },
  },
];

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

const CONFIGURED = manifest({ schemas: [SCHEMA], plugins: PLUGINS });

let ws: ConsumerWorkspace;
let installed: string;

function install(): void {
  mkdirSync(path.dirname(installed), { recursive: true });
  symlinkSync(path.resolve(import.meta.dir, "../../../plugin-sql"), installed);
}

/** The blocking findings of the gate, and whether the commit passes. */
function staged(): { passed: boolean; found: string[] } {
  const run = ws.kibi(["check", "--staged", "--format", "json"]);
  const result = JSON.parse(run.stdout) as {
    structuredContent: { qualityDiagnostics?: Json[] };
  };
  return {
    passed: run.status === 0,
    found: (result.structuredContent.qualityDiagnostics ?? [])
      .filter((entry) =>
        /^(firm_edit_unreviewed|sibling_|schema_)/.test(String(entry.id)),
      )
      .map((entry) => `${entry.id}: ${entry.message}`),
  };
}

/** The findings of a commit the gate refuses, one to a line. */
function refused(): string {
  const { passed, found } = staged();
  expect(passed).toBe(false);
  return found.join("\n");
}

function write(file: string, content: string): void {
  ws.write(file, content);
  ws.git("add", "-A");
}

function review(
  verdict: string,
  symbol = POLICY,
  file = INIT_FILE,
  staged = true,
): Json {
  return ws.json(["review-firm-edit"], {
    staged,
    reviews: [
      {
        requirementId: REQ,
        sourceFile: file,
        symbol,
        verdict,
        note: "The policy still limits a tenant to its own documents.",
        statementVersion: firmEditStatementVersion(STATEMENT),
      },
    ],
  });
}

function succeeded(result: Json): void {
  expect(result.status, JSON.stringify(result)).toBe("success");
}

/** Review a changed object as keeping the rule, and stage the review. */
function keep(symbol = POLICY): void {
  succeeded(review("keeps", symbol));
  ws.git("add", "-A");
}

function linkObjects(sourceFile: string, symbol: string): void {
  succeeded(
    ws.json(["upsert"], {
      type: "req",
      id: REQ,
      properties: {
        title: "Documents are isolated by tenant",
        status: "open",
        semantic_text: STATEMENT,
      },
      implementedBy: [{ sourceFile, symbol }],
    }),
  );
}

beforeAll(() => {
  ws = createConsumerWorkspace("kibi-schema-gate-");
  installed = path.join(ws.root, "node_modules/@getkibi/plugin-sql");
  install();
  ws.write(".gitignore", `${ws.read(".gitignore")}node_modules\nlocal_*.sql\n`);
  ws.write("package.json", CONFIGURED);
  ws.write(INIT_FILE, INIT);
  ws.git("add", "-A");
  succeeded(
    ws.json(["upsert"], {
      type: "req",
      id: REQ,
      properties: {
        title: "Documents are isolated by tenant",
        status: "open",
        semantic_text: STATEMENT,
        firmness: "firm",
        origin: { kind: "human", ref: "chat" },
      },
      implementedBy: [{ sourceFile: INIT_FILE, symbol: POLICY }],
    }),
  );
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "base");
  ws.git("tag", "base");
}, 180_000);

beforeEach(() => {
  ws.git("reset", "-q", "--hard", "base");
  ws.git("clean", "-qfdx", "-e", "node_modules");
  rmSync(installed, { force: true });
  install();
});

afterAll(() => ws?.cleanup());

describe("the commit gate for schema objects through the real CLI", () => {
  test("a changed policy blocks until the rule is reviewed", () => {
    write("migrations/002_widen.sql", WIDENED);
    const found = refused();
    expect(found).toContain("firm_edit_unreviewed: ");
    expect(found).toContain("changed by migrations/002_widen.sql");
    keep();
    expect(staged()).toEqual({ passed: true, found: [] });
  }, 300_000);

  test("a review recorded before staging is accepted by the commit check", () => {
    ws.write("migrations/002_widen.sql", WIDENED);
    succeeded(review("keeps", POLICY, INIT_FILE, false));
    ws.git("add", "-A");
    expect(staged()).toEqual({ passed: true, found: [] });
  }, 300_000);

  test("superseding the rule lets the dropped policy be committed", () => {
    write("migrations/002_drop.sql", DROPPED);
    expect(staged().found.join("\n")).toContain("removed, ");
    succeeded(
      ws.json(["upsert"], {
        type: "req",
        id: "REQ-tenant-isolation-v2",
        properties: {
          title: "Documents are read through the service",
          status: "open",
          semantic_text: "Documents must be read through the service only.",
          firmness: "firm",
          origin: { kind: "human", ref: "chat" },
        },
        why: "The team gave up row level security, so the service now filters every read by tenant.",
        relationships: [
          { type: "supersedes", from: "REQ-tenant-isolation-v2", to: REQ },
        ],
      }),
    );
    ws.git("add", "-A");
    // The new requirement answers to the usual modeling rules of a
    // requirement; the gate itself asks for nothing.
    expect(staged().found).toEqual([]);
  }, 300_000);

  test("a dropped policy is answered by removing the link and reviewing it", () => {
    write("migrations/002_drop.sql", DROPPED);
    const { entities } = ws.json(["query"], { type: "symbol" }).data as {
      entities: { id: string; title: string }[];
    };
    const from = entities.find((symbol) => symbol.title === POLICY)?.id;
    succeeded(
      ws.json(["delete"], {
        relationships: [{ type: "implements", from, to: REQ }],
      }),
    );
    ws.git("add", "-A");
    expect(staged().found.join()).toContain("removed, no review recorded");
    keep();
    // The record stays without a requirement, so the usual coverage rule of a
    // symbol applies to it; the gate itself asks for nothing.
    expect(staged().found).toEqual([]);
  }, 300_000);

  test("a change of the same migration that keeps the object passes", () => {
    write(INIT_FILE, `${INIT}create table other (id int);\n`);
    expect(staged()).toEqual({ passed: true, found: [] });
  }, 300_000);

  test.each([
    ["removes", []],
    ["swaps", [{ ...PLUGINS[0], package: "@example/other-schema" }]],
  ])(
    "a commit that %s the schema plugin is judged with the base's",
    (_, to) => {
      ws.write("package.json", manifest({ schemas: [SCHEMA], plugins: to }));
      write("migrations/002_widen.sql", WIDENED);
      const { passed, found } = staged();
      expect(passed).toBe(false);
      expect(found).toHaveLength(1);
      expect(found[0]).toStartWith("firm_edit_unreviewed");
    },
    300_000,
  );

  test("a change in one of two entries that share a file is noticed", () => {
    const other = { ...SCHEMA, files: [INIT_FILE, "reports/*.sql"] };
    ws.write(
      "package.json",
      manifest({ schemas: [SCHEMA, other], plugins: PLUGINS }),
    );
    write("reports/001.sql", "create table reports (id int);\n");
    ws.git("commit", "-q", "-m", "two entries");
    write("reports/002_widen.sql", WIDENED);
    expect(refused()).toContain("reports/002_widen.sql");
  }, 300_000);

  /** A linked function in the base, from a migration of its own. */
  function linkFunction(): void {
    write("migrations/002_total.sql", counted("-- Counts one tenant."));
    linkObjects("migrations/002_total.sql", FUNCTION);
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "a linked function");
  }

  test("a comment edited inside a linked function's body asks for a review", () => {
    linkFunction();
    write("migrations/002_total.sql", counted("-- Counts every tenant."));
    expect(refused()).toContain(`${FUNCTION} in`);
  }, 300_000);

  test("a comment edited elsewhere in a migration asks for nothing", () => {
    linkFunction();
    const body = counted("-- Counts one tenant.");
    write("migrations/002_total.sql", `-- Totals.\n${body}`);
    expect(staged()).toEqual({ passed: true, found: [] });
  }, 300_000);

  // Git names the index it is about to commit in GIT_INDEX_FILE, and the
  // repository's own index holds neither of these changes.
  test.each(["-a", INIT_FILE])(
    "a hook of git commit %s judges what that commit holds",
    (how) => {
      ws.write(INIT_FILE, `${INIT}${WIDENED}`);
      ws.write(
        "node_modules/hooks/pre-commit",
        `#!/bin/sh\nnode '${KIBI_CLI}' check --staged >node_modules/hooks/found 2>&1\n`,
      );
      chmodSync(path.join(ws.root, "node_modules/hooks/pre-commit"), 0o755);
      const hooks = ["-c", "core.hooksPath=node_modules/hooks"];
      expect(() => ws.git(...hooks, "commit", "-qm", how, how)).toThrow();
      expect(ws.read("node_modules/hooks/found")).toContain(
        "firm_edit_unreviewed",
      );
    },
    300_000,
  );

  test("a partly staged migration is judged by its staged content", () => {
    write(INIT_FILE, `-- a note\n${INIT}`);
    ws.write(INIT_FILE, `${INIT}${WIDENED}`);
    expect(staged()).toEqual({ passed: true, found: [] });
    // And the other way round: the staged change counts, not what undid it.
    write(INIT_FILE, `${INIT}${WIDENED}`);
    ws.write(INIT_FILE, INIT);
    expect(staged().passed).toBe(false);
  }, 300_000);

  test("without the plugin the commit is blocked, saying what to do in CI too", () => {
    rmSync(installed);
    write("migrations/002_widen.sql", WIDENED);
    expect(refused()).toContain("schema_plugin_missing: ");
  }, 300_000);

  test("a migration that does not run blocks, naming ignored files, and a repair commits", () => {
    ws.write("local_seed.sql", "");
    ws.write("migrations/local_1.sql", "create table missing (id int);\n");
    write("migrations/002_broken.sql", "alter table missing add a int;\n");
    const found = refused();
    expect(found).toContain("schema_snapshot_failed: ");
    expect(found).toContain(
      "migrations/local_1.sql is ignored by Git, so a commit can't be judged with it.",
    );
    // Commit the broken state past the gate, then repair it.
    ws.git("commit", "-q", "--no-verify", "-m", "broken");
    rmSync(path.join(ws.root, "migrations/002_broken.sql"));
    ws.git("add", "-A");
    const repair = staged();
    expect(repair.found.join("\n")).toContain("firm_edit_unreviewed: ");
    keep();
    expect(staged()).toEqual({ passed: true, found: [] });
  }, 300_000);

  test("an added migration that no entry runs blocks", () => {
    write("other/002.sql", WIDENED);
    expect(staged().found.join("\n")).toContain("schema_snapshot_failed: ");
  }, 300_000);

  test("an entry that no longer runs the record's migration blocks", () => {
    write(
      "package.json",
      manifest({
        schemas: [{ ...SCHEMA, exclude: ["migrations/001_init.sql"] }],
        plugins: PLUGINS,
      }),
    );
    expect(staged().found.join("\n")).toContain("schema_entry_missing: ");
  }, 300_000);

  test("a squash that keeps the object, relinked, passes without a review", () => {
    write("migrations/100_squash.sql", INIT);
    rmSync(path.join(ws.root, INIT_FILE));
    ws.git("add", "-A");
    ws.sync();
    linkObjects("migrations/100_squash.sql", POLICY);
    ws.git("add", "-A");
    // The record's manifest entry changed, so the usual coverage rule of a
    // changed symbol applies to it; the gate itself asks for nothing.
    expect(staged().found).toEqual([]);
  }, 300_000);

  test("one rule over two changed objects asks for one answer each", () => {
    linkObjects(INIT_FILE, "column documents.tenant_id");
    ws.git("add", "-A");
    ws.git("commit", "-q", "--no-verify", "-m", "link the column");
    write(
      "migrations/002_both.sql",
      `${WIDENED}alter table documents alter column tenant_id drop not null;\n`,
    );
    const before = staged().found.join("\n");
    expect(before).toContain(POLICY);
    expect(before).toContain("column documents.tenant_id");
    keep();
    const between = staged().found.join("\n");
    expect(between).not.toContain(`${POLICY} in`);
    expect(between).toContain("column documents.tenant_id in");
    keep("column documents.tenant_id");
    expect(staged().found).toEqual([]);
  }, 300_000);

  test.each([
    [
      "does not run",
      "alter table documents drop column body;",
      "alter table documents alter column body set not null;",
      "schema_snapshot_failed: ",
    ],
    [
      "opens the policy",
      "alter table documents add column shared boolean;",
      "do $$ begin if exists (select from information_schema.columns where column_name = 'shared') then alter policy tenant_isolation on documents using (true); end if; end $$;",
      "firm_edit_unreviewed: ",
    ],
  ])(
    "a merge of two changes that together make a schema that %s blocks",
    (_, ours, theirs, found) => {
      ws.git("checkout", "-qB", "theirs");
      write("migrations/003_theirs.sql", theirs);
      ws.git("commit", "-qm", "theirs");
      ws.git("checkout", "-q", "-");
      write("migrations/002_ours.sql", ours);
      ws.git("commit", "-qm", "ours");
      ws.git("merge", "-q", "--no-commit", "--no-ff", "theirs");
      expect(refused()).toContain(found);
    },
    300_000,
  );

  test("without the plugin, a change that cannot alter a linked schema passes", () => {
    rmSync(installed);
    write("src/other.ts", "export const other = 1;\n");
    expect(staged().found).toEqual([]);
  }, 300_000);

  test("a sibling verdict on an object goes stale with its definition", () => {
    succeeded(
      ws.json(["upsert"], {
        type: "fact",
        id: "FACT-SUBJ-documents",
        properties: {
          title: "Documents",
          status: "active",
          fact_kind: "subject",
          subject_key: "app.documents",
        },
      }),
    );
    for (const [id, text] of [
      [REQ, STATEMENT],
      ["REQ-documents-kept", "A document must not be lost."],
    ] as const)
      succeeded(
        ws.json(["upsert"], {
          type: "req",
          id,
          properties: {
            title: id === REQ ? "Documents are isolated by tenant" : id,
            status: "open",
            semantic_text: text,
          },
          relationships: [
            { type: "constrains", from: id, to: "FACT-SUBJ-documents" },
          ],
        }),
      );
    ws.git("add", "-A");
    ws.git("commit", "-q", "--no-verify", "-m", "subjects");
    const sibling = () =>
      staged().found.filter((line) => line.startsWith("sibling_"));
    const column = "column documents.body";
    // A new link of an unchanged object asks for the verdict, which needs the
    // object's definition.
    succeeded(
      ws.json(["upsert"], {
        type: "req",
        id: REQ,
        properties: {
          title: "Documents are isolated by tenant",
          status: "open",
          semantic_text: STATEMENT,
        },
        implementedBy: [{ sourceFile: INIT_FILE, symbol: column }],
      }),
    );
    ws.git("add", "-A");
    expect(sibling().join("\n")).toContain("REQ-documents-kept");
    succeeded(
      ws.json(["review-firm-edit"], {
        staged: true,
        reviews: [
          {
            requirementId: "REQ-documents-kept",
            sourceFile: INIT_FILE,
            symbol: column,
            verdict: "sibling_not_applicable",
            note: "Where a document is read says nothing about losing it.",
          },
        ],
      }),
    );
    ws.git("add", "-A");
    expect(sibling()).toEqual([]);
    ws.git("commit", "-q", "--no-verify", "-m", "verdict");
    write(
      "migrations/002_body.sql",
      "alter table documents alter column body set not null;\n",
    );
    expect(sibling().join("\n")).toContain("the code changed after");
  }, 300_000);
});
