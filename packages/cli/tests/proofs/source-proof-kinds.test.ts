import { afterAll, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { extractRequirementClaim } from "../../src/operations/modeling/requirement-modeler.js";
import { evaluateSourceCode } from "../../src/operations/proof/source-code-readers.js";
import { detectStrictSuggestion } from "../../src/operations/semantic-advisor/strict-rules.js";
import { proofContractErrors } from "../../src/public/proof-protocol.js";
import {
  type SourceSpec,
  importClosure,
  readSource,
  sourceDependencies,
  sourceSpecErrors,
} from "../../src/public/proof-sources.js";
import { prologCases } from "./prolog-cases.js";

const root = mkdtempSync(path.join(import.meta.dir, ".source-proof-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function write(relative: string, text: string): void {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

async function read(spec: Record<string, unknown>) {
  return readSource(root, spec as SourceSpec, evaluateSourceCode);
}

async function members(spec: Record<string, unknown>): Promise<string[]> {
  const result = await read(spec);
  if (!result.ok) throw new Error(result.reason);
  return result.model.members;
}

describe("source specs", () => {
  test("each reader takes its own keys and repository-relative paths", () => {
    expect(
      sourceSpecErrors(
        { reader: "json", file: "package.json", select: "keys" },
        "s",
      ),
    ).toEqual([]);
    expect(sourceSpecErrors({ reader: "json" }, "s").join("\n")).toContain(
      "s.file is required",
    );
    expect(
      sourceSpecErrors({ reader: "json", file: "../x.json" }, "s").join("\n"),
    ).toContain("repository-relative");
    expect(
      sourceSpecErrors(
        { reader: "glob", pattern: "a/*", select: "keys" },
        "s",
      ).join("\n"),
    ).toContain("select does not apply");
    expect(
      sourceSpecErrors(
        { reader: "references", files: "src/**", extract: "string_args" },
        "s",
      ).join("\n"),
    ).toContain("callee is required");
    expect(
      sourceSpecErrors(
        { reader: "schema", format: "sql", file: "x.sql" },
        "s",
      ).join("\n"),
    ).toContain("use files");
    expect(sourceSpecErrors({ reader: "nope" }, "s")[0]).toContain(
      "reader is one of",
    );
  });

  test("a source contract names its source, and source domains and counts are checked", () => {
    const base = {
      version: "kibi.proof-contract.v1",
      integration: "self-proof",
      required_proofs: [{ symbol_id: "SYM-T", target: "default" }],
      success_policy: "all_required_first_attempt",
    };
    expect(
      proofContractErrors({
        ...base,
        kind: "source",
        source: { reader: "glob", pattern: "src/*.ts" },
      }),
    ).toEqual([]);
    expect(
      proofContractErrors({ ...base, kind: "source" }).join("\n"),
    ).toContain("proof_contract.source is required");
    expect(
      proofContractErrors({
        ...base,
        kind: "rule",
        source: { reader: "glob", pattern: "x" },
      }).join("\n"),
    ).toContain("applies only to kind source");
    expect(
      proofContractErrors({
        ...base,
        kind: "arithmetic",
        value_source: [
          { source: { reader: "glob", pattern: "src/*.ts" }, measure: "count" },
        ],
      }),
    ).toEqual([]);
    expect(
      proofContractErrors({
        ...base,
        kind: "arithmetic",
        value_source: [
          { source: { reader: "glob", pattern: "src/*.ts" }, measure: "value" },
        ],
      }).join("\n"),
    ).toContain("must be count for a source");
    expect(
      proofContractErrors({
        ...base,
        kind: "rule",
        predicate_source: {
          guarded: { symbol_id: "SYM-H", harness_for: ["SYM-APP"] },
        },
        domains: {
          route: {
            source: { reader: "routes", file: "src/app.ts", export: "app" },
          },
        },
      }),
    ).toEqual([]);
  });
});

describe("file readers", () => {
  test("json and yaml read keys, values and items at a path", async () => {
    write(
      "package.json",
      JSON.stringify({
        dependencies: { hono: "4", zod: "3" },
        scripts: { test: "bun test" },
      }),
    );
    write(
      "config.yaml",
      "features:\n  - billing\n  - sso\nlimits:\n  seats: 5\n",
    );
    expect(
      await members({
        reader: "json",
        file: "package.json",
        path: "dependencies",
      }),
    ).toEqual(["hono", "zod"]);
    expect(
      await members({
        reader: "json",
        file: "package.json",
        path: "/scripts",
        select: "values",
      }),
    ).toEqual(["bun test"]);
    expect(
      await members({ reader: "yaml", file: "config.yaml", path: "features" }),
    ).toEqual(["billing", "sso"]);
    const missing = await read({
      reader: "yaml",
      file: "config.yaml",
      path: "nope",
    });
    expect(missing.ok).toBe(false);
  });

  test("a field reads one key of each list item, in document order", async () => {
    write(
      "workflow.yml",
      "steps:\n  - uses: actions/checkout\n  - name: Merge\n    run: git merge\n  - name: Gate\n    run: sh gate.sh\n  - name: Push\n    run: git push\n",
    );
    const steps = await read({
      reader: "yaml",
      file: "workflow.yml",
      path: "steps",
      field: "run",
    });
    expect(steps.ok && steps.model).toEqual({
      members: ["git merge", "git push", "sh gate.sh"],
      sequence: ["git merge", "sh gate.sh", "git push"],
    });
    const notList = await read({
      reader: "yaml",
      file: "workflow.yml",
      path: "steps.1",
      field: "run",
    });
    expect(notList.ok).toBe(false);
    expect(
      sourceSpecErrors(
        { reader: "yaml", file: "workflow.yml", field: "run", select: "keys" },
        "source",
      ),
    ).toEqual(["source.field applies only to select items"]);
  });

  test("glob lists files, or what each * matched", async () => {
    write(
      "migrations/0001_init.sql",
      "CREATE TABLE users (id text PRIMARY KEY, email text NOT NULL, deleted_at integer);\n",
    );
    write(
      "migrations/0002_orgs.sql",
      [
        "CREATE TABLE organizations (id text PRIMARY KEY NOT NULL, name text NOT NULL);",
        "--> statement-breakpoint",
        "ALTER TABLE users ADD COLUMN organization_id text NOT NULL REFERENCES organizations(id) ON DELETE CASCADE;",
        "ALTER TABLE users DROP COLUMN email;",
      ].join("\n"),
    );
    expect(
      await members({ reader: "glob", pattern: "migrations/*.sql" }),
    ).toEqual(["migrations/0001_init.sql", "migrations/0002_orgs.sql"]);
    expect(
      await members({
        reader: "glob",
        pattern: "migrations/*_*.sql",
        capture: true,
      }),
    ).toEqual(["0001/init", "0002/orgs"]);
    write("i18n/finance/de.json", "{}");
    write("i18n/hr/en.json", "{}");
    expect(
      await members({
        reader: "glob",
        pattern: "i18n/**/*.json",
        capture: true,
      }),
    ).toEqual(["finance/de", "hr/en"]);
    const none = await read({ reader: "glob", pattern: "nowhere/*.sql" });
    expect(none.ok).toBe(false);
    if (!none.ok) expect(none.reason).toContain("matches no file");
  });

  test("SQL migrations are replayed in order", async () => {
    const result = await read({
      reader: "schema",
      format: "sql",
      files: "migrations/*.sql",
      select: "foreign_keys",
    });
    if (!result.ok) throw new Error(result.reason);
    expect(result.model.members).toEqual([
      "users.organization_id->organizations.id on delete cascade",
    ]);
    expect(
      await members({
        reader: "schema",
        format: "sql",
        files: "migrations/*.sql",
        select: "columns",
        table: "users",
      }),
    ).toEqual(["users.deleted_at", "users.id", "users.organization_id"]);
    expect(
      await members({
        reader: "schema",
        format: "sql",
        files: "migrations/*.sql",
        select: "nullable_columns",
      }),
    ).toEqual(["users.deleted_at"]);
    write(
      "bad/0001.sql",
      "CREATE TABLE a (id int);\nALTER TABLE a OF some_type;\n",
    );
    const refused = await read({
      reader: "schema",
      format: "sql",
      files: "bad/*.sql",
    });
    expect(refused.ok).toBe(false);
  });

  test("Postgres migrations: quoted schema names, RLS, function bodies and constraint drops", async () => {
    write(
      "supabase/migrations/0001_init.sql",
      [
        'CREATE TABLE IF NOT EXISTS "public"."profiles" ("id" uuid PRIMARY KEY, "name" text, "team_id" uuid CONSTRAINT profiles_team_fk REFERENCES "public"."teams" ("id"));',
        'ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;',
        "ALTER TABLE public.profiles OWNER TO postgres;",
        "ALTER TABLE ONLY public.profiles ALTER COLUMN name SET DEFAULT 'x', ALTER COLUMN name TYPE varchar(80);",
        "CREATE OR REPLACE FUNCTION public.touch() RETURNS trigger AS $$ BEGIN NEW.name := 'y'; ALTER TABLE nowhere DROP COLUMN x; RETURN NEW; END; $$ LANGUAGE plpgsql;",
        "ALTER TABLE public.profiles ADD COLUMN email text NOT NULL, ADD COLUMN bio text;",
        "ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;",
      ].join("\n"),
    );
    write(
      "supabase/migrations/0002_drop_fk.sql",
      "ALTER TABLE public.profiles DROP CONSTRAINT profiles_team_fk;\n",
    );
    const spec = {
      reader: "schema",
      format: "sql",
      files: "supabase/migrations/*.sql",
    };
    expect(await members({ ...spec, select: "required_columns" })).toEqual([
      "profiles.email",
      "profiles.id",
    ]);
    expect(await members({ ...spec, select: "foreign_keys" })).toEqual([]);
    write("ts-migrations/0001.sql", "CREATE INDEX a_idx ON a (id);\n");
    const empty = await read({
      reader: "schema",
      format: "sql",
      files: "ts-migrations/*.sql",
    });
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.reason).toContain("no CREATE TABLE");
    write(
      "fk-drop/0001.sql",
      "CREATE TABLE a (id int);\nALTER TABLE a DROP CONSTRAINT a_b_id_fkey;\n",
    );
    const unknownFk = await read({
      reader: "schema",
      format: "sql",
      files: "fk-drop/*.sql",
    });
    expect(unknownFk.ok).toBe(false);
  });

  test("SQL migrations are read as the database reads them, or refused", async () => {
    const replay = async (name: string, text: string) => {
      write(`${name}/0001.sql`, text);
      return read({
        reader: "schema",
        format: "sql",
        files: `${name}/*.sql`,
        select: "required_columns",
      });
    };
    const exact = await replay(
      "sql-exact",
      [
        "CREATE TABLE a (id serial, key text NOT NULL, x int CHECK (x IS NOT NULL OR id > 0), note text DEFAULT '--', PRIMARY KEY (id));",
        "CREATE TABLE IF NOT EXISTS a (id int);",
        "CREATE TEMP TABLE scratch (x int);",
        "CREATE TABLE b (a_id int REFERENCES a ON DELETE CASCADE, n int);",
        'DO $$ BEGIN ALTER TABLE "b" ALTER COLUMN "n" SET NOT NULL; EXCEPTION WHEN duplicate_object THEN null; END $$;',
      ].join("\n"),
    );
    expect(exact.ok && exact.model.members).toEqual(["a.id", "a.key", "b.n"]);
    expect(
      exact.ok && exact.model.entities?.flatMap((e) => e.foreign_keys),
    ).toEqual(["b.a_id->a.id on delete cascade"]);
    for (const [name, text] of [
      ["sql-like", "CREATE TABLE b (LIKE a);"],
      [
        "sql-do",
        "CREATE TABLE a (x int); DO $$ BEGIN IF true THEN ALTER TABLE a DROP COLUMN x; END IF; END $$;",
      ],
      ["sql-schemas", "CREATE TABLE a (x int); CREATE TABLE s.a (y int);"],
      ["sql-unknown", "CREATE TABLE a (x int); DROP OWNED BY someone;"],
    ] as const) {
      const refused = await replay(name, text);
      expect(refused.ok).toBe(false);
      if (!refused.ok) expect(refused.reason).toStartWith(`${name}/0001.sql: `);
    }
  });

  test("Prisma models, mapped names and relations", async () => {
    write(
      "prisma/schema.prisma",
      [
        "model User {",
        "  id    String @id",
        "  email String?",
        '  orgId String @map("org_id")',
        "  org   Org    @relation(fields: [orgId], references: [id], onDelete: Cascade)",
        '  @@map("users")',
        "}",
        "model Org {",
        "  id    String @id",
        "  users User[]",
        "}",
      ].join("\n"),
    );
    const result = await read({
      reader: "schema",
      format: "prisma",
      file: "prisma/schema.prisma",
      select: "nullable_columns",
    });
    if (!result.ok) throw new Error(result.reason);
    expect(result.model.members).toEqual(["users.email"]);
    expect(
      await members({
        reader: "schema",
        format: "prisma",
        file: "prisma/schema.prisma",
        select: "foreign_keys",
      }),
    ).toEqual(["users.org_id->Org.id on delete cascade"]);
  });

  test("OpenAPI operations and the ones with no security", async () => {
    write(
      "openapi.yaml",
      [
        "openapi: 3.0.0",
        "security: [{ bearer: [] }]",
        "paths:",
        "  /invoices:",
        "    get: { operationId: listInvoices, responses: { '200': {} } }",
        "    post: { operationId: createInvoice, security: [], responses: { '201': {} } }",
        "components: { securitySchemes: { bearer: { type: http } } }",
      ].join("\n"),
    );
    expect(await members({ reader: "openapi", file: "openapi.yaml" })).toEqual([
      "GET /invoices",
      "POST /invoices",
    ]);
    expect(
      await members({
        reader: "openapi",
        file: "openapi.yaml",
        select: "unsecured_operations",
      }),
    ).toEqual(["POST /invoices"]);
    expect(
      await members({
        reader: "openapi",
        file: "openapi.yaml",
        select: "security_schemes",
      }),
    ).toEqual(["bearer"]);
  });
});

describe("references the code makes", () => {
  test("TypeScript env, imports, thrown errors, string arguments and properties", async () => {
    write(
      "src/config.ts",
      [
        'import { z } from "zod";',
        "const url = process.env.DATABASE_URL;",
        "const { PORT, HOST: host } = process.env;",
        'const key = import.meta.env["VITE_KEY"];',
        'if (!url) throw new ConfigError("missing");',
        "if (!url) throw createForbiddenError();",
        'track("signup"); analytics.track("login");',
        'export const errors = { code: "E_LIMIT" };',
        "try { url } catch (error) { throw error; }",
      ].join("\n"),
    );
    expect(
      await members({
        reader: "references",
        files: "src/config.ts",
        extract: "env",
      }),
    ).toEqual(["DATABASE_URL", "HOST", "PORT", "VITE_KEY"]);
    expect(
      await members({
        reader: "references",
        files: "src/config.ts",
        extract: "imports",
      }),
    ).toEqual(["zod"]);
    expect(
      await members({
        reader: "references",
        files: "src/config.ts",
        extract: "thrown",
      }),
    ).toEqual(["ConfigError", "createForbiddenError"]);
    expect(
      await members({
        reader: "references",
        files: "src/config.ts",
        extract: "string_args",
        callee: "track",
      }),
    ).toEqual(["login", "signup"]);
    expect(
      await members({
        reader: "references",
        files: "src/config.ts",
        extract: "property",
        key: "code",
      }),
    ).toEqual(["E_LIMIT"]);
  });

  test("a reference Kibi cannot read statically refuses the read with its place", async () => {
    write(
      "src/dynamic.ts",
      "const name = 'X';\nexport const value = process.env[name];\n",
    );
    const result = await read({
      reader: "references",
      files: "src/dynamic.ts",
      extract: "env",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("src/dynamic.ts:2");
  });

  test("casts do not hide an env read or an escaping env object", async () => {
    write(
      "src/cast.ts",
      [
        "const a = (process.env as Record<string, string>).API_URL;",
        'const b = (<any>import.meta).env["VITE_MODE"];',
        "const c = (import.meta.env satisfies object).VITE_C;",
        "const d = (import.meta as { url: string }).url;",
      ].join("\n"),
    );
    expect(
      await members({
        reader: "references",
        files: "src/cast.ts",
        extract: "env",
      }),
    ).toEqual(["API_URL", "VITE_C", "VITE_MODE"]);
    // An alias of the env object or import.meta is followed: its reads are
    // the env reads.
    for (const [name, text] of [
      [
        "escape-env.ts",
        "const env = (import.meta as { env: Record<string, string> }).env;\nexport const x = env?.['NG_APP_URL'];\n",
      ],
      [
        "escape-meta.ts",
        "const meta = import.meta as any;\nexport const x = meta.env.NG_APP_URL;\n",
      ],
    ] as const) {
      write(`src/${name}`, text);
      expect(
        await members({
          reader: "references",
          files: `src/${name}`,
          extract: "env",
        }),
      ).toEqual(["NG_APP_URL"]);
    }
    // Handed on under that alias, it could be read under any name.
    write(
      "src/escape-pass.ts",
      "const env = import.meta.env;\nexport const x = read(env);\n",
    );
    const result = await read({
      reader: "references",
      files: "src/escape-pass.ts",
      extract: "env",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("src/escape-pass.ts:2");
  });

  test("Python env and imports", async () => {
    write(
      "app/settings.py",
      'import os\nfrom .db import engine\nSECRET = os.getenv("SECRET_KEY")\nTOKEN = os.environ["API_TOKEN"]\n',
    );
    expect(
      await members({
        reader: "references",
        files: "app/*.py",
        extract: "env",
      }),
    ).toEqual(["API_TOKEN", "SECRET_KEY"]);
    expect(
      await members({
        reader: "references",
        files: "app/*.py",
        extract: "imports",
      }),
    ).toEqual([".db", ".db.engine", "os"]);
  });

  async function pythonRead(text: string, extract: string, callee?: string) {
    write("py/case.py", text);
    return read({
      reader: "references",
      files: "py/case.py",
      extract,
      ...(callee ? { callee } : {}),
    });
  }

  test("Python env reads through import aliases and key methods", async () => {
    for (const [text, expected] of [
      ['import os as o\na = o.getenv("A")\nb = o.environ["B"]\n', ["A", "B"]],
      [
        'from os import getenv as g, environ as E\ng("A")\nE["B"]\nE.get("C")\n',
        ["A", "B", "C"],
      ],
      [
        'import os\nos.environ.setdefault("A", "1")\nos.environ.pop("B")\nif "C" in os.environ:\n    pass\nif "D" not in os.environ:\n    pass\n',
        ["A", "B", "C", "D"],
      ],
      ['import os\nx = os.getenvb(b"A") or os.environb[b"B"]\n', []],
    ] as const) {
      const result = await pythonRead(text, "env");
      if (expected.length === 0) {
        // bytes keys are not string literals: refused, not left out.
        expect(result.ok).toBe(false);
        continue;
      }
      expect(result).toEqual({ ok: true, model: { members: [...expected] } });
    }
  });

  test("Python refuses env reads it cannot name, with their place", async () => {
    for (const text of [
      "import os\nx = os.environ.copy()\n",
      "import os\nx = dict(os.environ)\n",
      "import os\nenv = {}\nenv.update(os.environ)\n",
      "import os\nf(**os.environ)\n",
      "import os\nrun(env=os.environ)\n",
      "from os import environ\ne = environ\n",
      "import os\nfor k in os.environ.items():\n    pass\n",
      "import os\nk = 1\nif k not in os.environ:\n    pass\n",
      "import os\nx = os.environ[k]\n",
      "import os\nx = os.getenv(k)\n",
      "import os\nx = os.environ.get(k)\n",
      "import os\nf = os.getenv\n",
      'import os\ngetattr(os, "getenv")("A")\n',
      "import os\nm = os\n",
      'exec("x")\n',
      'eval("x")\n',
      'compile("x", "f", "exec")\n',
      '__import__("os").getenv("A")\n',
      'import importlib\nimportlib.import_module("os").environ\n',
      'import sys\nsys.modules["os"].getenv("A")\n',
      'import os\nos.path.expandvars("$A")\n',
      "from os import *\n",
    ]) {
      const result = await pythonRead(text, "env");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toMatch(/py\/case\.py:\d/);
    }
  });

  test("Python refuses os, posix and namespaces reached through another name", async () => {
    for (const text of [
      'from dotenv.main import os\nos.getenv("A")\n',
      'from .main import os as o\no.environ["A"]\n',
      'from .main import o\no.environ.get("A")\n',
      'from .main import environ\nenviron["A"]\n',
      'import dotenv.main\ndotenv.main.os.environ.get("A")\n',
      'import shutil\nshutil.os.getenv("A")\n',
      'from os import path\npath.os.getenv("A")\n',
      'import os.path as p\np.os.environ["A"]\n',
      'import posix\nposix.environ[b"A"]\n',
      'import os\nos.__dict__["getenv"]("A")\n',
      'import os\nglobals()["os"].getenv("A")\n',
      'import os\nlocals()["os"]\n',
      'import os\nvars()["os"]\n',
      'import os\nvars(os)["getenv"]("A")\n',
      'def f():\n    pass\nf.__globals__["os"]\n',
      '__builtins__.__import__("os")\n',
      "import shutil\nm = shutil\n",
      'import importlib.util\ns = importlib.util.find_spec("os")\n',
      'import runpy\nrunpy.run_path("x.py")\n',
      'import pkgutil\npkgutil.resolve_name("os:getenv")("A")\n',
    ]) {
      const result = await pythonRead(text, "env");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toMatch(/py\/case\.py:\d/);
    }
    // posix and nt are os under another name; a parameter's vars() is not a module's.
    expect(await pythonRead('import nt\nnt.environ["A"]\n', "env")).toEqual({
      ok: true,
      model: { members: ["A"] },
    });
    expect(
      await pythonRead(
        'import os.path\nos.path.join("a")\nos.getenv("A")\ndef f(args):\n    return vars(args)\n',
        "env",
      ),
    ).toEqual({ ok: true, model: { members: ["A"] } });
    for (const text of [
      'import shutil\nshutil.os.system("x")\n',
      'from .main import os\nos.system("x")\n',
      'from .main import o\no.system("x")\n',
      'from dotenv.cli import Popen\nPopen(["x"])\n',
      "import dotenv.main\ndotenv.main.os.system()\n",
      'from subprocess import run\nglobals()["run"](["x"])\n',
      'import runpy\nrunpy.run_module("x")\n',
      'import subprocess\nsubprocess.__dict__["run"]()\n',
    ]) {
      const result = await pythonRead(text, "calls");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toMatch(/py\/case\.py:\d/);
    }
    // A duplicate place is listed once.
    const twice = await pythonRead(
      'from subprocess import run\nglobals()["run"](["x"])\n',
      "calls",
    );
    if (!twice.ok) expect(twice.reason).toContain("Kibi cannot read 1 ");
    expect(
      await pythonRead(
        "from .main import load_dotenv\nfrom asyncio import subprocess as asp\nload_dotenv()\nasp.create_subprocess_exec()\n",
        "calls",
      ),
    ).toEqual({
      ok: true,
      model: {
        members: [
          ".main.load_dotenv",
          "asp.create_subprocess_exec",
          "asyncio.subprocess.create_subprocess_exec",
          "load_dotenv",
        ],
      },
    });
    for (const text of [
      "from .main import os\n",
      "from pkg import subprocess\n",
      'import pkgutil\npkgutil.resolve_name("subprocess:run")\n',
      'import runpy\nrunpy.run_module("subprocess")\n',
      'import importlib.util\nimportlib.util.find_spec("subprocess")\n',
    ]) {
      const result = await pythonRead(text, "imports");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toMatch(/py\/case\.py:\d/);
    }
    expect(
      await pythonRead("from asyncio import subprocess\n", "imports"),
    ).toEqual({
      ok: true,
      model: { members: ["asyncio", "asyncio.subprocess"] },
    });
  });

  test("Python refuses os reached through a module's private name", async () => {
    // tempfile, random and threading bind os as _os: tempfile._os is os.
    for (const [text, extracts] of [
      ["from tempfile import _os\n", ["imports", "calls", "env"]],
      ["from random import _os as o\n", ["imports", "calls", "env"]],
      ["from .main import _subprocess\n", ["imports", "calls"]],
      ['from tempfile import _os\n_os.system("x")\n', ["imports", "calls"]],
      [
        'import tempfile\ntempfile._os.system("echo hi")\n',
        ["imports", "calls"],
      ],
      ['import threading\nthreading._os.popen("ls")\n', ["calls"]],
      ['import tempfile\ntempfile._os.popen("ls")\n', ["calls"]],
      ["import tempfile\nm = tempfile._os\n", ["imports", "calls", "env"]],
    ] as const) {
      for (const extract of extracts) {
        const result = await pythonRead(text, extract);
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.reason).toMatch(/py\/case\.py:\d/);
      }
    }
    // os's and sys's own private names are read as written, and so is a
    // private name of a project module that is not a module Kibi follows.
    expect(
      await pythonRead(
        "import os\nfrom .util import _helper\nos._exit(0)\n_helper()\n",
        "calls",
      ),
    ).toEqual({
      ok: true,
      model: { members: [".util._helper", "_helper", "os._exit"] },
    });
  });

  test("Python refuses reflection on a module and a module bound to another name", async () => {
    // getattr(tempfile, "_os"), vars(tempfile)["_os"] and _t = tempfile; _t._os all reach os.
    for (const text of [
      'import tempfile\ngetattr(tempfile, "_os").path.expanduser("~")\n',
      'import shutil\ngetattr(shutil, "os").system("x")\n',
      'import tempfile\nvars(tempfile)["_os"].system("x")\n',
      'import tempfile\ntempfile.__dict__["_os"].system("x")\n',
      'import tempfile\n_t = tempfile\n_t._os.path.expanduser("~")\n',
      'import shutil\n_m = shutil\n_m.os.system("x")\n',
      "import tempfile as tf\ndef f():\n    return tf\nf()._os\n",
      'import tempfile\nm = [tempfile][0]\nm._os.system("x")\n',
      'from os import path\np = path\np.os.system("x")\n',
      'from importlib import resources as r\nx = r\nx._os.system("x")\n',
      'import os\np = os.path\np.os.system("x")\n',
      'from .helpers import h\nx = h\nx._os.system("x")\n',
      'import tempfile\nglobals()["tempfile"]._os.system("x")\n',
      'import sys\nsys.modules["tempfile"]._os.system("x")\n',
    ]) {
      for (const extract of ["imports", "calls", "env"]) {
        const result = await pythonRead(text, extract);
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.reason).toMatch(/py\/case\.py:\d/);
      }
    }
    // A class or function used as a value, and an attribute that is not a module, are read.
    expect(
      await pythonRead(
        "from pathlib import Path\nfrom dataclasses import dataclass\nimport os\n@dataclass\nclass C:\n    pass\nisinstance(1, Path)\nsep = os.sep\n",
        "imports",
      ),
    ).toEqual({
      ok: true,
      model: {
        members: [
          "dataclasses",
          "dataclasses.dataclass",
          "os",
          "pathlib",
          "pathlib.Path",
        ],
      },
    });
  });

  test("JavaScript env reads through process aliases, node:process and the global object", async () => {
    const env = async (text: string) => {
      write("js/env.mjs", text);
      return read({
        reader: "references",
        files: "js/env.mjs",
        extract: "env",
      });
    };
    // Read exactly: each of these reads SECRET.
    for (const text of [
      "const s = globalThis.process.env.SECRET;\n",
      "const s = global.process.env.SECRET;\n",
      "const g = globalThis;\nconst s = g.process.env.SECRET;\n",
      'import { env } from "node:process";\nconst s = env.SECRET;\n',
      'import proc from "node:process";\nconst s = proc.env.SECRET;\n',
      'import * as P from "process";\nconst s = P.env.SECRET;\n',
      'const p = require("node:process");\nconst s = p.env["SECRET"];\n',
      "const s = (0, process).env.SECRET;\n",
      "const { env: { SECRET: s } } = process;\n",
      "const { env } = process;\nconst s = env.SECRET;\n",
    ]) {
      expect(await env(text)).toEqual({
        ok: true,
        model: { members: ["SECRET"] },
      });
    }
    // Refused: the module or the environment is reached in a way Kibi does not follow.
    for (const text of [
      'const s = process.getBuiltinModule("node:process").env.SECRET;\n',
      'import { createRequire } from "node:module";\nconst s = createRequire(import.meta.url)("process").env.SECRET;\n',
      'const s = await import("node:process").then((m) => m.env.SECRET);\n',
      'const s = new Function("return process.env.SECRET")();\n',
      "const p = [process][0];\n",
      "const { env: { ...rest } } = process;\n",
      'export { env } from "node:process";\n',
    ]) {
      const result = await env(text);
      expect({ text, ok: result.ok }).toEqual({ text, ok: false });
    }
    // A browser global only tested for presence reads nothing.
    expect(
      await env(
        "const view = globalThis.window;\nif (view) {\n  view.addEventListener('offline', onOffline);\n}\nconst s = import.meta.env.FOO;\n",
      ),
    ).toEqual({ ok: true, model: { members: ["FOO"] } });
    // The global object handed to a function stays refused: the callee may read its process.env.
    for (const text of [
      "export function readStored(key, host = globalThis) { return host.getItem(key); }\n",
      "function w(h) { return h.process.env.SECRET; }\nw(globalThis);\n",
    ]) {
      const result = await env(text);
      expect({ text, ok: result.ok }).toEqual({ text, ok: false });
    }
    // A local named process is not the global one.
    expect(
      await env(
        "function f(process) { return keep(process); }\nconst s = process.env.PORT;\n",
      ),
    ).toEqual({
      ok: true,
      model: { members: ["PORT"] },
    });
  });

  test("JavaScript imports and calls through node: names, aliases and loaders", async () => {
    const js = async (text: string, extract: string) => {
      write("js/calls.mjs", text);
      return read({ reader: "references", files: "js/calls.mjs", extract });
    };
    const imports = async (text: string) => {
      const result = await js(text, "imports");
      if (!result.ok) throw new Error(result.reason);
      return result.model.members;
    };
    expect(
      await imports('import { execSync } from "node:child_process";\n'),
    ).toContain("child_process");
    expect(await imports('import "node:child_process";\n')).toContain(
      "child_process",
    );
    expect(await imports("await import(`node:child_process`);\n")).toContain(
      "child_process",
    );
    expect(
      await imports(
        'import { createRequire } from "node:module";\nconst cp = createRequire(import.meta.url)("child_process");\n',
      ),
    ).toContain("child_process");
    expect(
      await imports(
        'import { createRequire } from "node:module";\nconst req = createRequire(import.meta.url);\nreq("child_process");\n',
      ),
    ).toContain("child_process");
    expect(
      await imports('const cp = process.getBuiltinModule("child_process");\n'),
    ).toContain("child_process");
    expect((await js("const r = [require][0];\n", "imports")).ok).toBe(false);
    const calls = async (text: string) => {
      const result = await js(text, "calls");
      if (!result.ok) throw new Error(result.reason);
      return result.model.members;
    };
    for (const text of [
      'import { execSync as run } from "child_process";\nrun("id");\n',
      'import * as cp from "node:child_process";\ncp.execSync("id");\n',
      'import * as cp from "node:child_process";\ncp["execSync"]("id");\n',
      'import * as cp from "node:child_process";\ncp?.execSync("id");\n',
      'import * as cp from "node:child_process";\ncp.execSync.call(null, "id");\n',
      'import * as cp from "node:child_process";\nconst f = cp.execSync;\nf("id");\n',
      'import * as cp from "node:child_process";\nReflect.apply(cp.execSync, null, ["id"]);\n',
      'import { execSync } from "child_process";\n[execSync].forEach((f) => f("id"));\n',
      'process.getBuiltinModule("child_process").execSync("id");\n',
      '(await import("child_process")).execSync("id");\n',
      'const cp = require("child_process");\ncp.execSync("id");\n',
    ]) {
      expect({
        text,
        called: (await calls(text)).includes("child_process.execSync"),
      }).toEqual({ text, called: true });
    }
    // A built-in module handed on may have any member called.
    expect(
      await calls('import * as cp from "child_process";\nuse(cp);\n'),
    ).toContain("child_process.*");
    expect(
      (await js("const f = new Function('return 1');\n", "calls")).ok,
    ).toBe(false);
  });

  test("Python refuses unpickling, which calls whatever the data names", async () => {
    for (const text of [
      'import pickle\npickle.loads(b"cos\\nsystem\\n(Vid\\ntR.")\n',
      "from pickle import loads\nloads(data)\n",
    ]) {
      expect((await pythonRead(text, "calls")).ok).toBe(false);
    }
  });

  test("a symbolic link to a file is read as that file", async () => {
    write("linked/real/zz.go.txt", "x");
    write("linked/app/a.ts", "const a = process.env.A;\n");
    write("linked/misc/b.ts", "const b = process.env.SECRET;\n");
    symlinkSync("../misc/b.ts", path.join(root, "linked/app/b.ts"));
    expect(
      await members({
        reader: "references",
        files: "linked/app/*.ts",
        extract: "env",
      }),
    ).toEqual(["A", "SECRET"]);
    expect(
      await members({
        reader: "references",
        files: "linked/app/b.ts",
        extract: "env",
      }),
    ).toEqual(["SECRET"]);
  });

  test("Python reads posix and nt as os", async () => {
    // os re-exports posix (nt on Windows): posix.system is os.system.
    for (const [text, expected] of [
      ['import posix\nposix.system("x")\n', ["os.system", "posix.system"]],
      [
        'from posix import system\nsystem("x")\n',
        ["os.system", "posix.system", "system"],
      ],
      ['import nt as n\nn.popen("x")\n', ["n.popen", "nt.popen", "os.popen"]],
      [
        "from posix import system\nf = system\n",
        ["os.system", "posix.system", "system"],
      ],
    ] as const) {
      expect(await pythonRead(text, "calls")).toEqual({
        ok: true,
        model: { members: [...expected] },
      });
    }
    expect(
      await pythonRead(
        'import posix\nfrom nt import popen\nposix.system("x")\n',
        "imports",
      ),
    ).toEqual({
      ok: true,
      model: { members: ["nt", "nt.popen", "os", "os.popen", "posix"] },
    });
    expect(
      await pythonRead(
        'import posix\nposix.system("x")\n',
        "string_args",
        "os.system",
      ),
    ).toEqual({ ok: true, model: { members: ["x"] } });
  });

  test("Python refuses foreign function calls through ctypes and cffi", async () => {
    for (const text of [
      'import ctypes\nctypes.CDLL(None).getenv(b"X")\n',
      'import ctypes\nlibc = ctypes.CDLL(None)\nlibc.getenv(b"X")\n',
      'from ctypes import CDLL\nCDLL(None).getenv(b"X")\n',
      'import ctypes as c\nc.cdll.LoadLibrary("libc.so.6").getenv(b"X")\n',
      "import ctypes\nctypes.pythonapi.Py_GetVersion()\n",
      'import cffi\nffi = cffi.FFI()\nffi.dlopen(None).getenv(b"X")\n',
      'from cffi import FFI\nFFI().dlopen(None).getenv(b"X")\n',
      'from ctypes import *\nCDLL(None).getenv(b"X")\n',
      'import _ctypes\n_ctypes.dlopen("libc.so.6")\n',
    ]) {
      for (const extract of ["env", "calls"]) {
        const result = await pythonRead(text, extract);
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.reason).toMatch(/py\/case\.py:\d/);
      }
    }
    expect(await pythonRead("import ctypes\n", "imports")).toEqual({
      ok: true,
      model: { members: ["ctypes"] },
    });
  });

  test("Python calls through an alias are listed under what they name, too", async () => {
    expect(
      await pythonRead(
        'import subprocess as sp\nfrom subprocess import Popen\nfrom subprocess import run as r\nsp.call(["x"])\nPopen(["x"])\nr("y")\n',
        "calls",
      ),
    ).toEqual({
      ok: true,
      model: {
        members: [
          "Popen",
          "r",
          "sp.call",
          "subprocess.Popen",
          "subprocess.call",
          "subprocess.run",
        ],
      },
    });
    // An imported function used as a value is listed as called.
    expect(
      await pythonRead(
        "import subprocess as sp\nfrom subprocess import Popen\nf = sp.check_output\ndef g(fn=Popen):\n    pass\n",
        "calls",
      ),
    ).toEqual({
      ok: true,
      model: {
        members: [
          "Popen",
          "sp.check_output",
          "subprocess.Popen",
          "subprocess.check_output",
        ],
      },
    });
    for (const text of [
      "import subprocess\nm = subprocess\n",
      'import subprocess\ngetattr(subprocess, "Popen")()\n',
      "from subprocess import *\n",
      'exec("x")\n',
      'import sys\nsys.modules["subprocess"].Popen()\n',
      "fs[0]()\n",
    ]) {
      const result = await pythonRead(text, "calls");
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toMatch(/py\/case\.py:\d/);
    }
    expect(
      await pythonRead(
        'from subprocess import run as r\nr("ls")\n',
        "string_args",
        "subprocess.run",
      ),
    ).toEqual({ ok: true, model: { members: ["ls"] } });
  });

  test("Python imports list the modules a from-import and a dotted import load", async () => {
    expect(
      await pythonRead(
        "from urllib import request as rq\nimport os.path\nimport json\nfrom . import x\nfrom ..a.b import c\nfrom m import *\n",
        "imports",
      ),
    ).toEqual({
      ok: true,
      model: {
        members: [
          ".",
          "..a",
          "..a.b",
          "..a.b.c",
          ".x",
          "json",
          "m",
          "os",
          "os.path",
          "urllib",
          "urllib.request",
        ],
      },
    });
    expect(
      await pythonRead(
        'import importlib\n__import__("os")\nimportlib.import_module("json")\n',
        "imports",
      ),
    ).toEqual({ ok: true, model: { members: ["importlib", "json", "os"] } });
    expect(
      await pythonRead('__import__("os")\nexec("import x")\n', "imports"),
    ).toMatchObject({ ok: false });
  });
});

describe("readers that load a module", () => {
  test("a drizzle schema's tables, nullable columns and foreign keys", async () => {
    // A minimal drizzle-orm stand-in with the runtime shape Kibi reads.
    write(
      "node_modules/drizzle-orm/package.json",
      JSON.stringify({
        name: "drizzle-orm",
        type: "module",
        exports: { "./sqlite-core": "./sqlite-core.js" },
      }),
    );
    write(
      "node_modules/drizzle-orm/sqlite-core.js",
      [
        'const S = (name) => Symbol.for("drizzle:" + name);',
        "export function table(name, columns, fks = []) {",
        "  const t = { [S('IsDrizzleTable')]: true, [S('Name')]: name, [S('Columns')]: columns, [S('SQLiteInlineForeignKeys')]: fks };",
        "  return t;",
        "}",
        "export function getTableConfig(t) {",
        "  return { name: t[S('Name')], columns: Object.values(t[S('Columns')]), foreignKeys: t[S('SQLiteInlineForeignKeys')] };",
        "}",
      ].join("\n"),
    );
    write(
      "db/schema.mjs",
      [
        'import { table } from "drizzle-orm/sqlite-core";',
        'export const orgs = table("organizations", { id: { name: "id", notNull: true }, deletedAt: { name: "deleted_at", notNull: false } });',
        'export const members = table("members", { id: { name: "id", notNull: true }, orgId: { name: "organization_id", notNull: true } },',
        '  [{ onDelete: "cascade", reference: () => ({ columns: [{ name: "organization_id" }], foreignTable: orgs, foreignColumns: [{ name: "id" }] }) }]);',
        "export const notATable = 1;",
      ].join("\n"),
    );
    expect(
      await members({
        reader: "schema",
        format: "drizzle",
        file: "db/schema.mjs",
      }),
    ).toEqual(["members", "organizations"]);
    expect(
      await members({
        reader: "schema",
        format: "drizzle",
        file: "db/schema.mjs",
        select: "nullable_columns",
      }),
    ).toEqual(["organizations.deleted_at"]);
    expect(
      await members({
        reader: "schema",
        format: "drizzle",
        file: "db/schema.mjs",
        select: "foreign_keys",
      }),
    ).toEqual(["members.organization_id->organizations.id on delete cascade"]);
  });

  test("a Hono route table and the middleware before each route", async () => {
    write(
      "web/hono.mjs",
      [
        "export async function requireAuth(c, next) { return next(); }",
        "export const requireMembership = async (c, next) => next();",
        "const handler = () => null;",
        "export const app = { fetch() {}, routes: [",
        '  { method: "GET", path: "/health", handler },',
        '  { method: "ALL", path: "/api/*", handler: requireAuth },',
        '  { method: "ALL", path: "/api/orgs/*", handler: requireMembership },',
        '  { method: "GET", path: "/api/orgs/:id/members", handler },',
        '  { method: "POST", path: "/api/orgs/:id/invites", handler: requireAuth },',
        '  { method: "POST", path: "/api/orgs/:id/invites", handler },',
        '  { method: "GET", path: "/api/me", handler },',
        "] };",
      ].join("\n"),
    );
    const result = await read({
      reader: "routes",
      file: "web/hono.mjs",
      export: "app",
      names_from: ["web/hono.mjs"],
      path_prefix: "/api/orgs",
    });
    if (!result.ok) throw new Error(result.reason);
    expect(result.model.members).toEqual([
      "GET /api/orgs/:id/members",
      "POST /api/orgs/:id/invites",
    ]);
    expect(
      result.model.routes?.find((route) => route.method === "GET")?.middleware,
    ).toEqual(["requireAuth", "requireMembership"]);
    const health = await read({
      reader: "routes",
      file: "web/hono.mjs",
      export: "app",
      select: "middleware",
    });
    if (!health.ok) throw new Error(health.reason);
    expect(health.model.members).not.toContain("GET /health requireAuth");
  });

  test("an Express app with a mounted router", async () => {
    write(
      "web/express.cjs",
      [
        "function layer(name, handle, path, extra = {}) {",
        "  return { name, handle, ...extra, match: (p) => p === path || p.startsWith(path === '/' ? '/' : path + '/') };",
        "}",
        "function requireAuth(req, res, next) { next(); }",
        "const members = function members(req, res) {};",
        "const router = { stack: [ { route: { path: '/:id/members', methods: { get: true }, stack: [ { name: 'members', handle: members } ] }, match: () => false } ] };",
        "const routerLayer = layer('router', router, '/api/orgs', { regexp: /^\\/api\\/orgs\\/?(?=\\/|$)/i });",
        "const app = function app() {};",
        "app.use = () => app; app.handle = () => {};",
        "app._router = { stack: [ layer('query', () => {}, '/'), layer('requireAuth', requireAuth, '/api'), routerLayer ] };",
        "module.exports = { app };",
      ].join("\n"),
    );
    const result = await read({
      reader: "routes",
      file: "web/express.cjs",
      export: "app",
      select: "middleware",
    });
    if (!result.ok) throw new Error(result.reason);
    expect(result.model.members).toEqual([
      "GET /api/orgs/:id/members requireAuth",
    ]);
  });

  test("middleware a factory export makes is named after the factory", async () => {
    write(
      "web/factory.mjs",
      [
        "export function requireAuthentication(options = {}) { return async (c, next) => next(); }",
        "export function rateLimit(options = {}) { return async (c, next) => { await next(); }; }",
        "const handler = () => null;",
        "export const app = { fetch() {}, routes: [",
        '  { method: "GET", path: "/api/a", handler: requireAuthentication() },',
        '  { method: "GET", path: "/api/a", handler },',
        '  { method: "POST", path: "/api/b", handler: rateLimit() },',
        '  { method: "POST", path: "/api/b", handler: requireAuthentication({ admin: true }) },',
        '  { method: "POST", path: "/api/b", handler },',
        "] };",
      ].join("\n"),
    );
    const result = await read({
      reader: "routes",
      file: "web/factory.mjs",
      export: "app",
      names_from: ["web/factory.mjs"],
    });
    if (!result.ok) throw new Error(result.reason);
    expect(result.model.routes?.map((route) => route.middleware)).toEqual([
      ["requireAuthentication"],
      ["rateLimit", "requireAuthentication"],
    ]);
  });

  test("a valibot-style object read through its Standard Schema fields", async () => {
    write(
      "web/valibot.mjs",
      [
        "const field = (accepts) => ({ kind: 'schema', '~standard': { version: 1, vendor: 'valibot', validate: (v) => (accepts(v) ? { value: v } : { issues: [{ message: 'x' }] }) } });",
        "const string = field((v) => typeof v === 'string');",
        "const optional = field((v) => v === undefined || typeof v === 'string');",
        "const nullable = field((v) => v === null || typeof v === 'string');",
        "const object = { kind: 'schema', type: 'object', entries: { id: string, note: optional, paidAt: nullable } };",
        "export const Invoice = { kind: 'schema', type: 'object', pipe: [object, { kind: 'validation' }] };",
      ].join("\n"),
    );
    expect(
      await members({
        reader: "validator",
        file: "web/valibot.mjs",
        export: "Invoice",
        select: "required_fields",
      }),
    ).toEqual(["id"]);
  });

  test("a zod object's required, optional and nullable fields", async () => {
    write(
      "web/schema.mjs",
      [
        'import { z } from "zod";',
        "export const Invoice = z.object({ id: z.string(), note: z.string().optional(), paidAt: z.string().nullable() }).refine(() => true);",
      ].join("\n"),
    );
    expect(
      await members({
        reader: "validator",
        file: "web/schema.mjs",
        export: "Invoice",
        select: "required_fields",
      }),
    ).toEqual(["id"]);
    const result = await read({
      reader: "validator",
      file: "web/schema.mjs",
      export: "Invoice",
    });
    if (!result.ok) throw new Error(result.reason);
    expect(
      result.model.entities?.[0]?.columns.find(
        (column) => column.name === "paidAt",
      ),
    ).toEqual({
      name: "paidAt",
      optional: false,
      nullable: true,
    });
  });
});

describe("source dependencies stale a receipt", () => {
  test("a file's contents and a glob's matches enter the binding", () => {
    const spec = { reader: "glob", pattern: "migrations/*.sql" } as SourceSpec;
    const before = sourceDependencies(root, spec);
    write("migrations/0003_more.sql", "CREATE TABLE extra (id int);\n");
    expect(sourceDependencies(root, spec)).not.toEqual(before);
    const schema = {
      reader: "schema",
      format: "drizzle",
      file: "db/schema.mjs",
    } as SourceSpec;
    const ids = sourceDependencies(root, schema).map((row) => row.id);
    expect(ids).toContain("source-file:db/schema.mjs");
  });

  test("the closure follows workspace package links and tsconfig extends", () => {
    write(
      "mono/packages/std/package.json",
      JSON.stringify({
        name: "@acme/std",
        exports: { ".": "./dist/index.js" },
      }),
    );
    write("mono/packages/std/src/index.ts", "export const id = 1;\n");
    write(
      "mono/tsconfig.base.json",
      JSON.stringify({
        compilerOptions: { paths: { "@app/*": ["./apps/server/src/*"] } },
      }),
    );
    write(
      "mono/apps/server/tsconfig.json",
      JSON.stringify({ extends: "../../tsconfig.base.json" }),
    );
    write("mono/apps/server/src/util.ts", "export const util = 1;\n");
    write(
      "mono/apps/server/src/app.ts",
      'import { id } from "@acme/std";\nimport { util } from "@app/util";\nimport { z } from "zod";\n',
    );
    mkdirSync(path.join(root, "mono/apps/server/node_modules/@acme"), {
      recursive: true,
    });
    symlinkSync(
      path.join(root, "mono/packages/std"),
      path.join(root, "mono/apps/server/node_modules/@acme/std"),
    );
    expect(importClosure(root, "mono/apps/server/src/app.ts")).toEqual([
      "mono/apps/server/src/util.ts",
      "mono/packages/std/src/index.ts",
    ]);
  });
});

type ModelAnswer = { ok?: boolean; reason?: string };

describe("model_check.pl decides source and temporal obligations", () => {
  const certificate = {
    version: "kibi.code-certificate.v1",
    kind: "source",
    test_id: "TEST-S",
    source: { reader: "schema" },
    model: {
      members: ["DATABASE_URL", "PORT"],
      entities: [
        {
          name: "users",
          columns: [
            { name: "id", nullable: false, optional: false },
            { name: "deleted_at", nullable: true, optional: false },
          ],
          foreign_keys: [],
        },
      ],
      routes: [
        { method: "GET", path: "/a", middleware: ["requireAuth"] },
        { method: "GET", path: "/b", middleware: [] },
      ],
    },
  };
  const machine = {
    machine: {
      symbol_id: "SYM-M",
      states: ["draft", "approved", "paid", "cancelled"],
      transitions: [
        ["draft", "approved"],
        ["approved", "paid"],
        ["draft", "cancelled"],
      ],
    },
  };

  test("set relations, fields, middleware, reachable pairs and waypoints", () => {
    const cases = [
      {
        kind: "source",
        obligation: {
          kind: "set_relation",
          operator: "subset_of",
          members: ["DATABASE_URL", "PORT", "SECRET"],
        },
      },
      {
        kind: "source",
        obligation: {
          kind: "set_relation",
          operator: "excludes",
          members: ["PORT"],
        },
      },
      {
        kind: "source",
        obligation: {
          kind: "set_relation",
          operator: "includes",
          members: ["SECRET"],
        },
      },
      {
        kind: "source",
        obligation: { kind: "required_fields", members: ["id"] },
      },
      {
        kind: "source",
        obligation: { kind: "required_fields", members: ["deleted_at"] },
      },
      {
        kind: "source",
        obligation: { kind: "nullable_fields", members: ["users.deleted_at"] },
      },
      {
        kind: "source",
        obligation: {
          kind: "route_middleware",
          operator: "includes",
          members: ["requireAuth"],
        },
      },
      {
        kind: "state_machine",
        obligation: {
          kind: "machine_relation",
          projection: "reachable_pairs",
          operator: "excludes",
          members: ["cancelled->paid"],
        },
      },
      {
        kind: "state_machine",
        obligation: {
          kind: "machine_relation",
          projection: "reachable_pairs",
          operator: "excludes",
          members: ["draft->paid"],
        },
      },
      {
        kind: "state_machine",
        obligation: {
          kind: "machine_relation",
          projection: "required_waypoints",
          operator: "includes",
          members: ["draft->paid via approved"],
        },
      },
      {
        kind: "state_machine",
        obligation: {
          kind: "machine_relation",
          projection: "required_waypoints",
          operator: "includes",
          members: ["draft->cancelled via approved"],
        },
      },
    ].map((row) => ({
      ...row,
      certificate: row.kind === "source" ? certificate : machine,
    }));
    const answers = prologCases<ModelAnswer>(
      "model_check.pl",
      "atom_string(K, Case.kind), model_check:model_check_obligation(K, Case.obligation, Case.certificate, Result), (Result == ok -> Out = _{ok: true} ; Result = problem(Reason), Out = _{ok: false, reason: Reason})",
      cases,
    );
    expect(answers.map((answer) => answer.ok ?? false)).toEqual([
      true,
      false,
      false,
      true,
      false,
      true,
      false,
      true,
      false,
      true,
      false,
    ]);
    expect(answers[1]?.reason).toContain(
      "include PORT, which the fact excludes",
    );
    expect(answers[4]?.reason).toBe(
      "users.deleted_at is nullable, not required",
    );
    expect(answers[6]?.reason).toBe(
      "the middleware of GET /b do not include requireAuth",
    );
    expect(answers[10]?.reason).toContain("without passing through approved");
  });

  test("precedes members hold when every A comes before every B", () => {
    const ordered = {
      ...certificate,
      model: {
        members: ["build", "gate", "push"],
        sequence: ["build", "gate", "push", "gate"],
      },
    };
    const cases = [
      ["build -> gate", "build -> push"],
      ["gate -> push"],
      ["build -> deploy"],
      ["build gate"],
    ].map((members) => ({
      kind: "source",
      obligation: { kind: "sequence_precedes", members },
      certificate: ordered,
    }));
    const answers = prologCases<ModelAnswer>(
      "model_check.pl",
      "atom_string(K, Case.kind), model_check:model_check_obligation(K, Case.obligation, Case.certificate, Result), (Result == ok -> Out = _{ok: true} ; Result = problem(Reason), Out = _{ok: false, reason: Reason})",
      cases,
    );
    expect(answers.map((answer) => answer.ok ?? false)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(answers[1]?.reason).toBe(
      "push comes before gate in the list Kibi read (items 3 and 4)",
    );
    expect(answers[2]?.reason).toBe("deploy is not in the list Kibi read");
    expect(answers[3]?.reason).toBe('build gate is not spelled "A -> B"');
  });

  test("subset_of and excludes set facts conflict with eq and includes only when they disagree", () => {
    const answers = prologCases<{ conflict: boolean }>(
      "kb.pl",
      `atom_string(A, Case.a_op), atom_string(B, Case.b_op),
       ( kb:values_conflict(A, Case.a, B, Case.b, set)
       -> Out = _{conflict: true} ; Out = _{conflict: false} )`,
      [
        { a_op: "subset_of", a: ["a", "b"], b_op: "eq", b: ["a"] },
        { a_op: "subset_of", a: ["a", "b"], b_op: "includes", b: ["c"] },
        { a_op: "excludes", a: ["x"], b_op: "includes", b: ["a"] },
        { a_op: "excludes", a: ["x"], b_op: "eq", b: ["a", "x"] },
      ],
    );
    expect(answers.map((answer) => answer.conflict)).toEqual([
      false,
      true,
      false,
      true,
    ]);
  });
});

describe("the advisor names set claims a source or state_machine proof decides", () => {
  const claim = (text: string) => {
    const suggestion = detectStrictSuggestion({ semantic_text: text }, text);
    return suggestion?.kind === "strict_property" ? suggestion.claim : null;
  };
  test("middleware, fields, reachability, waypoints, subsets and exclusions", () => {
    expect(
      claim(
        "Every route under /api/orgs must use requireAuth and requireMembership.",
      ),
    ).toMatchObject({
      property_key: "middleware",
      operator: "includes",
      value_set: ["requireAuth", "requireMembership"],
    });
    expect(
      claim("Every table must have id, created_at and updated_at."),
    ).toMatchObject({
      property_key: "required_fields",
      value_set: ["created_at", "id", "updated_at"],
    });
    expect(claim("A cancelled invoice can never become paid.")).toMatchObject({
      property_key: "reachable_pairs",
      operator: "excludes",
      value_set: ["cancelled->paid"],
    });
    expect(
      claim("Every path from draft to paid must pass through approved."),
    ).toMatchObject({
      property_key: "required_waypoints",
      value_set: ["draft->paid via approved"],
    });
    expect(
      claim(
        "Every environment variable the app reads must be one of DATABASE_URL, PORT or SECRET.",
      ),
    ).toMatchObject({
      operator: "subset_of",
    });
    expect(claim("The web app must never import node:fs.")).toMatchObject({
      property_key: "imports",
      operator: "excludes",
      value_set: ["node:fs"],
    });
    expect(
      claim("The deleted_at column of organizations must be nullable."),
    ).toMatchObject({
      property_key: "nullable_fields",
      value_set: ["deleted_at"],
    });
  });
});

describe("the advisor keeps set shapes to sentences they fit", () => {
  const claim = (text: string) => {
    const suggestion = detectStrictSuggestion({ semantic_text: text }, text);
    return suggestion?.kind === "strict_property" ? suggestion.claim : null;
  };
  test("a field claim needs a schema word; membership prose is not a column", () => {
    for (const text of [
      "Every organization must have an owner.",
      "Every invoice must have a customer.",
    ])
      expect(claim(text)?.property_key).not.toBe("required_fields");
    expect(
      claim(
        "Every table defined in organizations.table.ts must have id, created_at and updated_at as required columns.",
      ),
    ).toMatchObject({
      property_key: "required_fields",
      value_set: ["created_at", "id", "updated_at"],
    });
    expect(
      claim("Every organization must have a required owner_id column."),
    ).toMatchObject({
      property_key: "required_fields",
      value_set: ["owner_id"],
    });
  });

  test("the article is not a state, and the machine may go unnamed", () => {
    expect(claim("A member can never become owner.")).toMatchObject({
      subject_key: "workflow",
      value_set: ["member->owner"],
    });
    expect(claim("Pending can never become accepted.")).toMatchObject({
      value_set: ["pending->accepted"],
    });
    expect(
      claim("A completed analysis request can never become in_progress."),
    ).toMatchObject({ value_set: ["completed->in_progress"] });
  });

  test("scoped module names, exact sets and counts under a prefix", () => {
    expect(
      claim(
        "Components under src/app must never import @supabase/supabase-js.",
      ),
    ).toMatchObject({
      operator: "excludes",
      value_set: ["@supabase/supabase-js"],
    });
    expect(
      claim(
        "The top-level keys of scenarios.json must be exactly groups and scenarios.",
      ),
    ).toMatchObject({ operator: "eq", value_set: ["groups", "scenarios"] });
    expect(
      claim(
        "The server must expose at least 30 routes under /api/organizations.",
      ),
    ).toMatchObject({ property_key: "count", operator: "gte", value_int: 30 });
  });

  test("requirement modeling takes set operators and list values", () => {
    const extracted = extractRequirementClaim({
      text: "The server code must never import axios.",
      source: "docs/requirements.md",
      subjectKey: "server",
      propertyKey: "imports",
      operator: "excludes",
      value: ["node:fs/promises", "axios"],
    });
    expect(extracted.claim).toMatchObject({
      operator: "excludes",
      value: ["axios", "node:fs/promises"],
    });
    expect(() =>
      extractRequirementClaim({
        text: "x",
        source: "docs/requirements.md",
        subjectKey: "server",
        propertyKey: "imports",
        operator: "subset_of",
        value: "axios",
      }),
    ).toThrow("takes a set value");
    expect(() =>
      extractRequirementClaim({
        text: "x",
        source: "docs/requirements.md",
        subjectKey: "server",
        propertyKey: "imports",
        operator: "gt",
        value: ["axios"],
      }),
    ).toThrow("a set value takes operator");
  });
});
