import { afterEach, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import {
  type SourceCodeEvaluator,
  type SourceSpec,
  describeSource,
  importClosure,
  readSource,
  selectedRoutes,
  sourceDependencies,
} from "../../src/public/proof-sources.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function workspace(files: Record<string, string> = {}, base?: string): string {
  const root = realpathSync(
    mkdtempSync(join(base ?? tmpdir(), "kibi-source-edges-")),
  );
  if (base === undefined) roots.push(root);
  for (const [file, contents] of Object.entries(files))
    write(root, file, contents);
  return root;
}

function write(root: string, file: string, contents: string): void {
  mkdirSync(join(root, file, ".."), { recursive: true });
  writeFileSync(join(root, file), contents);
}

function link(root: string, target: string, at: string): void {
  mkdirSync(join(root, at, ".."), { recursive: true });
  symlinkSync(join(root, target), join(root, at));
}

const spec = (value: Record<string, unknown>) => value as SourceSpec;
const read = (root: string, value: Record<string, unknown>) =>
  readSource(root, spec(value));
const members = async (root: string, value: Record<string, unknown>) => {
  const result = await read(root, value);
  return result.ok ? result.model.members : result.reason;
};

describe("descriptions", () => {
  test("list only the usable patterns", () => {
    expect(
      describeSource(spec({ reader: "glob", pattern: ["a/*", 3, "b/*"] })),
    ).toBe("files matching a/*, b/*");
    expect(describeSource(spec({ reader: "glob" }))).toBe("files matching ");
    expect(
      describeSource(
        spec({ reader: "references", extract: "env", files: ["a", "b"] }),
      ),
    ).toBe("env references in a, b");
  });

  test("joins every spec error", async () => {
    expect(await read(workspace(), { reader: "routes" })).toStrictEqual({
      ok: false,
      reason:
        "source.file is required for reader routes; source.export is required for reader routes: name the app (or a function returning it)",
    });
  });

  test("keeps routes outside a path when no prefix is set", () => {
    const routes = [{ method: "GET", path: "*", middleware: [] }];
    expect(selectedRoutes(spec({ reader: "routes" }), routes)).toEqual(routes);
  });
});

describe("document edges", () => {
  test("navigates lists, strings and parsers exactly", async () => {
    const root = workspace({
      "a.json": JSON.stringify({
        obj: { c: "xyz" },
        list: ["a", "b", "c", "d"],
        big: Array.from({ length: 11 }, (_, index) => `i${index}`),
      }),
      "dup.yaml.json": '{"a":1,"a":2}',
      "list.json": "[1]",
      "null.json": "null",
      "conf.txt": "k: v\n",
      "api.json":
        '{"openapi":"3.0.0","paths":{"/a":{"get":{}}},"openapi":"3.1.0"}',
      "sec.json": JSON.stringify({
        openapi: "3.0.0",
        paths: {
          "/s": { get: { security: [[]] } },
          "/t": { get: { security: [{}] } },
        },
      }),
    });
    const at = (path: string) =>
      members(root, { reader: "json", file: "a.json", path });
    expect(await at("obj.c.0")).toBe(
      "the document has nothing at obj.c.0 (no 0)",
    );
    expect(await at("list. 1")).toBe(
      "the document has nothing at list. 1 (no  1)",
    );
    expect(await at("/list/1e0")).toBe(
      "the document has nothing at /list/1e0 (no 1e0)",
    );
    expect(await at("list.4")).toBe(
      "the document has nothing at list.4 (no 4)",
    );
    expect(await at("list.3")).toEqual(["d"]);
    expect(
      await members(root, {
        reader: "json",
        file: "list.json",
        select: "keys",
      }),
    ).toBe("the document is a list, which has no keys (use select items)");
    expect(await members(root, { reader: "json", file: "null.json" })).toBe(
      "the document is empty",
    );
    expect(await at("big.10")).toEqual(["i10"]);
    expect(
      await members(root, { reader: "json", file: "dup.yaml.json" }),
    ).toEqual(["a"]);
    expect(await members(root, { reader: "yaml", file: "conf.txt" })).toEqual([
      "k",
    ]);
    expect(
      await members(root, { reader: "openapi", file: "api.json" }),
    ).toEqual(["GET /a"]);
    expect(
      await members(root, {
        reader: "openapi",
        file: "sec.json",
        select: "unsecured_operations",
      }),
    ).toEqual(["GET /t"]);
  });
});

describe("dependency edges", () => {
  test("joins patterns and matches and refuses files outside", () => {
    const other = workspace({ "a.json": "{}" });
    const root = workspace({
      "a/1.md": "1",
      "b/2.md": "2",
      "m/1.sql": "",
      "n/2.sql": "",
      "app.ts": 'import "./dep";',
      "dep.ts": "",
    });
    const ids = (value: Record<string, unknown>) =>
      sourceDependencies(root, spec(value));
    expect(
      ids({ reader: "json", file: `../${basename(other)}/a.json` }),
    ).toEqual([
      { id: `source-file:../${basename(other)}/a.json`, hash: "missing" },
    ]);
    const glob = ids({ reader: "glob", pattern: ["a/*.md", "b/*.md"] });
    const references = ids({
      reader: "references",
      files: ["a/*.md", "b/*.md"],
    });
    const sql = ids({
      reader: "schema",
      format: "sql",
      files: ["m/*.sql", "n/*.sql"],
    });
    const hash = (text: string) =>
      new Bun.CryptoHasher("sha256").update(text).digest("hex");
    expect(glob).toEqual([
      { id: "source-glob:a/*.md,b/*.md", hash: hash("a/1.md\nb/2.md") },
    ]);
    expect(references.map((row) => row.id)).toEqual([
      "source-file:a/1.md",
      "source-file:b/2.md",
      "source-glob:a/*.md,b/*.md",
    ]);
    expect(references[2]?.hash).toBe(hash("a/1.md\nb/2.md"));
    expect(sql.at(-1)).toEqual({
      id: "source-glob:m/*.sql,n/*.sql",
      hash: hash("m/1.sql\nn/2.sql"),
    });
    expect(
      ids({ reader: "json", file: "app.ts", format: "drizzle" }).map(
        (row) => row.id,
      ),
    ).toEqual(["source-file:app.ts"]);
  });
});

describe("SQL edges", () => {
  const sql = (files: unknown, extra: Record<string, unknown> = {}) => ({
    reader: "schema",
    format: "sql",
    files,
    ...extra,
  });
  const replay = async (text: string, select = "columns") => {
    const root = workspace({ "m.sql": text });
    return members(root, sql("m.sql", { select }));
  };

  test("refuses a quote that is never closed", async () => {
    expect(
      await replay(
        "CREATE TABLE t (a int); SELECT 'unterminated; DROP TABLE t;",
        "tables",
      ),
    ).toBe("m.sql: a ' quote is never closed");
  });

  test("reads names, quotes and statement boundaries", async () => {
    expect(
      await replay(
        `CREATE  TABLE   "user list" ("full name" text NOT  NULL, \`a,b\` int, [x y] int, "primary key" int, "a\`b" int, "a]b" int,);
CREATE TABLE app.items (id int, note text DEFAULT 'a;b', tag text DEFAULT "c;d", code text DEFAULT \`e;f\`);
CREATE TABLE fn (body text);
CREATE FUNCTION f() AS $$ SELECT 1; $$;
CREATE FUNCTION g() AS $body$ SELECT 2; $body$;
COMMENT ON TABLE fn IS 'create table x (y int); drop table items'`,
      ),
    ).toEqual([
      "fn.body",
      "items.code",
      "items.id",
      "items.note",
      "items.tag",
      "user list.a,b",
      "user list.a]b",
      "user list.a`b",
      "user list.full name",
      "user list.primary key",
      "user list.x y",
    ]);
    expect(
      await replay(
        `CREATE TABLE t (x int, a int); CREATE TABLE u (b int) -- 'open`,
        "nullable_columns",
      ),
    ).toEqual(["t.a", "t.x", "u.b"]);
    expect(
      await replay(
        "CREATE TABLE a (x int)\n--> statement-breakpoint\nCREATE TABLE b (y int)\n-->statement-breakpoint\nCREATE TABLE c (z int)",
        "tables",
      ),
    ).toEqual(["a", "b", "c"]);
    expect(
      await replay("  CREATE  UNLOGGED \n TABLE t (a int);", "tables"),
    ).toEqual(["t"]);
    expect(await replay("CREATE TEMPORARY TABLE t (a int);", "tables")).toBe(
      "m.sql holds no CREATE TABLE statement Kibi can read (1 file)",
    );
    expect(
      await replay(
        'CREATE TABLE t (a int, "b" int PRIMARY  KEY);',
        "required_columns",
      ),
    ).toEqual(["t.b"]);
  });

  test("replays drops, constraints and renames", async () => {
    const tables = (count: number) =>
      Array.from(
        { length: count },
        (_, index) => `CREATE TABLE t${index} (a int);`,
      ).join("\n");
    expect(
      await replay(
        `${tables(3)}
DROP TABLE t0;
DROP TABLE t1 RESTRICT;
COMMENT ON TABLE t2 IS 'drop table t2';`,
        "tables",
      ),
    ).toEqual(["t2"]);
    expect(
      await members(
        workspace({ "m.sql": tables(11) }),
        sql("m.sql", { table: "zz" }),
      ),
    ).toBe("no table matches zz (t0, t1, t10, t2, t3, t4, t5, t6, t7, t8)");
    expect(
      await members(
        workspace({ "m.sql": "CREATE TABLE t (a int); DROP TABLE t;" }),
        sql("m.sql", { table: "zz" }),
      ),
    ).toBe("no table matches zz (none read)");
    const long = `CREATE TABLE t (a int); ALTER TABLE t ATTACH PARTITION ${"p".repeat(90)} OWNER TO x`;
    expect(await replay(long)).toBe(
      `m.sql: ALTER TABLE t cannot read this ALTER TABLE form (${long.slice(24, 104)}), so the schema after it is unknown`,
    );
    const create = `CREATE TABLE weird ${"x".repeat(90)} AS SELECT 1`;
    expect(await replay(create)).toBe(
      `m.sql: Kibi cannot read this CREATE TABLE form (${create.slice(0, 80)})`,
    );
    expect(
      await replay(
        "ALTER TABLE ghost ENABLE ROW LEVEL SECURITY, ADD COLUMN x int",
      ),
    ).toBe("m.sql: ALTER TABLE ghost before Kibi read its CREATE TABLE");
    expect(
      await replay(
        "CREATE TABLE t (a int); ALTER TABLE t DROP CONSTRAINT t_fkey_old;",
      ),
    ).toEqual(["t.a"]);
    const fks = `
CREATE TABLE p (id int, k int, PRIMARY KEY (id, missing));
CREATE TABLE c (
  a int, b int, z int CONSTRAINT c_z_fk REFERENCES p (id) ON DELETE SET DEFAULT,
  FOREIGN KEY (a, b) REFERENCES p (id, k) ON DELETE RESTRICT,
  FOREIGN KEY (b) REFERENCES p (k) ON DELETE NO ACTION,
  FOREIGN KEY (z) REFERENCES p (id) ON  DELETE  CASCADE
);
CREATE TABLE q (id int, FOREIGN KEY (id) REFERENCES p (id));
ALTER TABLE c RENAME b TO bb;
ALTER TABLE c DROP CONSTRAINT c_a_b_fkey;
ALTER TABLE p RENAME COLUMN k TO kk;
`;
    expect(await replay(fks, "foreign_keys")).toEqual([
      "c.bb->p.kk on delete no action",
      "c.z->p.id on delete cascade",
      "c.z->p.id on delete set default",
      "q.id->p.id",
    ]);
    expect(
      await replay(
        `${fks}ALTER TABLE c DROP COLUMN z; ALTER TABLE c DROP CONSTRAINT c_z_fk;`,
      ),
    ).toBe(
      "m.sql: ALTER TABLE c drops constraint c_z_fk, a foreign key Kibi did not read (ALTER TABLE c DROP CONSTRAINT c_z_fk), so the schema after it is unknown",
    );
    expect(
      await replay(
        `${fks}ALTER TABLE q DROP CONSTRAINT q_id_fkey; ALTER TABLE q DROP CONSTRAINT q_id_fkey;`,
      ),
    ).toBe(
      "m.sql: ALTER TABLE q drops constraint q_id_fkey, a foreign key Kibi did not read (ALTER TABLE q DROP CONSTRAINT q_id_fkey), so the schema after it is unknown",
    );
    expect(
      await replay(
        "CREATE TABLE a (id int); CREATE TABLE b (id int, FOREIGN KEY (id) REFERENCES a (id)); ALTER TABLE a RENAME COLUMN id TO key;",
        "foreign_keys",
      ),
    ).toEqual(["b.id->a.key"]);
  });

  test("names the files that hold no table", async () => {
    const root = workspace({
      "a/1.sql": "SELECT 'create table x (y int)';",
      "b/2.sql": "",
    });
    expect(await members(root, sql(["a/*.sql", "b/*.sql"]))).toBe(
      "a/*.sql, b/*.sql holds no CREATE TABLE statement Kibi can read (2 files)",
    );
  });
});

