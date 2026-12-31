import { describe, expect, test } from "bun:test";
import type { SourceFile } from "ts-morph";
import { collectGranularityCandidates } from "../src/symbols/ts-morph-granularity.js";
import {
  collectTsMorphIndex,
  findIndexedDeclaration,
} from "../src/symbols/ts-morph-index.js";
import { createTextProject } from "../src/symbols/ts-morph-runtime.js";

function parse(content: string): SourceFile {
  return createTextProject().createSourceFile("index-case.ts", content, {
    overwrite: true,
  });
}

const listed = (content: string, exportedOnly = false) =>
  collectTsMorphIndex(parse(content), { exportedOnly, strict: true }).map(
    (entry) =>
      `${entry.exported ? "" : "internal "}${entry.kind} ${entry.name}`,
  );

const NESTED = [
  "export function outer() {",
  "  function inner() {}",
  "  const callback = () => 1;",
  "  const data = 1;",
  "  const twice = () => 1;",
  "  function twice() {}",
  "  function () {}",
  "}",
  "export const arrow = () => {",
  "  function inArrow() {}",
  "};",
  "const wrapped = function () {",
  "  const deep = () => 1;",
  "};",
  "export const short = () => 1;",
  "export const size = 1;",
  "export declare function ambient(): void;",
].join("\n");

describe("collectTsMorphIndex", () => {
  test("lists uniquely named nested functions and callables as internal", () => {
    expect(listed(NESTED)).toStrictEqual([
      "function outer",
      "internal function outer.inner",
      "internal variable outer.callback",
      "function ambient",
      "variable arrow",
      "internal function arrow.inArrow",
      "internal variable wrapped",
      "internal variable wrapped.deep",
      "variable short",
      "variable size",
    ]);
  });

  test("lists no nested or unexported declaration when only exports are asked", () => {
    expect(listed(NESTED, true)).toStrictEqual([
      "function outer",
      "function ambient",
      "variable arrow",
      "variable short",
      "variable size",
    ]);
  });

  test("describes nested declarations like any other", () => {
    const entries = collectTsMorphIndex(
      parse(
        "function outer() {\n  function inner() {}\n  const callback = () => 1;\n}\n",
      ),
      { includeV2Fields: true, strict: true },
    );
    expect(entries.slice(1).map((entry) => entry.symbol)).toStrictEqual([
      {
        name: "outer.inner",
        kind: "function",
        startLine: 2,
        startColumn: 11,
        endLine: 2,
        endColumn: 21,
        qualifiedName: "outer.inner",
        containerName: "outer",
        nativeKind: "FunctionDeclaration",
        nameRange: {
          startLine: 2,
          startColumn: 11,
          endLine: 2,
          endColumn: 16,
        },
        exported: false,
      },
      {
        name: "outer.callback",
        kind: "variable",
        startLine: 3,
        startColumn: 8,
        endLine: 3,
        endColumn: 26,
        qualifiedName: "outer.callback",
        containerName: "outer",
        nativeKind: "VariableDeclaration",
        nameRange: {
          startLine: 3,
          startColumn: 8,
          endLine: 3,
          endColumn: 16,
        },
        callable: true,
        exported: false,
      },
    ]);
    expect(entries.slice(1).map((entry) => entry.containerName)).toStrictEqual([
      "outer",
      "outer",
    ]);
  });

  test("leaves out unexported declarations that have no name", () => {
    expect(listed("function () {}\nclass {}\nconst = 1;\n")).toStrictEqual([]);
  });

  test("a variable whose name cannot be read gets no nested declarations", () => {
    const real = parse("const holder = () => { function inner() {} };");
    const [statement] = real.getVariableStatements();
    const [declaration] = statement?.getDeclarations() ?? [];
    const broken = {
      getName: () => {
        throw new Error("no name");
      },
      getInitializer: () => declaration?.getInitializer(),
    };
    const source = {
      getLineAndColumnAtPos: (position: number) =>
        real.getLineAndColumnAtPos(position),
      getFunctions: () => [],
      getClasses: () => [],
      getInterfaces: () => [],
      getTypeAliases: () => [],
      getEnums: () => [],
      getVariableStatements: () => [
        { isExported: () => false, getDeclarations: () => [broken] },
      ],
    };
    expect(collectTsMorphIndex(source as unknown as SourceFile)).toStrictEqual(
      [],
    );
  });
});

describe("findIndexedDeclaration", () => {
  const found = (content: string, title: string) => {
    const match = findIndexedDeclaration(parse(content), title);
    return match && `${match.node.getKindName()}@${match.nameNode.getStart()}`;
  };

  test("takes the earliest of the exported declarations of a name", () => {
    expect(found("export const a = 1;\nexport function a() {}\n", "a")).toBe(
      "VariableDeclaration@13",
    );
  });

  test("finds an unexported declaration only when its title names one", () => {
    expect(found("function helper() {}", "helper")).toBe(
      "FunctionDeclaration@9",
    );
    expect(
      found("function helper() {}\nconst helper = 1;", "helper"),
    ).toBeUndefined();
  });

  test("reads an accessor pair from its first accessor", () => {
    expect(
      found("class C { get x() { return 1; } set x(v) {} }", "C.x"),
    ).toBeUndefined();
    expect(
      found("export class C { get x() { return 1; } set x(v) {} }", "C.x"),
    ).toStartWith("GetAccessor@");
  });

  test("resolves a bare member name, methods before properties", () => {
    const source = "class C { run() {} size = 1; }\nclass D { run = 1; }";
    expect(found(source, "run")).toStartWith("MethodDeclaration@");
    expect(found(source, "size")).toStartWith("PropertyDeclaration@");
  });

  test("resolves no bare name from a nested helper or a dotted title", () => {
    expect(
      found("function outer() { function inner() {} }", "inner"),
    ).toBeUndefined();
    // A dotted title is a qualified name, never a bare member name.
    expect(found("class C { 1.5() {} }", "1.5")).toBeUndefined();
  });

  test("a method of an unnamed class has no bare member name", () => {
    expect(found('export default class { "undefined.x"() {} }', "x")).toBe(
      undefined,
    );
  });
});

describe("granularity candidates of unnamed classes", () => {
  const names = (content: string) =>
    collectGranularityCandidates("src/a.ts", content).map(
      (candidate) => candidate.name,
    );

  test("a method name an unnamed and a named class share is not listed bare", () => {
    expect(
      names("export default class { foo() {} }\nexport class A { foo() {} }"),
    ).toStrictEqual(["A", "A.foo"]);
  });

  test("the only method of a name in an unnamed class is listed once", () => {
    expect(names("export default class { foo() {} }")).toStrictEqual(["foo"]);
  });
});
