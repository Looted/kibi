import { describe, expect, test } from "bun:test";
import { validateSchemaSnapshotResult } from "@getkibi/plugin-sdk";
import { runSnapshot } from "../src/index.js";
import { splitSqlite } from "../src/split-sqlite.js";
import { input } from "./support.js";

const sqlite = (files: string[], extra = {}) =>
  input(files, { dialect: "sqlite", ...extra });

async function read(files: string[]) {
  const request = sqlite(files);
  const result = validateSchemaSnapshotResult(
    await runSnapshot(request),
    request.files.map((file) => file.path),
  );
  if (result.status !== "ok") throw new Error(result.message);
  return new Map(result.objects.map((object) => [object.name, object]));
}

async function refusal(files: string[], extra = {}) {
  const result = await runSnapshot(sqlite(files, extra));
  if (result.status === "ok") throw new Error("read");
  return `${result.code}: ${result.message}${"file" in result && result.file ? ` [${result.file}]` : ""}`;
}

const shape = (objects: Awaited<ReturnType<typeof read>>, name: string) =>
  objects.get(name)?.shape;

const column = (
  objects: Awaited<ReturnType<typeof read>>,
  name: string,
): string => {
  const found = shape(objects, `column ${name}`);
  if (found?.kind !== "column") throw new Error(`no column ${name}`);
  return `${found.nullable ? "null" : "required"}${found.hasDefault ? " default" : ""}`;
};

describe("columns that may hold null", () => {
  test("only the row id and what SQLite enforces are required", async () => {
    const objects = await read([
      `create table plain(id integer primary key, v);
       create table int_key(id int primary key);
       create table text_key(id text primary key);
       create table desc_column(id integer primary key desc);
       create table desc_table(id integer, primary key(id desc));
       create table two(a integer, b integer, primary key(a, b));
       create table strict_int(id int primary key) strict;
       create table strict_row(id integer primary key) strict;
       create table strict_two(a int, b any, primary key(a, b)) strict;
       create table no_rowid(a text, b, primary key(a, b)) without rowid;
       create table auto(id integer primary key autoincrement, n text not null);`,
    ]);
    expect(
      Object.fromEntries(
        [
          "plain.id",
          "plain.v",
          "int_key.id",
          "text_key.id",
          "desc_column.id",
          "desc_table.id",
          "two.a",
          "strict_int.id",
          "strict_row.id",
          "strict_two.a",
          "strict_two.b",
          "no_rowid.a",
          "no_rowid.b",
          "auto.id",
          "auto.n",
        ].map((name) => [name, column(objects, name)]),
      ),
    ).toEqual({
      "plain.id": "required default",
      "plain.v": "null",
      "int_key.id": "null",
      "text_key.id": "null",
      "desc_column.id": "null",
      "desc_table.id": "required default",
      "two.a": "null",
      "strict_int.id": "required",
      "strict_row.id": "required default",
      "strict_two.a": "required",
      "strict_two.b": "required",
      "no_rowid.a": "required",
      "no_rowid.b": "required",
      "auto.id": "required default",
      "auto.n": "required",
    });
    expect(objects.has("table sqlite_sequence")).toBe(false);
  });

  test("a comment beside a default of null is no default", async () => {
    const objects = await read([
      "create table t(a default ((/* c */ null)), b default (('/* c */ null')), c default ((-- a note\n null)));",
    ]);
    expect(column(objects, "t.a")).toBe("null");
    expect(column(objects, "t.b")).toBe("null default");
    expect(column(objects, "t.c")).toBe("null");
  });

  test("a default of null is none, and a generated value is one", async () => {
    const objects = await read([
      `create table t(a default null, b default 0, c as (b * 2),
        d int generated always as (1) stored not null, e default "zzz");`,
    ]);
    expect(
      ["a", "b", "c", "d", "e"].map((c) => column(objects, `t.${c}`)),
    ).toEqual([
      "null",
      "null default",
      "null default",
      "required default",
      "null default",
    ]);
    expect(objects.get("column t.c")?.definition).toStartWith(
      "no type generated in CREATE TABLE t(",
    );
    expect(objects.get("column t.d")?.definition).toStartWith(
      "INT not null generated in ",
    );
  });

  test("a column's definition holds its type, collation and default", async () => {
    const objects = await read([
      "create table t(a text collate nocase not null default 'x' primary key, b);",
    ]);
    expect(objects.get("column t.a")?.definition).toBe(
      "TEXT collate nocase not null default ('x') primary key 1",
    );
    expect(objects.get("column t.b")?.definition).toBe("no type");
  });
});

