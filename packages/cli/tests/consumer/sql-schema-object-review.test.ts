/*
 * The review of a linked schema object, through the real CLI and the real SQL
 * plugin, in a project of its own.
 */
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { chmodSync, mkdirSync, symlinkSync } from "node:fs";
import path from "node:path";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import {
  type ConsumerWorkspace,
  type Json,
  KIBI_CLI,
  createConsumerWorkspace,
} from "./workspace.js";

const STATEMENT = "A document must be counted only for its own tenant.";
const REQ = "REQ-tenant-count";
const FUNCTION = "function tenant_count(tenant integer)";
const INIT_FILE = "migrations/001_init.sql";

const body = (filter: string) =>
  `create or replace function tenant_count(tenant int) returns bigint
language sql as $$
  select count(*) from documents
  where ${filter};
$$;
`;

const INIT = `create table documents (id int primary key, tenant_id int);
${body("tenant_id = tenant")}`;

const ENTRY = { files: ["migrations/**"], dialect: "postgresql" };
const REPORTS = { ...ENTRY, files: [INIT_FILE, "reports/*.sql"] };

const manifest = (schemas = [ENTRY], plugin = "@getkibi/plugin-sql") =>
  `${JSON.stringify({
    name: "consumer",
    private: true,
    devDependencies: { "@getkibi/plugin-sql": "*" },
    kibi: {
      schemas,
      plugins: [
        {
          package: plugin,
          capabilities: { "kibi.schema-objects.v1": { mode: "augment" } },
        },
      ],
    },
  })}\n`;

let ws: ConsumerWorkspace;

function reviewInput(staged: boolean): Json {
  return {
    staged,
    reviews: [
      {
        requirementId: REQ,
        sourceFile: INIT_FILE,
        symbol: FUNCTION,
        verdict: "keeps",
        note: "The function still counts the tenant's documents only.",
        statementVersion: firmEditStatementVersion(STATEMENT),
      },
    ],
  };
}

const review = (staged: boolean): Json =>
  ws.json(["review-firm-edit"], reviewInput(staged));

/** The hash the recorded receipt binds to. */
function recorded(staged: boolean): string {
  const result = review(staged) as {
    status: string;
    data?: { receipts?: { codeHash: string }[] };
  };
  expect(result.status, JSON.stringify(result)).toBe("success");
  return result.data?.receipts?.[0]?.codeHash as string;
}

beforeAll(() => {
  ws = createConsumerWorkspace("kibi-schema-review-");
  const installed = path.join(ws.root, "node_modules/@getkibi/plugin-sql");
  mkdirSync(path.dirname(installed), { recursive: true });
  symlinkSync(path.resolve(import.meta.dir, "../../../plugin-sql"), installed);
  ws.write(".gitignore", `${ws.read(".gitignore")}node_modules\n`);
  ws.write(".gitattributes", "*.sql text eol=crlf\n");
  ws.write("package.json", manifest());
  ws.write(INIT_FILE, INIT);
  ws.git("add", "-A");
  const linked = ws.json(["upsert"], {
    type: "req",
    id: REQ,
    properties: {
      title: "Documents are counted per tenant",
      status: "open",
      semantic_text: STATEMENT,
      firmness: "firm",
      origin: { kind: "human", ref: "chat" },
    },
    implementedBy: [{ sourceFile: INIT_FILE, symbol: FUNCTION }],
  }) as Json;
  expect(linked.status, JSON.stringify(linked)).toBe("success");
  ws.git("add", "-A");
  ws.git("commit", "-q", "-m", "base");
  ws.git("tag", "base");
}, 180_000);

beforeEach(() => {
  ws.git("reset", "-q", "--hard", "base");
  ws.git("clean", "-qfdx", "-e", "node_modules");
});

afterAll(() => ws.cleanup());

