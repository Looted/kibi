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

/**
 * Doing literally what a refusal says must give the right schema, for each way
 * migration tools lay out their folders. The SQL plugin this checkout built
 * runs the migrations, so the answers are the database's.
 */

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { readSqlSchema } from "../../src/plugins/schema-sources.js";
import {
  matchWorkspaceFiles,
  readSource,
} from "../../src/public/proof-sources.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-sql-layouts-"));
  write("package.json", JSON.stringify({ name: "sample" }));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(file: string, content: string): void {
  const target = path.join(root, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

const read = (file: string) =>
  readSource(
    root,
    {
      reader: "schema",
      format: "drizzle",
      file: "schema.ts",
      select: "required_columns",
    },
    () =>
      readSqlSchema(root, [file], (files, exclude) =>
        matchWorkspaceFiles(root, files, exclude),
      ),
  );

/** Do what a refusal says: run its command and paste its row and entry. */
function follow(reason: string): void {
  const file = path.join(root, "package.json");
  const project = JSON.parse(readFileSync(file, "utf8"));
  project.kibi ??= {};
  if (reason.includes("npm install --save-dev @getkibi/plugin-sql@")) {
    project.devDependencies = { "@getkibi/plugin-sql": "*" };
    const scope = path.join(root, "node_modules", "@getkibi");
    if (!existsSync(scope)) {
      mkdirSync(scope, { recursive: true });
      symlinkSync(
        path.resolve(import.meta.dir, "../../../plugin-sql"),
        path.join(scope, "plugin-sql"),
      );
    }
  }
  const row = /add (\{"package".*?\}\}\}) to package\.json/.exec(reason)?.[1];
  if (row) project.kibi.plugins = [JSON.parse(row)];
  // Where Kibi cannot tell, these tests take the migrations to be one database.
  const added = /(?:such as|if they are,) (\{"files".*?"postgresql"\})/.exec(
    reason,
  )?.[1];
  if (added) project.kibi.schemas = [JSON.parse(added)];
  const sequence = /this database, add to "files" (\[.*?\]);/.exec(reason)?.[1];
  if (sequence) project.kibi.schemas[0].files.push(...JSON.parse(sequence));
  writeFileSync(file, JSON.stringify(project));
}

/** The columns that must hold a value, as the database reports them. */
async function required(file: string): Promise<string[]> {
  const result = await read(file);
  if (!result.ok) throw new Error(result.reason);
  return result.model.members;
}

async function refused(file: string): Promise<string> {
  const result = await read(file);
  if (result.ok) throw new Error(`read ${result.model.members.join(", ")}`);
  return result.reason;
}

const INIT = "create table users(id int primary key, email text not null);\n";
const OPTIONAL = "alter table users alter email drop not null;\n";
const LATER = "alter table users add name text not null default '';\n";

const LAYOUTS = [
  [
    "Prisma",
    "prisma/migrations/0001_init/migration.sql",
    "prisma/migrations/0002_opt/migration.sql",
    "prisma/migrations/0003_name/migration.sql",
  ],
  [
    "Drizzle",
    "drizzle/20260101000000_init/migration.sql",
    "drizzle/20260102000000_opt/migration.sql",
    "drizzle/20260103000000_name/migration.sql",
  ],
  [
    "one folder",
    "migrations/0001_init.sql",
    "migrations/0002_opt.sql",
    "migrations/0003_name.sql",
  ],
] as const;

describe("following a refusal gives the schema the migrations build", () => {
  for (const [name, first, second, third] of LAYOUTS) {
    test(`${name} layout, from no configuration and with a later migration`, async () => {
      write(first, INIT);
      write(second, OPTIONAL);
      follow(await refused(first));
      expect(await required(first)).toEqual(["users.id"]);
      write(third, LATER);
      expect(await required(first)).toEqual(["users.id", "users.name"]);
    }, 120_000);
  }

  test("an entry of the first folder alone is widened, not believed", async () => {
    const [, first, second] = LAYOUTS[0];
    write(first, INIT);
    follow(await refused(first));
    expect(await required(first)).toEqual(["users.email", "users.id"]);
    write(second, OPTIONAL);
    const reason = await refused(first);
    expect(reason).toContain(`but not ${second}`);
    follow(reason);
    expect(await required(first)).toEqual(["users.id"]);
  }, 120_000);
});

/** Do one of the two things a refusal about subfolders says. */
function answer(reason: string, list: "exclude" | "files"): void {
  const added = new RegExp(`add to "${list}" (\\[.*?\\])`).exec(reason)?.[1];
  expect(added).toBeDefined();
  const file = path.join(root, "package.json");
  const project = JSON.parse(readFileSync(file, "utf8"));
  const [entry] = project.kibi.schemas;
  entry[list] = [...(entry[list] ?? []), ...JSON.parse(added as string)];
  writeFileSync(file, JSON.stringify(project));
}

function configure(files: string, exclude?: string[]): void {
  write(
    "package.json",
    JSON.stringify({
      name: "sample",
      devDependencies: { "@getkibi/plugin-sql": "*" },
      kibi: {
        plugins: [
          {
            package: "@getkibi/plugin-sql",
            capabilities: { "kibi.schema-objects.v1": { mode: "augment" } },
          },
        ],
        schemas: [{ files: [files], exclude, dialect: "postgresql" }],
      },
    }),
  );
  const scope = path.join(root, "node_modules", "@getkibi");
  mkdirSync(scope, { recursive: true });
  symlinkSync(
    path.resolve(import.meta.dir, "../../../plugin-sql"),
    path.join(scope, "plugin-sql"),
  );
}

describe("a refusal about subfolders gives both answers", () => {
  test("one exclude resolves test data kept under the migrations", async () => {
    write("migrations/000001_init.up.sql", INIT);
    write("migrations/000001_init.down.sql", "drop table users;\n");
    write("migrations/000002_opt.up.sql", OPTIONAL);
    write(
      "migrations/testdata/fixtures/000001_init.up.sql",
      "insert into users values (1, 'a');\n",
    );
    write(
      "migrations/testdata/full_dumps/v1/dump.up.sql",
      "create table users(id int);\n",
    );
    configure("migrations/*.up.sql", ["**/*.down.sql"]);
    const first = "migrations/000001_init.up.sql";
    const reason = await refused(first);
    expect(reason).toContain('add to "exclude" ["migrations/testdata/**"]');
    answer(reason, "exclude");
    expect(await required(first)).toEqual(["users.id"]);
  }, 120_000);

  test("one edit resolves a schema file at the project root", async () => {
    write("schema.sql", INIT);
    write("fixtures/a.sql", "insert into users values (1, 'a');\n");
    write("scripts/b.sql", "drop table users;\n");
    configure("schema.sql");
    answer(await refused("schema.sql"), "exclude");
    expect(await required("schema.sql")).toEqual(["users.email", "users.id"]);
  }, 120_000);

  test("a subfolder of migrations is added to the files", async () => {
    write("m/001.sql", INIT);
    write("m/later/002.sql", OPTIONAL);
    configure("m/*.sql");
    answer(await refused("m/001.sql"), "files");
    expect(await required("m/001.sql")).toEqual(["users.id"]);
  }, 120_000);
});
