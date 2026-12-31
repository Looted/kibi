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

type Entry = { files: string[]; exclude?: string[]; dialect: string };

const listed = (reason: string): string[] =>
  [...reason.matchAll(/("(?:[^"\\]|\\.)*") \(\d+ files?, such as /g)].map(
    (found) => JSON.parse(found[1] as string) as string,
  );

/** Changes package.json#kibi as a person editing it would. */
function edit(change: (kibi: Record<string, unknown>) => void): void {
  const file = path.join(root, "package.json");
  const project = JSON.parse(readFileSync(file, "utf8"));
  project.kibi ??= {};
  change(project.kibi);
  writeFileSync(file, JSON.stringify(project));
}

const entries = (...rows: Entry[]) =>
  edit((kibi) => {
    kibi.schemas = rows;
  });

const sql = (...files: string[]): Entry => ({ files, dialect: "postgresql" });

function installPlugin(): void {
  const scope = path.join(root, "node_modules", "@getkibi");
  if (existsSync(scope)) return;
  mkdirSync(scope, { recursive: true });
  symlinkSync(
    path.resolve(import.meta.dir, "../../../plugin-sql"),
    path.join(scope, "plugin-sql"),
  );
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
      },
    }),
  );
}

/** Do what a first refusal says: its command, its row and its ready entry. */
function follow(reason: string): void {
  if (reason.includes("npm install --save-dev @getkibi/plugin-sql@"))
    installPlugin();
  const added = /add (\{"files".*?"postgresql"\}) to package\.json/.exec(
    reason,
  )?.[1];
  if (added) entries(JSON.parse(added));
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
      const reason = await refused(first);
      follow(reason);
      // Folders of one migration each are Kibi's to list, not to join.
      if (name !== "one folder") {
        installPlugin();
        entries(sql(...listed(await refused(first))));
      }
      expect(await required(first)).toEqual(["users.id"]);
      write(third, LATER);
      expect(await required(first)).toEqual(["users.id", "users.name"]);
    }, 120_000);
  }

  test("an entry of the first folder alone is widened, not believed", async () => {
    const [, first, second] = LAYOUTS[0];
    write(first, INIT);
    installPlugin();
    entries(sql("prisma/migrations/0001_init/*.sql"));
    expect(await required(first)).toEqual(["users.email", "users.id"]);
    write(second, OPTIONAL);
    const patterns = listed(await refused(first));
    expect(patterns).toEqual(["prisma/migrations/0002_opt/*.sql"]);
    entries(sql("prisma/migrations/0001_init/*.sql", ...patterns));
    expect(await required(first)).toEqual(["users.id"]);
  }, 120_000);
});