describe("foreign keys", () => {
  test("two over one column are numbered in the order declared", async () => {
    const objects = await read([
      `create table first(id integer primary key);
       create table second(id integer primary key);
       create table c(p integer references first(id) references second(id));`,
    ]);
    expect(shape(objects, "constraint c.c_p_fkey")).toMatchObject({
      target: { name: "first" },
    });
    expect(shape(objects, "constraint c.c_p_fkey1")).toMatchObject({
      target: { name: "second" },
    });
  });

  test("are read with the names the two tables declare", async () => {
    const objects = await read([
      `create table Users(Id integer primary key, Email text unique);
       create table posts(Author references users, mail references USERS(EMAIL) on delete cascade,
         again references users(id) on delete set null on update restrict,
         foreign key(author) references users(id) deferrable initially deferred);`,
    ]);
    const keys = [...objects.values()].flatMap(({ name, shape }) =>
      shape?.kind === "foreignKey"
        ? [
            `${name}: ${shape.columns}->${shape.target.name}(${shape.targetColumns}) ${shape.onDelete}`,
          ]
        : [],
    );
    expect(keys).toEqual([
      "constraint posts.posts_Author_fkey: Author->Users(Id) no action",
      "constraint posts.posts_Author_fkey1: Author->Users(Id) no action",
      "constraint posts.posts_again_fkey: again->Users(Id) set null",
      "constraint posts.posts_mail_fkey: mail->Users(Email) cascade",
    ]);
    expect(
      objects.get("constraint posts.posts_again_fkey")?.definition,
    ).toStartWith(
      "FOREIGN KEY (again) REFERENCES Users (Id) ON UPDATE RESTRICT ON DELETE SET NULL in CREATE TABLE posts(",
    );
  });

  test("a key over two columns follows its own order", async () => {
    const objects = await read([
      `create table p(a, b, primary key(b, a));
       create table c(x, y, foreign key(x, y) references p);`,
    ]);
    expect(shape(objects, "constraint c.c_x_y_fkey")).toMatchObject({
      columns: ["x", "y"],
      targetColumns: ["b", "a"],
    });
  });

  test.each([
    ["no table", "create table c(x references nope)", "there is no table nope"],
    [
      "a view",
      "create table b(a); create view p as select a from b; create table c(x references p(a))",
      "there is no table p",
    ],
    [
      "no unique index",
      "create table p(a); create table c(x references p(a))",
      "foreign key mismatch",
    ],
    [
      "a partial index",
      "create table p(a); create unique index i on p(a) where a > 0; create table c(x references p(a))",
      "foreign key mismatch",
    ],
    [
      "another collation",
      "create table p(a text); create unique index i on p(a collate nocase); create table c(x references p(a))",
      "foreign key mismatch",
    ],
    [
      "the row id",
      "create table p(a); create table c(x references p(rowid))",
      "foreign key mismatch",
    ],
    [
      "too few columns",
      "create table p(a, b, primary key(a, b)); create table c(x references p)",
      "foreign key mismatch",
    ],
  ])("one SQLite can never check is refused: %s", async (_, sql, why) => {
    const message = await refusal([sql]);
    expect(message).toStartWith(
      "migration: table c has a foreign key SQLite can never check: ",
    );
    expect(message).toContain(why);
    expect(message).toEndWith("[1.sql]");
  });

  test("the refusal says what SQLite said", async () => {
    expect(
      await refusal(["create table p(a); create table c(x references p(a))"]),
    ).toBe(
      'migration: table c has a foreign key SQLite can never check: sqlite3 result code 1: foreign key mismatch - "c" referencing "p" [1.sql]',
    );
  });

  test("a key over two columns lists both in its definition", async () => {
    const objects = await read([
      `create table p(a, b, primary key(b, a));
       create table c(x, y, foreign key(x, y) references p);`,
    ]);
    expect(objects.get("constraint c.c_x_y_fkey")?.definition).toStartWith(
      "FOREIGN KEY (x, y) REFERENCES p (b, a) ON UPDATE",
    );
  });

  test("a later file may still mend one", async () => {
    const objects = await read([
      "create table c(x references p(id));",
      "create table p(id integer primary key);",
    ]);
    expect(objects.get("constraint c.c_x_fkey")?.file).toBe("1.sql");
  });
});

