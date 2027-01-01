/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { evaluateSourceCode } from "../../src/operations/proof/source-code-readers.js";
import { APPROVED_SCHEMA_READERS } from "../../src/plugins/approved-source-analyzers.js";
import {
  SCHEMA_READ_TIMEOUT_MS,
  isSchemaMigration,
  readMigrationSchema,
  readSqlSchema,
  schemaDependencies,
  schemaReaderApprovals,
} from "../../src/plugins/schema-sources.js";
import {
  type SourceSpec,
  matchWorkspaceFiles,
  readSource,
  sourceDependencies,
} from "../../src/public/proof-sources.js";

const PACKAGE = "@getkibi/plugin-sql";

// Each migration of the stub holds the objects it leaves, as JSON.
const PLUGIN = `export const kibiPlugin = {
  apiVersion: "kibi.plugin.v1",
  id: "${PACKAGE}",
  version: "1.0.0",
  permissions: { network: false, metered: false, secrets: [] },
  capabilities: { schemaObjects: { id: "stub.schema", snapshot: async (input) => {
    (globalThis.stubReads ??= []).push(input);
    const objects = [];
    for (const file of input.files) {
      if (file.content.startsWith("throw")) throw new Error("the database crashed");
      if (file.content.startsWith("fail"))
        return { contractVersion: "kibi.schema-objects.v1", status: "failed", code: "migration", message: file.content, file: file.path };
      if (file.content.startsWith("timeout"))
        return { contractVersion: "kibi.schema-objects.v1", status: "failed", code: "timeout", message: "the read timed out after " + input.timeoutMs + " ms while running " + file.path, file: file.path };
      if (file.content.startsWith("unsupported"))
        return { contractVersion: "kibi.schema-objects.v1", status: "unsupported", code: "extension", message: "no such extension" };
      for (const [name, shape] of JSON.parse(file.content))
        objects.push({ name, definition: name, file: file.path, ...(shape ? { shape } : {}) });
    }
    return { contractVersion: "kibi.schema-objects.v1", status: "ok", objects };
  } } },
};
`;

const reads = () =>
  (globalThis as { stubReads?: Record<string, unknown>[] }).stubReads ?? [];

const shipped = schemaReaderApprovals.current;

let root: string;
let store: string;
let salt = 0;

function write(file: string, content: string): void {
  const target = path.join(root, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

/** Build the stub package and qualify its bytes, without installing it. */
function publish(plugin = PLUGIN): void {
  const files = {
    "package.json": JSON.stringify({
      name: PACKAGE,
      version: "1.0.0",
      type: "module",
      exports: { ".": "./dist/index.js" },
    }),
    "dist/index.js": `// ${salt++}\n${plugin}`,
  };
  mkdirSync(path.join(store, "dist"), { recursive: true });
  for (const [name, content] of Object.entries(files))
    writeFileSync(path.join(store, name), content);
  schemaReaderApprovals.current = [
    {
      packageName: PACKAGE,
      version: "1.0.0",
      files: Object.fromEntries(
        Object.entries(files).map(([name, content]) => [
          name,
          createHash("sha256").update(content).digest("hex"),
        ]),
      ),
      dependencies: [],
    },
  ];
}

type Manifest = {
  name: string;
  devDependencies?: Record<string, string>;
  kibi: { plugins?: unknown[]; schemas?: unknown[] };
};

const manifest = () =>
  JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as Manifest;

/** What `npm install --save-dev` leaves behind. */
function install(): void {
  cpSync(store, path.join(root, "node_modules", PACKAGE), { recursive: true });
  const project = manifest();
  project.devDependencies = { [PACKAGE]: "1.0.0" };
  write("package.json", JSON.stringify(project));
}

const PLUGIN_ROW = {
  package: PACKAGE,
  capabilities: { "kibi.schema-objects.v1": { mode: "augment" } },
};

function configure(kibi: Record<string, unknown>): void {
  const { devDependencies } = existsSync(path.join(root, "package.json"))
    ? manifest()
    : { devDependencies: undefined };
  write(
    "package.json",
    JSON.stringify({ name: "sample", devDependencies, kibi }),
  );
}

const ENTRY = { files: ["db/*.sql"], dialect: "postgresql" };

function ready(schemas: unknown[] = [ENTRY]): void {
  configure({ plugins: [PLUGIN_ROW], schemas });
  install();
}

const spec = (extra: Record<string, unknown> = {}): SourceSpec => ({
  reader: "schema",
  format: "sql",
  files: "db/*.sql",
  ...extra,
});

const read = (extra: Record<string, unknown> = {}) =>
  readSource(root, spec(extra), evaluateSourceCode);

async function members(extra: Record<string, unknown> = {}): Promise<string[]> {
  const result = await read(extra);
  if (!result.ok) throw new Error(result.reason);
  return result.model.members;
}

async function refusal(extra: Record<string, unknown> = {}): Promise<string> {
  const result = await read(extra);
  if (result.ok) throw new Error(`read ${result.model.members.join(", ")}`);
  return result.reason;
}

const table = (schema: string, name: string) => [
  `table ${schema}.${name}`,
  { kind: "table", table: { schema, name } },
];
const column = (
  schema: string,
  tableName: string,
  name: string,
  nullable = false,
) => [
  `column ${schema}.${tableName}.${name}`,
  {
    kind: "column",
    table: { schema, name: tableName },
    column: name,
    nullable,
    hasDefault: true,
  },
];
const key = (
  from: [string, string, string[]],
  to: [string, string, string[]],
  onDelete = "no action",
  onDeleteColumns?: string[],
) => [
  `constraint ${from.flat().join(".")}`,
  {
    kind: "foreignKey",
    table: { schema: from[0], name: from[1] },
    columns: from[2],
    target: { schema: to[0], name: to[1] },
    targetColumns: to[2],
    onDelete,
    ...(onDeleteColumns ? { onDeleteColumns } : {}),
  },
];

const SCHEMA = JSON.stringify([
  table("public", "users"),
  column("public", "users", "id"),
  column("public", "users", "nick name", true),
  table("auth", "users"),
  column("auth", "users", "email"),
  table("my.app", 'odd"one'),
  column("my.app", 'odd"one', "f(x)"),
  key(["public", "users", ["id"]], ["auth", "users", ["email"]]),
  key(
    ["auth", "users", ["email", "a.b"]],
    ["public", "users", ["id", "nick name"]],
    "cascade",
  ),
  key(
    ["public", "users", ["id", "nick name"]],
    ["auth", "users", ["id", "email"]],
    "set null",
    ["nick name"],
  ),
  // A view's column belongs to no table.
  column("public", "a_view", "x"),
  ["policy users.own", null],
]);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-sql-source-"));
  store = mkdtempSync(path.join(tmpdir(), "kibi-sql-stub-"));
  (globalThis as { stubReads?: unknown }).stubReads = [];
  publish();
  write("db/001.sql", SCHEMA);
});

afterEach(() => {
  schemaReaderApprovals.current = APPROVED_SCHEMA_READERS;
  rmSync(root, { recursive: true, force: true });
  rmSync(store, { recursive: true, force: true });
});

describe("format sql reads the schema the SQL plugin builds", () => {
  test("names tables outside public with their schema and quotes odd names", async () => {
    ready();
    expect(await members()).toEqual([
      '"my.app"."odd""one"',
      "auth.users",
      "users",
    ]);
    expect(await members({ select: "columns" })).toEqual([
      '"my.app"."odd""one"."f(x)"',
      "auth.users.email",
      'users."nick name"',
      "users.id",
    ]);
    expect(
      await members({ select: "required_columns", table: "users" }),
    ).toEqual(["users.id"]);
    expect(await members({ select: "nullable_columns" })).toEqual([
      'users."nick name"',
    ]);
    expect(await members({ select: "foreign_keys" })).toEqual([
      'auth.users.email,"a.b"->users.id,"nick name" on delete cascade',
      'users.id,"nick name"->auth.users.id,email on delete set null ("nick name")',
      "users.id->auth.users.email",
    ]);
    expect(await members({ table: "auth.*" })).toEqual(["auth.users"]);
  });

  test("runs the whole entry, once for the same migrations", async () => {
    write("db/002.sql", "[]");
    write("db/002.down.sql", "fail");
    ready([{ ...ENTRY, extensions: ["vector"], exclude: ["**/*.down.sql"] }]);
    await members({ files: "db/001.sql" });
    await members({ files: "db/001.sql", select: "columns" });
    expect(reads()).toHaveLength(1);
    expect(reads()[0]).toMatchObject({
      dialect: "postgresql",
      extensions: ["vector"],
      timeoutMs: SCHEMA_READ_TIMEOUT_MS,
      files: [{ path: "db/001.sql" }, { path: "db/002.sql", content: "[]" }],
    });
    expect(SCHEMA_READ_TIMEOUT_MS).toBe(300_000);
    write("db/002.sql", "[ ]");
    // The claim's glob matches the excluded file too.
    await members();
    expect(reads()).toHaveLength(2);
    expect(reads()[1]).not.toHaveProperty("extensions.length", 0);
  });

  test("keeps the read of each entry", async () => {
    write("other/001.sql", SCHEMA);
    ready([ENTRY, { ...ENTRY, files: ["other/*.sql"] }]);
    await members();
    await members({ files: "other/*.sql" });
    await members();
    expect(reads()).toHaveLength(2);
  });

  test("keeps only the latest read of an entry", async () => {
    ready();
    await members();
    write("db/002.sql", "[]");
    await members();
    rmSync(path.join(root, "db/002.sql"));
    await members();
    await members();
    expect(reads()).toHaveLength(3);
  });

  test("is refused when the migrations do not run, and tries again", async () => {
    ready();
    for (const [content, reason] of [
      [
        "fail: no table x",
        "the migrations do not run at db/002.sql: fail: no table x",
      ],
      [
        "timeout",
        "the migrations do not run at db/002.sql: the read timed out after 300000 ms while running db/002.sql",
      ],
      ["unsupported", "the migrations do not run: no such extension"],
      ["throw", `${PACKAGE} could not read the schema: the database crashed`],
    ] as const) {
      write("db/002.sql", content);
      const before = reads().length;
      expect(await refusal()).toBe(reason);
      expect(await refusal()).toBe(reason);
      expect(reads()).toHaveLength(before + 2);
    }
  });

  test("is refused when the migrations leave no table", async () => {
    write("db/001.sql", "[]");
    ready();
    expect(await refusal()).toBe("the migrations leave no table (1 file run)");
    write("db/002.sql", "[]");
    expect(await refusal()).toBe("the migrations leave no table (2 files run)");
  });

  test("is refused when nothing matches", async () => {
    ready();
    expect(await refusal({ files: "none/*.sql" })).toBe(
      "none/*.sql matches no file",
    );
  });

  test("is refused when package.json cannot be read as written", async () => {
    configure({ schemas: [{ files: ["db/*.sql"], dialect: "mysql" }] });
    expect(await refusal()).toContain("SQL proofs are refused on MySQL");
  });
});