describe("Prisma edges", () => {
  test("reads scalars, spacing and relations", async () => {
    const root = workspace({
      "s.prisma": `
enum  was{
  A
}
enum Role {
  B
}
type  Box{
  x Int
}
model  Thing{
  id   Int
  b    Boolean
  big  BigInt
  f    Float
  d    Decimal
  at   DateTime
  j    Json
  raw  Bytes
  box  Box?
  boxes Box[]
  roles Role[]
  // Stryker was here
  @@schema("a") id2 Int
  @@map( "things" )
}
model Plain {
  id Int
  name String @map( "full_name" )
  thing  Thing  @relation(fields:[thingId, ghost], references:[id, x], onDelete:SetNull)
  thingId Int
  self   Plain? @relation(fields: [selfId], references: [id])
  selfId Int?
  lost   Gone @relation(fields: [lostId], references: [id])
  lostId Int
  half   Thing @relation(fields: [thingId])
}
`,
    });
    const prisma = (select: string) =>
      members(root, {
        reader: "schema",
        format: "prisma",
        file: "s.prisma",
        select,
      });
    expect(await prisma("columns")).toEqual([
      "Plain.full_name",
      "Plain.id",
      "Plain.lostId",
      "Plain.selfId",
      "Plain.thingId",
      "things.at",
      "things.b",
      "things.big",
      "things.box",
      "things.d",
      "things.f",
      "things.id",
      "things.j",
      "things.raw",
      "things.roles",
    ]);
    expect(await prisma("foreign_keys")).toEqual([
      "Plain.lostId->Gone.id",
      "Plain.selfId->Plain.id",
      "Plain.thingId,ghost->things.id,x on delete set null",
    ]);
  });
});

describe("evaluated edges", () => {
  test("orders duplicate names and routes stably", async () => {
    const evaluate: SourceCodeEvaluator = async (_root, value) =>
      value.reader === "routes"
        ? {
            ok: true,
            routes: [
              { method: "GET", path: "/a", middleware: ["m2"] },
              { method: "GET", path: "/a", middleware: ["m1"] },
            ],
          }
        : {
            ok: true,
            entities: [
              { name: "B", columns: [], foreign_keys: ["2"] },
              { name: "A", columns: [], foreign_keys: [] },
              { name: "B", columns: [], foreign_keys: ["1"] },
            ],
          };
    const root = workspace();
    const routes = await readSource(
      root,
      spec({ reader: "routes", file: "a.ts", export: "app" }),
      evaluate,
    );
    expect(routes.ok && routes.model.routes).toEqual([
      { method: "GET", path: "/a", middleware: ["m2"] },
      { method: "GET", path: "/a", middleware: ["m1"] },
    ]);
    const entities = await readSource(
      root,
      spec({
        reader: "schema",
        format: "drizzle",
        file: "s.ts",
        select: "foreign_keys",
      }),
      evaluate,
    );
    expect(
      entities.ok && entities.model.entities?.map((row) => row.foreign_keys),
    ).toEqual([[], ["2"], ["1"]]);
  });
});

describe("import resolution edges", () => {
  const closureOf = (root: string, specifier: string) => {
    write(root, "src/probe.ts", `import "${specifier}";`);
    return importClosure(root, "src/probe.ts");
  };

  test("reads each import form and module suffix", () => {
    const root = workspace({
      "src/forms.ts": [
        'import a from"./a1";',
        'const b = import("./a2");',
        'const c = import( "./a3" );',
        'import  "./a4";',
        'const d = require ("./a5");',
        'export * from "./a6";',
      ].join("\n"),
      ...Object.fromEntries(
        ["a1.ts", "a2.ts", "a3.ts", "a4.ts", "a5.ts", "a6.ts"].map((file) => [
          `src/${file}`,
          "",
        ]),
      ),
    });
    expect(importClosure(root, "src/forms.ts")).toEqual(
      ["a1", "a2", "a3", "a4", "a5", "a6"].map((name) => `src/${name}.ts`),
    );
    const files: Record<string, string> = {
      "src/m.cts": "",
      "src/n.jsx": "",
      "src/o.mjs": "",
      "src/p.cjs": "",
      "src/q/index.tsx": "",
      "src/r/index.js": "",
      "src/s/index.mjs": "",
      "src/noext": "",
      "src/mod.jsx.ts": "",
      "src/t.mts": "",
    };
    for (const [file, contents] of Object.entries(files))
      write(root, file, contents);
    const expected: Record<string, string[]> = {
      "./m": ["src/m.cts"],
      "./n": ["src/n.jsx"],
      "./o": ["src/o.mjs"],
      "./p": ["src/p.cjs"],
      "./q": ["src/q/index.tsx"],
      "./r": ["src/r/index.js"],
      "./s": ["src/s/index.mjs"],
      "./noext.js": ["src/noext"],
      "./mod.jsx": ["src/mod.jsx.ts"],
      "./t.mjs": ["src/t.mts"],
    };
    for (const [specifier, closure] of Object.entries(expected))
      expect([specifier, closureOf(root, specifier)]).toEqual([
        specifier,
        closure,
      ]);
  });

  test("resolves workspace packages by name, subpath and manifest", () => {
    const pkg = (name: string, files: Record<string, string>) =>
      Object.fromEntries(
        Object.entries(files).map(([file, contents]) => [
          `packages/${name}/${file}`,
          contents,
        ]),
      );
    const root = workspace({
      ...pkg("solo", { "index.ts": "" }),
      ...pkg("plain", { "index.js": "" }),
      ...pkg("scoped", { "deep/file.ts": "", "src/onlysrc.ts": "" }),
      ...pkg("p-source", {
        "package.json": '{"exports":{".":{"source":"./lib/s.ts"}}}',
        "lib/s.ts": "",
      }),
      ...pkg("p-import", {
        "package.json": '{"exports":{"import":"./lib/i.ts"}}',
        "lib/i.ts": "",
      }),
      ...pkg("p-module", {
        "package.json": '{"exports":{"module":"./lib/m.ts"}}',
        "lib/m.ts": "",
      }),
      ...pkg("p-require", {
        "package.json": '{"exports":{"require":"./lib/r.ts"}}',
        "lib/r.ts": "",
      }),
      ...pkg("p-node", {
        "package.json": '{"exports":{"default":{"node":"./lib/n.ts"}}}',
        "lib/n.ts": "",
      }),
      ...pkg("t-source", {
        "package.json": '{"source":"./lib/ts.ts"}',
        "lib/ts.ts": "",
      }),
      ...pkg("t-module", {
        "package.json": '{"module":"./lib/tm.ts"}',
        "lib/tm.ts": "",
      }),
      ...pkg("t-main", {
        "package.json": '{"main":"./lib/tn.ts"}',
        "lib/tn.ts": "",
      }),
      ...pkg("types", {
        "package.json": '{"exports":"./t.d.ts"}',
        "t.d.ts": "",
      }),
      ...pkg("srcindex", { "src/index.mts": "" }),
      ...pkg("rootindex", { "index.cts": "", "package.json": "[]" }),
      "tsconfig.json":
        '{"compilerOptions":{"paths":{"@gone/*":["gone/*"],"~*/impl":["impl/*.ts"],"zab":["impl/x.ts"]}}}',
      "node_modules/installed/index.ts": "",
      "impl/x.ts": "",
    });
    for (const name of [
      "solo",
      "plain",
      "p-source",
      "p-import",
      "p-module",
      "p-require",
      "p-node",
      "t-source",
      "t-module",
      "t-main",
      "types",
      "srcindex",
      "rootindex",
    ])
      link(root, `packages/${name}`, `node_modules/${name}`);
    link(root, "packages/solo", "node_modules/@solo");
    link(root, "packages/scoped", "node_modules/@gone/pkg");
    link(root, "packages/scoped", "node_modules/@scope/pkg");
    const expected: Record<string, string[]> = {
      "@solo": [],
      solo: ["packages/solo/index.ts"],
      "plain//index": [],
      "@scope/pkg/deep/file": ["packages/scoped/deep/file.ts"],
      "@scope/pkg/onlysrc": ["packages/scoped/src/onlysrc.ts"],
      "@gone/pkg/deep/file": [],
      "~x/impl": ["impl/x.ts"],
      "~x/other": [],
      "p-source": ["packages/p-source/lib/s.ts"],
      "p-import": ["packages/p-import/lib/i.ts"],
      "p-module": ["packages/p-module/lib/m.ts"],
      "p-require": ["packages/p-require/lib/r.ts"],
      "p-node": ["packages/p-node/lib/n.ts"],
      "t-source": ["packages/t-source/lib/ts.ts"],
      "t-module": ["packages/t-module/lib/tm.ts"],
      "t-main": ["packages/t-main/lib/tn.ts"],
      types: [],
      srcindex: ["packages/srcindex/src/index.mts"],
      rootindex: ["packages/rootindex/index.cts"],
      zab: ["impl/x.ts"],
      zazab: [],
      installed: [],
    };
    for (const [specifier, closure] of Object.entries(expected))
      expect([specifier, closureOf(root, specifier)]).toEqual([
        specifier,
        closure,
      ]);
  });

  test("stops at the workspace root and refuses outside modules", () => {
    const outer = workspace({
      "tsconfig.json": '{"compilerOptions":{"paths":{"@up/*":["up/*"]}}}',
      "up/x.ts": "",
      "node_modules/uppkg/index.ts": "",
    });
    const root = workspace(
      { "src/a.ts": 'import "@up/x"; import "uppkg"; import "../../up/x";' },
      outer,
    );
    expect(importClosure(root, "src/a.ts")).toEqual([]);
    const elsewhere = workspace({ "index.js": "" });
    const linked = workspace({ "src/b.ts": 'import "far";' });
    mkdirSync(join(linked, "node_modules"));
    symlinkSync(elsewhere, join(linked, "node_modules/far"));
    expect(importClosure(linked, "src/b.ts")).toEqual([]);
  });

  test("follows tsconfig extends the way tsc does", () => {
    const chain = (prefix: string, depth: number) => {
      const files: Record<string, string> = {
        [`${prefix}/tsconfig.json`]: `{"extends":"./c1.json"}`,
        [`${prefix}/z/hit.ts`]: "",
        [`${prefix}/main.ts`]: 'import "@z/hit";',
      };
      for (let index = 1; index <= depth; index++)
        files[`${prefix}/c${index}.json`] =
          index === depth
            ? '{"compilerOptions":{"paths":{"@z/*":["z/*"]}}}'
            : `{"extends":"./c${index + 1}.json"}`;
      return files;
    };
    const root = workspace({
      ...chain("ten", 10),
      ...chain("eleven", 11),
      "mixed/tsconfig.json":
        '{"extends":[5, "./b.json", "./a.json", "pkg-config"]}',
      "mixed/pkg-config.json": '{"compilerOptions":{"paths":{"@p/*":["p/*"]}}}',
      "mixed/a.json": '{"compilerOptions":{"paths":{"@m/*":["a/*"]}}}',
      "mixed/b.json": '{"compilerOptions":{"paths":{"@m/*":["b/*"]}}}',
      "mixed/a/x.ts": "",
      "mixed/b/x.ts": "",
      "mixed/p/x.ts": "",
      "mixed/main.ts": 'import "@m/x"; import "@p/x";',
      "fallback/tsconfig.json": '{"extends":["./good.json", "./bad.json"]}',
      "fallback/good.json": '{"compilerOptions":{"paths":{"@g/*":["g/*"]}}}',
      "fallback/bad.json": "{}",
      "fallback/g/x.ts": "",
      "fallback/main.ts": 'import "@g/x";',
      "slashed/tsconfig.json": `{
  /*/ not closed here */
  "compilerOptions": { "paths": { "@s/*": ["s/*"] } }
}`,
      "slashed/s/x.ts": "",
      "slashed/main.ts": 'import "@s/x";',
    });
    expect(importClosure(root, "ten/main.ts")).toEqual(["ten/z/hit.ts"]);
    expect(importClosure(root, "eleven/main.ts")).toEqual([]);
    expect(importClosure(root, "mixed/main.ts")).toEqual(["mixed/a/x.ts"]);
    expect(importClosure(root, "fallback/main.ts")).toEqual([
      "fallback/g/x.ts",
    ]);
    expect(importClosure(root, "slashed/main.ts")).toEqual(["slashed/s/x.ts"]);
  });

  test("caps the closure at 5000 modules", () => {
    const files: Record<string, string> = {};
    for (let index = 0; index <= 5001; index++)
      files[`c/f${index}.ts`] = `import "./f${index + 1}";`;
    const root = workspace(files);
    expect(importClosure(root, "c/f0.ts")).toHaveLength(4999);
  });
});