describe("rebuilt tables", () => {
  test("as Drizzle and Prisma write them leave the new table under the old name", async () => {
    const objects = await read([
      `CREATE TABLE \`users\` (\`id\` integer PRIMARY KEY NOT NULL, \`name\` text);
--> statement-breakpoint
CREATE TABLE \`posts\` (\`id\` integer PRIMARY KEY, \`user_id\` integer, FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`));`,
      `PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE \`__new_users\` (\`id\` integer PRIMARY KEY NOT NULL, \`name\` text NOT NULL);
--> statement-breakpoint
INSERT INTO \`__new_users\`("id", "name") SELECT "id", "name" FROM \`users\`;--> statement-breakpoint
DROP TABLE \`users\`;--> statement-breakpoint
ALTER TABLE \`__new_users\` RENAME TO \`users\`;--> statement-breakpoint
PRAGMA foreign_keys=ON;`,
      `PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_posts" ("id" INTEGER NOT NULL PRIMARY KEY, "user_id" INTEGER,
  CONSTRAINT "posts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE);
INSERT INTO "new_posts" SELECT * FROM "posts";
DROP TABLE "posts";
ALTER TABLE "new_posts" RENAME TO "posts";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;`,
    ]);
    expect(column(objects, "users.name")).toBe("required");
    expect(objects.get("table users")?.file).toBe("2.sql");
    expect(objects.get("table posts")?.file).toBe("3.sql");
    expect(shape(objects, "constraint posts.posts_user_id_fkey")).toMatchObject(
      { target: { schema: "public", name: "users" }, onDelete: "cascade" },
    );
    expect(objects.get("constraint posts.posts_user_id_fkey")?.file).toBe(
      "3.sql",
    );
    expect(objects.has("table __new_users")).toBe(false);
  });

  test("a breakpoint right after a string is read, one inside is not", async () => {
    expect(
      (
        await read(["create table t(a default 'x'--> statement-breakpoint\n)"])
      ).has("table t"),
    ).toBe(true);
    expect(
      await refusal([
        "create table t(b default 'x', a default '--> statement-breakpoint\n');",
      ]),
    ).toContain("where Drizzle still cuts the file");
  });

  test("a breakpoint Drizzle would cut inside a string is refused", async () => {
    expect(
      await refusal([
        "create table t(a default '--> statement-breakpoint\n');",
      ]),
    ).toContain("where Drizzle still cuts the file");
  });
});