describe("the refusals say what to do", () => {
  /** Do exactly what the refusal says: run its command, paste its JSON. */
  function follow(reason: string): void {
    if (reason.includes(`npm install --save-dev ${PACKAGE}@1.0.0`)) install();
    const project = manifest();
    const row =
      /add (\{"package".*?\}\}\}) to package\.json#kibi\.plugins/.exec(
        reason,
      )?.[1];
    if (row) project.kibi.plugins = [JSON.parse(row)];
    const entry =
      /add (\{"files".*?"postgresql"\}) to package\.json#kibi\.schemas/.exec(
        reason,
      )?.[1];
    if (entry) project.kibi.schemas = [JSON.parse(entry)];
    write("package.json", JSON.stringify(project));
  }

  test("following the text of a first refusal makes the read run", async () => {
    configure({});
    const reason = await refusal();
    expect(reason).toContain("the SQL plugin, which is not active here");
    expect(reason).toContain(
      "no entry of package.json#kibi.schemas runs db/001.sql",
    );
    follow(reason);
    expect(await members()).toContain("users");
  });

  test("a changed file or entry point says exactly what to reinstall", async () => {
    ready();
    const [approval] = schemaReaderApprovals.current;
    if (!approval) throw new Error("no approval");
    const command = `npm install --save-dev ${PACKAGE}@1.0.0`;
    write(`node_modules/${PACKAGE}/dist/index.js`, "// edited");
    expect(await refusal()).toBe(
      `no release-qualified SQL schema reader is installed (dist/index.js of ${PACKAGE} differs from the qualified bytes): reinstall ${PACKAGE}@1.0.0 cleanly (remove node_modules/${PACKAGE}, then run \`${command}\`)`,
    );
    schemaReaderApprovals.current = [
      {
        ...approval,
        files: { "package.json": approval.files["package.json"] as string },
      },
    ];
    expect(await refusal()).toContain(
      `outside its qualified closure): reinstall ${PACKAGE}@1.0.0 cleanly (remove its copy in node_modules, then run \`${command}\`)`,
    );
  });

  test("a changed dependency is named with its folder", async () => {
    const [approval] = schemaReaderApprovals.current;
    if (!approval) throw new Error("no approval");
    schemaReaderApprovals.current = [
      {
        ...approval,
        dependencies: [
          {
            packageName: "lib",
            version: "2.0.0",
            files: {
              "i.js": createHash("sha256").update("// lib").digest("hex"),
            },
          },
        ],
      },
    ];
    ready();
    write(
      "node_modules/lib/package.json",
      JSON.stringify({ name: "lib", version: "2.0.0", main: "i.js" }),
    );
    write("node_modules/lib/i.js", "// other");
    expect(await refusal()).toContain(
      `(i.js of lib differs from the qualified bytes): reinstall ${PACKAGE}@1.0.0 cleanly (remove node_modules/lib, then run \`npm install --save-dev ${PACKAGE}@1.0.0\`)`,
    );
  });

  test("two broken readers get no second row", async () => {
    ready();
    configure({
      plugins: [{ ...PLUGIN_ROW, package: "other-reader" }, PLUGIN_ROW],
      schemas: [ENTRY],
    });
    write(`node_modules/${PACKAGE}/dist/index.js`, "// edited");
    const reason = await refusal();
    expect(reason).toContain("other-reader is not a release-qualified");
    expect(reason).not.toContain("package.json#kibi.plugins");
  });

  test("points to extensions when one is not available", async () => {
    write("db/001.sql", 'fail: extension "vector" is not available');
    ready();
    expect(await refusal()).toBe(
      'the migrations do not run at db/001.sql: fail: extension "vector" is not available; list "vector" under "extensions" of the entry in package.json#kibi.schemas, and if the read then says PGlite does not bundle it, format sql cannot run these migrations',
    );
  });

  test("an active plugin that is not installed is installed", async () => {
    configure({ plugins: [PLUGIN_ROW], schemas: [ENTRY] });
    const reason = await refusal();
    expect(reason).toStartWith(
      "no release-qualified SQL schema reader is installed (",
    );
    follow(reason);
    expect(await members()).toContain("users");
  });

  test("a changed or unqualified plugin is never imported", async () => {
    ready();
    write(
      `node_modules/${PACKAGE}/dist/index.js`,
      "throw new Error('imported')",
    );
    expect(await refusal()).toContain(
      `npm install --save-dev ${PACKAGE}@1.0.0`,
    );
    expect(reads()).toHaveLength(0);
    configure({
      plugins: [{ ...PLUGIN_ROW, package: "other-reader" }],
      schemas: [ENTRY],
    });
    expect(await refusal()).toContain(
      "other-reader is not a release-qualified schema reader",
    );
    install();
    configure({ plugins: [PLUGIN_ROW], schemas: [ENTRY] });
    schemaReaderApprovals.current = schemaReaderApprovals.current.map(
      (approval) => ({
        ...approval,
        files: { "package.json": approval.files["package.json"] as string },
      }),
    );
    expect(await refusal()).toContain("outside its qualified closure");
    schemaReaderApprovals.current = [];
    expect(await refusal()).toContain(
      `run \`npm install --save-dev ${PACKAGE}\``,
    );
  });

  test("no single entry runs the files", async () => {
    write("other/001.sql", "[]");
    const files = "{db,other}/*.sql";
    ready([ENTRY, { files: ["other/*.sql"], dialect: "postgresql" }]);
    expect(await refusal({ files })).toBe(
      `no single entry of package.json#kibi.schemas runs all these files: narrow the claim's "files" to the migrations of one database, and give each database its own entry`,
    );
    expect(await members({ files: "db/*.sql" })).toContain("users");
  });

  test("two entries run the files", async () => {
    ready([ENTRY, ENTRY]);
    expect(await refusal()).toBe(
      `2 entries of package.json#kibi.schemas run these files: narrow the claim's "files" to files that only one of them runs, or add to them a file that only the meant entry runs; entries of one database are narrowed by their patterns or "exclude" lists until one covers them`,
    );
  });

  test("the suggested entry covers sibling and later migrations", async () => {
    write("db/002.sql", JSON.stringify([table("public", "orders")]));
    configure({ plugins: [PLUGIN_ROW] });
    install();
    const reason = await refusal({ files: "db/001.sql" });
    expect(reason).toContain('{"files":["db/*.sql"],"dialect":"postgresql"}');
    follow(reason);
    expect(await members({ files: "db/001.sql" })).toContain("orders");
    write("db/003.sql", JSON.stringify([table("public", "invoices")]));
    expect(await members({ files: "db/001.sql" })).toContain("invoices");
  });

  test("suggested paths at the repo root and with glob metacharacters are escaped", async () => {
    rmSync(path.join(root, "db/001.sql"));
    write("001.sql", SCHEMA);
    configure({ plugins: [PLUGIN_ROW] });
    install();
    const rootReason = await refusal({ files: "001.sql" });
    expect(rootReason).toContain('{"files":["*.sql"],"dialect":"postgresql"}');
    follow(rootReason);
    expect(await members({ files: "001.sql" })).toContain("users");

    rmSync(path.join(root, "001.sql"));
    const oddDir = "db/[v1]/(a)/{x,y}/a*b?c";
    write(`${oddDir}/001.[sql]`, SCHEMA);
    configure({ plugins: [PLUGIN_ROW] });
    const oddGlob = "db/[[]v1[]]/[(]a[)]/[{]x,y[}]/a[*]b[?]c/*";
    const oddReason = await refusal({ files: oddGlob });
    expect(oddReason).toContain(
      `{"files":["db/[[]v1[]]/[(]a[)]/[{]x,y[}]/a[*]b[?]c/001.[[]sql[]]"],"dialect":"postgresql"}`,
    );
    follow(oddReason);
    expect(await members({ files: oddGlob })).toContain("users");
    rmSync(path.join(root, "db"), { recursive: true });

    for (const [dir, glob, expected] of [
      ["dir!1", "dir@(!)1/*.sql", "dir@(!)1/*.sql"],
      ["!dir", "@(!)dir/*.sql", "@(!)dir/*.sql"],
      ["!(a)", "@(!)[(]a[)]/*.sql", "@(!)[(]a[)]/*.sql"],
    ] as const) {
      write(`${dir}/001.sql`, SCHEMA);
      configure({ plugins: [PLUGIN_ROW] });
      const bangReason = await refusal({ files: glob });
      expect(bangReason).toContain(
        `{"files":[${JSON.stringify(expected)}],"dialect":"postgresql"}`,
      );
      follow(bangReason);
      expect(await members({ files: glob })).toContain("users");
      rmSync(path.join(root, dir), { recursive: true });
    }
  });

  test("uses the project's package manager and advises clean reinstall on byte mismatch", async () => {
    for (const [lockfile, cmd] of [
      ["bun.lock", `bun add -d ${PACKAGE}@1.0.0`],
      ["pnpm-lock.yaml", `pnpm add -D ${PACKAGE}@1.0.0`],
      ["yarn.lock", `yarn add -D ${PACKAGE}@1.0.0`],
    ] as const) {
      write(lockfile, "");
      configure({});
      expect(await refusal()).toContain(`run \`${cmd}\``);
      rmSync(path.join(root, lockfile));
    }

    // Same version installed with modified byte -> clean reinstall advice.
    ready();
    write(
      `node_modules/${PACKAGE}/dist/index.js`,
      "throw new Error('tampered')",
    );
    expect(await refusal()).toContain(
      `reinstall ${PACKAGE}@1.0.0 cleanly (remove node_modules/${PACKAGE}, then run \`npm install --save-dev ${PACKAGE}@1.0.0\`)`,
    );

    // Wrong version installed -> normal install command (no clean-reinstall loop).
    const pkgPath = path.join(root, `node_modules/${PACKAGE}/package.json`);
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as {
      version: string;
    };
    pkg.version = "0.9.0";
    writeFileSync(pkgPath, JSON.stringify(pkg));
    const wrongVer = await refusal();
    expect(wrongVer).toContain(
      `: run \`npm install --save-dev ${PACKAGE}@1.0.0\``,
    );
    expect(wrongVer).not.toContain("reinstall");
  });
});