describe("the listed patterns are followed either way", () => {
  /** The claim is refused; excluding, then running, what it lists answers. */
  async function eitherWay(
    first: Entry,
    claim: string,
    patterns: string[],
    excluded: string[],
    run: string[],
    /** Whether the listed patterns belong before the entry's own. */
    ahead = false,
  ): Promise<void> {
    installPlugin();
    entries(first);
    expect(listed(await refused(claim))).toEqual(patterns);
    entries({ ...first, exclude: [...(first.exclude ?? []), ...patterns] });
    expect(await required(claim)).toEqual(excluded);
    const files = ahead
      ? [...patterns, ...first.files]
      : [...first.files, ...patterns];
    entries({ ...first, files });
    expect(await required(claim)).toEqual(run);
  }

  test("test data kept under the migrations", async () => {
    write("migrations/000001_init.up.sql", INIT);
    write("migrations/000001_init.down.sql", "drop table users;\n");
    write("migrations/000002_opt.up.sql", OPTIONAL);
    write(
      "migrations/testdata/fixtures/000001.up.sql",
      "insert into users values (1, 'a');\n",
    );
    write(
      "migrations/testdata/full_dumps/v1/dump.up.sql",
      "create table other(id int);\n",
    );
    installPlugin();
    entries({
      ...sql("migrations/*.up.sql"),
      exclude: ["**/*.down.sql"],
    });
    const claim = "migrations/000001_init.up.sql";
    const patterns = listed(await refused(claim));
    expect(patterns).toEqual([
      "migrations/testdata/fixtures/*.sql",
      "migrations/testdata/full_dumps/v1/*.sql",
    ]);
    entries({
      ...sql("migrations/*.up.sql"),
      exclude: ["**/*.down.sql", ...patterns],
    });
    expect(await required(claim)).toEqual(["users.id"]);
  }, 120_000);

  test("a schema file at the root beside folders of queries", async () => {
    write("schema.sql", INIT);
    write("queries/users/a.sql", "select 2;\n");
    write("queries/orders/b.sql", "select 1;\n");
    await eitherWay(
      sql("schema.sql"),
      "schema.sql",
      ["queries/orders/*.sql", "queries/users/*.sql"],
      ["users.email", "users.id"],
      ["users.email", "users.id"],
      true,
    );
  }, 120_000);

  test("a migration in a subfolder", async () => {
    write("m/001.sql", INIT);
    write("m/later/002.sql", OPTIONAL);
    await eitherWay(
      sql("m/*.sql"),
      "m/001.sql",
      ["m/later/*.sql"],
      ["users.email", "users.id"],
      ["users.id"],
    );
  }, 120_000);

  test("numbers of two widths run in number order when followed", async () => {
    write("m/1.sql", INIT);
    write("m/2.sql", "alter table users alter email set not null;\n");
    write("m/10.sql", OPTIONAL);
    installPlugin();
    entries(sql("m/*.sql"));
    const reason = await refused("m/1.sql");
    const patterns =
      /replace the entry's "files" with (\[.*?\]), in that order/.exec(
        reason,
      )?.[1];
    expect(patterns).toBe('["m/[0-9].sql","m/[0-9][0-9].sql"]');
    entries(sql(...(JSON.parse(patterns as string) as string[])));
    expect(await required("m/1.sql")).toEqual(["users.id"]);
    write("m/11.sql", LATER);
    expect(await required("m/1.sql")).toEqual(["users.id", "users.name"]);
  }, 120_000);

  test("path order binds Flyway's names whatever the patterns say", async () => {
    installPlugin();
    write("t/V9__a.sql", INIT);
    write("t/V10__b.sql", OPTIONAL);
    entries(sql("t/V9__a.sql", "t/V10__b.sql"));
    expect(await refused("t/V9__a.sql")).toContain("here it runs after it");
    // Listed the other way round, the order is stated, and Flyway's still
    // binds it.
    entries(sql("t/V10__b.sql", "t/V9__a.sql"));
    expect(await refused("t/V9__a.sql")).toContain("here it runs after it");
  }, 120_000);

  test("unpadded golang-migrate numbers are read when listed in the tool's order", async () => {
    installPlugin();
    write("t/9_a.up.sql", INIT);
    write("t/10_b.up.sql", OPTIONAL);
    entries(sql("t/9_a.up.sql", "t/10_b.up.sql"));
    expect(await required("t/9_a.up.sql")).toEqual(["users.id"]);
    entries(sql("t/10_b.up.sql", "t/9_a.up.sql"));
    expect(await refused("t/9_a.up.sql")).toContain("here it runs after it");
  }, 120_000);

  test("two databases each have their own entry", async () => {
    write("auth/1.sql", INIT);
    write("billing/1.sql", "create table bills(id int primary key);\n");
    installPlugin();
    entries(sql("auth/*.sql"));
    const patterns = listed(await refused("auth/1.sql"));
    expect(patterns).toEqual(["billing/*.sql"]);
    entries(sql("auth/*.sql"), sql(...patterns));
    expect(await required("auth/1.sql")).toEqual(["users.email", "users.id"]);
    expect(await required("billing/1.sql")).toEqual(["bills.id"]);
  }, 120_000);
});