describe("schema replay details", () => {
  const sql = async (text: string, select = "columns") =>
    members(workspace({ "m.sql": text }), {
      reader: "schema",
      format: "sql",
      files: "m.sql",
      select,
    });

  test("keeps dollar-quoted bodies whole", async () => {
    expect(
      await sql(
        "CREATE TABLE t (a int); CREATE FUNCTION f() AS $$ ; CREATE TABLE ghost (a int); $$; CREATE FUNCTION g() AS $body$ ; CREATE TABLE ghost2 (a int); $body$;",
        "tables",
      ),
    ).toEqual(["t"]);
    expect(await sql("CREATE TABLE db.app.items (id int);", "tables")).toEqual([
      "items",
    ]);
  });

  test("reads column names apart from their constraints", async () => {
    expect(
      await sql(
        'CREATE TABLE t ("not null" int, "primary key" int, b int NOT NULL, c int, d int, PRIMARY KEY(c));',
        "nullable_columns",
      ),
    ).toEqual(["t.d", "t.not null", "t.primary key"]);
  });

  test("tracks named and default constraints", async () => {
    const base = `CREATE TABLE p (id int, k int);
CREATE TABLE c (a int Constraint c_a_fk REFERENCES p (id), b int, FOREIGN KEY (b) REFERENCES p (k));`;
    expect(
      await sql(
        `${base} ALTER TABLE c DROP CONSTRAINT c_a_fk;`,
        "foreign_keys",
      ),
    ).toEqual(["c.b->p.k"]);
    expect(
      await sql(
        `${base} ALTER TABLE c DROP COLUMN a; ALTER TABLE c DROP CONSTRAINT c_b_fkey;`,
        "foreign_keys",
      ),
    ).toEqual([]);
  });

  test("passes over schema-neutral actions without a space before the parenthesis", async () => {
    for (const action of [
      "SET(fillfactor=70)",
      "RESET(fillfactor)",
      "ALTER COLUMN ab SET(n_distinct=1)",
      "ALTER COLUMN ab RESET(n_distinct)",
      "ALTER COLUMN ab OPTIONS(x 'y')",
      "ALTER ab SET DEFAULT 1",
    ])
      expect([
        action,
        await sql(`CREATE TABLE t (ab int); ALTER TABLE t ${action};`),
      ]).toEqual([action, ["t.ab"]]);
  });

  test("names a CREATE TABLE form it cannot read", async () => {
    expect(await sql("CREATE  TABLE t /* c */ AS SELECT 1;")).toBe(
      "m.sql: Kibi cannot read this CREATE TABLE form (CREATE TABLE t AS SELECT 1)",
    );
  });

  test("orders tables and columns by name in code-unit order", async () => {
    const result = await read(
      workspace({
        "m.sql":
          "CREATE TABLE z (b int, a int, C int); CREATE TABLE a (x int); CREATE TABLE Y (y int);",
      }),
      {
        reader: "schema",
        format: "sql",
        files: "m.sql",
      },
    );
    expect(
      result.ok &&
        result.model.entities?.map((entity) => [
          entity.name,
          entity.columns.map((column) => column.name),
        ]),
    ).toEqual([
      ["Y", ["y"]],
      ["a", ["x"]],
      ["z", ["C", "a", "b"]],
    ]);
  });

  test("reads prisma enums, relations and reference lists", async () => {
    const root = workspace({
      "s.prisma": `
enum  Role{
  A
}
model User {
  id   Int
  k    Int
  role Role
  @@id([id, k])
}
model Post {
  id     Int
  uid    Int
  uk     Int @map("u_k")
  author User  @relation(fields: [uid, uk], references: [id,  k])
  @@x  other User @relation(fields: [uid], references: [id])
}
`,
    });
    const prisma = (select: string) =>
      members(root, {
        reader: "schema",
        format: "prisma",
        file: "s.prisma",
        select,
      });
    expect(await prisma("columns")).toContain("User.role");
    expect(await prisma("foreign_keys")).toEqual(["Post.uid,u_k->User.id,k"]);
  });
});

/**
 * Each row is a migration file and what the replay reads from it, as
 * "table(column! column) | foreign keys" (! is NOT NULL), or why it refuses.
 */