describe("a receipt over a SQL schema goes stale", () => {
  const hashes = (extra: Record<string, unknown> = {}) =>
    Object.fromEntries(
      sourceDependencies(root, spec(extra)).map((row) => [row.id, row.hash]),
    );

  test("with the entry, any of its migrations and the reader", () => {
    write("db/002.sql", "[]");
    ready();
    const one = () => hashes({ files: "db/001.sql" });
    const first = one();
    expect(Object.keys(first)).toEqual([
      "source-file:db/001.sql",
      "source-file:db/002.sql",
      "source-glob:db/001.sql",
      "source-schema-entry:db/001.sql",
      "source-schema-reader:db/001.sql",
    ]);
    write("db/002.sql", "[ ]");
    expect(one()["source-file:db/002.sql"]).not.toBe(
      first["source-file:db/002.sql"],
    );
    write("db/003.sql", "[]");
    expect(one()["source-schema-entry:db/001.sql"]).not.toBe(
      first["source-schema-entry:db/001.sql"],
    );
    configure({
      plugins: [PLUGIN_ROW],
      schemas: [{ ...ENTRY, extensions: ["vector"] }],
    });
    expect(one()["source-schema-entry:db/001.sql"]).not.toBe(
      first["source-schema-entry:db/001.sql"],
    );
    publish();
    install();
    expect(one()["source-schema-reader:db/001.sql"]).not.toBe(
      first["source-schema-reader:db/001.sql"],
    );
  });

  test("and says what is missing", () => {
    configure({});
    expect(hashes()["source-schema-entry:db/*.sql"]).toBe("missing");
    expect(hashes()["source-schema-reader:db/*.sql"]).toBe("missing");
    configure({ schemas: "none" });
    expect(hashes()["source-schema-entry:db/*.sql"]).toBe("missing");
    expect(hashes()["source-schema-reader:db/*.sql"]).toBe("missing");
  });
});

describe("each refusal and receipt row says exactly what it is about", () => {
  test("the reader is the one this release qualified", () => {
    expect(shipped).toBe(APPROVED_SCHEMA_READERS);
  });

  test("a plugin for something else is not a schema reader", async () => {
    const [approval] = schemaReaderApprovals.current;
    if (!approval) throw new Error("no approval");
    schemaReaderApprovals.current = [
      { ...approval, packageName: "another", version: "9.9.9" },
      approval,
    ];
    configure({
      plugins: [
        {
          package: "kibi-ontology",
          capabilities: { "kibi.ontology-pack.v1": { mode: "augment" } },
        },
      ],
      schemas: [ENTRY],
    });
    expect(await refusal()).toBe(
      `format sql runs the migrations through the SQL plugin, which is not active here: run \`npm install --save-dev ${PACKAGE}@1.0.0\` and add ${JSON.stringify(PLUGIN_ROW)} to package.json#kibi.plugins`,
    );
  });

  test("names every plugin that cannot be used, and both problems", async () => {
    configure({
      plugins: [
        { ...PLUGIN_ROW, package: "first" },
        { ...PLUGIN_ROW, package: "second" },
      ],
    });
    expect(await refusal()).toBe(
      `no release-qualified SQL schema reader is installed (first is not a release-qualified schema reader; second is not a release-qualified schema reader): run \`npm install --save-dev ${PACKAGE}@1.0.0\` and add ${JSON.stringify(PLUGIN_ROW)} to package.json#kibi.plugins; no entry of package.json#kibi.schemas runs db/001.sql; format sql is refused while .sql files of the workspace are neither run by an entry of package.json#kibi.schemas nor named in an "exclude": "db/*.sql" (1 file, such as db/001.sql). If these are your migrations, add {"files":["db/*.sql"],"dialect":"postgresql"} to package.json#kibi.schemas, with "sqlite" as the dialect of SQLite migrations; if they never run, name them in an entry's "exclude".`,
    );
    expect(await refusal({ files: ["a/*.sql", "b/*.sql"] })).toBe(
      "a/*.sql, b/*.sql matches no file",
    );
    configure({ schemas: [{ files: ["db/*.sql"], dialect: "mysql" }] });
    const reason = await refusal();
    expect(reason.split("SQL proofs are refused on MySQL")).toHaveLength(2);
  });

  test("a qualified package that reads no schema is refused", async () => {
    publish(
      PLUGIN.replace(
        /capabilities: \{ schemaObjects: [\s\S]*\n\};\n$/,
        'capabilities: { ontologyPack: { id: "o", schemas: () => [], match: () => [] } },\n};\n',
      ),
    );
    ready();
    expect(await refusal()).toBe(
      `${PACKAGE} could not read the schema: ${PACKAGE} 1.0.0 reads no schema objects`,
    );
  });

  test("extensions are part of what is read", async () => {
    ready();
    await members();
    expect(Object.keys(reads()[0] ?? {})).not.toContain("extensions");
    for (const extension of ["vector", "pg_trgm"]) {
      configure({
        plugins: [PLUGIN_ROW],
        schemas: [{ ...ENTRY, extensions: [extension] }],
      });
      await members();
    }
    expect(reads()).toHaveLength(3);
  });

  test("names the first ten tables when none matches the filter", async () => {
    const names = Array.from({ length: 11 }, (_, index) => `t${10 + index}`);
    write(
      "db/001.sql",
      JSON.stringify(names.map((name) => table("public", name))),
    );
    ready();
    expect(await refusal({ table: "none" })).toBe(
      `no table matches none (${names.slice(0, 10).join(", ")})`,
    );
    const empty = await readSource(
      root,
      { reader: "schema", format: "drizzle", file: "s.ts", table: "Q" },
      async () => ({ ok: true, entities: [] }),
    );
    expect(empty).toEqual({
      ok: false,
      reason: "no table matches Q (none read)",
    });
  });

  test("lists every column a delete action is limited to", async () => {
    write(
      "db/001.sql",
      JSON.stringify([
        table("public", "a"),
        key(
          ["public", "a", ["x", "y"]],
          ["public", "a", ["x", "y"]],
          "set default",
          ["x", "y"],
        ),
      ]),
    );
    ready();
    expect(await members({ select: "foreign_keys" })).toEqual([
      "a.x,y->a.x,y on delete set default (x,y)",
    ]);
  });

  test("distinguishes foreign keys when a column name holds a comma or arrow", async () => {
    write(
      "db/001.sql",
      JSON.stringify([
        table("public", "a"),
        key(["public", "a", ["x,y"]], ["public", "a", ["id"]]),
        key(["public", "a", ["x", "y"]], ["public", "a", ["id", "id2"]]),
        key(["public", "a", ["x->y"]], ["public", "a", ["id"]]),
      ]),
    );
    ready();
    expect(await members({ select: "foreign_keys" })).toEqual([
      'a."x,y"->a.id',
      'a."x->y"->a.id',
      "a.x,y->a.id,id2",
    ]);
  });

  test("refuses an empty pattern, a linked folder, and a dangling link", async () => {
    ready([{ files: ["db/*.sql", "missing/*.sql"], dialect: "postgresql" }]);
    expect(await refusal()).toBe(
      'pattern "missing/*.sql" in package.json#kibi.schemas matches no file',
    );

    // A symlink to a regular file is allowed; what it leads to is not a .sql file here.
    write("shared/002.sql.txt", JSON.stringify([table("public", "shared_t")]));
    symlinkSync(
      path.join(root, "shared/002.sql.txt"),
      path.join(root, "db/002.sql"),
    );
    ready();
    expect(await members()).toContain("shared_t");
    rmSync(path.join(root, "db/002.sql"));

    // A dangling symlink is refused unless excluded (including dot-files).
    symlinkSync(
      path.join(root, "shared/gone.sql"),
      path.join(root, "db/.002.down.sql"),
    );
    ready([{ ...ENTRY, exclude: ["**/*.down.sql"] }]);
    expect(await members()).toContain("users");
    ready();
    expect(await refusal()).toBe(
      'a symbolic link leads to no file, so what it stands for would be left out of the schema: db/.002.down.sql. Restore the file, or name the link in an entry\'s "exclude".',
    );
    rmSync(path.join(root, "db/.002.down.sql"));

    // Default-ignored folders (node_modules, .git, .kb) are not inspected.
    for (const ignored of ["node_modules", ".git", ".kb"]) {
      mkdirSync(path.join(root, "db", ignored), { recursive: true });
      symlinkSync(
        path.join(root, "shared/gone.sql"),
        path.join(root, "db", ignored, "bad.sql"),
      );
    }
    ready([{ files: ["db/**/*.sql"], dialect: "postgresql" }]);
    expect(await members()).toContain("users");
    for (const ignored of ["node_modules", ".git", ".kb"])
      rmSync(path.join(root, "db", ignored), { recursive: true });

    // A symlinked directory under a glob is refused.
    symlinkSync(path.join(root, "shared"), path.join(root, "db/linked"));
    ready([{ files: ["db/**/*.sql"], dialect: "postgresql" }]);
    expect(await refusal()).toBe(
      'symbolic link to directory db/linked is not followed: if no migration is behind it, add "db/linked" to the entry\'s "exclude"',
    );

    // An entry naming a symlinked directory directly is refused too.
    ready([{ files: ["db/linked/*.sql"], dialect: "postgresql" }]);
    expect(await refusal({ files: "db/linked/*.sql" })).toBe(
      'symbolic link to directory db/linked is not followed: if no migration is behind it, add "db/linked" to the entry\'s "exclude"',
    );

    // A claim whose own pattern hits only a dangling symlink refuses with the link reason.
    symlinkSync(path.join(root, "shared/missing"), path.join(root, "db/bad"));
    expect(await refusal({ files: "db/bad/*.sql" })).toBe(
      'a symbolic link leads to no file, so what it stands for would be left out of the schema: db/bad. Restore the file, or name the link in an entry\'s "exclude".',
    );
  });

  test("refuses a vanished file and invalid UTF-8 instead of throwing or replacing", async () => {
    ready();
    // File vanishes between match and read.
    const vanished = await readSqlSchema(root, ["db/001.sql"], () => [
      "db/001.sql",
      "db/gone.sql",
    ]);
    expect(vanished).toEqual({
      ok: false,
      reason: expect.stringContaining("could not read db/gone.sql:"),
    });

    // Invalid UTF-8 bytes are refused.
    writeFileSync(path.join(root, "db/001.sql"), Buffer.from([0xff, 0xfe]));
    expect(await refusal()).toBe("db/001.sql is not valid UTF-8");

    // Valid UTF-8 BOM is preserved for the plugin to inspect.
    writeFileSync(
      path.join(root, "db/001.sql"),
      Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(SCHEMA)]),
    );
    const bomRead = await readSqlSchema(root, ["db/001.sql"], (f, e) =>
      matchWorkspaceFiles(root, f, e),
    );
    // Stub calls JSON.parse(file.content), which rejects leading BOM, proving it was preserved.
    expect(bomRead.ok).toBe(false);
    expect(
      (
        reads().at(-1)?.files as Array<{ content: string }>
      )[0]?.content.startsWith("\uFEFF"),
    ).toBe(true);
  });

  test("only format sql of the schema reader runs migrations", async () => {
    expect(
      await evaluateSourceCode(root, {
        reader: "schema",
        format: "prisma",
        file: "schema.prisma",
      }),
    ).toEqual({ ok: false, reason: "format prisma is read without code" });
    write("v.ts", "export const shape = 1;\n");
    const validator = await evaluateSourceCode(root, {
      reader: "validator",
      format: "sql",
      file: "v.ts",
      export: "missing",
    });
    expect(validator.ok ? "" : validator.reason).not.toContain(
      "matches no file",
    );
  });

  test("a receipt covers every matched file and names its globs", () => {
    write("db/002.down.sql", "[]");
    ready([{ ...ENTRY, exclude: ["**/*.down.sql"] }]);
    const rows = sourceDependencies(
      root,
      spec({ files: ["db/001.sql", "db/002.down.sql"] }),
    );
    expect(rows.map((row) => row.id)).toContain("source-file:db/002.down.sql");
    expect(
      rows.find((row) => row.id === "source-glob:db/001.sql,db/002.down.sql")
        ?.hash,
    ).toBe(
      createHash("sha256").update("db/001.sql\ndb/002.down.sql").digest("hex"),
    );
    expect(
      sourceDependencies(root, {
        reader: "schema",
        format: "prisma",
        file: "schema.prisma",
      }).map((row) => row.id),
    ).toEqual(["source-file:schema.prisma"]);
  });
});