describe("virtual tables, views, triggers and indexes", () => {
  test("a full text table is a table of nullable columns without its shadows", async () => {
    const objects = await read([
      'create virtual table "docs using rtree" using fts5(title, body);',
    ]);
    expect([...objects.keys()]).toEqual([
      'column "docs using rtree".body',
      'column "docs using rtree".title',
      'table "docs using rtree"',
    ]);
    expect(column(objects, '"docs using rtree".title')).toBe("null");
  });

  test("a quoted table name may touch the module", async () => {
    const objects = await read(['create virtual table"b"using  fts5(y);']);
    expect([...objects.keys()]).toEqual(["column b.y", "table b"]);
  });

  test("a module named in a comment or in quotes is not taken", async () => {
    expect(
      await refusal([
        "create virtual table box -- using fts5\n using rtree(id, x0, x1);",
      ]),
    ).toContain("of rtree,");
    expect(
      await refusal(['create virtual table box using "rtree"(id, x0, x1);']),
    ).toContain("of unknown,");
  });

  test("a name holding a quote is read as written", async () => {
    const objects = await read([
      `create table "a""b"(id integer primary key);
       create table "c""d"(x references "a""b");
       create temp table "e""f"(x);`,
      'create temp table "e""f"(x);',
    ]);
    expect(objects.has('table "a""b"')).toBe(true);
    expect(objects.has('constraint "c""d"."c""d_x_fkey"')).toBe(true);
  });

  test("an integer primary key beside another unique column is the row id", async () => {
    const objects = await read([
      "create table t(id integer primary key, e unique);",
    ]);
    expect(column(objects, "t.id")).toBe("required default");
  });

  test("a trigger named like a unique index leaves the index its text", async () => {
    const objects = await read([
      `create table t(a);
       create unique index one on t(a);
       create trigger one after insert on t begin select 1; end;`,
    ]);
    expect(objects.get("unique index one")?.definition).toBe(
      "CREATE UNIQUE INDEX one on t(a)",
    );
  });

  test("a comment may stand between using and the module", async () => {
    const objects = await read(["create virtual table d using/**/fts5(a);"]);
    expect(objects.has("table d")).toBe(true);
  });

  test("another virtual table is refused", async () => {
    expect(
      await refusal(["create virtual table box using rtree(id, x0, x1);"]),
    ).toBe(
      "migration: table box is a virtual table of rtree, whose columns cannot be read exactly; only full text search tables are read [1.sql]",
    );
  });

  test("views, triggers and unique indexes are named", async () => {
    const objects = await read([
      `create table t(a, b unique);
       create unique index one on t(a);
       create index two on t(b);
       create view v as select a from t;
       create trigger tg after insert on t begin select 1; select 2; end;`,
    ]);
    expect(
      [...objects.keys()].filter((name) => !name.startsWith("column ")),
    ).toEqual(["table t", "trigger t.tg", "unique index one", "view v"]);
    expect(objects.get("unique index one")?.definition).toBe(
      "CREATE UNIQUE INDEX one on t(a)",
    );
  });

  test("what only one connection sees is gone before the next file", async () => {
    const objects = await read([
      `create table kept(a);
       create temp table scratch(a);
       create temp view seen as select 1;
       create temp trigger on_scratch after insert on scratch begin select 1; end;
       create temp trigger on_kept after insert on main.kept begin select 1; end;`,
      "create temp table scratch(a);",
    ]);
    expect([...objects.keys()]).toEqual(["column kept.a", "table kept"]);
  });
});

describe("settings a migration may change", () => {
  const schema = `create table p(id integer primary key, a text not null unique);
     create table c(p integer references p(id) on delete cascade, b text default ((null)));
     create unique index c_b on c(b);`;

  test.each([
    "pragma short_column_names = off;",
    "pragma full_column_names = on;",
    "pragma short_column_names = off; pragma full_column_names = on;",
    "pragma reverse_unordered_selects = on;",
  ])("%s leaves the read as it is", async (setting) => {
    const plain = await read([schema]);
    const set = await read([`${setting}${schema}`]);
    expect([...set.values()]).toEqual([...plain.values()]);
    expect(column(set, "p.a")).toBe("required");
    expect(column(set, "c.b")).toBe("null");
    expect([...set.keys()]).toContain("unique index c_b");
    expect([...set.keys()]).toContain("constraint c.c_p_fkey");
  });

  test("a setting does not reach the next file", async () => {
    const columns = await read([
      "pragma full_column_names = on; pragma short_column_names = off; create table t(a);",
      "create table u as select t.a from t;",
    ]);
    expect([...columns.keys()]).toContain("column u.a");
    expect(
      (
        await read([
          "pragma case_sensitive_like = on; pragma ignore_check_constraints = on; create table t(a check (a like 'x'));",
          "insert into t values ('X');",
        ])
      ).has("table t"),
    ).toBe(true);
    expect(
      await refusal([
        "pragma ignore_check_constraints = on;",
        "create table t(a check (a > 0)); insert into t values (0);",
      ]),
    ).toContain("CHECK constraint failed");
  });
});

