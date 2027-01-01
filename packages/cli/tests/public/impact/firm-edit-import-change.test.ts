import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  FIRM_EDIT_RECEIPT_VERSION,
  type FirmEditReceipt,
  firmEditReceiptPath,
  firmEditStatementHash,
  serializeFirmEditReceipt,
} from "@getkibi/agent-core/firm-edit-review";
import type {
  ExtractedEntity,
  ExtractionResult,
} from "../../../src/extractors/markdown.js";
import { typeScriptInstalls } from "../../../src/operations/proof/source-code-readers.js";
import {
  fileCode,
  symbolCode,
} from "../../../src/public/impact/firm-edit-code.js";
import { createFirmEditGateDiagnostics } from "../../../src/public/impact/firm-edit-gate.js";
import { stagedFirmEditGateOptions } from "../../../src/public/impact/firm-edit-staged.js";
import {
  changedBindings,
  changedImportUses,
  readImports,
  symbolImportsHash,
  unusedImportOnlyChange,
} from "../../../src/public/impact/import-bindings.js";
import type { StagedFile } from "../../../src/traceability/git-staged.js";
import type { ExtractedSymbol } from "../../../src/traceability/symbol-extract.js";

const spies: Array<{ mockRestore(): void }> = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

function symbol(
  name: string,
  startLine: number,
  endLine: number,
  extra: Partial<ExtractedSymbol> = {},
): ExtractedSymbol {
  return {
    id: `SYM-${name}`,
    name,
    kind: "function",
    role: "behavioral",
    location: { file: "src/a.ts", startLine, endLine },
    hunkRanges: [],
    reqLinks: ["REQ-a"],
    ...extra,
  };
}

const BODY = ["export function f() {", "  return a() + b;", "}"];
const file = (imports: string[], body = BODY) =>
  [...imports, "", ...body, ""].join("\n");

const BASE = file(['import { a } from "./b";', 'import { b } from "./d";']);

const read = (content: string, path = "src/a.ts") => {
  const imports = readImports(content, path);
  if (imports === undefined) throw new Error(`no reading of ${content}`);
  return imports;
};

const changed = (before: string, after: string, path = "src/a.ts") =>
  changedBindings(read(before, path), read(after, path));

const rest = (content: string) => read(content).rest;

const swaps = (before: string, after: string) =>
  changed(`${before}\n`, `${after}\n`);

describe("changedBindings", () => {
  test("reordering and regrouping imports binds nothing else", () => {
    expect(
      swaps(
        'import { a } from "./b";\nimport { b } from "./d";',
        'import { b } from "./d";\n\nimport { a } from "./b";',
      ),
    ).toEqual([]);
    expect(
      swaps(
        'import { a, b } from "./b";',
        'import { a } from "./b";\nimport { b } from "./b";',
      ),
    ).toEqual([]);
    expect(
      swaps('import { a } from "./b";', "import {\n  a,\n} from './b';"),
    ).toEqual([]);
  });

  test("an added or removed name is changed", () => {
    expect(swaps("", 'import { a } from "./b";')).toEqual(["a"]);
    expect(swaps('import { a, z } from "./b";', "")).toEqual(["a", "z"]);
  });

  test("another module, export, form or attribute is changed", () => {
    const one = 'import { a } from "./b";';
    expect(swaps(one, 'import { a } from "./c";')).toEqual(["a"]);
    expect(swaps(one, 'import { x as a } from "./b";')).toEqual(["a"]);
    expect(swaps(one, 'import a from "./b";')).toEqual(["a"]);
    expect(swaps(one, 'import * as a from "./b";')).toEqual(["a"]);
    expect(swaps(one, 'import a = require("./b");')).toEqual(["a"]);
    expect(
      swaps('import a = require("./b");', 'import a = require("./c");'),
    ).toEqual(["a"]);
    expect(
      swaps(one, 'import { a } from "./b" with { type: "json" };'),
    ).toEqual(["a"]);
    expect(swaps(one, 'import { a as a } from "./b";')).toEqual([]);
    expect(swaps(one, 'import { "a" as a } from "./b";')).toEqual([]);
    expect(
      swaps(
        'import d, { a } from "./b";',
        'import { default as d, a } from "./b";',
      ),
    ).toEqual([]);
  });

  test("a namespace or require import from another module is changed", () => {
    expect(
      swaps('import * as a from "./b";', 'import * as a from "./c";'),
    ).toEqual(["a"]);
    expect(
      swaps("import a = require('./b');", 'import a = require("./b");'),
    ).toEqual([]);
    expect(swaps('import z from "./b";\nimport a from "./b";', "")).toEqual([
      "a",
      "z",
    ]);
  });

  test("import attributes count by name and value, however written", () => {
    const json = 'import a from "./a" with { type: "json", mode: "x" };';
    expect(
      swaps(json, "import a from './a' with {mode:'x', 'type':'json'};"),
    ).toEqual([]);
    expect(swaps(json, json.replace('"json"', '"css"'))).toEqual(["a"]);
    expect(swaps(json, json.replace("mode", "kind"))).toEqual(["a"]);
    expect(swaps(json, 'import a from "./a";')).toEqual(["a"]);
  });

  test("a name that is only a type on the sides that have it is not", () => {
    expect(
      read('import type { T } from "./b";').bindings.get("T")?.typeOnly,
    ).toBe(true);
    const typed = 'import type { T } from "./b";';
    expect(swaps(typed, 'import type { T } from "./c";')).toEqual([]);
    expect(swaps(typed, 'import { type T } from "./c";')).toEqual([]);
    expect(swaps("", typed)).toEqual([]);
    expect(swaps(typed, "")).toEqual([]);
    expect(swaps('import type T from "./b";', "")).toEqual([]);
    expect(swaps('import type * as T from "./b";', "")).toEqual([]);
    expect(swaps('import type T = require("./b");', "")).toEqual([]);
  });

  test("a type that becomes a value, or the other way, is changed", () => {
    const typed = 'import type { T } from "./b";';
    const value = 'import { T } from "./b";';
    expect(swaps(typed, value)).toEqual(["T"]);
    expect(swaps(value, typed)).toEqual(["T"]);
    // A name imported twice is a type only where every import of it is.
    const both = `${value}\n${typed}`;
    expect(swaps(both, "")).toEqual(["T"]);
    expect(swaps(`${typed}\n${value}`, "")).toEqual(["T"]);
    expect(swaps(`${typed}\n${typed}`, "")).toEqual([]);
  });
});