describe("what a read of a schema depends on", () => {
  const depends = () =>
    schemaDependencies(root, ["db/001.sql"], (files, exclude) =>
      matchWorkspaceFiles(root, files, exclude),
    );

  test("is every migration of the entry, the entry and the reader", () => {
    write("db/002.sql", "[]");
    write("db/002.down.sql", "[]");
    ready([{ ...ENTRY, exclude: ["**/*.down.sql"] }]);
    const first = depends();
    expect(first.files).toEqual(["db/001.sql", "db/002.sql"]);
    expect(JSON.parse(first.entry ?? "")).toEqual([
      { ...ENTRY, exclude: ["**/*.down.sql"] },
      ["db/001.sql", "db/002.sql"],
    ]);
    expect(JSON.parse(first.reader ?? "")).toMatchObject({
      package: PACKAGE,
      version: "1.0.0",
    });
    write("db/003.sql", "[]");
    expect(depends().entry).not.toBe(first.entry);
    publish();
    install();
    expect(depends().reader).not.toBe(first.reader);
  });

  test("hashes the plugin again only when a file of it looks written", async () => {
    ready();
    const installed = path.join(root, `node_modules/${PACKAGE}/dist/index.js`);
    const then = new Date("2026-01-01T00:00:00Z");
    utimesSync(installed, then, then);
    const first = depends().reader;
    expect(first).toBeDefined();
    const bytes = readFileSync(installed, "utf8");
    writeFileSync(installed, bytes.replace("stub.schema", "stub.schemA"));
    utimesSync(installed, then, then);
    // Same size and time: a freshness check trusts them, a read does not.
    expect(depends().reader).toBe(first as string);
    expect(await refusal()).toContain("differs from the qualified bytes");
    writeFileSync(installed, `${bytes} `);
    expect(depends().reader).toBeUndefined();
  });

  test("of a KB dependency is compared without loading or installing it", () => {
    ready();
    const own = depends();
    rmSync(path.join(root, "node_modules"), { recursive: true });
    process.env.KIBI_KB_DEPENDENCY = "other";
    try {
      expect(depends()).toStrictEqual(own);
      configure({ schemas: [ENTRY] });
      expect(depends().reader).toBeUndefined();
    } finally {
      process.env.KIBI_KB_DEPENDENCY = "";
    }
  });

  test("a file gone from the runtime leaves the reader out", () => {
    const [approval] = schemaReaderApprovals.current;
    if (!approval) throw new Error("no approval");
    schemaReaderApprovals.current = [
      {
        ...approval,
        dependencies: [
          {
            packageName: "lib",
            version: "2.0.0",
            files: {
              "i.js": createHash("sha256").update("// lib").digest("hex"),
            },
          },
        ],
      },
    ];
    ready();
    write(
      "node_modules/lib/package.json",
      JSON.stringify({ name: "lib", version: "2.0.0", main: "i.js" }),
    );
    write("node_modules/lib/i.js", "// lib");
    expect(depends().reader).toBeDefined();
    rmSync(path.join(root, "node_modules/lib/i.js"));
    expect(depends().reader).toBeUndefined();
  });

  test("a KB dependency declares a reader by its package and capability", async () => {
    ready();
    process.env.KIBI_KB_DEPENDENCY = "other";
    try {
      // Reading is still refused: nothing the dependency names is loaded.
      expect(await refusal()).toContain("which is not active here");
      configure({
        plugins: [{ ...PLUGIN_ROW, package: "other-reader" }, PLUGIN_ROW],
        schemas: [ENTRY],
      });
      expect(depends().reader).toBeDefined();
      for (const row of [
        { ...PLUGIN_ROW, package: "other-reader" },
        { package: PACKAGE, capabilities: {} },
      ]) {
        configure({ plugins: [row], schemas: [ENTRY] });
        expect(depends().reader).toBeUndefined();
      }
    } finally {
      process.env.KIBI_KB_DEPENDENCY = "";
    }
  });

  test("leaves out what cannot be resolved", () => {
    configure({});
    expect(depends()).toStrictEqual({ files: [] });
    configure({ schemas: "none" });
    expect(depends()).toStrictEqual({ files: [] });
    ready([ENTRY, ENTRY]);
    expect(Object.keys(depends())).toEqual(["files", "reader"]);
    expect(depends().files).toEqual([]);
  });
});

