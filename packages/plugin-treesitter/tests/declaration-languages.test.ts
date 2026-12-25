// executable_for TEST-source-analysis-v2-contract
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { validateSourceAnalysisResultV2 } from "@getkibi/plugin-sdk";

const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");
const extractor = createTreeSitterSymbolExtractor();

async function analyze(path: string, content: string) {
  const input = { path, content };
  const result = await extractor.analyze(input);
  assert.deepEqual(validateSourceAnalysisResultV2(result, input), result);
  return result;
}

async function read(path: string) {
  const content = await readFile(
    new URL(`./fixtures/${path}`, import.meta.url),
    "utf8",
  );
  return analyze(path, content);
}

function declared(result: Awaited<ReturnType<typeof analyze>>) {
  return result.symbols.map((item) => `${item.kind} ${item.qualifiedName}`);
}

function findings(result: Awaited<ReturnType<typeof analyze>>) {
  return result.diagnostics.map(
    (item) =>
      `${item.code.replace("TREESITTER_", "")}@${item.range?.startLine}`,
  );
}

describe("declarations of the languages read by name and position", () => {
  it("reads Dart types, accessors, constructors and top-level variables", async () => {
    const result = await read("dart/sample.dart");
    assert.deepEqual(declared(result), [
      "type Name",
      "type Callback",
      "variable limit",
      "variable counter",
      "variable other",
      "variable ext",
      "function top",
      "accessor title",
      "accessor title=",
      "function native",
      "class Greeter",
      "method Greeter.greet",
      "accessor Greeter.greeting",
      "class Walks",
      "method Walks.walk",
      "class User",
      "method User.User",
      "method User.named",
      "method User.constant",
      "method User.fromJson",
      "method User.redirect",
      "accessor User.greeting",
      "accessor User.greeting=",
      "method User.greet",
      "method User.create",
      "method User.operator+",
      "enum Color",
      "method Color.hex",
      "class StringX",
      "method StringX.shout",
      "accessor List<T>.twice",
      "class Id",
      "method Id.zero",
      "class Alias",
    ]);
    assert.deepEqual(findings(result), []);
  });

  it("reads Scala definitions, companions, givens and extension methods", async () => {
    const result = await read("scala/Sample.scala");
    assert.deepEqual(declared(result), [
      "class com.acme.app.InPackage",
      "type com.acme.Name",
      "variable com.acme.limit",
      "variable com.acme.counter",
      "variable com.acme.a",
      "variable com.acme.b",
      "variable com.acme.c",
      "variable com.acme.d",
      "variable com.acme.e",
      "variable com.acme.f",
      "variable com.acme.g",
      "variable com.acme.h",
      "function com.acme.top(Int)",
      "variable com.acme.ord",
      "interface com.acme.Greeter",
      "property com.acme.Greeter.greeting",
      "property com.acme.Greeter.mood",
      "method com.acme.Greeter.greet(String)",
      "type com.acme.Greeter.Out",
      "class com.acme.User",
      "property com.acme.User.id",
      "property com.acme.User.name",
      "property com.acme.User.greeting",
      "method com.acme.User.greet(String)",
      "method com.acme.User.greet(Int)",
      "method com.acme.User.+(User)",
      "method com.acme.User.zip(Int)(String)",
      "class com.acme.User.Inner",
      "method com.acme.User.Inner.x",
      "class com.acme.User$",
      "method com.acme.User$.apply()",
      "class com.acme.Plain",
      "property com.acme.Plain.a",
      "property com.acme.Plain.b",
      "method com.acme.Plain.this()",
      "enum com.acme.Color",
      "method com.acme.Color.hex",
      "method com.acme.String.shout",
      "method com.acme.Int.twice",
      "class com.acme.util",
      "method com.acme.util.u",
      "class com.acme.Main",
      "method com.acme.Main.main(Array[String])",
    ]);
    assert.deepEqual(findings(result), []);
  });
});

describe("what the declaration languages leave out", () => {
  it("reports no declaration local to a function body", async () => {
    const sources = {
      "a.dart": "void outer() { void inner() {} var v = 1; }\n",
      "a.scala": "def outer() = { class Local; def inner = 1; val v = 1 }\n",
    };
    for (const [path, content] of Object.entries(sources)) {
      const result = await analyze(path, content);
      assert.deepEqual(
        result.symbols.map((item) => item.name),
        ["outer"],
        path,
      );
    }
  });

  it("names nothing whose container error recovery lost", async () => {
    const result = await analyze(
      "Broken.dart",
      "class {\n  void lost() {}\n  return a;\n",
    );
    assert.equal(result.status, "partial");
    assert.deepEqual(declared(result), []);
  });

  it("keeps a declaration in column 0 next to a syntax error", async () => {
    const result = await analyze(
      "Broken.dart",
      "class {\nvoid kept() {}\n  return a;\n",
    );
    assert.equal(result.status, "partial");
    assert.deepEqual(declared(result), ["function kept"]);
  });

  it("spans a Dart function's body, not only its signature", async () => {
    const result = await analyze("a.dart", "int f() {\n  return 1;\n}\n");
    assert.deepEqual(
      result.symbols.map((item) => [item.startLine, item.endLine]),
      [[1, 3]],
    );
  });
});

describe("declarations that share a name", () => {
  async function declares(
    path: string,
    content: string,
    expected: readonly string[],
  ) {
    const result = await analyze(path, content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("keeps the members of unnamed Scala givens apart by the type each provides", async () => {
    await declares(
      "a.scala",
      "given Ordering[Int] with\n  def compare(x: Int, y: Int) = 0\ngiven Ordering[Long] with\n  def compare(x: Int, y: Int) = 0\n",
      [
        "method given Ordering[Int].compare(Int,Int)",
        "method given Ordering[Long].compare(Int,Int)",
      ],
    );
  });

  it("tells a Scala companion object from the opaque type it accompanies", async () => {
    await declares(
      "a.scala",
      "opaque type Id = Int\nobject Id:\n  def one = 1\n",
      ["type Id", "class Id$", "method Id$.one"],
    );
  });

  it("declares nothing for the members of a Scala structural type", async () => {
    await declares(
      "a.scala",
      "object A {\n  type R = AnyRef { def close(): Unit }\n  def close(): Unit = ()\n}\n",
      ["class A", "type A.R", "method A.close()"],
    );
  });

  it("keeps the members of unnamed Dart extensions apart by the whole type", async () => {
    await declares(
      "a.dart",
      "extension on List<int> { int sum() => 0; }\nextension on List<String> { int sum() => 1; }\n",
      ["method List<int>.sum", "method List<String>.sum"],
    );
  });

  it("declares nothing under a container the parser could not name", async () => {
    for (const [path, content] of [
      ["a.dart", "class {\n    int lost() => 1;\n}\n"],
      ["a.scala", "object {\n    def lost() = 1\n}\n"],
    ] as const) {
      const result = await analyze(path, content);
      assert.deepEqual(declared(result), [], content);
      assert.equal(result.status, "partial", content);
    }
  });

  it("reads a file of many Scala declarations in time", async () => {
    const content = `package p\n${Array.from({ length: 6000 }, (_, i) => `object O${i}\n`).join("")}`;
    const result = await analyze("a.scala", content);
    assert.equal(result.status, "ok");
    assert.equal(result.symbols.length, 6000);
  });
});