describe("a table renamed under legacy_alter_table", () => {
  const tables =
    "create table p(id integer primary key); create table c(p integer references p(id));";
  const rename =
    "pragma legacy_alter_table = on; alter table p rename/* */to p2; pragma legacy_alter_table = off; create table p(id integer primary key);";

  test.each([
    "",
    "pragma foreign_keys = off;",
    "pragma foreign_keys = on;",
    "begin; pragma foreign_keys = on;",
  ])("is refused when a key references it, after %j", async (before) => {
    const end = before.startsWith("begin") ? "commit;" : "";
    const message = await refusal([`${tables}${before}${rename}${end}`]);
    expect(message).toContain("renames a table that a foreign key references");
    expect(message).toContain("leave legacy_alter_table off");
    expect(message).not.toContain("foreign_keys");
  });

  test.each([
    ["itself", "create table p(id integer primary key, up references p(id));"],
    [
      "in another letter case",
      'create table "P"(id integer primary key); create table c(p references "p"(id));',
    ],
  ])("a key may reference it from %s", async (_, schema) => {
    expect(
      await refusal([
        `${schema} pragma legacy_alter_table = on; alter table p rename to p2;`,
      ]),
    ).toContain("renames a table that a foreign key references");
  });

  test("with the setting off a referenced table is renamed", async () => {
    const objects = await read([`${tables} alter table p rename to p2;`]);
    expect(shape(objects, "constraint c.c_p_fkey")).toMatchObject({
      target: { name: "p2" },
    });
  });

  test("with the setting on a referenced table is dropped and made again", async () => {
    const objects = await read([
      `${tables} pragma legacy_alter_table = on; drop table p;
       create table p(id integer primary key, v); pragma legacy_alter_table = off;`,
    ]);
    expect([...objects.keys()]).toContain("column p.v");
  });

  test("a table nothing references is renamed, as Prisma rebuilds one", async () => {
    const objects = await read(
      [
        `${tables} create table other(a, gone references missing(id));
       pragma legacy_alter_table = on;
       create table new_c(p integer references p(id), extra);
       drop table c;
       alter table new_c rename to c;
       alter table c rename column "extra" to "more";
       alter table p add column later text;`,
      ].map(
        (sql) => `${sql} pragma legacy_alter_table = off; drop table other;`,
      ),
    );
    expect([...objects.keys()]).toContain("column c.more");
  });
});

describe("a name the reader asks SQLite for", () => {
  const base = `create table a(id integer primary key, n text not null);
     create unique index ux on a(n);
     create table b(id integer primary key, a_id integer not null references a(id));
     create table "q""t"(id integer primary key, v not null unique, b references b(id));
     create unique index "u""x" on "q""t"(b);`;
  const pragmas = {
    pragma_table_list: ["schema", "name", "type"],
    pragma_table_xinfo: [
      "name",
      "type",
      '"notnull"',
      "dflt_value",
      "pk",
      "hidden",
    ],
    pragma_index_list: ["seq", "name", '"unique"', "origin", "partial"],
    pragma_foreign_key_list: [
      "id",
      "seq",
      '"table"',
      '"from"',
      '"to"',
      "on_update",
      "on_delete",
    ],
  };
  const shadows = Object.entries(pragmas).flatMap(([name, columns]) => {
    const row =
      name === "pragma_table_list"
        ? "'main', 'a', 'shadow'"
        : columns.map(() => "'a'").join(", ");
    return [name, name.toUpperCase()].flatMap((given) => [
      [
        `a table ${given}`,
        `create table ${given}(${columns});
        insert into ${given} values (${row});`,
      ],
      [`a view ${given}`, `create view ${given}(${columns}) as select ${row};`],
      [
        `an fts5 table ${given}`,
        `create virtual table ${given} using fts5(${columns});
        insert into ${given} values (${row});`,
      ],
    ]);
  });

  test.each(shadows)("is not answered by %s", async (_, shadow) => {
    const plain = await read([base]);
    const objects = await read([`${base} ${shadow}`]);
    for (const [name, object] of plain)
      expect(objects.get(name)).toEqual(object);
    expect(column(objects, "a.n")).toBe("required");
  });
});

describe("a setting that stops writes", () => {
  test("does not reach the next file, nor the temporary tables", async () => {
    const objects = await read([
      "create temp table x(a); pragma query_only = on;",
      "create table t(a);",
    ]);
    expect([...objects.keys()]).toContain("table t");
  });
});