describe("every .sql file of the workspace is run or excluded", () => {
  type Entry = { files: string[]; exclude?: string[]; dialect: string };
  const ran = () =>
    (reads().at(-1) as { files: { path: string }[] }).files.map(
      (file) => file.path,
    );
  beforeEach(() => rmSync(path.join(root, "db/001.sql")));
  const entry = (...files: string[]): Entry => ({
    files,
    dialect: "postgresql",
  });
  const migrations = (...files: string[]) => {
    // Each file makes a table of its own, so any set of them builds a schema.
    for (const file of files)
      write(file, JSON.stringify([table("public", file.replace(/\W+/g, "_"))]));
  };
  const start =
    'format sql is refused while .sql files of the workspace are neither run by an entry of package.json#kibi.schemas nor named in an "exclude": ';
  const choose = ` Look at the files and choose, Kibi cannot tell: each pattern goes in "files" of the entry for its database, or in an entry's "exclude" if those files never run. An entry is one database, so files of different databases go in different entries. The patterns above are listed by name, which is not a run order. Files run in the order an entry lists them, so put each pattern where its files belong, not simply at the end. A file listed by its own path runs exactly where it stands.`;
  const listed = (reason: string): string[] =>
    [...reason.matchAll(/("(?:[^"\\]|\\.)*") \(\d+ files?, such as /g)].map(
      (found) => JSON.parse(found[1] as string) as string,
    );

  /**
   * The refusal of a claim on `claim`, after which the listed patterns are
   * followed both ways: added to the entry's "exclude", then to its "files".
   */
  async function bothWays(
    first: Entry,
    claim: string,
    patterns: string[],
    added: string[],
  ): Promise<string> {
    ready([first]);
    const reason = await refusal({ files: claim });
    expect(listed(reason)).toEqual(patterns);
    ready([{ ...first, exclude: [...(first.exclude ?? []), ...patterns] }]);
    await members({ files: claim });
    const before = ran();
    for (const file of added) expect(before).not.toContain(file);
    // Where they run among the others is for the order tests; here they are
    // the files the entry then takes.
    expect(
      matchWorkspaceFiles(
        root,
        [...first.files, ...patterns],
        first.exclude,
      ).sort(),
    ).toEqual([...before, ...added].sort());
    return reason;
  }

  test("a number higher up the path changes nothing", async () => {
    migrations("db/2024/11/m.sql", "db/2025/01/m.sql");
    const reason = await bothWays(
      entry("db/2024/*/*.sql"),
      "db/2024/11/m.sql",
      ["db/2025/01/*.sql"],
      ["db/2025/01/m.sql"],
    );
    expect(reason).toBe(
      `${start}"db/2025/01/*.sql" (1 file, such as db/2025/01/m.sql).${choose}`,
    );
    migrations("m/0001_init/pg/up.sql", "m/0002_opt/pg/up.sql");
    ready([entry("db/*/*/*.sql"), entry("m/0001_init/pg/*.sql")]);
    expect(listed(await refusal({ files: "m/0001_init/pg/up.sql" }))).toEqual([
      "m/0002_opt/pg/*.sql",
    ]);
  });

  test("a folder without a number is not left aside", async () => {
    migrations("m/20240101_init/a.sql", "m/hotfix/b.sql");
    await bothWays(
      entry("m/*[0-9]*/*.sql"),
      "m/20240101_init/a.sql",
      ["m/hotfix/*.sql"],
      ["m/hotfix/b.sql"],
    );
  });

  test("a claim across folders is offered no entry for them all", async () => {
    migrations("s/v1/a.sql", "s/v2/b.sql");
    const narrow = ` If the claim's files belong to different databases, narrow its "files" to one of them.`;
    ready([]);
    const claim = ["s/v1/a.sql", "s/v2/b.sql"];
    expect(await refusal({ files: claim })).toBe(
      `no entry of package.json#kibi.schemas runs s/v1/a.sql; ${start}"s/v1/*.sql" (1 file, such as s/v1/a.sql); "s/v2/*.sql" (1 file, such as s/v2/b.sql).${choose}${narrow}`,
    );
    migrations("s/v1/c.sql");
    ready([entry("s/v1/a.sql")]);
    const reason = await refusal({ files: claim });
    expect(listed(reason)).toEqual(["s/v1/c.sql", "s/v2/*.sql"]);
    expect(reason).toEndWith(`${choose}${narrow}`);
    expect(reason).not.toContain('{"files"');
  });

  test("a deeper migration is named by its own folder", async () => {
    migrations("m/0001_a/m.sql", "m/0002_b/pg/m.sql");
    await bothWays(
      entry("m/*/*.sql"),
      "m/0001_a/m.sql",
      ["m/0002_b/pg/*.sql"],
      ["m/0002_b/pg/m.sql"],
    );
  });

  test("a folder above a run one is seen", async () => {
    migrations("db/archive/001.sql", "db/002.sql");
    await bothWays(
      entry("db/archive/*.sql"),
      "db/archive/001.sql",
      ["db/*.sql"],
      ["db/002.sql"],
    );
  });

  test("folders without a number beside each other are seen", async () => {
    migrations("db/init/1.sql", "db/patches/1.sql");
    await bothWays(
      entry("db/init/*.sql"),
      "db/init/1.sql",
      ["db/patches/*.sql"],
      ["db/patches/1.sql"],
    );
  });

  test("test data under the migrations is listed by folder", async () => {
    migrations(
      "migrations/000001_init.up.sql",
      "migrations/testdata/fixtures/000001.up.sql",
      "migrations/testdata/full_dumps/v1/dump.up.sql",
    );
    write("migrations/000001_init.down.sql", "fail");
    const first = {
      ...entry("migrations/*.up.sql"),
      exclude: ["**/*.down.sql"],
    };
    await bothWays(
      first,
      "migrations/000001_init.up.sql",
      [
        "migrations/testdata/fixtures/*.sql",
        "migrations/testdata/full_dumps/v1/*.sql",
      ],
      [
        "migrations/testdata/fixtures/000001.up.sql",
        "migrations/testdata/full_dumps/v1/dump.up.sql",
      ],
    );
  });

  test("folders beside each other share a pattern when it takes nothing else", async () => {
    const names = Array.from({ length: 24 }, (_, i) => `p/m/${100 + i}`);
    migrations(...names.map((name) => `${name}/migration.sql`));
    ready([]);
    const claim = "p/m/100/migration.sql";
    expect(await refusal({ files: claim })).toContain(
      '"p/m/*/*.sql" (24 files, such as p/m/100/migration.sql)',
    );
    ready([entry("p/m/100/*.sql")]);
    // Now "p/m/*/*.sql" would take in a file that runs, so each is named.
    expect(listed(await refusal({ files: claim }))).toEqual(
      names.slice(1, 11).map((name) => `${name}/*.sql`),
    );
    expect(await refusal({ files: claim })).toContain(
      "; and 13 more patterns with 13 files. Look",
    );
  });

  test("a new .sql file anywhere refuses a read until it is placed", async () => {
    migrations("db/002.sql");
    ready();
    await members();
    migrations("tools/report/q.SQL", ".config/x.sql", "root.sql");
    const reason = await refusal();
    expect(listed(reason)).toEqual([
      ".config/*.sql",
      "*.sql",
      "tools/report/*.[sS][qQ][lL]",
    ]);
    ready([{ ...ENTRY, exclude: listed(reason) } as Entry]);
    await members();
    for (const ignored of ["node_modules", ".git", ".kb"])
      migrations(`${ignored}/a.sql`, `deep/${ignored}/a.sql`);
    await members();
  });

  test("another entry's files and excluded files are accounted for", async () => {
    migrations("one/a.sql", "two/b.sql", "seeds/s.sql");
    ready([
      entry("one/*.sql"),
      { ...entry("two/*.sql"), exclude: ["seeds/**"] },
    ]);
    await members({ files: "one/a.sql" });
    expect(ran()).toEqual(["one/a.sql"]);
    await members({ files: "two/b.sql" });
    expect(ran()).toEqual(["two/b.sql"]);
    expect(await refusal({ files: "seeds/s.sql" })).toBe(
      `no entry of package.json#kibi.schemas runs seeds/s.sql, and an "exclude" names it: name in the claim's "files" migrations that an entry runs, or take it out of that "exclude"`,
    );
  });

  test("files that end alike share a pattern in a folder that also runs", async () => {
    migrations("g/1.up.sql", "g/1.seed.sql", "g/2.seed.sql", "g/extra.sql");
    await bothWays(
      entry("g/*.up.sql"),
      "g/1.up.sql",
      ["g/*.seed.sql", "g/extra.sql"],
      ["g/1.seed.sql", "g/2.seed.sql", "g/extra.sql"],
    );
  });

  test("odd names are escaped so that both ways work", async () => {
    const odd = ["a|b", "(c|d)", "x,y", "{p,q}", "[v]", "!e", "f*?g", "@(h)"];
    migrations("run/a.sql", ...odd.map((name) => `${name}/1.sql`));
    migrations("run/(i|j)+.sql");
    ready([entry("run/a.sql")]);
    const patterns = listed(await refusal({ files: "run/a.sql" }));
    expect(patterns).toHaveLength(odd.length + 1);
    ready([{ ...entry("run/a.sql"), exclude: patterns }]);
    await members({ files: "run/a.sql" });
    expect(ran()).toEqual(["run/a.sql"]);
    expect(matchWorkspaceFiles(root, ["run/a.sql", ...patterns])).toHaveLength(
      odd.length + 2,
    );
  });

  test("a name no pattern can hold is said to be so", async () => {
    migrations("a.sql", "b\\c/1.sql");
    ready([]);
    const reason = await refusal({ files: "a.sql" });
    expect(listed(reason)).toEqual(["*.sql"]);
    expect(reason).toContain("; no pattern can name b\\c/1.sql: rename it.");
    expect(reason).not.toContain('{"files"');
    migrations("d\\e/1.sql");
    expect(await refusal({ files: "a.sql" })).toContain(
      "b\\c/1.sql, d\\e/1.sql: rename them.",
    );
  });

  test("one upper-case file widens the folder's pattern", async () => {
    migrations("run.sql", "t/a.sql", "t/b.SQL");
    ready([entry("run.sql")]);
    expect(listed(await refusal({ files: "run.sql" }))).toEqual([
      "t/*.[sS][qQ][lL]",
    ]);
  });

  test("an ending is everything from a name's first dot", async () => {
    migrations("g/0001.up.sql", "g/0001.seed.sql", "g/0002.seed.sql");
    ready([entry("g/*.up.sql")]);
    expect(listed(await refusal({ files: "g/0001.up.sql" }))).toEqual([
      "g/*.seed.sql",
    ]);
  });

  test("folders share a pattern only with those beside them", async () => {
    migrations("a/1/x.sql", "a/2/x.sql", "b/1/x.sql", "b/2/x.sql");
    ready([]);
    const claim = "a/1/x.sql";
    expect(listed(await refusal({ files: claim }))).toEqual([
      "a/*/*.sql",
      "b/*/*.sql",
    ]);
    migrations("root.sql", "1/x.sql", "2/x.sql");
    rmSync(path.join(root, "b"), { recursive: true });
    rmSync(path.join(root, "a"), { recursive: true });
    expect(listed(await refusal({ files: "root.sql" }))).toEqual([
      "*/*.sql",
      "*.sql",
    ]);
  });

  test("folders named apart by more than a number are listed apart", async () => {
    migrations("run.sql", "c/mysql/1.sql", "c/postgres/1.sql");
    migrations("v/v1/a.sql", "v/v2/a.sql", "d/2024_init/a.sql", "d/7_b/a.sql");
    ready([entry("run.sql")]);
    expect(listed(await refusal({ files: "run.sql" }))).toEqual([
      "c/mysql/*.sql",
      "c/postgres/*.sql",
      "d/*/*.sql",
      "v/v1/*.sql",
      "v/v2/*.sql",
    ]);
  });

  test("only folders whose names start with a number share a pattern", async () => {
    migrations("run.sql", "v/v1/a.sql", "v/v12/a.sql", "w/a1/a.sql");
    migrations("w/b2/a.sql", "x/v1/a.sql", "x/v/a.sql");
    ready([entry("run.sql")]);
    expect(listed(await refusal({ files: "run.sql" }))).toEqual([
      "v/v1/*.sql",
      "v/v12/*.sql",
      "w/a1/*.sql",
      "w/b2/*.sql",
      "x/v/*.sql",
      "x/v1/*.sql",
    ]);
  });

  test("only one pattern of one folder gets a ready entry", async () => {
    migrations("a/1.sql", "b/c/1.sql");
    ready([]);
    const reason = await refusal({ files: "a/1.sql" });
    expect(listed(reason)).toEqual(["a/*.sql", "b/c/*.sql"]);
    expect(reason).not.toContain('{"files"');
  });

  test("the files of the patterns left out are counted", async () => {
    const names = Array.from({ length: 11 }, (_, i) => `l/d${10 + i}`);
    migrations(
      "l/run/a.sql",
      ...names.map((name) => `${name}/x.sql`),
      "l/d20/y.sql",
    );
    ready([entry("l/run/a.sql")]);
    expect(await refusal({ files: "l/run/a.sql" })).toContain(
      "; and 1 more pattern with 2 files. Look",
    );
  });

  test("only the entries that run a claimed file are checked for gaps", async () => {
    migrations("one/a.sql", "two/b.sql", "three/c.sql");
    ready([entry("one/*.sql", "gone/*.sql")]);
    expect(await refusal({ files: ["one/a.sql", "two/b.sql"] })).toBe(
      'pattern "gone/*.sql" in package.json#kibi.schemas matches no file',
    );
    expect(await refusal({ files: "two/b.sql" })).toStartWith(
      "no entry of package.json#kibi.schemas runs two/b.sql; format sql is refused",
    );
  });

  test("a claimed file that its entry excludes is not said to be unrun", async () => {
    migrations("one/a.sql", "one/b.sql", "two/c.sql");
    ready([{ ...entry("one/*.sql"), exclude: ["one/b.sql"] }]);
    expect(await refusal({ files: ["one/a.sql", "one/b.sql"] })).toStartWith(
      "format sql is refused",
    );
  });

  test("a dangling link is named before the files left out", async () => {
    migrations("run/1.sql", "a/left.sql");
    mkdirSync(path.join(root, ".z"));
    symlinkSync(path.join(root, "nowhere"), path.join(root, ".z/.10.sql"));
    ready([entry("run/*.sql")]);
    expect(await refusal({ files: "run/1.sql" })).toBe(
      'a symbolic link leads to no file, so what it stands for would be left out of the schema: .z/.10.sql. Restore the file, or name the link in an entry\'s "exclude".',
    );
  });

  test("a link inside a linked folder is not walked", async () => {
    migrations("run/1.sql");
    mkdirSync(path.join(root, "away"));
    symlinkSync(path.join(root, "nowhere"), path.join(root, "away/10.sql"));
    symlinkSync(path.join(root, "away"), path.join(root, "linked"));
    ready([{ ...entry("run/*.sql"), exclude: ["away/**"] }]);
    await members({ files: "run/1.sql" });
  });

  test("a dangling link is a file that is not accounted for", async () => {
    migrations("g/001.sql", "g/0010.sql");
    mkdirSync(path.join(root, "away"));
    mkdirSync(path.join(root, "g/folder.sql"));
    const gone = path.join(root, "nowhere");
    symlinkSync(gone, path.join(root, "away/10.sql"));
    ready([entry("g/0*.sql")]);
    expect(await refusal({ files: "g/001.sql" })).toBe(
      'a symbolic link leads to no file, so what it stands for would be left out of the schema: away/10.sql. Restore the file, or name the link in an entry\'s "exclude".',
    );
    ready([{ ...entry("g/0*.sql"), exclude: ["away/**"] }]);
    await members({ files: "g/001.sql" });
  });

  test("a linked folder that an entry reaches is refused with its exclude", async () => {
    mkdirSync(path.join(root, "elsewhere"));
    migrations("db/001.sql");
    symlinkSync(path.join(root, "elsewhere"), path.join(root, "db/(docs)"));
    ready([entry("db/**/*.sql")]);
    expect(await refusal()).toBe(
      'symbolic link to directory db/(docs) is not followed: if no migration is behind it, add "db/[(]docs[)]" to the entry\'s "exclude"',
    );
    ready([{ ...entry("db/**/*.sql"), exclude: ["db/[(]docs[)]"] }]);
    await members();
    symlinkSync(path.join(root, "elsewhere"), path.join(root, "db/.linked"));
    expect(await refusal()).toContain(
      "symbolic link to directory db/.linked is not followed",
    );
  });
});