test("a review before staging binds as the staged one does", () => {
  const before = recorded(true);
  // A migration an entry runs need not be named .sql.
  ws.write(
    "migrations/002_widen.psql",
    body("tenant_id is not null").replaceAll("\n", "\r\n"),
  );
  const written = recorded(false);
  expect(written).not.toBe(before);
  ws.git("add", "-A");
  expect(recorded(true)).toBe(written);
}, 120_000);

test("a staged review reads the staged tree and HEAD, never the disk", () => {
  ws.write("migrations/002_widen.sql", body("tenant_id is not null"));
  ws.git("add", "-A");
  const staged = recorded(true);
  ws.write("migrations/002_widen.sql", body("true"));
  ws.write("migrations/003_broken.sql", "alter table missing add x int;\n");
  ws.write("package.json", manifest([], "@example/other-schema"));
  expect(recorded(true)).toBe(staged);
}, 120_000);

test("the base's plugins read a change that swaps them", () => {
  const before = recorded(true);
  ws.write("package.json", manifest([ENTRY], "@example/other-schema"));
  ws.git("add", "-A");
  expect(recorded(true)).toBe(before);
}, 120_000);

test("a verdict on one definition does not cover a second entry's", () => {
  const one = recorded(true);
  ws.write("package.json", manifest([ENTRY, REPORTS]));
  ws.write("reports/001.sql", body("tenant_id is not null"));
  ws.git("add", "-A");
  const both = recorded(true);
  expect(both).not.toBe(one);
  ws.write("reports/001.sql", body("true"));
  ws.git("add", "-A");
  const second = recorded(true);
  expect(second).not.toBe(both);
  ws.write("migrations/002.sql", body("tenant_id > tenant"));
  ws.git("add", "-A");
  expect(recorded(true)).not.toBe(second);
}, 120_000);

// Git names the index it is about to commit in GIT_INDEX_FILE, and it is not
// the repository's own for either of these.
for (const how of ["-a", "migrations/002.sql"])
  test(`a hook of git commit ${how} reviews what that commit holds`, () => {
    ws.write("migrations/002.sql", "");
    ws.git("add", "-A");
    ws.git("commit", "-q", "-m", "second");
    ws.write("migrations/002.sql", body("tenant_id is not null"));
    const written = recorded(false);
    const request = JSON.stringify(reviewInput(true));
    ws.write(
      "node_modules/hooks/pre-commit",
      `#!/bin/sh\nnode '${KIBI_CLI}' review-firm-edit --input - >node_modules/hooks/review.json <<'END'\n${request}\nEND\n`,
    );
    chmodSync(path.join(ws.root, "node_modules/hooks/pre-commit"), 0o755);
    ws.git(
      "-c",
      "core.hooksPath=node_modules/hooks",
      "commit",
      "-qm",
      how,
      how,
    );
    const result = JSON.parse(ws.read("node_modules/hooks/review.json"));
    expect(result.data.receipts[0].codeHash).toBe(written);
  }, 120_000);

function refusal(): string {
  ws.git("add", "-A");
  const result = review(true);
  expect(result.status).not.toBe("success");
  return JSON.stringify(result);
}

test("migrations that do not run are refused", () => {
  ws.write("migrations/002_bad.sql", "alter table missing add x int;\n");
  expect(refusal()).toMatch(/cannot be reviewed.*missing/);
}, 120_000);

test("a submodule an entry can run files of is refused", () => {
  const commit = ws.git("rev-parse", "HEAD").trim();
  mkdirSync(path.join(ws.root, "migrations/vendor"));
  const link = `160000,${commit},migrations/vendor`;
  ws.git("update-index", "--add", "--cacheinfo", link);
  expect(refusal()).toMatch(/cannot be reviewed.*is a submodule/);
}, 120_000);

test("a link that leaves the repository is refused", () => {
  symlinkSync("../../away.sql", path.join(ws.root, "migrations/002_bad.sql"));
  expect(refusal()).toMatch(/cannot be reviewed.*relative link/);
}, 120_000);
