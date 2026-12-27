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
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { APPROVED_SCHEMA_READERS } from "../../src/plugins/approved-source-analyzers.js";
import {
  SCHEMA_READ_TIMEOUT_MS,
  readSqlSchema,
  schemaDependencies,
  schemaReaderApprovals,
} from "../../src/plugins/schema-sources.js";
import {
  type SourceSpec,
  matchWorkspaceFiles,
  readSource,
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

// Nothing routes format sql here yet, so the tables are handed to the source
// reader as another schema format's would be, which applies select and table.
const read = (extra: Record<string, unknown> = {}) => {
  const { files, format, ...filters } = spec(extra);
  return readSource(
    root,
    { ...filters, format: "drizzle", file: "schema.ts" },
    () =>
      readSqlSchema(
        root,
        [spec(extra).files].flat() as string[],
        (files, exclude) => matchWorkspaceFiles(root, files, exclude),
      ),
  );
};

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
    expect(await refusal()).toContain("dialect");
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
      /such as (\{"files".*?\}), to package\.json#kibi\.schemas/.exec(
        reason,
      )?.[1];
    if (entry)
      project.kibi.schemas = [
        ...(project.kibi.schemas ?? []),
        JSON.parse(entry),
      ];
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
    const reason = await refusal({ files });
    expect(reason).toStartWith(
      "no single entry of package.json#kibi.schemas runs all these files",
    );
    follow(reason);
    expect(await members({ files })).toContain("users");
  });

  test("two entries run the files", async () => {
    ready([ENTRY, ENTRY]);
    expect(await refusal()).toBe(
      "2 entries of package.json#kibi.schemas run these files; keep one of them",
    );
  });
});

describe("each refusal says exactly what it is about", () => {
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
      `no release-qualified SQL schema reader is installed (first is not a release-qualified schema reader; second is not a release-qualified schema reader): run \`npm install --save-dev ${PACKAGE}@1.0.0\`; no entry of package.json#kibi.schemas runs db/001.sql: add one that does, such as {"files":["db/001.sql"],"dialect":"postgresql"}, to package.json#kibi.schemas`,
    );
    expect(await refusal({ files: ["a/*.sql", "b/*.sql"] })).toBe(
      "a/*.sql, b/*.sql matches no file",
    );
    configure({ schemas: [{ files: ["db/*.sql"], dialect: "mysql" }] });
    const reason = await refusal();
    expect(reason.split("dialect")).toHaveLength(2);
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