describe("SQLite as it is commonly built", () => {
  test("a name in double quotes that names nothing is a string", async () => {
    const objects = await read([
      `create table t(s text check (s in ("a")) default "a");
       insert into t values ("a");
       create unique index one on t(s) where s <> "b";`,
    ]);
    expect(column(objects, "t.s")).toBe("null default");
  });

  test("the pages of the database cannot be written", async () => {
    expect(
      await refusal([
        "create table t(a); update sqlite_dbpage set data = zeroblob(4096) where pgno = 2;",
      ]),
    ).toStartWith("migration: ");
  });
});

describe("a Drizzle marker", () => {
  test.each([
    ["sqlite", " "],
    ["sqlite", ""],
    ["sqlite", "  \t "],
    ["postgresql", " "],
  ] as const)(
    "with SQL after it on its line is refused for %s, after %j",
    async (dialect, gap) => {
      const result = await runSnapshot(
        input(
          [
            `create table a(x int);--> statement-breakpoint${gap}create table lost(x int not null);`,
          ],
          { dialect },
        ),
      );
      expect(result).toMatchObject({
        status: "failed",
        code: "migration",
        message:
          'text follows "--> statement-breakpoint" on its line, which Drizzle runs as the next statement and the database reads as a comment; start the next statement on a new line',
      });
    },
  );

  test("followed by space and a line end is read", async () => {
    const objects = await read([
      "create table a(x);--> statement-breakpoint \t\r\ncreate table b(x);--> statement-breakpoint",
    ]);
    expect([...objects.keys()]).toContain("table b");
  });
});

describe("a plain VACUUM", () => {
  const before =
    "create table t(a integer primary key, b); insert into t values (1, 2);";
  const after = "create table u(c);";

  test("leaves the schema as it was, and what follows it runs", async () => {
    const without = await read([`${before}${after}`]);
    for (const vacuum of ["vacuum;", "-- shrink\nVACUUM main;", "vacuum"]) {
      const text = `${before}\n${vacuum}${vacuum.endsWith(";") ? after : ""}`;
      const files = vacuum.endsWith(";") ? [text] : [text, after];
      expect(
        [...(await read(files)).values()].map((o) => o.definition),
      ).toEqual([...without.values()].map((o) => o.definition));
    }
    expect([...without.keys()]).toContain("table u");
  });

  test("in a transaction is refused, as SQLite refuses it", async () => {
    expect(await refusal(["begin; vacuum; commit;"])).toContain(
      "within a transaction",
    );
  });
});

describe("what is refused", () => {
  test.each([
    ["attaching", "attach ':memory:' as other;", "attaches another database"],
    ["detaching", "detach other;", "attaches another database"],
    ["VACUUM INTO", "vacuum into 'other.db';", "VACUUM INTO does that too"],
    [
      "VACUUM of a schema INTO",
      "VACUUM main\nINTO ':memory:';",
      "does that too",
    ],
    ["attaching after a VACUUM", "vacuum; attach ':memory:' as o;", "attaches"],
    [
      "a writable schema",
      "PRAGMA writable_schema = ON;",
      "sets PRAGMA writable_schema",
    ],
    [
      "a writable main schema",
      "pragma main.writable_schema(1);",
      "sets PRAGMA writable_schema",
    ],
    [
      "a transaction left open",
      "begin; create table t(a);",
      "ends inside a transaction",
    ],
    ["a NUL", "create table a(x);\0create table b(x);", "NUL character"],
    ["a dot command", ".read other.sql", 'near ".": syntax error'],
    [
      "a function the application registers",
      "select squeeze(1);",
      "no such function",
    ],
    [
      "a statement that fails",
      "create table a(x); create table a(x);",
      "already exists",
    ],
  ])("%s", async (_, sql, why) => {
    const message = await refusal([sql]);
    expect(message).toStartWith("migration: ");
    expect(message).toContain(why);
    expect(message).toEndWith("[1.sql]");
  });

  test("reading writable_schema is allowed", async () => {
    expect(
      (await read(["pragma writable_schema; create table t(a);"])).has(
        "table t",
      ),
    ).toBe(true);
  });

  test("legacy_alter_table may not reach the next file", async () => {
    const on = "pragma legacy_alter_table = 1; create table t(a);";
    expect(await refusal([on, "create table u(a);"])).toContain(
      "leaves PRAGMA legacy_alter_table on",
    );
    expect((await read([on])).has("table t")).toBe(true);
  });

  test("an extension", async () => {
    const request = sqlite([""], { extensions: ["vector", "pg_trgm"] });
    expect(await runSnapshot(request)).toEqual({
      contractVersion: "kibi.schema-objects.v1",
      status: "unsupported",
      code: "extension",
      message:
        'SQLite entries take no "extensions": the read cannot load vector, pg_trgm',
    });
  });

  test("an empty file, and one of comments only, run nothing", async () => {
    expect([
      ...(await read(["", "-- nothing", "create table t(a)"])).keys(),
    ]).toEqual(["column t.a", "table t"]);
  });
});