describe("the order the files of an entry run in", () => {
  type Entry = { files: string[]; exclude?: string[]; dialect: string };
  const ran = () =>
    (reads().at(-1) as { files: { path: string }[] }).files.map(
      (file) => file.path,
    );
  const entry = (...files: string[]): Entry => ({
    files,
    dialect: "postgresql",
  });
  const migrations = (...files: string[]) => {
    for (const file of files)
      write(file, JSON.stringify([table("public", file.replace(/\W+/g, "_"))]));
  };
  const way = (reason: string): string[] =>
    JSON.parse(
      /replace the entry's "files" with (\[.*?\]), in that order\./.exec(
        reason,
      )?.[1] ?? "[]",
    ) as string[];

  const listed = (reason: string): string[] =>
    [...reason.matchAll(/("(?:[^"\\]|\\.)*") \(\d+ files?, such as /g)].map(
      (found) => JSON.parse(found[1] as string) as string,
    );

  beforeEach(() => rmSync(path.join(root, "db/001.sql")));

  /** Refused on `files`; what the refusal says is then put in their place. */
  async function followed(
    files: string[],
    patterns: string[],
    all = "m/**/*.sql",
  ): Promise<string> {
    ready([entry(all)]);
    const reason = await refusal({ files: all });
    expect(way(reason)).toEqual(patterns);
    ready([entry(...patterns)]);
    await members({ files: all });
    expect(ran()).toEqual(files);
    return reason;
  }

  test("numbers that path order reads backwards are refused, with the way", async () => {
    migrations("m/1.sql", "m/2.sql", "m/10.sql");
    const reason = await followed(
      ["m/1.sql", "m/2.sql", "m/10.sql"],
      ["m/[0-9].sql", "m/[0-9][0-9].sql"],
    );
    expect(reason).toBe(
      `the "files" of an entry in package.json#kibi.schemas run m/10.sql before m/2.sql, but by their names m/2.sql comes first: where two paths first differ in a number, or one name starts the other, that decides unless "files" names both by their own paths. If the numbers are the order, replace the entry's "files" with ["m/[0-9].sql","m/[0-9][0-9].sql"], in that order. Otherwise list the files in "files" one by one in the order they run. Where a migration tool reads those numbers, the SQL plugin also refuses an order the tool would not follow.`,
    );
    // A later migration lands in its place; a wider number is not run unsaid.
    migrations("m/11.sql");
    await members({ files: "m/1.sql" });
    expect(ran()).toEqual(["m/1.sql", "m/2.sql", "m/10.sql", "m/11.sql"]);
    migrations("m/100.sql");
    expect(await refusal({ files: "m/1.sql" })).toContain(
      '"m/100.sql" (1 file, such as m/100.sql)',
    );
  });

  test("numbered names keep their descriptions", async () => {
    migrations("m/1_init.sql", "m/2.sql", "m/10_x.sql", "m/3_y.sql");
    await followed(
      ["m/1_init.sql", "m/2.sql", "m/3_y.sql", "m/10_x.sql"],
      ["m/[0-9][!0-9]*sql", "m/[0-9][0-9][!0-9]*sql"],
    );
  });

  test("numbered folders are ordered the same way", async () => {
    migrations("m/1/up.sql", "m/2/up.sql", "m/10/up.sql");
    await followed(
      ["m/1/up.sql", "m/2/up.sql", "m/10/up.sql"],
      ["m/[0-9]/*.sql", "m/[0-9][0-9]/*.sql"],
    );
  });

  test("folders with names are ordered too", async () => {
    migrations("m/1_a/u.sql", "m/2_b/u.sql", "m/10_c/u.sql");
    await followed(
      ["m/1_a/u.sql", "m/2_b/u.sql", "m/10_c/u.sql"],
      ["m/[0-9][!0-9]*/*.sql", "m/[0-9][0-9][!0-9]*/*.sql"],
    );
  });

  test("an upper-case ending keeps its own pattern", async () => {
    migrations("m/2.SQL", "m/10.SQL");
    await followed(
      ["m/2.SQL", "m/10.SQL"],
      ["m/[0-9][!0-9]*[sS][qQ][lL]", "m/[0-9][0-9][!0-9]*[sS][qQ][lL]"],
      "m/*.SQL",
    );
  });

  /** Refused on `patterns` without a list of widths; one by one they run. */
  async function listedOneByOne(
    files: string[],
    patterns: string[],
    said: string,
  ): Promise<void> {
    ready([entry(...patterns)]);
    const claim = { files: files[0] as string };
    const reason = await refusal(claim);
    expect(reason).toContain(`run ${said}, but by their names`);
    ready([entry(...files)]);
    await members(claim);
    expect(ran()).toEqual(files);
  }

  test("a file runs once, at its first place", async () => {
    migrations("m/1.sql", "m/2.sql");
    ready([entry("m/1.sql", "m/*.sql")]);
    await members({ files: "m/1.sql" });
    expect(ran()).toEqual(["m/1.sql", "m/2.sql"]);
  });

  test("a file listed by its own path runs where it stands", async () => {
    migrations("m/1.sql", "m/2.sql", "m/3.sql");
    ready([entry("m/*.sql", "m/1.sql")]);
    expect(await refusal({ files: "m/1.sql" })).toContain(
      "run m/2.sql before m/1.sql",
    );
  });

  test.each([
    ["against the numbers", ["m/10.sql", "m/2.sql"], ["m/10.sql", "m/2.sql"]],
    [
      "of a month written first",
      ["m/12-2023/m.sql", "m/01-2024/m.sql"],
      ["m/12-2023/m.sql", "m/01-2024/m.sql"],
    ],
    [
      "of files that would need escaping",
      ["m/10(a).sql", "m/2(a).sql"],
      ["m/10[(]a[)].sql", "m/2[(]a[)].sql"],
    ],
    [
      "of files named as they are written",
      ["m/10+a.sql", "m/2+a.sql"],
      ["m/10+a.sql", "m/2+a.sql"],
    ],
  ])("an order the entry states %s is run", async (_, files, patterns) => {
    migrations(...files);
    ready([entry(...patterns)]);
    await members({ files: "m/**/*.sql" });
    expect(ran()).toEqual(files);
  });

  test("a file from a glob is held to natural order", async () => {
    migrations("m/10.sql", "m/2.sql", "m/1.sql");
    ready([entry("m/10.sql", "m/2.sql", "m/*.sql")]);
    const reason = await refusal({ files: "m/1.sql" });
    expect(reason).toContain("run m/2.sql before m/1.sql");
    // Widths would swap the two stated files, so none are offered.
    expect(way(reason)).toEqual([]);
    // The stated file before it in natural order does not excuse the glob.
    rmSync(path.join(root, "m/10.sql"));
    rmSync(path.join(root, "m/2.sql"));
    migrations("m/3.sql", "m/4.sql");
    ready([entry("m/1.sql", "m/4.sql", "m/[3].sql")]);
    expect(await refusal({ files: "m/1.sql" })).toContain(
      "run m/4.sql before m/3.sql",
    );
  });

  test.each([
    [
      "extensions before the migrations",
      ["x.sql", "d/1.sql", "d/2.sql"],
      ["x.sql", "d/*.sql"],
    ],
    [
      "roles before the migrations",
      ["s/roles.sql", "s/migrations/1.sql"],
      ["s/roles.sql", "s/migrations/*.sql"],
    ],
    [
      "tables before functions",
      ["q/tables/u.sql", "q/functions/f.sql"],
      ["q/tables/*.sql", "q/functions/*.sql"],
    ],
    [
      "a schema before queries",
      ["schema.sql", "queries/a/a.sql"],
      ["schema.sql", "queries/*/*.sql"],
    ],
    [
      "folders in the order listed",
      ["m/base/1.sql", "m/updates/1.sql", "m/fixes/1.sql"],
      ["m/base/*.sql", "m/updates/*.sql", "m/fixes/*.sql"],
    ],
    [
      "paths the numbers read alike",
      ["p/1.sql", "p/01.sql"],
      ["p/[1].sql", "p/0[1].sql"],
    ],
    [
      "a letter where the other has a digit",
      ["m/ab.sql", "m/a1.sql"],
      ["m/a[b].sql", "m/a[1].sql"],
    ],
  ])("the order of the patterns states %s", async (_, files, patterns) => {
    migrations(...files);
    ready([entry(...patterns)]);
    await members({ files: files[0] as string });
    expect(ran()).toEqual(files);
  });

  test.each([
    [
      "numbered folders",
      ["m/v10/a.sql", "m/v2/a.sql"],
      ["m/v10/*.sql", "m/v2/*.sql"],
    ],
    [
      "version folders",
      ["m/1.0.1/a.sql", "m/1.0/a.sql"],
      ["m/1.0.1/*.sql", "m/1.0/*.sql"],
    ],
    [
      "a name and a longer one",
      ["m/a-b/x.sql", "m/a/x.sql"],
      ["m/a-b/*.sql", "m/a/*.sql"],
    ],
  ])(
    "patterns cannot run %s against their names",
    async (_, files, patterns) => {
      migrations(...files);
      ready([entry(...patterns)]);
      expect(await refusal({ files: files[0] as string })).toContain(
        `run ${files[0]} before ${files[1]}, but by their names`,
      );
    },
  );

  test.each([
    [
      "a folder ending .sql",
      ["m/x.sql/a.sql", "m/x/b.sql"],
      ["m/x.sql/*.sql", "m/x/*.sql"],
      "m/x.sql/a.sql before m/x/b.sql",
    ],
    [
      "a file the entry names, run too late",
      ["m/2.sql", "m/3.sql", "m/1.sql"],
      ["m/2.sql", "m/[3].sql", "m/1.sql"],
      "m/3.sql before m/1.sql",
    ],
  ])("%s is held to the names", async (_, files, patterns, said) => {
    migrations(...files);
    ready([entry(...patterns)]);
    expect(await refusal({ files: "m/**/*.sql" })).toContain(
      `run ${said}, but by their names`,
    );
  });

  test("a path that ends is not ordered against a file called .sql", async () => {
    migrations("m.SQL", "m/.sql");
    ready([entry("m.SQ[L]", "m/*.sql")]);
    await members({ files: "m.SQL" });
    expect(ran()).toEqual(["m.SQL", "m/.sql"]);
  });

  test.each([
    [
      "a name and a longer one",
      ["m/v1/a.sql", "m/v1-hotfix/a.sql"],
      ["m/v[0-9]/*.sql", "m/v[0-9][!0-9]*/*.sql"],
    ],
    [
      "a version and a longer one",
      ["m/1_a.sql", "m/01.1.sql"],
      ["m/[0-9][!0-9]*sql", "m/[0-9][0-9][!0-9]*sql"],
    ],
  ])("a list is offered that swaps %s", async (_, files, patterns) => {
    migrations(...files);
    ready([entry("m/**/*.sql")]);
    expect(way(await refusal({ files: "m/**/*.sql" }))).toEqual(patterns);
  });

  test("a list is not offered where it swaps paths that read alike", async () => {
    migrations("m/1.sql", "m/01.sql", "n/1.sql", "n/10.sql", "n/2.sql");
    ready([entry("m/[1].sql", "m/0[1].sql", "n/1*.sql", "n/*.sql")]);
    const reason = await refusal({ files: "n/1.sql" });
    expect(reason).toContain("run n/10.sql before n/2.sql");
    expect(way(reason)).toEqual([]);
  });

  test("a list is not offered where it swaps a .sql file in a folder", async () => {
    migrations("m/02/.sql", "m/10.sql", "m/2.sql");
    ready([entry("m/**/*.sql")]);
    const reason = await refusal({ files: "m/2.sql" });
    expect(reason).toContain("run m/10.sql before m/2.sql");
    expect(way(reason)).toEqual([]);
  });

  test("files left out are listed in natural order", async () => {
    const folders = ["s/2", "s/10", "s/10-a", "s/10.1", "s/a"];
    migrations("run.sql", ...[...folders].reverse().map((f) => `${f}/x.sql`));
    ready([entry("run.sql")]);
    const named = listed(await refusal({ files: "run.sql" }));
    expect(named.map((pattern) => pattern.replace("/*.sql", ""))).toEqual(
      folders.slice(0, named.length),
    );
  });

  test("a file called .sql starts every name", async () => {
    migrations("m/.sql", "m/1.sql");
    ready([entry("m/*.sql")]);
    await members({ files: "m/1.sql" });
    expect(ran()).toEqual(["m/.sql", "m/1.sql"]);
    ready([entry("m/[1].sql", "m/*.sql")]);
    expect(await refusal({ files: "m/1.sql" })).toContain(
      "run m/1.sql before m/.sql",
    );
  });

  test.each([
    [
      "version folders",
      ["m/0.9/m.sql", "m/1.0/m.sql", "m/1.0.1/m.sql"],
      "m/1.0.1/m.sql before m/1.0/m.sql",
    ],
    [
      "version files",
      ["m/0.9.sql", "m/1.0.sql", "m/1.0.1.sql"],
      "m/1.0.1.sql before m/1.0.sql",
    ],
    [
      "a number and its fix",
      ["m/0_i.sql", "m/1_a.sql", "m/1.1_fix.sql"],
      "m/1.1_fix.sql before m/1_a.sql",
    ],
    [
      "a version and its hotfix",
      ["m/v0/m.sql", "m/v1/m.sql", "m/v1-hotfix/m.sql"],
      "m/v1-hotfix/m.sql before m/v1/m.sql",
    ],
    [
      "a name that starts another",
      ["m/a/x.sql", "m/a-b/x.sql"],
      "m/a-b/x.sql before m/a/x.sql",
    ],
    [
      "two numbers on one day",
      ["m/1-add-2fa.sql", "m/1-add-10-cols.sql"],
      "m/1-add-10-cols.sql before m/1-add-2fa.sql",
    ],
  ])("%s read two ways are refused", async (_, files, said) => {
    migrations(...files);
    await listedOneByOne(files, ["m/**/*.sql"], said);
  });

  test("globbed files run in natural order, whatever the patterns", async () => {
    migrations("m/1.sql", "m/1a.sql", "m/1.1.sql", "m/1/x.sql");
    ready([entry("m/1[.a]sql", "m/1/*.sql", "m/1a.sq[l]", "m/1.?.sql")]);
    await members({ files: "m/1.sql" });
    expect(ran()).toEqual(["m/1.sql", "m/1/x.sql", "m/1a.sql", "m/1.1.sql"]);
  });

  test.each([
    ["a version and a later number", ["m/1.5.sql", "m/2.sql"]],
    [
      "folders that only look like .sql files",
      ["m/1.sqlb/x.sql", "m/1a/x.sql"],
    ],
    ["equal numbers written two ways", ["m/01.sql", "m/1.sql"]],
    [
      "a file and the folder that reads as its number",
      ["m/01/x.sql", "m/1.sql"],
    ],
  ])("%s run in path order", async (_, files) => {
    migrations(...files);
    ready([entry("m/**/*.sql")]);
    await members({ files: "m/**/*.sql" });
    expect(ran()).toEqual(files);
  });

  test.each([
    ["versions", ["m/1.1.0.sql", "m/1.2.0.sql", "m/1.10.0.sql"]],
    ["dates", ["m/2024-1-05.sql", "m/2024-2-01.sql", "m/2024-10-01.sql"]],
  ])("%s of unlike widths are listed one by one", async (_, files) => {
    migrations(...files);
    await listedOneByOne(files, ["m/*.sql"], `${files[2]} before ${files[1]}`);
  });

  test("a folder number comes before a file number", async () => {
    migrations("m/2/1.sql", "m/2/9.sql", "m/2/10.sql", "m/10/1.sql");
    ready([entry("m/*/*.sql")]);
    const reason = await refusal({ files: "m/2/1.sql" });
    ready([entry(...way(reason))]);
    await members({ files: "m/2/1.sql" });
    expect(ran()).toEqual([
      "m/2/1.sql",
      "m/2/9.sql",
      "m/2/10.sql",
      "m/10/1.sql",
    ]);
  });

  test("a file left out in the middle is put where its number says", async () => {
    migrations("m/001.up.sql", "m/002_fix.sql", "m/003.up.sql");
    ready([entry("m/*.up.sql", "m/002_fix.sql")]);
    const reason = await refusal({ files: "m/001.up.sql" });
    expect(reason).toContain("run m/003.up.sql before m/002_fix.sql");
    ready([entry(...way(reason))]);
    await members({ files: "m/001.up.sql" });
    expect(ran()).toEqual(["m/001.up.sql", "m/002_fix.sql", "m/003.up.sql"]);
  });

  test("patterns that overlap are judged by the list they make", async () => {
    migrations("m/1.sql", "m/2.sql", "m/10.sql");
    ready([entry("m/1*.sql", "m/*.sql")]);
    const reason = await refusal({ files: "m/1.sql" });
    expect(reason).toContain("run m/10.sql before m/2.sql");
    ready([entry(...way(reason))]);
    await members({ files: "m/1.sql" });
    expect(ran()).toEqual(["m/1.sql", "m/2.sql", "m/10.sql"]);
  });

  test("an offered list keeps the files the entry states", async () => {
    migrations("a/schema.sql", "m/1.sql", "m/2.sql", "m/10.sql");
    ready([entry("a/schema.sql", "m/*.sql")]);
    const reason = await refusal({ files: "m/1.sql" });
    expect(way(reason)).toEqual([
      "a/schema.sql",
      "m/[0-9].sql",
      "m/[0-9][0-9].sql",
    ]);
  });

  test("a new order of the patterns is another read", async () => {
    migrations("m/a.sql", "m/b.sql");
    ready([entry("m/a.sql", "m/b.sql")]);
    await members({ files: "m/a.sql" });
    const before = reads().length;
    ready([entry("m/b.sql", "m/a.sql")]);
    await members({ files: "m/a.sql" });
    expect(reads()).toHaveLength(before + 1);
    expect(ran()).toEqual(["m/b.sql", "m/a.sql"]);
  });

  test("equal numbers go on with the rest of the path", async () => {
    migrations("n/01_2.sql", "n/1_10.sql");
    ready([entry("n/1_[1]0.sql", "n/01_2.sql")]);
    expect(await refusal({ files: "n/01_2.sql" })).toContain(
      "run n/1_10.sql before n/01_2.sql",
    );
  });

  test("a folder whose number is not at its start is ordered by it", async () => {
    migrations("m/v1/2.sql", "m/v1/10.sql");
    await followed(
      ["m/v1/2.sql", "m/v1/10.sql"],
      ["m/v[0-9]/[0-9].sql", "m/v[0-9]/[0-9][0-9].sql"],
    );
  });

  test("numbers of folders are told apart by the folders above", async () => {
    migrations("a/b/2.sql", "ab/1.sql");
    ready([entry("a*/**/*.sql")]);
    await members({ files: "ab/1.sql" });
    expect(ran()).toEqual(["a/b/2.sql", "ab/1.sql"]);
  });

  test("where no widths give the order, none is offered", async () => {
    const listIt = `In package.json#kibi.schemas, list the files in "files" one by one in the order they run.`;
    for (const files of [
      ["m/01.sql", "m/2.sql", "m/10.sql"],
      ["m/1/1.sql", "m/1/10.sql", "m/2/1.sql", "m/10/1.sql"],
      // No pattern Kibi writes names a file under a backslash.
      ["m\\x/2.sql", "m\\x/10.sql"],
    ]) {
      migrations(...files);
      ready([entry("m*/**/*.sql")]);
      const reason = await refusal({ files: "m*/**/*.sql" });
      expect(reason).toContain(listIt);
      expect(reason).not.toContain("replace the entry");
      for (const file of files) rmSync(path.join(root, file));
    }
  });

  test("where naming the two files is enough, only they are asked for", async () => {
    migrations("a/schema.sql", "m/2.sql", "m/10.sql", "m/11.sql");
    ready([entry("a/schema.sql", "m/*.sql")]);
    const claim = { files: "m/2.sql" };
    expect(await refusal(claim)).toContain(
      `Otherwise put ["m/10.sql","m/2.sql"] before "m/*.sql" in the entry's "files", these two in the order they run.`,
    );
    // Followed, in the order these two run.
    ready([entry("a/schema.sql", "m/2.sql", "m/10.sql", "m/*.sql")]);
    await members(claim);
    expect(ran()).toEqual(["a/schema.sql", "m/2.sql", "m/10.sql", "m/11.sql"]);
  });

  test("the two files are written as patterns that name them", async () => {
    migrations("m(x)/2.sql", "m(x)/10.sql");
    ready([entry("m*/*.sql")]);
    const claim = { files: "m*/*.sql" };
    const reason = await refusal(claim);
    const offered = /put (\[.*\]) before "m\*\/\*\.sql"/.exec(reason)?.[1];
    const [later, earlier] = JSON.parse(offered ?? "[]") as string[];
    ready([entry(earlier as string, later as string, "m*/*.sql")]);
    await members(claim);
    expect(ran()).toEqual(["m(x)/2.sql", "m(x)/10.sql"]);
  });

  test.each([
    // Naming them would move them past a file that no number places.
    [["m/-a.sql", "m/10.sql", "m/2.sql"], ["m/*.sql"]],
    // One of them already stands where the entry says.
    [
      ["m/10.sql", "m/2.sql"],
      ["m/1*.sql", "m/2.sql"],
    ],
  ])("%p is not settled by naming two files", async (files, patterns) => {
    migrations(...files);
    ready([entry(...patterns)]);
    const reason = await refusal({ files: "m/2.sql" });
    expect(reason).toContain(`list the files in "files" one by one`);
    expect(reason).not.toContain(' before "m/');
  });

  test("links that lead nowhere are named together, in number order", async () => {
    migrations("m/1.sql");
    mkdirSync(path.join(root, "q"));
    for (const link of ["m/10.sql", "m/2.sql", "q/x.sql"])
      symlinkSync(path.join(root, "nowhere"), path.join(root, link));
    const all = `symbolic links lead to no file, so what they stand for would be left out of the schema: m/2.sql, m/10.sql, q/x.sql. Restore each file, or name each link in an entry's "exclude".`;
    ready([entry("m/*.sql")]);
    expect(await refusal({ files: "m/1.sql" })).toBe(all);
    ready([entry("m/1.sql")]);
    expect(await refusal({ files: "m/1.sql" })).toBe(all);
    ready([entry("m/1.sql", "z/*.sql")]);
    expect(await refusal({ files: "m/1.sql" })).toContain(
      'pattern "z/*.sql" in package.json#kibi.schemas matches no file',
    );
  });

  test("links the numbers read alike are named in path order", async () => {
    migrations("run.sql");
    for (const link of ["1.sql", "01.sql", "001.sql"])
      symlinkSync(path.join(root, "nowhere"), path.join(root, link));
    ready([entry("run.sql")]);
    expect(await refusal({ files: "run.sql" })).toContain(
      "001.sql, 01.sql, 1.sql.",
    );
  });

  test("the patterns of files left out are listed in number order", async () => {
    migrations("run.sql", "s/v10/a.sql", "s/v2/a.sql");
    ready([entry("run.sql")]);
    expect(listed(await refusal({ files: "run.sql" }))).toEqual([
      "s/v2/*.sql",
      "s/v10/*.sql",
    ]);
  });

  // The files come sorted, unlike links, whose order the filesystem gives.
  test("patterns the numbers read alike are listed in path order", async () => {
    migrations("run.sql", "s/v1/a.sql", "s/v01/a.sql");
    ready([entry("run.sql")]);
    expect(listed(await refusal({ files: "run.sql" }))).toEqual([
      "s/v01/*.sql",
      "s/v1/*.sql",
    ]);
  });

  test("one pattern over two folders gets no ready entry", async () => {
    migrations("m/1/a.sql", "m/2/a.sql");
    ready([]);
    const reason = await refusal({ files: "m/1/a.sql" });
    expect(listed(reason)).toEqual(["m/*/*.sql"]);
    expect(reason).not.toContain('{"files"');
  });

  test("a list is not offered where it takes in what the entry does not run", async () => {
    migrations("m/1.sql", "m/2.sql", "m/10.sql", "m/3.sql");
    ready([
      entry("m/10*.sql", "m/[12].sql"),
      { files: ["m/3.sql"], dialect: "postgresql" },
    ]);
    const reason = await refusal({ files: "m/1.sql" });
    expect(reason).toContain("but by their names");
    expect(way(reason)).toEqual([]);
  });

  test("a list is not offered where it swaps what the names do not decide", async () => {
    migrations("n/a.sql", "m/1.sql", "m/2.sql", "m/10.sql");
    ready([entry("n/*.sql", "m/1*.sql", "m/*.sql")]);
    const reason = await refusal({ files: "m/1.sql" });
    expect(reason).toContain("run m/10.sql before m/2.sql");
    expect(way(reason)).toEqual([]);
  });
});