describe("readImports", () => {
  const uses = (content: string, path = "src/a.ts") =>
    [...read(content, path).uses.keys()].sort();

  test("a property, member or export name is not a use", () => {
    expect(uses("x.a;")).toEqual(["x"]);
    expect(uses("x = { a: 1 };")).toEqual(["x"]);
    expect(uses("let x: N.a;")).toEqual(["N", "x"]);
    expect(uses("const { a: x } = y;")).toEqual(["x", "y"]);
    expect(
      uses("class C { a = 1; m() {} get g() { return 1; } set s(v) {} }"),
    ).toEqual(["C", "v"]);
    expect(uses("interface I { a: 1; m(): void }")).toEqual(["I"]);
    expect(uses("enum E { a }")).toEqual(["E"]);
    expect(
      uses('export { a, b } from "m";\nexport { c as d } from "m";'),
    ).toEqual([]);
    expect(uses("export { x as a };")).toEqual(["x"]);
    expect(uses("x = <p a={1} />;", "src/a.tsx")).toEqual(["p", "x"]);
  });

  test("a value, shorthand, export or JSX tag is a use", () => {
    expect(uses("a.x;")).toEqual(["a"]);
    expect(uses("x = { a };")).toEqual(["a", "x"]);
    expect(uses("x = { b: a };")).toEqual(["a", "x"]);
    expect(uses("x = { [a]: 1 };")).toEqual(["a", "x"]);
    expect(uses("export { a };")).toEqual(["a"]);
    expect(uses("export default a;")).toEqual(["a"]);
    expect(uses("x = <A />;", "src/a.tsx")).toEqual(["A", "x"]);
    expect(uses("x = <A />;", "src/a.jsx")).toEqual(["A", "x"]);
    expect(uses("x = <A />;", "src/a.js")).toEqual(["A", "x"]);
    expect(uses('import a from "a";\nexport import b = require("b");')).toEqual(
      ["b"],
    );
    expect(uses("import A = N.B;")).toEqual(["A", "N"]);
  });

  test("uses carry the 1-based line they stand on", () => {
    expect([...(read("a;\n\nx(\n  a);\na;").uses.get("a") ?? [])]).toEqual([
      1, 4, 5,
    ]);
  });

  test("the rest of the text keeps its lines and its final newline", () => {
    expect(rest("a;")).toBe("a;");
    expect(rest("a;\n")).toBe("a;\n");
    expect(rest("\n\nx;\n\ny;\nz;\n\n")).toBe("\n\nx;\n\ny;\nz;\n\n");
    expect(rest('import "a";\n  \nx;')).toBe("x;");
    expect(rest('x;\n\nimport "a";\n')).toBe("x;\n");
    expect(rest('x;\nimport "a";')).toBe("x;");
    expect(rest('import "a"; y();\n')).toBe(" y();\n");
  });

  test("a file that starts with a blank line counts its lines from it", () => {
    expect([...(read("\na;").uses.get("a") ?? [])]).toEqual([2]);
  });

  test("each extension is read with its own grammar", () => {
    for (const path of ["a.ts", "a.TS", "a.mts", "a.cts"])
      expect(readImports("x = <number>y;", path)).toBeDefined();
    for (const path of ["a.tsx", "a.js", "a.jsx"])
      expect(readImports("x = <number>y;", path)).toBeUndefined();
    // Only JavaScript reads a call's type arguments as comparisons.
    const typed = "f<string[]>(x);\nx = <A />;";
    expect(readImports(typed, "a.tsx")).toBeDefined();
    expect(readImports(typed, "a.ts")).toBeUndefined();
    expect(readImports(typed, "a.js")).toBeUndefined();
    expect(readImports(typed, "a.jsx")).toBeUndefined();
  });

  test("the names the file declares itself are those that run", () => {
    const declared = (content: string) => [...read(content).declared].sort();
    expect(
      declared(
        [
          "function f() { const inner = 1; }",
          "export default class C {}",
          "export const a = 1, { b, c: [d, , e] } = o;",
          "let l; var v;",
          "enum E {}",
          "namespace N {}",
        ].join("\n"),
      ),
    ).toEqual(["C", "E", "N", "a", "b", "d", "e", "f", "l", "v"]);
    expect(
      declared(
        [
          "declare const x: number;",
          "export declare function g(): void;",
          "interface I {}",
          "type T = 1;",
          'import m from "m";',
          "export default function () {}",
          "call();",
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  test("the simple require and await import variables bind like imports", () => {
    const bindings = (content: string) =>
      Object.fromEntries(
        [...read(content).bindings].map(([name, each]) => [name, each.key]),
      );
    const key = (module: string, name: string) =>
      JSON.stringify([module, name, false]);
    expect(
      bindings(
        [
          'const x = require("m");',
          'const { a, b: c, "d e": f } = require("n"), y = require("o").z;',
          'export const w = require("p")?.q;',
          'let l = require("r");',
          'var { v = 1, u: t = l } = require("s");',
          'const g = await import("t"), { h } = await import("u");',
          'let i = (await import("v")).j;',
          'var k = ((require("z")));',
        ].join("\n"),
      ),
    ).toEqual({
      x: key("m", "="),
      a: key("n", "a"),
      c: key("n", "b"),
      f: key("n", "d e"),
      y: key("o", "z"),
      w: key("p", "q"),
      l: key("r", "="),
      v: key("s", "v"),
      t: key("s", "u"),
      g: key("t", "="),
      h: key("u", "h"),
      i: key("v", "j"),
      k: key("z", "="),
    });
    const other = [
      'using a = require("m");',
      "let b;",
      'const b1 = import("m");',
      'const b2 = await require("m");',
      'const b3 = await load("m");',
      "const b4 = await import(name);",
      'const b5 = await import("m", {});',
      'const b6 = (await import("m")).y.z;',
      "const b7 = await ready;",
      'const { l2: { m2 } = {} } = require("m");',
      'const c = require("m")();',
      "const d = require(name);",
      'const e = require("m", 1);',
      "const f = require();",
      'const g = load("m");',
      'const h = x.require("m");',
      'const i = require("m").y.z;',
      'const { ...j } = require("m");',
      'const { l: { m } } = require("m");',
      'const { [n]: o } = require("m");',
      'const { 1: p } = require("m");',
      'const [q] = require("m");',
      'const { s } = require("m").y;',
      "const t = u.v;",
      'const { ok, r: [z] } = require("m");',
      "declare const amb: unknown;",
      "for (const v of w) {}",
      'function inner() { const nested = require("m"); }',
    ].join("\n");
    expect(bindings(other)).toEqual({});
    expect([...read(other).declared]).toContain("c");
    expect([...read('const a = require("m");').declared]).toEqual([]);
  });

  test("a declaration without a name declares none", () => {
    expect(read("export default function () {}").declared.size).toBe(0);
  });

  test("side-effect imports keep their order", () => {
    const effects = (text: string) => read(text).sideEffects;
    expect(effects('import "a";\nimport "b";')).toBe('["a","b"]');
    expect(effects('import {} from "a";')).toBe('["a"]');
    expect(effects('import type {} from "a";')).toBe("[]");
    expect(effects('import d, {} from "a";')).toBe("[]");
    expect(effects('import { x } from "a";')).toBe("[]");
  });

  test("only the directives that open the file count", () => {
    const directives = (text: string) => read(text).directives;
    expect(directives('"use client";\n"use strict";\nx;\n"late";')).toBe(
      JSON.stringify(['"use client";', '"use strict";']),
    );
    expect(directives('import "a";\n"use client";')).toBe("[]");
    expect(directives('x();\n"use client";')).toBe("[]");
  });

  test("another language, a broken text or no parser has no reading", () => {
    for (const path of ["a.ts", "a.MTS", "a.cts", "a.mjs", "a.cjs", "a.d.ts"])
      expect(readImports("x;", path)).toBeDefined();
    for (const path of ["a.py", "a.ts.md", "ats", "a.json"])
      expect(readImports("x;", path)).toBeUndefined();
    expect(readImports("import { a from", "a.ts")).toBeUndefined();
    spies.push(spyOn(typeScriptInstalls, "attempts").mockReturnValue([]));
    expect(readImports("x;", "a.ts")).toBeUndefined();
  });
});

describe("unusedImportOnlyChange", () => {
  const only = (content: string, baseContent = BASE, filePath = "src/a.ts") =>
    unusedImportOnlyChange({ filePath, content, baseContent });
  const A = 'import { a } from "./b";';
  const B = 'import { b } from "./d";';

  test("reorder, regroup and unused imports change nothing else", () => {
    expect(only(file([B, A]))).toBe(true);
    expect(only(file([B, "", A]))).toBe(true);
    expect(only(file([A, B, 'import { z } from "z";']))).toBe(true);
    expect(only(BASE, file([A, B, 'import { z } from "z";']))).toBe(true);
    expect(only(file([`${A} ${B}`]))).toBe(true);
    expect(only(`${A}\na();\n`, "a();\n")).toBe(false);
    expect(only('import { z } from "z";\nx();\n', "x();\n")).toBe(true);
    expect(only('import { z } from "z";\n\nx();\n', "x();\n")).toBe(true);
    expect(only('x();\nimport { z } from "z";\n', "x();\n")).toBe(true);
  });

  test("a used binding that is swapped, added or removed is a change", () => {
    expect(only(BASE.replace("./b", "./c"))).toBe(false);
    expect(only(file([B]))).toBe(false);
    expect(only(BASE, file([B]))).toBe(false);
  });

  test("any other line, a side-effect import or a directive is a change", () => {
    expect(only(file([B, A], ["export function f() {}"]))).toBe(false);
    expect(only(file([B, A, 'import "x";']))).toBe(false);
    expect(only(file([B, A, "// note"]))).toBe(false);
    expect(only(file([`${B} // note`, A]))).toBe(false);
    expect(only(file([B, A]).replace(/\n/g, "\r\n"))).toBe(false);
    const spaced = file([A, B], ["x(`1", "", "2`);"]);
    expect(only(file([B, A], ["x(`1", "2`);"]), spaced)).toBe(false);
    expect(
      only(
        file([B, A], [...BODY, "", "x();"]),
        file([A, B], [...BODY, "x();"]),
      ),
    ).toBe(false);
    const two = 'import "x";\nimport "y";\n';
    expect(only('import "y";\nimport "x";\n', two)).toBe(false);
    expect(
      only(
        'import { z } from "z";\n"use client";\n',
        '"use client";\nimport { z } from "z";\n',
      ),
    ).toBe(false);
  });

  test("a swapped type of a used name is a change", () => {
    const typed = (module: string) =>
      `import type { Rule } from "${module}";\nlet r: Rule;\n`;
    expect(only(typed("./b"), typed("./a"))).toBe(false);
    expect(only(typed("./a").replace("type ", ""), typed("./a"))).toBe(false);
    // An unused one may come and go.
    expect(only(`import type { T } from "./t";\n${BASE}`)).toBe(true);
  });

  test("a comment inside an import statement is code", () => {
    const noted = 'import { /* @policy strict */ a } from "./b";';
    expect(only(file([noted, B]))).toBe(false);
    expect(only(BASE, file([noted, B]))).toBe(false);
    expect(only(file(['import {\n  a, // why\n} from "./b";', B]))).toBe(false);
    // Moved whole, with only its layout changed, it is the same.
    const spread = 'import {  /* @policy strict */\n  a } from "./b";';
    const tight = 'import { /* @policy strict */ a } from "./b";';
    expect(only(file([B, spread]), file([tight, B]))).toBe(true);
    const other = 'import { /* x */ b } from "./d";';
    expect(only(file([other, tight]), file([tight, other]))).toBe(true);
    expect(
      only(file([noted.replace("strict", "lax"), B]), file([noted, B])),
    ).toBe(false);
  });

  test("only spacing is read loosely in a commented import", () => {
    expect(read("x;").commented).toBe("[]");
    const comment = (text: string) =>
      file([`import { /* ${text} */ a } from "./b";`, B]);
    expect(only(comment("no store"), comment("nostore"))).toBe(false);
  });

  test("a NUL in the text is never taken for a removed import", () => {
    const head = [A.replace("./b", "./a"), B.replace("./d", "./b")];
    const tail = (text: string) =>
      `export const s = "${text}";\nexport const f = () => a + b;\n`;
    const source = (imports: string[], text: string) =>
      `${imports.join("\n")}\n${tail(text)}`;
    const swapped = [...head].reverse();
    expect(only(source(swapped, "xy"), source(head, "x\0y"))).toBe(false);
    expect(only(source(swapped, "x\0y"), source(head, "xy"))).toBe(false);
    // Untouched, the NUL is just text: the reorder alone is no edit.
    expect(only(source(swapped, "x\0y"), source(head, "x\0y"))).toBe(true);
    const marked = "x\0\u0001y";
    expect(only(source(swapped, "xy"), source(head, marked))).toBe(false);
    expect(only(source(swapped, marked), source(head, marked))).toBe(true);
  });

  test("a require line is ordinary code for a whole file", () => {
    const one = file(['const a = require("./b");', B]);
    expect(only(one.replace("./b", "./c"), one)).toBe(false);
    expect(only(file([B, 'const a = require("./b");']), one)).toBe(false);
  });

  test("an unchanged, unreadable or other-language file says no", () => {
    expect(only(BASE)).toBe(false);
    expect(only("import {", BASE)).toBe(false);
    expect(only(BASE, "import {")).toBe(false);
    expect(only(file([B, A]), BASE, "src/a.py")).toBe(false);
  });
});

describe("changedImportUses and symbolImportsHash", () => {
  const F = symbol("f", 4, 6);
  const uses = (content: string, symbols = [F], baseContent = BASE) =>
    [
      ...changedImportUses({
        filePath: "src/a.ts",
        content,
        baseContent,
        symbols,
      }),
    ].map(([each, names]) => [each.name, names]);

  test("a symbol that uses a swapped name is listed with it", () => {
    expect(uses(BASE.replace("./b", "./c"))).toEqual([["f", ["a"]]]);
    expect(uses(BASE.replace("./b", "./c").replace("./d", "./e"))).toEqual([
      ["f", ["a", "b"]],
    ]);
    // A removed binding the code still calls now means something else.
    expect(uses(file(['import { b } from "./d";', ""]))).toEqual([
      ["f", ["a"]],
    ]);
  });

  test("a symbol whose lines do not use it is not", () => {
    const content = BASE.replace("./b", "./c");
    expect(uses(content, [symbol("g", 1, 3)])).toEqual([]);
    expect(uses(content, [symbol("g", 6, 6)])).toEqual([]);
    expect(uses(content, [symbol("g", 5, 5)])).toEqual([["g", ["a"]]]);
    expect(
      uses(content, [symbol("f", 4, 6, { otherLines: () => new Set([5]) })]),
    ).toEqual([]);
  });

  test("a declaration that moved to an import is no swap", () => {
    const local = file(
      ['import { b } from "./d";'],
      [
        "export function f() {",
        "  return a() + b;",
        "}",
        "function a() { return 1; }",
      ],
    );
    const moved = file([
      'import { a } from "./helpers";',
      'import { b } from "./d";',
    ]);
    const g = symbol("f", 3, 5);
    expect(uses(moved, [symbol("f", 4, 6)], local)).toEqual([]);
    expect(uses(local, [g], local)).toEqual([]);
    // A used import swapped beside the move is still counted, alone.
    expect(
      uses(moved.replace("./d", "./e"), [symbol("f", 4, 6)], local),
    ).toEqual([["f", ["b"]]]);
  });

  test("an ambient name that becomes an import is counted", () => {
    const ambient = file(["declare function a(): number;"]);
    expect(
      uses(file(['import { a } from "./b";']), [symbol("f", 3, 5)], ambient),
    ).toEqual([["f", ["a"]]]);
  });

  test("a use on either half of a split declaration counts", () => {
    const location = { file: "src/a.ts", startLine: 1, endLine: 1 };
    const pair = {
      ...symbol("T", 1, 1),
      spans: [location, { ...location, startLine: 5, endLine: 5 }],
    };
    expect(uses(BASE.replace("./b", "./c"), [pair])).toEqual([["T", ["a"]]]);
  });

  test("a swap beside a changed side-effect list is still listed", () => {
    const content = BASE.replace("./b", "./c");
    expect(uses(`import "x";\n${content}`, [symbol("f", 5, 7)])).toEqual([
      ["f", ["a"]],
    ]);
  });

  test("a swapped require is listed, and a require is no declaration", () => {
    const required = (module: string) =>
      file([`const { a } = require("${module}");`, 'import { b } from "./d";']);
    expect(uses(required("./c"), [F], required("./b"))).toEqual([["f", ["a"]]]);
    expect(uses(required("./b"), [F], required("./b"))).toEqual([]);
    // The same export of the same module, written the other way, is the same.
    expect(uses(BASE, [F], required("./b"))).toEqual([]);
    const local = file(
      ['import { b } from "./d";'],
      [...BODY, "function a() { return 1; }"],
    );
    expect(uses(required("./helpers"), [F], local)).toEqual([]);
  });

  test("a swapped module is listed however a variable loads it", () => {
    const forms = [
      'let a = require("./b");',
      'var a = require("./b");',
      'const { a } = await import("./b");',
      'let a = await import("./b");',
      'var a = (await import("./b")).y;',
      'const { a = 1 } = require("./b");',
    ];
    for (const form of forms) {
      const content = (text: string) =>
        file([text, 'import { b } from "./d";']);
      expect(
        uses(content(form.replace("./b", "./c")), [F], content(form)),
      ).toEqual([["f", ["a"]]]);
      // A local helper that becomes this form has only moved.
      const local = file(
        ['import { b } from "./d";'],
        [...BODY, "function a() { return 1; }"],
      );
      expect(uses(content(form), [F], local)).toEqual([]);
    }
  });

  test("an unreadable side lists nothing", () => {
    const content = BASE.replace("./b", "./c");
    expect(uses("import {")).toEqual([]);
    expect(uses(content, [F], "import {")).toEqual([]);
  });

  test("the hash covers what every used name stands for", () => {
    const hash = (content: string, each = F) =>
      symbolImportsHash(content, "src/a.ts", each);
    const sha = (text: string) =>
      `sha256:${createHash("sha256").update(text).digest("hex")}`;
    expect(hash(BASE)).toBe(
      sha(
        `a\0${JSON.stringify(["./b", "a", false])}\nb\0${JSON.stringify(["./d", "b", false])}`,
      ),
    );
    expect(
      hash(file(['import { b } from "./d";', 'import { a } from "./b";'])),
    ).toBe(hash(BASE));
    expect(
      hash(
        file(['import { z } from "z";', 'import { b } from "./d";']),
        symbol("g", 1, 1),
      ),
    ).toBe(sha(""));
    expect(hash(BASE.replace("./b", "./c"))).not.toBe(hash(BASE));
    expect(hash(BASE.replace("import { a }", "import type { a }"))).not.toBe(
      hash(BASE),
    );
    const every = [
      'import * as n from "./n";',
      "import r = require('./r');",
      "",
      "f(n, r);",
    ].join("\n");
    expect(hash(every, symbol("g", 4, 4))).toBe(
      sha(
        `n\0${JSON.stringify(["./n", "*", false])}\nr\0${JSON.stringify(["./r", "=", false])}`,
      ),
    );
    expect(symbolImportsHash(BASE, "src/a.py", F)).toBeUndefined();
  });
});

const requirement = {
  id: "REQ-a",
  type: "req",
  title: "A",
  status: "open",
  firmness: "firm",
  semantic_text: "Keys expire.",
  source: ".kb/requirements/REQ-a.md",
} as ExtractedEntity;

const F = symbol("f", 4, 6);
const SWAPPED = BASE.replace("./b", "./c");

function receipt(
  content: string,
  extra: Partial<FirmEditReceipt> = {},
): Record<string, string> {
  const written: FirmEditReceipt = {
    version: FIRM_EDIT_RECEIPT_VERSION,
    requirementId: "REQ-a",
    sourceFile: "src/a.ts",
    symbol: "f",
    verdict: "keeps",
    note: "fine",
    statementHash: firmEditStatementHash("Keys expire."),
    codeHash: symbolCode(content, F)?.hash as string,
    startLine: 4,
    endLine: 6,
    recordedAt: "2026-01-01T00:00:00.000Z",
    ...extra,
  };
  return {
    [firmEditReceiptPath("REQ-a", "src/a.ts", "f") as string]:
      serializeFirmEditReceipt(written),
  };
}

const DOCUMENT =
  "---\nid: REQ-a\nsemantic_text: Keys expire.\n---\n\n## Context\n\nOld keys leak.\n";

async function staged(
  content: string,
  base: string | undefined,
  options: {
    path?: string;
    symbols?: ExtractedSymbol[];
    records?: ExtractionResult[];
    receipts?: Record<string, string>;
    requirement?: ExtractedEntity;
    input?: Partial<Parameters<typeof stagedFirmEditGateOptions>[0]>;
  } = {},
) {
  const path = options.path ?? "src/a.ts";
  const symbols = options.symbols ?? [F];
  const knowledge: ExtractionResult[] = [
    { entity: options.requirement ?? requirement, relationships: [] },
    ...(options.records ?? []),
  ];
  const located = () =>
    symbols.map((each) => ({
      ...each,
      location: { ...each.location, file: path },
    }));
  const gate = await stagedFirmEditGateOptions({
    sourceFiles: [
      { path, status: "M", hunkRanges: [], content, diffText: "" },
    ] as StagedFile[],
    extractAll: async () => located(),
    extractBase: async () => (base === undefined ? [] : located()),
    changedPaths: new Set([path]),
    knowledge,
    readBaseKnowledge: () => knowledge,
    readChanged: (name) => (name === path ? content : DOCUMENT),
    readBase: (name) => (name === path ? base : DOCUMENT),
    readContent: () => content,
    readReceipt: (name) => options.receipts?.[name],
    hasUnstagedChanges: () => false,
    ...options.input,
  });
  return { gate, found: createFirmEditGateDiagnostics(gate) };
}

const blocking = async (...input: Parameters<typeof staged>) =>
  (await staged(...input)).found
    .filter((each) => each.blocking)
    .map((each) => each.message);

describe("the gate on a swapped import", () => {
  test("an unedited symbol that uses it is blocked and says why", async () => {
    const [message] = await blocking(SWAPPED, BASE);
    expect(message).toContain(
      "f in src/a.ts (uses an import the change swapped: a; no review recorded)",
    );
  });

  test("each swapped name the symbol uses is named", async () => {
    const [message] = await blocking(SWAPPED.replace("./d", "./e"), BASE);
    expect(message).toContain("uses an import the change swapped: a, b;");
  });

  test("a symbol that does not use it, or implements nothing, is not", async () => {
    expect(
      await blocking(SWAPPED, BASE, { symbols: [symbol("f", 1, 2)] }),
    ).toEqual([]);
    expect(
      await blocking(SWAPPED, BASE, {
        symbols: [symbol("f", 4, 6, { reqLinks: [] })],
      }),
    ).toEqual([]);
  });

  test("a local helper moved out to an import asks nothing of its caller", async () => {
    const local = file(
      ['import { b } from "./d";'],
      [...BODY, "function a() { return 1; }"],
    );
    const moved = file([
      'import { a } from "./helpers";',
      'import { b } from "./d";',
    ]);
    const { gate, found } = await staged(moved, local);
    expect(gate.importChanged?.size).toBe(0);
    expect(found).toEqual([]);
  });

  test("reordered imports, another language and a new file ask nothing", async () => {
    const reordered = file([
      'import { b } from "./d";',
      'import { a } from "./b";',
    ]);
    expect(await blocking(reordered, BASE)).toEqual([]);
    expect(await blocking(SWAPPED, BASE, { path: "src/a.py" })).toEqual([]);
    expect(await blocking(SWAPPED, undefined)).toEqual([]);
  });

  test("a receipt that does not record the imports is stale", async () => {
    const [old] = await blocking(SWAPPED, BASE, {
      receipts: receipt(SWAPPED),
    });
    expect(old).toContain(
      "(uses an import the change swapped: a; an import it uses changed after the review)",
    );
    const [before] = await blocking(SWAPPED, BASE, {
      receipts: receipt(SWAPPED, {
        importsHash: symbolImportsHash(BASE, "src/a.ts", F),
      }),
    });
    expect(before).toContain("an import it uses changed after the review");
  });

  test("a receipt that records the imports as they are passes", async () => {
    const importsHash = symbolImportsHash(SWAPPED, "src/a.ts", F);
    expect(
      await blocking(SWAPPED, BASE, {
        receipts: receipt(SWAPPED, { importsHash }),
      }),
    ).toEqual([]);
    const [broken] = await blocking(SWAPPED, BASE, {
      receipts: receipt(SWAPPED, { importsHash, verdict: "changes" }),
    });
    expect(broken).toContain("swapped: a; reviewed as changing the rule)");
  });

  test("the finding reports the symbol as changed code", async () => {
    const { found } = await staged(SWAPPED, BASE, {
      receipts: receipt(SWAPPED),
    });
    expect(found[0]?.evidence).toMatchObject({
      reviews: [{ symbol: "f", state: "code-changed" }],
    });
  });

  test("only symbols with a requirement in a file with both texts are read", async () => {
    const listed = async (...input: Parameters<typeof staged>) =>
      [...((await staged(...input)).gate.importChanged?.keys() ?? [])].map(
        (each) => each.name,
      );
    const unlinked = symbol("g", 4, 6, { reqLinks: [] });
    expect(await listed(SWAPPED, BASE, { symbols: [F, unlinked] })).toEqual([
      "f",
    ]);
    const reads: string[] = [];
    const readBase = (path: string) => {
      reads.push(path);
      return BASE;
    };
    await staged(SWAPPED, BASE, { symbols: [unlinked], input: { readBase } });
    expect(reads).toEqual([]);
    expect(
      await listed(SWAPPED, BASE, { input: { readContent: () => undefined } }),
    ).toEqual([]);
  });

  test("code edited after the review is said to be that", async () => {
    const hunk = [symbol("f", 4, 6, { hunkRanges: [{ start: 5, end: 5 }] })];
    const [message] = await blocking(BASE.replace("a() + b", "a() - b"), BASE, {
      symbols: hunk,
      receipts: receipt(BASE),
    });
    expect(message).toContain(
      "f in src/a.ts (the code changed after the review)",
    );
  });

  test("a text edit is judged as before, with or without an imports hash", async () => {
    const edited = BASE.replace("a() + b", "a() - b");
    const hunk = [symbol("f", 4, 6, { hunkRanges: [{ start: 5, end: 5 }] })];
    expect(
      await blocking(edited, BASE, {
        symbols: hunk,
        receipts: receipt(edited),
      }),
    ).toEqual([]);
    // An imports hash is not asked for where no used import changed.
    expect(
      await blocking(edited, BASE, {
        symbols: hunk,
        receipts: receipt(edited, { importsHash: "sha256:other" }),
      }),
    ).toEqual([]);
    const [unreviewed] = await blocking(edited, BASE, { symbols: hunk });
    expect(unreviewed).toContain("f in src/a.ts (no review recorded)");
  });

  test("an edit beside a swap needs the imports recorded, in the usual words", async () => {
    const both = SWAPPED.replace("a() + b", "a() - b");
    const hunk = [symbol("f", 4, 6, { hunkRanges: [{ start: 5, end: 5 }] })];
    const [message] = await blocking(both, BASE, {
      symbols: hunk,
      receipts: receipt(both),
    });
    expect(message).toContain(
      "f in src/a.ts (an import it uses changed after the review)",
    );
    expect(
      await blocking(both, BASE, {
        symbols: hunk,
        receipts: receipt(both, {
          importsHash: symbolImportsHash(both, "src/a.ts", F),
        }),
      }),
    ).toEqual([]);
  });

  test("a plain comment edit beside a swap is still asked about", async () => {
    const noted = SWAPPED.replace("a() + b;", "a() + b; // sum");
    const hunk = [symbol("f", 4, 6, { hunkRanges: [{ start: 5, end: 5 }] })];
    const { gate, found } = await staged(noted, BASE, { symbols: hunk });
    expect(gate.plainCommentOnly?.size).toBe(1);
    expect(found.map((each) => each.id)).toEqual(["firm_edit_unreviewed"]);
    expect(found[0]?.message).toContain("uses an import the change swapped: a");
  });
});

describe("the gate on a whole-file record", () => {
  const record = (name: string, ...requirements: string[]) =>
    ({
      entity: {
        id: `SYM-${name}`,
        type: "symbol",
        title: name,
        granularity_reason: "module-level-behavior",
      } as unknown as ExtractedEntity,
      relationships: requirements.map((to) => ({
        type: "implements",
        from: `SYM-${name}`,
        to,
      })) as ExtractionResult["relationships"],
      sourceFile: "src/a.ts",
    }) as ExtractionResult;
  const records = [record("setup", "REQ-a")];
  const reordered = file([
    'import { b } from "./d";',
    'import { a } from "./b";',
  ]);

  test("a change of unused or reordered imports is noted, not blocked", async () => {
    const { gate, found } = await staged(reordered, BASE, {
      records,
      symbols: [],
    });
    expect(gate.removedSymbols).toEqual([]);
    expect(gate.importOnlyRecords).toEqual([
      {
        sourceFile: "src/a.ts",
        symbol: "setup",
        requirementIds: ["REQ-a"],
        codeHash: fileCode(reordered, "src/a.ts", []).hash,
      },
    ]);
    expect(
      found.map((each) => [each.id, each.blocking, each.severity]),
    ).toEqual([["firm_edit_import_only_skipped", false, "info"]]);
    expect(found[0]).toMatchObject({
      files: ["src/a.ts"],
      category: "requirement",
      docs: ["docs/entity-schema.md"],
      evidence: {
        skipped: [
          { requirement: "REQ-a", sourceFile: "src/a.ts", symbol: "setup" },
        ],
      },
    });
    expect(found[0]?.message).toBe(
      "The change only reorders imports or adds or removes imports nothing uses in code that implements a firm requirement, so no review was asked for: setup in src/a.ts (REQ-a).",
    );
    expect(found[0]?.suggestion).toContain("Nothing to do.");
  });

  test("a swapped import that is used is blocked as any edit of the file", async () => {
    const { gate, found } = await staged(SWAPPED, BASE, {
      records,
      symbols: [],
    });
    expect(gate.importOnlyRecords).toEqual([]);
    expect(gate.removedSymbols).toHaveLength(1);
    expect(found.map((each) => each.id)).toEqual(["firm_edit_unreviewed"]);
    expect(found[0]?.message).toContain(
      "setup in src/a.ts (no review recorded)",
    );
  });

  test("a record whose file is unread or new is judged as removed", async () => {
    const gone = await staged(reordered, BASE, {
      records,
      symbols: [],
      input: { readChanged: () => undefined },
    });
    expect(gone.gate.importOnlyRecords).toEqual([]);
    expect(gone.gate.removedSymbols).toHaveLength(1);
    const added = await staged(reordered, BASE, {
      records,
      symbols: [],
      input: { readBase: () => undefined },
    });
    expect(added.gate.importOnlyRecords).toEqual([]);
    expect(added.gate.removedSymbols).toHaveLength(1);
  });

  test("a renamed file is named where it now is", async () => {
    const moved = { ...records[0], sourceFile: "src/new.ts" };
    const { gate, found } = await staged(reordered, BASE, {
      path: "src/new.ts",
      records: [moved as ExtractionResult],
      symbols: [],
      input: {
        sourceFiles: [
          {
            path: "src/new.ts",
            oldPath: "src/a.ts",
            status: "R",
            hunkRanges: [],
            content: reordered,
            diffText: "",
          },
        ] as StagedFile[],
        changedPaths: new Set([".kb/symbols.yaml", "src/new.ts"]),
        readBaseKnowledge: () => records,
        readBase: (name) => (name === "src/a.ts" ? BASE : DOCUMENT),
      },
    });
    expect(gate.importOnlyRecords?.map((each) => each.sourceFile)).toEqual([
      "src/new.ts",
    ]);
    expect(found.map((each) => each.message).join()).toContain(
      "setup in src/new.ts (REQ-a)",
    );
  });

  test("another language stays an edit", async () => {
    const { gate } = await staged(reordered, BASE, {
      records: [{ ...records[0], sourceFile: "src/a.py" } as ExtractionResult],
      symbols: [],
      path: "src/a.py",
    });
    expect(gate.removedSymbols).toHaveLength(1);
  });

  test("notes are sorted, and only for firm requirements left as they are", () => {
    const note = (
      extra: Partial<Parameters<typeof createFirmEditGateDiagnostics>[0]> = {},
    ) =>
      createFirmEditGateDiagnostics({
        symbolsByFile: new Map(),
        importOnlyRecords: [
          { sourceFile: "src/z.ts", symbol: "z", requirementIds: ["REQ-a"] },
          { sourceFile: "src/b.ts", symbol: "b", requirementIds: ["REQ-a"] },
          { sourceFile: "src/b.ts", symbol: "a", requirementIds: ["REQ-a"] },
        ],
        readContent: () => undefined,
        readRequirement: () => requirement,
        requirementChanged: () => false,
        readReceipt: () => undefined,
        ...extra,
      });
    const [found] = note();
    expect(found?.files).toEqual(["src/b.ts", "src/z.ts"]);
    expect(found?.message).toContain(
      "a in src/b.ts (REQ-a); b in src/b.ts (REQ-a); z in src/z.ts (REQ-a).",
    );
    const reversed = note({
      importOnlyRecords: [
        { sourceFile: "src/b.ts", symbol: "a", requirementIds: ["REQ-a"] },
        { sourceFile: "src/b.ts", symbol: "b", requirementIds: ["REQ-a"] },
        { sourceFile: "src/z.ts", symbol: "z", requirementIds: ["REQ-a"] },
      ],
    });
    expect(reversed[0]?.message).toBe(found?.message as string);
    expect(note({ readRequirement: () => undefined })).toEqual([]);
    expect(note({ requirementChanged: () => true })).toEqual([]);
    expect(note({ supersededBy: () => "REQ-b" })).toEqual([]);
    expect(
      note({
        readRequirement: () => ({
          ...requirement,
          firmness: "default",
          origin: undefined,
        }),
      }),
    ).toEqual([]);
  });
});