describe("migration tools", () => {
  test("their Up sections run, in a transaction where the tool uses one", async () => {
    const goose = `-- +goose Up
CREATE TABLE t(a, \`b;\` text);
-- +goose StatementBegin
CREATE TRIGGER tg AFTER INSERT ON t BEGIN
  SELECT 1;
END;
-- +goose StatementEnd
-- +goose Down
DROP TABLE t;`;
    const objects = await read([goose]);
    expect([...objects.keys()]).toEqual([
      "column t.a",
      "column t.b;",
      "table t",
      "trigger t.tg",
    ]);
    expect(await refusal(["-- +goose Up\nvacuum;"])).toContain("VACUUM");
    expect(await refusal(["-- +goose Up\nbegin;\ncommit;"])).toContain(
      "within a transaction",
    );
  });

  test("a trigger's body stays one statement in a tool's file", async () => {
    const objects = await read([
      "-- migrate:up\ncreate table t(a);\ncreate trigger tg after insert on t begin select 1; end;\n-- migrate:down\ndrop table t;",
    ]);
    expect(objects.has("trigger t.tg")).toBe(true);
  });

  test("a body goose would cut at a semicolon is refused", async () => {
    expect(
      await refusal([
        "-- +goose Up\ncreate table t(a);\ncreate trigger tg after insert on t begin\n select 1;\nend;",
      ]),
    ).toContain("wrap it in StatementBegin and StatementEnd");
  });

  test("path order that a tool would not follow is refused", async () => {
    const result = await runSnapshot({
      dialect: "sqlite",
      files: [
        { path: "V2__b.sql", content: "create table b(a)" },
        { path: "V10__c.sql", content: "create table c(a)" },
      ],
    });
    expect(result).toMatchObject({ status: "failed", code: "order" });
  });
});

describe("splitting SQLite", () => {
  const split = splitSqlite(
    (sql) => /;\s*$/.test(sql) && !/begin(?![\s\S]*end)/i.test(sql),
  );

  test("ends a statement only outside strings, names and comments", () => {
    const spans: Array<readonly [number, number]> = [];
    const comments: Array<readonly [number, number]> = [];
    const sql = "a ';' \"b;\" `c;` [d;] /* /* ; */ e; -- f;\n$x; 'open";
    expect(split(sql, spans, comments).map((s) => s.words)).toEqual([
      ["a", "e"],
      ["x"],
      [],
    ]);
    expect(spans.map(([from, to]) => sql.slice(from, to))).toEqual([
      "';'",
      '"b;"',
      "`c;`",
      "[d;]",
      "/* /* ; */",
      "'open",
    ]);
    expect(comments.map(([from, to]) => sql.slice(from, to))).toEqual([
      "/* /* ; */",
      "-- f;",
    ]);
  });

  test("an unclosed quote or comment runs to the end", () => {
    for (const open of ['"', "`", "[", "/*", "'"])
      expect(split(`a ${open}x; b`).map((s) => s.words)).toEqual([["a"]]);
  });

  test("gives each statement without the space around it", () => {
    expect(split("a;\n  b ;\n+;").map((s) => s.text)).toEqual(["a", "b", "+"]);
  });

  test("keeps four words, and a body the engine has not finished", () => {
    expect(split("create trigger a after insert begin x; y; end; ")).toEqual([
      {
        text: "create trigger a after insert begin x; y; end",
        words: ["create", "trigger", "a", "after"],
        from: 0,
        to: 45,
      },
    ]);
  });
});