describe("the schema a migration belongs to, for a link", () => {
  const match = (patterns: readonly string[], exclude?: readonly string[]) =>
    matchWorkspaceFiles(root, patterns, exclude);
  const migration = (file: string) => readMigrationSchema(root, file, match);
  const rows = (...names: string[]) =>
    JSON.stringify(names.map((name) => [name]));

  test("is read for a .sql file an entry names, and for no other file", async () => {
    write("db/001.sql", rows("table a"));
    write("other/001.sql", rows("table b"));
    write("db/keys.ts", "");
    ready([
      ENTRY,
      { files: ["other/*.sql"], dialect: "postgresql" },
      { files: ["db/keys.ts"], dialect: "postgresql" },
    ]);
    expect(isSchemaMigration(root, "db/001.sql", match)).toBe(true);
    expect(isSchemaMigration(root, "db/keys.ts", match)).toBe(false);
    write("db/keys.sqlite", "");
    configure({
      schemas: [{ files: ["db/keys.sqlite"], dialect: "postgresql" }],
    });
    expect(isSchemaMigration(root, "db/keys.sqlite", match)).toBe(false);
    configure({});
    expect(isSchemaMigration(root, "db/001.sql", match)).toBe(false);
    ready([ENTRY, { files: ["other/*.sql"], dialect: "postgresql" }]);
    expect(await migration("nowhere/001.sql")).toBeUndefined();
    expect(await migration("db/keys.ts")).toBeUndefined();
  });

  test("gives its objects, its migrations and those another entry runs too", async () => {
    write("db/001.sql", rows("table a"));
    write("db/002.SQL", rows("policy a.p"));
    write("shared/0.sql", rows("enum e"));
    write("other/001.sql", rows("table b"));
    ready([
      { files: ["shared/0.sql", "db/*.[sS][qQ][lL]"], dialect: "postgresql" },
      { files: ["shared/0.sql", "other/*.sql"], dialect: "postgresql" },
    ]);
    const read = await migration("db/001.sql");
    if (read === undefined || !read.ok) throw new Error(JSON.stringify(read));
    expect(read.objects.map((row) => row.name)).toEqual([
      "enum e",
      "table a",
      "policy a.p",
    ]);
    expect([...read.files]).toEqual([
      "shared/0.sql",
      "db/001.sql",
      "db/002.SQL",
    ]);
    expect([...read.shared].sort()).toEqual(["other/001.sql", "shared/0.sql"]);
    expect(await migration("shared/0.sql")).toEqual({
      ok: false,
      reason:
        "2 entries of package.json#kibi.schemas run these files: name as sourceFile a migration that only the meant entry runs",
    });
  });

  test("tells by its patterns alone whether a gone path was its migration", async () => {
    write("db/001.sql", rows("table a"));
    write("prisma/1/m.sql", rows("table p"));
    write("more/001.sql", rows("table b"));
    write("shared/0.sql", rows("enum e"));
    ready([
      {
        files: [
          "shared/0.sql",
          "db/*.sql",
          "prisma/*/*.sql",
          "{gone,old}/**/*.sql",
          "deep/**",
        ],
        exclude: ["db/*.down.sql"],
        dialect: "postgresql",
      },
      {
        files: ["shared/*.sql", "more/*.sql", "old/b/*.sql"],
        dialect: "postgresql",
      },
    ]);
    // A pattern that matches no file refuses the read, so give each one.
    write("gone/1.sql", rows("table g"));
    write("deep/a/1.sql", rows("table d"));
    write("old/b/1.sql", rows("table o"));
    const read = await migration("db/001.sql");
    if (read === undefined || !read.ok) throw new Error(JSON.stringify(read));
    const held = (...files: string[]) =>
      files.filter((file) => read.held(file));
    expect(
      held(
        "db/000.sql",
        "prisma/0_init/m.sql",
        "gone/x/y/0.sql",
        "old/a/0.sql",
        "deep/x/0.sql",
        "deep/.hidden/0.sql",
      ),
    ).toEqual([
      "db/000.sql",
      "prisma/0_init/m.sql",
      "gone/x/y/0.sql",
      "old/a/0.sql",
      "deep/x/0.sql",
      "deep/.hidden/0.sql",
    ]);
    expect(
      held(
        "other/000.sql",
        "db/sub/000.sql",
        "db/000.down.sql",
        // Another entry's alone, or both entries'.
        "more/000.sql",
        "shared/1.sql",
        "old/b/0.sql",
      ),
    ).toEqual([]);
  });

  test("judges a gone path by braces and by a literal list", async () => {
    write("db/2.sql", rows("table a"));
    write("b/2.sql", rows("table b"));
    ready([
      { files: ["db/{001,2,3}.sql"], dialect: "postgresql" },
      { files: ["b/1.sql", "b/2.sql"], dialect: "postgresql" },
    ]);
    const read = await migration("db/2.sql");
    if (read === undefined || !read.ok) throw new Error(JSON.stringify(read));
    expect(read.held("db/3.sql")).toBe(true);
    expect(read.held("b/1.sql")).toBe(false);
  });

  test("says why it cannot be read, in the words of a link", async () => {
    write("db/001.sql", rows("table a"));
    write("loose.sql", "");
    ready();
    expect(await migration("db/001.sql")).toMatchObject({
      ok: false,
      reason: expect.stringContaining(
        "linking a schema object is refused while .sql files",
      ),
    });
    rmSync(path.join(root, "loose.sql"));
    ready([{ ...ENTRY, exclude: ["db/001.sql"] }]);
    expect(await migration("db/001.sql")).toMatchObject({
      ok: false,
      reason: expect.stringContaining(
        "name as sourceFile a migration that an entry runs",
      ),
    });
    configure({ schemas: [ENTRY] });
    expect(await migration("db/001.sql")).toMatchObject({
      ok: false,
      reason: expect.stringContaining(
        "linking a schema object runs the migrations through the SQL plugin",
      ),
    });
    write("package.json", "{");
    expect(await migration("db/001.sql")).toMatchObject({ ok: false });
    rmSync(path.join(root, "package.json"));
    ready();
    write("db/001.sql", "fail on purpose");
    expect(await migration("db/001.sql")).toEqual({
      ok: false,
      reason: "the migrations do not run at db/001.sql: fail on purpose",
    });
  });
});