const REPLAYS: [name: string, sql: string, read: string][] = [
  [
    "key column",
    "create table t(id int not null, key text not null, index int(11), `spatial` int)",
    "t(id! index key! spatial)",
  ],
  [
    "key column types",
    "create table t(key varchar(10) not null, index decimal(10,2), fulltext enum('a','b'), spatial geometry(Point,4326), key2 varchar(max))",
    "t(fulltext index key! key2 spatial)",
  ],
  [
    "add key column",
    "create table t(a int); alter table t add column key text; alter table t add index text",
    "t(a index key)",
  ],
  [
    "mysql indexes",
    "create table t(a int, b int, key (a), KEY idx (a, b), index idx2 using btree (a), key using btree (a), unique key u (a), fulltext key f (a), spatial index s (b), fulltext (a), fulltext idx3 (a), key `q` (`a`) using btree, key k2 (a(10)) )",
    "t(a b)",
  ],
  [
    "mysql alter indexes",
    "create table t(a int); alter table t add index i (a), add key (a), add unique key u (a), drop index i, drop key u, rename index i to j, rename key j to k",
    "t(a)",
  ],
  [
    "drop index column",
    "create table t(index int, key int, a int); alter table t drop index, drop key cascade; alter table t add index int; alter table t drop column index",
    "t(a)",
  ],
  [
    "check nullability",
    "create table t(x int check (x is not null or x > 0), y int default (1 not null), z int, check (z is not null), primary key(y))",
    "t(x y! z)",
  ],
  [
    "constraints",
    "create table t(a int, b int, constraint pk primary key (a), constraint u unique (b), constraint c check (a > 0), constraint e exclude using gist (a with =), exclude (a with =), check (b > 1), unique (a), unique nulls not distinct (b), exclude int, period int)",
    "t(a! b exclude period)",
  ],
  [
    "bad constraint",
    "create table t(a int, constraint foo not null a)",
    "Kibi cannot read this statement (constraint foo not null a)",
  ],
  [
    "period for",
    "create table t(a int, period for p (a))",
    "Kibi cannot read this statement (period for p (a))",
  ],
  [
    "mysql constraint without name",
    "create table t(a int, constraint primary key (a), constraint unique (a), constraint foreign key f (a) references t (a))",
    "t(a!) | t.a->t.a",
  ],
  [
    "serial",
    "create table t(a serial, b bigserial, c smallserial, d serial2, e serial4, f serial8, g int generated by default as identity, h int generated always as identity (start with 2), i int generated always as (a+1) stored, j pg_catalog.serial)",
    "t(a! b! c! d! e! f! g! h! i j!)",
  ],
  [
    "inline",
    'create table t(a int primary key, b int not null, c int null, d int constraint nn not null, e text default \'not null\' collate "C", f int default 1 check (f > 0) unique, "g h" int)',
    "t(a! b! c d! e f g h)",
  ],
  ["no type", "create table t(a, b not null, c primary key)", "t(a b! c!)"],
  [
    "fk forms",
    "create table p(id int primary key, k int); create table c(a int references p, b int references p (k) on delete set null on update cascade, d int, e int, foreign key (d) references p match full on delete restrict deferrable, constraint fk foreign key (e) references p(id) on delete no action)",
    "c(a b d e) p(id! k) | c.a->p.id | c.b->p.k on delete set null | c.d->p.id on delete restrict | c.e->p.id on delete no action",
  ],
  [
    "fk on delete default",
    "create table p(id int primary key); create table c(a int references p ON  DELETE\n SET  DEFAULT)",
    "c(a) p(id!) | c.a->p.id on delete set default",
  ],
  [
    "fk composite pk",
    "create table p(a int, b int, primary key (a, b)); create table c(x int, y int, foreign key (x, y) references p)",
    "c(x y) p(a! b!) | c.x,y->p.a,b",
  ],
  [
    "fk self",
    "create table t(parent int references t, id int primary key); create table u(p int, foreign key (p) references u, id int, primary key(id))",
    "t(id! parent) u(id! p) | t.parent->t.id | u.p->u.id",
  ],
  [
    "fk no pk",
    "create table p(id int); create table c(a int references p)",
    "a foreign key of c references p without naming columns, and Kibi read no primary key of it",
  ],
  [
    "fk unknown",
    "create table c(a int references nowhere)",
    "a foreign key of c references nowhere without naming columns, and Kibi read no primary key of it",
  ],
  [
    "fk unknown with cols",
    "create table c(a int references auth.users(id))",
    "c(a) | c.a->users.id",
  ],
  [
    "fk temp",
    "create temp table p(id int primary key); create table c(a int references p)",
    "a foreign key of c references p without naming columns, and Kibi read no primary key of it",
  ],
  [
    "fk no target",
    "create table c(a int references )",
    "Kibi cannot read this statement (a int references)",
  ],
  [
    "fk bad list",
    "create table c(a int, foreign key (a+1) references c)",
    "Kibi cannot read this statement (foreign key (a+1) references c)",
  ],
  [
    "fk no list",
    "create table c(a int, foreign key a)",
    "Kibi cannot read this statement (foreign key a)",
  ],
  [
    "fk no references",
    "create table c(a int, foreign key (a) refs c(a))",
    "Kibi cannot read this statement (foreign key (a) refs c(a))",
  ],
  [
    "fk spelling",
    "create table Parent(Id int primary key); create table Child(Pid int, FOREIGN KEY (PID) REFERENCES PARENT (ID))",
    "Child(Pid) Parent(Id!) | Child.Pid->Parent.Id",
  ],
  [
    "fk quoted spelling",
    'create table "Parent"("Id" int primary key); create table c(a int references "Parent")',
    "Parent(Id!) c(a) | c.a->Parent.Id",
  ],
  [
    "fk default names",
    "create table p(id int primary key); create table c(a int references p, foreign key (a) references p(id) on delete cascade); alter table c drop constraint c_a_fkey1",
    "c(a) p(id!) | c.a->p.id",
  ],
  [
    "fk default names first",
    "create table p(id int primary key); create table c(a int references p, foreign key (a) references p(id) on delete cascade); alter table c drop constraint c_a_fkey",
    "c(a) p(id!) | c.a->p.id on delete cascade",
  ],
  [
    "fk third default name",
    "create table p(id int primary key); create table c(a int, foreign key (a) references p, foreign key (a) references p on delete cascade, foreign key (a) references p on delete restrict); alter table c drop constraint c_a_fkey2",
    "c(a) p(id!) | c.a->p.id | c.a->p.id on delete cascade",
  ],
  [
    "fk duplicate name",
    "create table p(id int primary key); create table c(a int constraint f references p, constraint F foreign key (a) references p)",
    "c already has a constraint F",
  ],
  [
    "long names",
    "create table tttttttttttttttttttttttttttttttttttttttttttttttttt(cccccccccccccccccccccccccccccc int references p(id)); alter table tttttttttttttttttttttttttttttttttttttttttttttttttt drop constraint tttttttttttttttttttttttttttttttttttttttttttttttttt_cccccccccccc",
    "tttttttttttttttttttttttttttttttttttttttttttttttttt(cccccccccccccccccccccccccccccc)",
  ],
  [
    "if not exists",
    "create table a(id int not null, x text); create table if not exists a(id int)",
    "a(id! x)",
  ],
  [
    "if not exists like",
    "create table a(id int); create table if not exists a(like b)",
    "a(id)",
  ],
  [
    "created twice",
    "create table a(id int); create table a(id int)",
    "a is created twice",
  ],
  [
    "two schemas",
    "create table a(id int); create table s1.a(id int)",
    "two schemas hold a table named a, which Kibi cannot keep apart",
  ],
  [
    "two schemas reverse",
    "create table s1.a(id int); create table if not exists a(id int)",
    "two schemas hold a table named a, which Kibi cannot keep apart",
  ],
  [
    "default schemas are one",
    "create table public.a(id int); create table if not exists a(x int); create table if not exists dbo.a(x int); create table if not exists main.a(x int); alter table dbo.a add b int; alter table main.a add c int; create table s.b(x int); alter table b add y int; alter table s.b add z int",
    "a(b c id) b(x y z)",
  ],
  [
    "other schema unknown",
    "create table objects(id int); alter table storage.objects enable row level security; alter table storage.objects add column x int",
    "ALTER TABLE objects before Kibi read its CREATE TABLE",
  ],
  [
    "named schema other",
    "create table s1.a(id int); alter table s2.a add x int",
    "ALTER TABLE a before Kibi read its CREATE TABLE",
  ],
  [
    "other schema drop",
    "create table a(id int); drop table storage.a; drop table s.nothing",
    "a(id)",
  ],
  [
    "search path ambiguous",
    "set search_path = s1; create table a(id int); alter table s1.a add x int",
    "cannot tell whether s1.a is the table a, which was created under a changed search_path",
  ],
  [
    "search path default ref",
    "set search_path to s1; create table a(id int); alter table public.a add x int",
    "a(id x)",
  ],
  [
    "search path set_config",
    "select pg_catalog.set_config('search_path', '', false); create table a(id int); alter table q.a add x int",
    "cannot tell whether q.a is the table a, which was created under a changed search_path",
  ],
  [
    "search path role",
    "alter role x set search_path = s; create table a(id int); alter table q.a add x int",
    "cannot tell whether q.a is the table a, which was created under a changed search_path",
  ],
  [
    "search path insert",
    "insert into x values ('search_path'); create table a(id int); alter table q.a add x int",
    "ALTER TABLE a before Kibi read its CREATE TABLE",
  ],
  [
    "case clash tables",
    'create table users(id int); create table if not exists "Users"(id int)',
    "users and Users differ only in case, so Kibi cannot tell them apart",
  ],
  [
    "case same table",
    'create table users(id int); create table if not exists USERS(id int); ALTER TABLE Users ADD x int; ALTER TABLE "users" ADD y int',
    "users(id x y)",
  ],
  [
    "case clash columns",
    'create table t(id int, "Id" int)',
    "id and Id differ only in case, so Kibi cannot tell them apart",
  ],
  ["dup column", "create table t(id int, ID int)", "t already has a column ID"],
  [
    "add existing",
    "create table t(id int); alter table t add id int not null",
    "t already has a column id",
  ],
  [
    "add existing if not exists",
    'create table t(id int); alter table t add column if not exists"id" int not null; alter table t ADD COLUMN  IF NOT EXISTS"tags" text[]',
    "t(id tags)",
  ],
  [
    "add column clash case",
    'create table t(id int); alter table t add column if not exists "Id" int',
    "id and Id differ only in case, so Kibi cannot tell them apart",
  ],
  [
    "column qualified",
    "create table t(a.b int)",
    "Kibi cannot read this statement (a.b int)",
  ],
  [
    "column not a name",
    "create table t(1x int)",
    "Kibi cannot read this statement (1x int)",
  ],
  [
    "column dollar",
    "create table t($1 int)",
    "Kibi cannot read this statement ($1 int)",
  ],
  [
    "column string",
    "create table t('a' int)",
    "Kibi cannot read this statement ('a' int)",
  ],
  [
    "empty part",
    "create table t(a int,, b int)",
    "Kibi cannot read this statement ()",
  ],
  ["trailing comma", "create table t(a int, b int,)", "t(a b)"],
  ["empty table", "create table t()", "t()"],
  [
    "like",
    "create table a(x int); create table b(like a including all)",
    "Kibi cannot read this statement (like a including all)",
  ],
  [
    "like stmt",
    "create table b like a",
    "Kibi cannot read this CREATE TABLE form (create table b like a)",
  ],
  [
    "inherits",
    "create table c(z int) inherits (p)",
    "Kibi cannot read this CREATE TABLE form (create table c(z int) inherits (p))",
  ],
  [
    "partition of",
    "create table c partition of p for values in (1)",
    "Kibi cannot read this CREATE TABLE form (create table c partition of p for values in (1))",
  ],
  [
    "of type",
    "create table c of t",
    "Kibi cannot read this CREATE TABLE form (create table c of t)",
  ],
  [
    "as select",
    "create table c(a int) as select 1",
    "Kibi cannot read this CREATE TABLE form (create table c(a int) as select 1)",
  ],
  [
    "mysql select",
    "create table c(a int) select 1",
    "Kibi cannot read this CREATE TABLE form (create table c(a int) select 1)",
  ],
  ["partition by", "create table c(a int) partition by range (a)", "c(a)"],
  [
    "mysql options",
    "create table c(a int) engine=InnoDB default charset=utf8 comment='as select like'",
    "c(a)",
  ],
  ["sqlite options", "create table c(a int) without rowid, strict", "c(a)"],
  [
    "no name",
    "create table (a int)",
    "Kibi cannot read this CREATE TABLE form (create table (a int))",
  ],
  [
    "or replace table",
    "create or replace table t(a int)",
    "Kibi cannot read this CREATE TABLE form (create or replace table t(a int))",
  ],
  [
    "virtual",
    "create virtual table t using fts5(a)",
    "Kibi cannot read this statement (create virtual table t using fts5(a))",
  ],
  [
    "foreign table",
    "create foreign table t(a int) server s",
    "Kibi cannot read this statement (create foreign table t(a int) server s)",
  ],
  [
    "fdw",
    "create table t(a int); create foreign data wrapper w; alter foreign data wrapper w; drop foreign data wrapper w",
    "t(a)",
  ],
  [
    "temp",
    "create table t(a int); create temp table x as select 1; alter table x add b int; drop table x; create temporary table t(b int); alter table t add c int; drop table t; create local temporary table y(a int); create global temp table z(a int); create temp table w(a int); alter table pg_temp.w add q int; alter table w rename to v; alter table v add r int; drop table v; alter table t add d int",
    "t(a d)",
  ],
  [
    "temp qualified",
    "create temp table t(a int); create table public.t(b int); alter table public.t add c int",
    "t(b c)",
  ],
  [
    "temp alter renamed gone",
    "create temp table t(a int); alter table t rename to u; alter table t add x int",
    "ALTER TABLE t before Kibi read its CREATE TABLE",
  ],
  [
    "drop table list",
    "create table a(x int); create table b(x int); create table c(x int); drop table if exists a, b cascade; drop table nothing restrict",
    "c(x)",
  ],
  [
    "drop table junk",
    "create table a(x int); drop table a b",
    "Kibi cannot read this statement (drop table a b)",
  ],
  [
    "drop table number",
    "create table a(x int); drop table 1",
    "Kibi cannot read this statement (drop table 1)",
  ],
  [
    "drop temporary",
    "create table a(x int); create temporary table b(x int); drop temporary table b",
    "a(x)",
  ],
  [
    "drop cascade fks",
    "create table p(id int primary key); create table q(id int primary key); create table c(a int references p, b int references q, self int references c(a)); drop table p cascade",
    "c(a b self) q(id!) | c.b->q.id | c.self->c.a",
  ],
  [
    "drop without cascade keeps fks",
    "create table p(id int primary key); create table c(a int references p); drop table p; create table p(id int primary key)",
    "c(a) p(id!) | c.a->p.id",
  ],
  [
    "drop column cascade",
    "create table p(id int primary key, u int unique); create table c(a int references p(u), b int references p); alter table p drop column U cascade",
    "c(a b) p(id!) | c.b->p.id",
  ],
  [
    "drop column inbound stays",
    "create table p(id int primary key, u int unique); create table c(a int references p(u)); alter table p drop column u",
    "c(a) p(id!) | c.a->p.u",
  ],
  [
    "drop column composite",
    "create table p(a int, b int, primary key(a,b)); create table c(x int, y int, foreign key (x,y) references p); alter table c drop column X",
    "c(y) p(a! b!)",
  ],
  [
    "drop pk column",
    "create table p(id int primary key, x int); alter table p drop column id; create table c(a int references p)",
    "a foreign key of c references p without naming columns, and Kibi read no primary key of it",
  ],
  [
    "drop non pk column",
    "create table p(id int primary key, x int); alter table p drop column x; create table c(a int references p)",
    "c(a) p(id!) | c.a->p.id",
  ],
  [
    "drop pk",
    "create table p(id int primary key); alter table p drop primary key; create table c(a int references p)",
    "a foreign key of c references p without naming columns, and Kibi read no primary key of it",
  ],
  [
    "drop forms",
    "create table t(a int, b int, c int, d int); alter table t drop a; alter table t drop column if exists b cascade; alter table t drop c restrict; alter table t drop column nothing",
    "t(d)",
  ],
  [
    "drop junk",
    "create table t(a int); alter table t drop a b",
    "ALTER TABLE t cannot read this ALTER TABLE form (alter table t drop a b), so the schema after it is unknown",
  ],
  [
    "drop nothing",
    "create table t(a int); alter table t drop",
    "ALTER TABLE t cannot read this ALTER TABLE form (alter table t drop), so the schema after it is unknown",
  ],
  [
    "drop column number",
    "create table t(a int); alter table t drop column 1",
    "ALTER TABLE t cannot read this ALTER TABLE form (alter table t drop column 1), so the schema after it is unknown",
  ],
  [
    "drop constraint junk",
    "create table t(a int); alter table t drop constraint a b",
    "ALTER TABLE t cannot read this ALTER TABLE form (alter table t drop constraint a b), so the schema after it is unknown",
  ],
  [
    "drop constraint nothing",
    "create table t(a int); alter table t drop constraint",
    "ALTER TABLE t cannot read this ALTER TABLE form (alter table t drop constraint), so the schema after it is unknown",
  ],
  [
    "drop unknown constraint",
    "create table t(a int); alter table t drop constraint other; alter table t drop constraint if exists x_fkey; alter table t drop constraint y restrict",
    "t(a)",
  ],
  [
    "drop unknown fk",
    "create table t(a int); alter table t drop constraint X_FK",
    "ALTER TABLE t drops constraint x_fk, a foreign key Kibi did not read (alter table t drop constraint X_FK), so the schema after it is unknown",
  ],
  [
    "drop foreign key",
    "create table p(id int primary key); create table t(a int, constraint f foreign key (a) references p); alter table t drop foreign key f",
    "p(id!) t(a)",
  ],
  [
    "drop unknown foreign key",
    "create table t(a int); alter table t drop foreign key t_ibfk_1",
    "ALTER TABLE t drops foreign key t_ibfk_1, which Kibi did not read (alter table t drop foreign key t_ibfk_1), so the schema after it is unknown",
  ],
  [
    "drop pkey cascade inbound",
    "create table p(id int primary key); create table c(a int references p); alter table p drop constraint p_pkey cascade",
    "ALTER TABLE p drops constraint p_pkey CASCADE, and Kibi cannot tell which foreign keys go with it (alter table p drop constraint p_pkey cascade), so the schema after it is unknown",
  ],
  [
    "drop pkey cascade alone",
    "create table p(id int primary key); alter table p drop constraint p_pkey cascade",
    "p(id!)",
  ],
  [
    "drop own fk cascade",
    "create table p(id int primary key); create table c(a int references p); alter table c drop constraint c_a_fkey cascade",
    "c(a) p(id!)",
  ],
  [
    "rename constraint",
    "create table p(id int primary key); create table c(a int references p, b int references p); alter table c rename constraint C_A_FKEY to z; alter table c drop constraint z",
    "c(a b) p(id!) | c.b->p.id",
  ],
  [
    "rename constraint other",
    "create table p(id int primary key); create table c(a int references p); alter table c rename constraint nothing to c_a_fkey2; alter table c drop constraint c_a_fkey",
    "c(a) p(id!)",
  ],
  [
    "rename",
    "create table p(id int primary key); create table c(a int references p, b int, self int references c(b)); alter table p rename to q; alter table c rename to d; alter table q rename id to key; alter table d rename column b to bb; create table e(x int references q)",
    "d(a bb self) e(x) q(key!) | d.a->q.key | d.self->d.bb | e.x->q.key",
  ],
  [
    "rename onto",
    "create table a(x int); create table b(x int); alter table a rename to b",
    "a is renamed to b, which exists",
  ],
  [
    "rename same",
    "create table a(x int); alter table a rename to A; alter table a add y int",
    "A(x y)",
  ],
  [
    "rename column onto",
    "create table a(x int, y int); alter table a rename x to y",
    "a.x is renamed to y, which exists",
  ],
  [
    "rename column case",
    "create table a(x int); alter table a rename x to X",
    "a(X)",
  ],
  [
    "rename other table key",
    "create table p(id int primary key); create table o(id int primary key); create table c(a int references o); alter table p rename to p2; alter table p2 rename id to pid",
    "c(a) o(id!) p2(pid!) | c.a->o.id",
  ],
  [
    "rename junk",
    "create table a(x int); alter table a rename x y",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a rename x y), so the schema after it is unknown",
  ],
  [
    "rename junk2",
    "create table a(x int); alter table a rename to b c",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a rename to b c), so the schema after it is unknown",
  ],
  [
    "rename junk3",
    "create table a(x int); alter table a rename column to y",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a rename column to y), so the schema after it is unknown",
  ],
  [
    "rename junk4",
    "create table a(x int); alter table a rename x to y z",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a rename x to y z), so the schema after it is unknown",
  ],
  [
    "mysql rename",
    "create table a(x int); create table b(x int); rename table a to c, b to d",
    "c(x) d(x)",
  ],
  [
    "mysql rename unknown",
    "create table a(x int); rename table z to c",
    "Kibi cannot read this statement (rename table z to c)",
  ],
  [
    "mysql rename junk",
    "create table a(x int); rename table a c",
    "Kibi cannot read this statement (rename table a c)",
  ],
  [
    "mysql rename junk2",
    "create table a(x int); rename table 1 to c",
    "Kibi cannot read this statement (rename table 1 to c)",
  ],
  [
    "rename user",
    "rename user a to b",
    "Kibi cannot read this statement (rename user a to b)",
  ],
  [
    "set schema",
    "create table a(x int); alter table a set schema s1; alter table s1.a add y int; alter table public.a add z int",
    "ALTER TABLE a before Kibi read its CREATE TABLE",
  ],
  [
    "set schema junk",
    "create table a(x int); alter table a set schema 1",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a set schema 1), so the schema after it is unknown",
  ],
  [
    "nullability",
    "create table a(x int, y int not null); alter table a alter x set not null, alter column y drop not null, alter column ghost set not null, alter ghost drop not null",
    "a(x! y)",
  ],
  [
    "modify refused",
    "create table a(x int); alter table a modify x int not null",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a modify x int not null), so the schema after it is unknown",
  ],
  [
    "nullability junk",
    "create table a(x int); alter table a alter x set not null foo",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a alter x set not null foo), so the schema after it is unknown",
  ],
  [
    "neutral actions",
    'create table a(x int); alter table if exists only a * enable row level security, alter column "x y" set default 1',
    "a(x)",
  ],
  [
    "add using index",
    "create table a(x int); alter table a add constraint k primary key using index i",
    "Kibi cannot read this statement (add constraint k primary key using index i)",
  ],
  [
    "add unique check",
    "create table a(x int); alter table a add unique (x), add constraint c check (x>0), add exclude using gist (x with =)",
    "a(x)",
  ],
  [
    "add fk",
    "create table p(id int primary key); create table a(x int); alter table a add foreign key (x) references p, add constraint z primary key (x)",
    "a(x!) p(id!) | a.x->p.id",
  ],
  [
    "add paren",
    "create table a(x int); alter table a add (y int)",
    "Kibi cannot read this statement ((y int))",
  ],
  [
    "add column constraint word",
    "create table a(x int); alter table a add column unique int",
    "a(unique x)",
  ],
  [
    "alter unknown",
    "alter table ghost add x int",
    "ALTER TABLE ghost before Kibi read its CREATE TABLE",
  ],
  [
    "alter unknown neutral",
    "create table t(a int); alter table ghost owner to x, set schema s, rename constraint a to b, enable row level security",
    "t(a)",
  ],
  [
    "alter unknown if exists",
    "alter table if exists ghost rename to x",
    "ALTER TABLE ghost before Kibi read its CREATE TABLE",
  ],
  [
    "alter noname",
    "alter table 1 add x int",
    "Kibi cannot read this statement (alter table 1 add x int)",
  ],
  [
    "do drizzle",
    'create table p(id int primary key); create table c(a int);\nDO $$ BEGIN\n ALTER TABLE "c" ADD CONSTRAINT "f" FOREIGN KEY ("a") REFERENCES "public"."p"("id");\nEXCEPTION\n WHEN duplicate_object THEN null;\nEND $$;',
    "c(a) p(id!) | c.a->p.id",
  ],
  [
    "do duplicates",
    "create table p(id int primary key); create table c(a int constraint f references p); do $$ begin alter table c add constraint f foreign key (a) references p; exception when duplicate_object or duplicate_table then null; end $$; do $x$ begin alter table c add column a int; exception when duplicate_column then null; end; $x$; do $$ begin create table c(z int); exception when duplicate_table then null; when duplicate_object then null; end $$",
    "c(a) p(id!) | c.a->p.id",
  ],
  [
    "do dup plain",
    "create table c(a int); do $$ begin alter table c add column a int; end $$",
    "c already has a column a",
  ],
  [
    "do tolerance ends",
    "create table c(a int); do $$ begin create table c(z int); exception when duplicate_table then null; end $$; create table c(z int)",
    "c is created twice",
  ],
  [
    "do plain two",
    "create table a(x int, y int); do $$ begin alter table a drop column y; drop table if exists none; create table b(z int); end; $$",
    "a(x) b(z)",
  ],
  [
    "do handled two",
    "create table a(x int); do $$ begin alter table a add y int; alter table a add z int; exception when duplicate_column then null; end $$",
    "Kibi cannot read this statement (do $$ begin alter table a add y int; alter table a add z int; exception when dup)",
  ],
  [
    "do other condition",
    "create table a(x int); do $$ begin alter table a add y int; exception when others then null; end $$",
    "Kibi cannot read this statement (do $$ begin alter table a add y int; exception when others then null; end $$)",
  ],
  [
    "do handler work",
    "create table a(x int); do $$ begin alter table a add y int; exception when duplicate_column then alter table a drop x; end $$",
    "Kibi cannot read this statement (do $$ begin alter table a add y int; exception when duplicate_column then alter )",
  ],
  [
    "do if",
    "create table a(x int); do $$ begin if true then alter table a drop column x; end if; end $$",
    "Kibi cannot read this statement (do $$ begin if true then alter table a drop column x; end if; end $$)",
  ],
  [
    "do declare",
    "create table a(x int); do $$ declare v int; begin alter table a drop column x; end $$",
    "Kibi cannot read this statement (do $$ declare v int; begin alter table a drop column x; end $$)",
  ],
  [
    "do no end",
    "create table a(x int); do $$ begin alter table a drop column x; $$",
    "Kibi cannot read this statement (do $$ begin alter table a drop column x; $$)",
  ],
  [
    "do select into",
    "create table a(x int); do $$ begin select 1 into table b; alter table a drop column x; end $$",
    "Kibi cannot read this statement (do $$ begin select 1 into table b; alter table a drop column x; end $$)",
  ],
  [
    "do dynamic",
    "create table a(x int); do $$ begin execute 'ALTER TABLE a DROP x'; end $$",
    "Kibi cannot read this statement (do $$ begin execute 'ALTER TABLE a DROP x'; end $$)",
  ],
  [
    "do dynamic unknown",
    "create table a(x int); do $$ begin execute format('%s', v); end $$",
    "Kibi cannot read this statement (do $$ begin execute format('%s', v); end $$)",
  ],
  [
    "do perform",
    "create table a(x int); do $$ begin perform f(); end $$",
    "Kibi cannot read this statement (do $$ begin perform f(); end $$)",
  ],
  [
    "do neutral",
    "create table a(x int); do $$ begin if exists (select 1 from a) then update a set x = 1; end if; create type m as enum ('a'); raise notice 'drop table a'; end $$; do language plpgsql 'begin null; end'",
    "a(x)",
  ],
  [
    "do no body",
    "create table a(x int); do nothing",
    "Kibi cannot read this statement (do nothing)",
  ],
  [
    "do schema",
    "create table a(x int); do $$ begin drop schema public cascade; end $$",
    "Kibi cannot read this statement (do $$ begin drop schema public cascade; end $$)",
  ],
  [
    "function bodies",
    "create table a(x int); create function f() returns void as $$ drop table a $$ language sql; create function g() returns void as 'select 1' language sql; select g(); insert into a values (1); grant execute on function f() to r; comment on function f() is 'x'; alter function f() owner to r; drop function f(); select f()",
    "a(x)",
  ],
  [
    "function called",
    "create table a(x int); create function f() returns void as $$ alter table a drop x $$ language sql; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "function call stmt",
    "create table a(x int); create procedure p() as $$ begin alter table a drop x; end $$ language plpgsql; call p()",
    "a routine that changes tables may run here (call p())",
  ],
  [
    "function trigger",
    "create table a(x int); create or replace function f() returns trigger as $$ begin create table if not exists b(y int); return new; end $$ language plpgsql; create trigger t after insert on a for each row execute function f()",
    "a routine that changes tables may run here (create trigger t after insert on a for each row execute function f())",
  ],
  [
    "function transitively",
    "create table a(x int); create function f() as $$ drop table a $$; create function g() as $$ select f() $$; select g()",
    "a routine that changes tables may run here (select g())",
  ],
  [
    "function call keyword",
    "create table a(x int); create procedure p() as $$ drop table a $$; create procedure q() as $$ begin call p; end $$; call q()",
    "a routine that changes tables may run here (call q())",
  ],
  [
    "function dynamic",
    "create table a(x int); create function f() as $$ begin execute 'alter table ' || n; end $$; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "function dynamic nested",
    "create table a(x int); create function f() as $$ begin execute $q$ drop table a $q$; end $$; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "function temp only",
    "create table a(x int); create function f() as $$ create temp table q(y int) $$; select f()",
    "a(x)",
  ],
  [
    "function unlogged",
    "create table a(x int); create function f() as $$ create unlogged table q(y int) $$; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "function unreadable",
    "create table a(x int); create function f() as $$ it's drop table a $$ language plpython3u; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "function unreadable neutral",
    "create table a(x int); create function f() as $$ it's fine $$ language plpython3u; select f()",
    "a(x)",
  ],
  [
    "function atomic",
    "create table a(x int); create function f() returns void language sql begin atomic drop table a; end; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "function atomic neutral",
    "create table a(x int); create function f() returns int language sql begin atomic select case when true then 1 end; end; select f(); alter table a add y int",
    "a(x y)",
  ],
  [
    "function quoted call",
    'create table a(x int); create function "F"() as $$ drop table a $$; select "F"()',
    'a routine that changes tables may run here (select "F"())',
  ],
  [
    "function redefined",
    "create table a(x int); create function f() as $$ drop table a $$; create or replace function f() as $$ select 1 $$; select f()",
    "a(x)",
  ],
  [
    "function no name",
    "create function 1() as $$ x $$",
    "Kibi cannot read this statement (create function 1() as $$ x $$)",
  ],
  [
    "call defined",
    "create table a(x int); create procedure p() as $$ delete from a $$; call p()",
    "a(x)",
  ],
  [
    "call unknown",
    "create table a(x int); call somewhere()",
    "Kibi cannot read this statement (call somewhere())",
  ],
  ["call junk", "call 1", "Kibi cannot read this statement (call 1)"],
  [
    "select into",
    "create table a(x int); select * into b from a",
    "Kibi cannot read this statement (select * into b from a)",
  ],
  [
    "select into temp",
    "create table a(x int); select * into temp b from a; alter table b add y int; select * into temporary table c from a; drop table c",
    "a(x)",
  ],
  [
    "select into temp junk",
    "create table a(x int); select * into temp 1 from a",
    "Kibi cannot read this statement (select * into temp 1 from a)",
  ],
  [
    "select into variable",
    "create table a(x int); select x into @v from a; select x into outfile 'f' from a; select x into dumpfile 'f' from a",
    "a(x)",
  ],
  [
    "with insert",
    "create table a(x int); with q as (select 1) insert into a select * from q; with q as (select 1) merge into a using q on true when matched then delete; values (1); select (select 1) as into_x",
    "a(x)",
  ],
  [
    "with into",
    "create table a(x int); with q as (select 1) select * into b from q",
    "Kibi cannot read this statement (with q as (select 1) select * into b from q)",
  ],
  [
    "neutral statements",
    "create table a(x int); abort; analyze a; attach database 'x' as y; begin; checkpoint; close c; cluster a; comment on table a is 'drop table a'; commit; copy a to stdout; deallocate p; declare c cursor for select 1; delete from a; detach database y; discard all; end; execute p(1); explain select 1; fetch c; grant select on a to r; insert into a values(1); listen n; lock table a; merge into a using b on true when matched then delete; move c; notify n; pragma foreign_keys=off; prepare p as select 1; reassign owned by a to b; refresh materialized view v; reindex table a; release s; replace into a values(1); reset all; revoke select on a from r; rollback; savepoint s; security label on table a is 'x'; set x = 1; show x; start transaction; truncate a; unlisten n; unlock tables; update a set x=1; use db; vacuum a",
    "a(x)",
  ],
  [
    "neutral objects",
    "create table a(x int); create access method m; create aggregate g(int); create cast (a as b); create collation c; create conversion c; create database d; alter default privileges grant select on tables to r; create event trigger e on ddl_command_start execute function h(); create extension if not exists x; alter function f() owner to r; create group g; create unique index concurrently i on a(x); create language l; alter large object 1 owner to r; create materialized view v as select 1; create operator + (function = f); create policy p on a; alter procedure p() owner to r; create publication p; create role r; alter routine r() owner to r; create rule r as on insert to a do also nothing; create sequence s; create server s; create statistics s on x from a; create subscription s connection 'c' publication p; alter system set x = 1; create tablespace t location 'x'; create text search configuration c; create transform for int language sql; create trigger t before insert on a for each row execute procedure f(); create type t as (a int); create user u; create or replace recursive view v(x) as select 1; drop view v; drop index i; drop sequence s cascade; drop constraint trigger t; create constraint trigger t after insert on a execute function f()",
    "a(x)",
  ],
  [
    "unknown object",
    "create table a(x int); create something s",
    "Kibi cannot read this statement (create something s)",
  ],
  [
    "unknown statement",
    "create table a(x int); vacuumx a",
    "Kibi cannot read this statement (vacuumx a)",
  ],
  [
    "drop owned",
    "create table a(x int); drop owned by r",
    "Kibi cannot read this statement (drop owned by r)",
  ],
  [
    "explain create",
    "create table a(x int); explain analyze create table b as select 1",
    "Kibi cannot read this statement (explain analyze create table b as select 1)",
  ],
  [
    "prepare from",
    "create table a(x int); prepare s from @sql",
    "Kibi cannot read this statement (prepare s from @sql)",
  ],
  [
    "schema create",
    "create schema s authorization u; create table a(x int); alter schema s owner to u; drop schema if exists s cascade",
    "a(x)",
  ],
  [
    "schema elements",
    "create schema s create table a(x int)",
    "Kibi cannot read this statement (create schema s create table a(x int))",
  ],
  [
    "schema rename holding",
    "create table s.a(x int); alter schema S rename to t",
    "Kibi cannot read this statement (alter schema S rename to t)",
  ],
  [
    "schema rename other",
    "create table s.a(x int); alter schema q rename to t",
    "a(x)",
  ],
  [
    "schema rename junk",
    "alter schema 1 rename to t",
    "Kibi cannot read this statement (alter schema 1 rename to t)",
  ],
  [
    "drop schema holding",
    "create table s1.a(x int); drop schema S1 cascade",
    "Kibi cannot read this statement (drop schema S1 cascade)",
  ],
  [
    "drop schema public",
    "create table a(x int); drop schema public cascade",
    "Kibi cannot read this statement (drop schema public cascade)",
  ],
  [
    "drop schema dbo",
    "create table public.a(x int); drop schema dbo",
    "Kibi cannot read this statement (drop schema dbo)",
  ],
  [
    "drop schema list",
    "create table b.a(x int); drop schema c, b restrict",
    "Kibi cannot read this statement (drop schema c, b restrict)",
  ],
  ["drop schema other", "create table a(x int); drop schema other", "a(x)"],
  [
    "drop schema path",
    "set search_path = s; create table a(x int); drop schema other",
    "Kibi cannot read this statement (drop schema other)",
  ],
  [
    "drop schema junk",
    "create table a(x int); drop schema 1",
    "Kibi cannot read this statement (drop schema 1)",
  ],
  [
    "domain not null",
    "create domain d as text not null",
    "Kibi cannot read this statement (create domain d as text not null)",
  ],
  [
    "domain set not null",
    "alter domain d set not null",
    "Kibi cannot read this statement (alter domain d set not null)",
  ],
  [
    "domain fine",
    "create table a(x int); create domain d as text default 'a' check (value is not null); alter domain d drop not null; drop domain d",
    "a(x)",
  ],
  [
    "drop type used",
    "create type m as enum ('a'); create table a(x public.m); drop type if exists public.M cascade",
    "DROP TYPE ... CASCADE may drop columns Kibi read (drop type if exists public.M cascade)",
  ],
  [
    "drop type unused",
    "create table a(x int, y m); drop type other, another cascade; drop type m; drop domain nothing cascade",
    "a(x y)",
  ],
  [
    "drop domain used",
    "create table a(x d); drop domain d cascade",
    "DROP DOMAIN ... CASCADE may drop columns Kibi read (drop domain d cascade)",
  ],
  [
    "drop renamed type",
    "create table a(x m, y int); alter type M rename to n; drop type n cascade",
    "DROP TYPE ... CASCADE may drop columns Kibi read (drop type n cascade)",
  ],
  [
    "drop type old name",
    "create table a(x m, y int); alter type m rename to n; alter type other rename to z; alter type m rename value 'a' to 'b'; drop type m cascade",
    "a(x y)",
  ],
  [
    "drop function cascade",
    "create table a(x int, y int generated always as (x) stored); drop function if exists f() cascade",
    "DROP FUNCTION ... CASCADE may drop columns Kibi read (drop function if exists f() cascade)",
  ],
  [
    "drop routine cascade",
    "create table a(y int generated always as (1) stored); drop routine f cascade",
    "DROP ROUTINE ... CASCADE may drop columns Kibi read (drop routine f cascade)",
  ],
  [
    "drop function cascade plain",
    "create table a(x int); drop function f() cascade; drop routine r cascade",
    "a(x)",
  ],
  [
    "drop extension cascade",
    "create table a(x int); drop extension citext cascade",
    "DROP EXTENSION ... CASCADE may drop columns Kibi read (drop extension citext cascade)",
  ],
  [
    "drop collation cascade",
    "create table a(x int); drop collation c cascade",
    "DROP COLLATION ... CASCADE may drop columns Kibi read (drop collation c cascade)",
  ],
  [
    "drop extension early",
    "drop extension citext cascade; create table a(x int); drop extension other",
    "a(x)",
  ],
  [
    "comments",
    "create table a(x int /* drop /* nested ; */ table a; */, y int -- , z int\n); /*! 40101 SET x=1 */;",
    "a(x y)",
  ],
  [
    "mysql conditional ddl",
    "create table a(x int); /*!50100 ALTER TABLE a DROP x */;",
    "Kibi cannot read this statement (/*!50100 ALTER TABLE a DROP x */)",
  ],
  [
    "comment open",
    "create table a(x int); /* open",
    "a /* comment is never closed",
  ],
  [
    "nested comment open",
    "create table a(x int); /* /* */",
    "a /* comment is never closed",
  ],
  [
    "strings",
    "create table a(\"--x\" int default '/*', \"/*y\" int default ';--)', z text default E'a\\'b;', w text default 'it''s; (', v int)",
    "a(--x /*y v w z)",
  ],
  [
    "string backslash",
    "insert into x values ('it\\'s')",
    "cannot tell where a string ends ('it\\'s'))",
  ],
  [
    "string backslash ok",
    "create table a(x text default 'c:\\' , y text default '\\\\', z text default '\\'); create table b(x text default E'\\\\')",
    "a(x y z) b(x)",
  ],
  [
    "quoted escapes",
    'create table "a""b"(`c``d` int, [e f] int, [g]]h] int)',
    'a"b(c`d e f g]]h)',
  ],
  [
    "brackets",
    "create table a(x int[], y int[3], z text ARRAY[3], w int default (array[[1,2]])[1][1], v text[] default '{}'::text[], [u] int, t text [ ] )",
    "a(t u v w x y z)",
  ],
  ["brackets names", "create table [dbo].[t]([a b] int not null)", "t(a b!)"],
  ["open quote", 'create table a("x int)', 'a " quote is never closed'],
  ["open backtick", "create table a(`x int)", "a ` quote is never closed"],
  ["open bracket", "create table a([x int)", "a [ quote is never closed"],
  [
    "open dollar",
    "create table a(x int); do $q$ begin",
    "a $q$ body is never closed",
  ],
  [
    "open paren",
    "create table a(x int; drop table b",
    "a ( or a BEGIN is never closed",
  ],
  ["extra paren", "create table a(x int)); drop table b", "a ) closes nothing"],
  [
    "breakpoint in paren",
    "create table a(x int\n--> statement-breakpoint\n)",
    "a statement ends inside parentheses",
  ],
  ["unicode", "create table täble(ñame int)", "täble(ñame)"],
  [
    "positional",
    "create table a(x int); prepare p as select $1, a$b$ from a",
    "a(x)",
  ],
  [
    "sqlite trigger",
    "create table a(x int); create trigger t after insert on a begin update a set x = case when 1 then 2 end; delete from a; end; alter table a add y int",
    "a(x y)",
  ],
  [
    "mysql procedure body",
    "create table a(x int); create procedure p() begin if x then select 1; end if; while x do select 1; end while; loop_label: loop leave; end loop; repeat select 1; until x end repeat; begin select 1; end; end; alter table a add y int",
    "a(x y)",
  ],
  [
    "trigger on column begin",
    "create table a(begin int); create view v as select begin from a; alter table a add y int",
    "a(begin y)",
  ],
  [
    "block never closed",
    "create trigger t after insert on a begin select 1;",
    "a ( or a BEGIN is never closed",
  ],
  [
    "copy",
    "create table a(x int);\nCOPY public.a (x) FROM stdin;\n1;'\n\\.\nalter table a add y int",
    "a(x y)",
  ],
  [
    "copy no end",
    "copy a from stdin;\n1\n",
    "a COPY ... FROM stdin has no end line",
  ],
  [
    "copy file",
    "create table a(x int); copy a from '/tmp/f'; alter table a add y int",
    "a(x y)",
  ],
  [
    "psql",
    "\\restrict abc\n\\connect db\n\\c db\n\\echo hi\n\\set x 1\n\\encoding UTF8\n\\pset x\n\\timing\ncreate table a(x int);\n\\unrestrict abc\n",
    "a(x)",
  ],
  [
    "psql include",
    "\\i other.sql\ncreate table a(x int)",
    "Kibi cannot read this statement (\\i other.sql create table a(x int))",
  ],
  [
    "psql midstatement",
    "create table a \\echo\n(x int)",
    "Kibi cannot read this CREATE TABLE form (create table a \\echo (x int))",
  ],
  ["empty statements", ";;create table a(x int);;", "a(x)"],
  [
    "dollar tags",
    "create table a(x int); create function f() as $a1$ ; drop table a; $a1$; create function g() as $_x$ ; drop table a; $_x$; create function h() as $é$ ; drop table a; $é$; select $ from a",
    "a(x)",
  ],
  [
    "conditional ddl spaced",
    "create table a(x int); /*!50100 CREATE  OR  REPLACE\n\nTABLE b */",
    "Kibi cannot read this statement (/*!50100 CREATE  OR  REPLACE\n\nTABLE b */)",
  ],
  [
    "conditional ddl long",
    "create table a(x int); /*!50100 alter\n table a drop column x, drop column a_very_long_column_name_here_to_cut, drop column z */",
    "Kibi cannot read this statement (/*!50100 alter\n table a drop column x, drop column a_very_long_column_name_here_)",
  ],
  ["comment with ddl", "create table a(x int); /* DROP TABLE a */", "a(x)"],
  [
    "string first",
    "create table a(x int); 'abc' x",
    "Kibi cannot read this statement ('abc' x)",
  ],
  [
    "string after e word",
    "create table a(x int); select e 'c:\\'; select 1",
    "a(x)",
  ],
  [
    "function string quotes",
    "create table a(x int); create function f() returns text language sql as 'select ''drop table a'''; select f()",
    "a(x)",
  ],
  [
    "function string body",
    "create table a(x int); create function f() language sql as 'drop table a'; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  ["backslash before end", "create table a(x int default 'a'x)", "a(x)"],
  ["backslash pairs", "create table a(x text default 'a\\\\'b)", "a(x)"],
  [
    "breakpoint in comment",
    "create table a(x int -- see --> statement-breakpoint\n)",
    "a(x)",
  ],
  [
    "breakpoint in trigger",
    "create table a(x int); create trigger t after insert on a begin\n--> statement-breakpoint\ndrop table a;\nend; alter table a add y int",
    "a(x y)",
  ],
  ["quoted backslash", 'create table t("a\\" int, [b\\] int)', "t(a\\ b\\)"],
  [
    "bracket after array",
    "create table a(x text[] default array [lower(']')])",
    "a(x)",
  ],
  ["bracket after word", "create table a(x int default y[lower(']')])", "a(x)"],
  [
    "bracket after paren",
    "create table a(x int default (y)[lower(']')])",
    "a(x)",
  ],
  [
    "bracket after bracket",
    "create table a(x int default y[1][lower(']')])",
    "a(x)",
  ],
  ["bracket twice", "create table a(x int default y[[lower(']')]])", "a(x)"],
  ["bracket first", "[x] int", "Kibi cannot read this statement ([x] int)"],
  [
    "semicolon in parens",
    "create table a(x int); create rule r as on insert to a do (delete from b; drop table a)",
    "a(x)",
  ],
  ["from stdin no copy", "create table a(x int); select x from stdin;", "a(x)"],
  ["copy from", "create table a(x int); copy a from;", "a(x)"],
  [
    "copy data with marker",
    "create table a(x int); copy a from stdin;\nb\\.c\n\\.\nalter table a add y int",
    "a(x y)",
  ],
  [
    "trigger case",
    "create table a(x int); create trigger t after insert on a begin update a set x = case when 1 then 2 end; drop table a; end",
    "a(x)",
  ],
  [
    "end before begin",
    "create table a(x int); create trigger t before insert on a when case when 1 then 1 end begin select 1; end; alter table a add y int",
    "a(x y)",
  ],
  [
    "end if spaced",
    "create table a(x int); create procedure p() begin if x then select 1; end  if; drop table a; end; alter table a add y int",
    "a(x y)",
  ],
  [
    "end then if",
    "create table a(x int); create trigger t after insert on a begin select 1; end; drop table if exists z; alter table a add y int",
    "a(x y)",
  ],
  [
    "begin outside create",
    "create table a(x int); grant execute on function begin to r; alter table a add y int",
    "a(x y)",
  ],
  [
    "key list number",
    "create table a(x int, primary key (1))",
    "Kibi cannot read this statement (primary key (1))",
  ],
  [
    "key list expression",
    "create table a(x int, primary key ((x)))",
    "Kibi cannot read this statement (primary key ((x)))",
  ],
  [
    "key list mysql",
    "create table a(x int, y int, primary key using btree (x(10) asc, y desc))",
    "a(x! y!)",
  ],
  [
    "key list bad tail",
    "create table a(x int, primary key (x y))",
    "Kibi cannot read this statement (primary key (x y))",
  ],
  [
    "key list missing",
    "create table a(x int, primary key x)",
    "Kibi cannot read this statement (primary key x)",
  ],
  [
    "domain not null after parens",
    "create domain d as int check (value > 0) not null",
    "Kibi cannot read this statement (create domain d as int check (value > 0) not null)",
  ],
  [
    "domain nested parens",
    "create domain d as int check ((value > 0) and (value not null))",
    "m.sql holds no CREATE TABLE statement Kibi can read (1 file)",
  ],
  [
    "dbo lookalikes",
    "create table publicx.a(x int); alter table a add y int; drop schema public; drop schema xdbo",
    "a(x y)",
  ],
  [
    "type with word args",
    "create table t(c mytype(abc), key geometry(point), index geography(point))",
    "t(c index key)",
  ],
  [
    "lone words",
    "create table t(fulltext, spatial, key)",
    "t(fulltext key spatial)",
  ],
  ["key call", "create table t(a int, key x())", "t(a)"],
  ["index digit column", "create table t(col1 int, key k (col1))", "t(col1)"],
  ["key with max", "create table t(key m(max))", "t(key)"],
  ["key with longer word", "create table t(a int, key k2 (maximum))", "t(a)"],
  [
    "fulltext lookalike",
    "create table t(a int, fulltext keys (a), fulltext xkey (a))",
    "t(a)",
  ],
  ["paren second token", "create table t(x (int), y int)", "t(x y)"],
  [
    "constraint no name",
    "create table t(x int, constraint (x))",
    "Kibi cannot read this statement (constraint (x))",
  ],
  [
    "constraint word prefix",
    "create table t(x int, constraint primary_x unique (x), constraint checks check (x > 0))",
    "t(x)",
  ],
  [
    "key words as columns",
    "create table t(check int, exclude int)",
    "t(check exclude)",
  ],
  ["exclude alone", "create table t(a int, exclude (a with =))", "t(a)"],
  [
    "fk ghost pk",
    "create table p(id int, primary key (Ghost)); create table c(a int references p)",
    "c(a) p(id) | c.a->p.Ghost",
  ],
  [
    "constraint without name inline",
    "create table t(a int constraint)",
    "t(a)",
  ],
  [
    "generated not null inside",
    "create table t(x int, y boolean generated always as (x is not null) stored)",
    "t(x y)",
  ],
  ["drop table bare", "create table a(x int); drop table", "a(x)"],
  [
    "drop table empty part",
    "create table a(x int); create table b(x int); drop table a,,b",
    "Kibi cannot read this statement (drop table a,,b)",
  ],
  [
    "rename then reuse",
    "create table a(x int); alter table a rename x to y; alter table a add x int",
    "a(x y)",
  ],
  [
    "drop cascade restrict",
    "create table a(x int); alter table a drop column x cascade restrict",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a drop column x cascade restrict), so the schema after it is unknown",
  ],
  [
    "drop other foreign key",
    "create table p(id int primary key); create table c(a int references p); alter table c drop foreign key other",
    "ALTER TABLE c drops foreign key other, which Kibi did not read (alter table c drop foreign key other), so the schema after it is unknown",
  ],
  [
    "drop index bare",
    "create table a(index int, b int); alter table a drop index",
    "a(b)",
  ],
  [
    "rename constraint named column",
    "create table p(id int primary key); create table c(a int constraint column references p); alter table c rename constraint column to z; alter table c drop constraint z",
    "c(a) p(id!)",
  ],
  [
    "rename no from",
    "create table a(x int); alter table a rename 1 to b",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a rename 1 to b), so the schema after it is unknown",
  ],
  [
    "rename no to",
    "create table a(x int); alter table a rename x",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a rename x), so the schema after it is unknown",
  ],
  [
    "rename bad to",
    "create table a(x int); alter table a rename x to 1",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a rename x to 1), so the schema after it is unknown",
  ],
  [
    "set schema case",
    "create table a(x int); alter table a set schema S1; alter table s1.a add y int; drop schema s1",
    "Kibi cannot read this statement (drop schema s1)",
  ],
  [
    "set schema case add",
    "create table a(x int); alter table a set schema S1; alter table s1.a add y int",
    "a(x y)",
  ],
  [
    "nullability no name",
    "create table a(x int); alter table a alter column 1 set not null",
    "ALTER TABLE a cannot read this ALTER TABLE form (alter table a alter column 1 set not null), so the schema after it is unknown",
  ],
  [
    "unknown neutral lookalike",
    "create table t(a int); alter table ghost add x text default 'set schema'",
    "ALTER TABLE ghost before Kibi read its CREATE TABLE",
  ],
  [
    "drop schema second",
    "create table a(x int); create table s.b(x int); drop schema s",
    "Kibi cannot read this statement (drop schema s)",
  ],
  ["drop type number", "create table a(x int); drop type 1 cascade", "a(x)"],
  [
    "long cascade",
    "create table a(x d); drop domain if exists a_domain_with_a_very_long_name_to_be_cut_in_messages, d cascade",
    "DROP DOMAIN ... CASCADE may drop columns Kibi read (drop domain if exists a_domain_with_a_very_long_name_to_be_cut_in_messages, d ca)",
  ],
  [
    "ddl after or replace",
    "create table a(x int); create function f() as $$ create or replace table b(y int) $$; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "ddl global",
    "create table a(x int); create function f() as $$ create global table b(y int) $$; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "ddl local",
    "create table a(x int); create function f() as $$ create local table b(y int) $$; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "ddl foreign",
    "create table a(x int); create function f() as $$ drop foreign table b $$; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "ddl virtual",
    "create table a(x int); create function f() as $$ create virtual table b using x $$; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "name not a call",
    "create table a(f int); create function f() as $$ drop table a $$; select f from a; insert into f select 1; select 'f' (1); select f",
    "a(f)",
  ],
  [
    "default param string",
    "create table a(x int); create function f(x text default 'drop table a') returns int as $$ select 1 $$ language sql; select f()",
    "a(x)",
  ],
  [
    "atomic redefine",
    "create table a(x int); create function f() as $$ drop table a $$; create or replace function f() returns int language sql begin atomic select 1; end; select f()",
    "a(x)",
  ],
  [
    "do not begin",
    "create table a(x int); do $$ foo alter table a drop column x; end $$",
    "Kibi cannot read this statement (do $$ foo alter table a drop column x; end $$)",
  ],
  [
    "do not end",
    "create table a(x int); do $$ begin alter table a drop column x; commit $$",
    "Kibi cannot read this statement (do $$ begin alter table a drop column x; commit $$)",
  ],
  [
    "do one statement",
    "create table a(x int); do $$ drop table a $$",
    "Kibi cannot read this statement (do $$ drop table a $$)",
  ],
  [
    "do begin semicolon",
    "create table a(x int); do $$ begin; alter table a drop column x; end $$",
    "Kibi cannot read this statement (do $$ begin; alter table a drop column x; end $$)",
  ],
  [
    "do handler tail",
    "create table a(x int); do $$ begin alter table a add y int; exception when duplicate_column then null; raise; end $$",
    "Kibi cannot read this statement (do $$ begin alter table a add y int; exception when duplicate_column then null; )",
  ],
  [
    "do trigger execute",
    "create table a(x int); do $$ begin create trigger t after insert on a for each row execute function f(); end $$; do $$ begin x := execute $$",
    "Kibi cannot read this statement (do $$ begin x := execute $$)",
  ],
  ["into in parens", "create table a(x int); select (a into b)", "a(x)"],
  [
    "select into temp table",
    "create table a(x int); select * into temp table c from a; alter table c add y int; alter table a add z int",
    "a(x z)",
  ],
  [
    "create keyword neutral",
    "create table a(x int); grant create on schema public to r; prepare x",
    "a(x)",
  ],
  [
    "rename without table",
    "create table a(x int); rename a to b",
    "Kibi cannot read this statement (rename a to b)",
  ],
  [
    "drop schema if exists",
    "create table s.a(x int); drop schema if exists s",
    "Kibi cannot read this statement (drop schema if exists s)",
  ],
  [
    "drop function if exists",
    "create table a(x int); create function f() as $$ drop table a $$; drop function if exists f; select f()",
    "a(x)",
  ],
  ["drop function number", "create table a(x int); drop function 1", "a(x)"],
  [
    "alter function keeps",
    "create table a(x int); create function f() as $$ drop table a $$; alter function f() owner to x; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "create existing schema",
    "create table s.a(x int); create schema s",
    "a(x)",
  ],
  [
    "alter unknown object",
    "create table a(x int); alter something s",
    "Kibi cannot read this statement (alter something s)",
  ],
  [
    "alter type add value",
    "create table a(x m); alter type m add value 'b'",
    "a(x)",
  ],
  [
    "rename one type",
    "create table a(x k, y m); alter type m rename to n; drop type k cascade",
    "DROP TYPE ... CASCADE may drop columns Kibi read (drop type k cascade)",
  ],
  [
    "dollar word tag",
    "create table a(x int); create function f() as $body$ ; drop table a; $body$",
    "a(x)",
  ],
  [
    "bracket in call",
    "create table a(x int check (x = any (['a]b'])), y int default f(([  ']'])))",
    "a(x y)",
  ],
  [
    "end as column name",
    "create table a(end int); create trigger t after update of end on a begin select 1; drop table a; end; alter table a add y int",
    "a(end y)",
  ],
  [
    "dollar tag unspaced",
    "create table a(x int); create function f() as $ab$drop table a$ab$; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "dollar tag digits",
    "create table a(x int); create function f() as $_1é$drop table a$_1é$; select f()",
    "a routine that changes tables may run here (select f())",
  ],
  [
    "routine name alone",
    "create table a(x int); create function f() as $$ drop table a $$; f x",
    "Kibi cannot read this statement (f x)",
  ],
  [
    "long routine call",
    "create table a(x int); create function f() as $$ drop table a $$; select a_very_long_column_name_one, a_very_long_column_name_two, a_very_long_column_three, f()",
    "a routine that changes tables may run here (select a_very_long_column_name_one, a_very_long_column_name_two, a_very_long_col)",
  ],
];

describe("SQL replay, exact or refused", () => {
  const replayed = async (text: string) => {
    const result = await read(workspace({ "m.sql": text }), {
      reader: "schema",
      format: "sql",
      files: "m.sql",
    });
    if (!result.ok) return result.reason.replace("m.sql: ", "");
    const entities = result.model.entities ?? [];
    return [
      entities
        .map(
          (table) =>
            `${table.name}(${table.columns.map((column) => `${column.name}${column.nullable ? "" : "!"}`).join(" ")})`,
        )
        .join(" "),
      ...entities.flatMap((table) => table.foreign_keys),
    ].join(" | ");
  };

  test.each(REPLAYS)("%s", async (_name, sql, expected) => {
    expect(await replayed(sql)).toBe(expected);
  });
});
