import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  dependencyClosure,
  proofStepsDigest,
} from "../../src/operations/proof/binding-inputs.js";

let root: string;
let outside: string;

beforeEach(() => {
  const base = mkdtempSync(path.join(tmpdir(), "kibi-binding-inputs-"));
  root = path.join(base, "repo");
  outside = base;
  mkdirSync(root);
});

afterEach(() => rmSync(outside, { recursive: true, force: true }));

function write(file: string, content: string): void {
  const absolute = path.join(root, file);
  mkdirSync(path.dirname(absolute), { recursive: true });
  writeFileSync(absolute, content);
}

describe("the files code depends on", () => {
  test("follow imports and re-exports, leaving out the starting files", () => {
    write("src/env.ts", 'import { a } from "./barrel";\nimport "./env";\n');
    write("src/barrel.ts", 'export * from "./names";\n');
    write(
      "src/names.ts",
      'import { a } from "./env";\nexport const names = [];\n',
    );
    write("src/unused.ts", "export const b = 1;\n");

    expect(dependencyClosure(root, ["src/env.ts"])).toEqual([
      "src/barrel.ts",
      "src/names.ts",
    ]);
  });

  test("name neither packages, the knowledge base nor anything outside", () => {
    write(
      "src/env.js",
      [
        'import "../node_modules/dep/index.js";',
        'import "../../elsewhere.js";',
        'import "./missing";',
        'const doc = ".kb/tests/TEST-a.md";',
        'const far = "../../elsewhere.js";',
        'const gone = "./gone.json";',
        'const folder = "./folder.d";',
      ].join("\n"),
    );
    write("node_modules/dep/index.js", "");
    write(".kb/tests/TEST-a.md", "");
    write("folder.d/inside.txt", "");
    mkdirSync(path.join(root, "src/folder.d"));
    writeFileSync(path.join(outside, "elsewhere.js"), "");

    expect(dependencyClosure(root, ["src/env.js"])).toEqual([]);
  });

  test("judge a linked file by where it lies", () => {
    mkdirSync(path.join(outside, "away"));
    writeFileSync(path.join(outside, "away/secret.json"), "{}");
    write("data/inside.json", "{}");
    write(
      "src/env.ts",
      'read("./link/secret.json");\nread("./near/inside.json");\n',
    );
    symlinkSync(path.join(outside, "away"), path.join(root, "src/link"));
    symlinkSync(path.join(root, "data"), path.join(root, "src/near"));

    expect(dependencyClosure(root, ["src/env.ts"])).toEqual([
      "data/inside.json",
    ]);
  });

  test("follow a types file and the call forms of an import", () => {
    write(
      "src/env.ts",
      [
        'import type { T } from "./types";',
        'import type { U } from "./shapes";',
        "const a = import(`./plug`);",
        'const b = require.resolve("./found");',
        "const c = require(`./made`);",
        "const d = import(`./part/${name}`);",
      ].join("\n"),
    );
    for (const file of [
      "types.d.ts",
      "shapes/index.d.ts",
      "plug.ts",
      "found.js",
      "made.ts",
      "part.ts",
    ])
      write(`src/${file}`, "");

    expect(dependencyClosure(root, ["src/env.ts"], new Map(), true)).toEqual([
      "src/found.js",
      "src/made.ts",
      "src/plug.ts",
      "src/shapes/index.d.ts",
      "src/types.d.ts",
    ]);
  });

  test("include a file named by a path beside the module or from the root", () => {
    write(
      "src/env.ts",
      'read("extra.json");\nread("config/limits.yaml");\nread("root-only.json");\n',
    );
    write("src/extra.json", "{}");
    write("config/limits.yaml", "");
    // A bare name is beside the module, not at the root.
    write("root-only.json", "{}");

    expect(dependencyClosure(root, ["src/env.ts"])).toEqual([
      "config/limits.yaml",
      "src/extra.json",
    ]);
  });

  test("leave out a type-only import unless the types are what is proved", () => {
    write(
      "src/env.ts",
      [
        'import type { A } from "./a";',
        'export type { B } from "./b";',
        'import type C from "./c";',
        'import type * as D from "./d";',
        'export type * from "./e";',
        "// import type {",
        'import { f } from "./f";',
        'import { type G, g } from "./g";',
      ].join("\n"),
    );
    for (const name of ["a", "b", "c", "d", "e", "f", "g"])
      write(`src/${name}.ts`, "export const x = 1;\n");

    expect(dependencyClosure(root, ["src/env.ts"])).toEqual([
      "src/f.ts",
      "src/g.ts",
    ]);
    expect(dependencyClosure(root, ["src/env.ts"], new Map(), true)).toEqual(
      ["a", "b", "c", "d", "e", "f", "g"].map((n) => `src/${n}.ts`),
    );
  });

  test("name the source a compiled file was built from", () => {
    write(
      "lib/tsconfig.json",
      '{"compilerOptions":{"outDir":"dist","rootDir":"src"}}',
    );
    write(
      "app.js",
      'import "./lib/dist/one.js";\nimport "./lib/dist/two.js";\n',
    );
    write("lib/dist/one.js", "");
    write("lib/src/one.ts", "");
    // Nothing it could have been built from: the compiled file stands.
    write("lib/dist/two.js", "");

    expect(dependencyClosure(root, ["app.js"])).toEqual([
      "lib/dist/two.js",
      "lib/src/one.ts",
    ]);
  });

  test("follow Python imports, relative and absolute", () => {
    write(
      "app/pkg/sub/env.py",
      [
        "from . import beside",
        "from .. import (up,",
        "    other as renamed)",
        "from ..shared.limits import LIMIT  # not: comment",
        "from tools import *",
        "import app.config, settings",
        "import os",
      ].join("\n"),
    );
    for (const file of [
      "app/pkg/sub/beside.py",
      "app/pkg/up.py",
      "app/pkg/other/__init__.py",
      "app/pkg/shared/limits.py",
      "tools/__init__.py",
      "app/config.py",
      "app/pkg/settings.py",
      "app/pkg/comment.py",
      "app/pkg/renamed.py",
    ])
      write(file, "");

    expect(dependencyClosure(root, ["app/pkg/sub/env.py"])).toEqual([
      "app/config.py",
      "app/pkg/other/__init__.py",
      "app/pkg/settings.py",
      "app/pkg/shared/limits.py",
      "app/pkg/sub/beside.py",
      "app/pkg/up.py",
      "tools/__init__.py",
    ]);
  });

  test("follow what a Prolog source loads", () => {
    write(
      "src/core/env.pl",
      ":- use_module('names').\n:- consult('../facts.pro').\n:- use_module(library(shared)).\n:- use_module(library(lists)).\n",
    );
    write("src/core/names.pl", ":- include(more).\n");
    write("src/core/more.prolog", "");
    write("src/facts.pro", "");
    write("src/prolog/shared.pl", "");

    expect(dependencyClosure(root, ["src/core/env.pl"])).toEqual([
      "src/core/more.prolog",
      "src/core/names.pl",
      "src/facts.pro",
      "src/prolog/shared.pl",
    ]);
  });

  test("read a file once for every test that shares the cache", () => {
    write("src/env.ts", 'import "./names";\n');
    write("src/names.ts", "");
    write("src/later.ts", "");
    const cache = new Map();
    expect(dependencyClosure(root, ["src/env.ts"], cache)).toEqual([
      "src/names.ts",
    ]);
    write("src/env.ts", 'import "./later";\n');
    expect(dependencyClosure(root, ["src/env.ts"], cache)).toEqual([
      "src/names.ts",
    ]);
    expect(dependencyClosure(root, ["src/env.ts"])).toEqual(["src/later.ts"]);
  });

  test("read nothing from a missing file or one in no language it reads", () => {
    write("data.txt", 'import "./names";');
    write("names.ts", "");
    expect(dependencyClosure(root, ["data.txt", "gone.ts"])).toEqual([]);
  });
});

describe("the digest of a test's declared steps", () => {
  const steps = [{ argv: ["true"] }];
  const declare = (file: string, value: unknown, testId = "TEST-a") =>
    write(file, JSON.stringify({ test_id: testId, steps: value }));

  test("reads proof/steps/ before proof/steps.json", () => {
    write(
      "proof/steps.json",
      JSON.stringify([
        { test_id: "TEST-b", steps: [] },
        { test_id: "TEST-a", steps },
      ]),
    );
    const listed = proofStepsDigest(root, "TEST-a");
    expect(listed).toMatch(/^[0-9a-f]{64}$/);

    declare("proof/steps/TEST-a.json", [{ argv: ["false"] }]);
    expect(proofStepsDigest(root, "TEST-a")).not.toBe(listed);
    // The same steps, however the file is written, are the same digest.
    write(
      "proof/steps/TEST-a.json",
      JSON.stringify({ test_id: "TEST-a", steps }, null, 4),
    );
    expect(proofStepsDigest(root, "TEST-a")).toBe(listed);
  });

  test("reads the source the integration command names", () => {
    declare("proof/steps.json", steps);
    declare("custom/all.json", [{ argv: ["one"] }]);
    declare("folder/TEST-a.json", [{ argv: ["two"] }]);
    const run = (source?: string) =>
      proofStepsDigest(root, "TEST-a", [
        "kibi",
        "proof",
        "run-steps",
        ...(source === undefined ? [] : [source]),
      ]);
    const standard = run();
    expect(standard).toBe(proofStepsDigest(root, "TEST-a"));
    expect(run("--json")).toBe(standard);
    expect(run("custom/all.json")).not.toBe(standard);
    expect(run("folder")).not.toBe(standard);
    expect(run("folder")).not.toBe(run("custom/all.json"));
    // A word before run-steps is not its argument.
    expect(proofStepsDigest(root, "TEST-a", ["custom/all.json"])).toBe(
      standard,
    );
  });

  test("is null when the test declares none", () => {
    expect(proofStepsDigest(root, "TEST-a")).toBeNull();
    declare("proof/steps.json", steps, "TEST-other");
    expect(proofStepsDigest(root, "TEST-a")).toBeNull();
    write("proof/steps.json", "not json");
    expect(proofStepsDigest(root, "TEST-a")).toBeNull();
  });
});
