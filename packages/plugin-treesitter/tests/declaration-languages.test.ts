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
      "method User.User.named",
      "method User.User.constant",
      "method User.User.fromJson",
      "method User.User.redirect",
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
      "method Id.Id.zero",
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

describe("Scala declarations in unusual places", () => {
  async function declares(content: string, expected: readonly string[]) {
    const result = await analyze("a.scala", content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("reads declarations named with operator characters", async () => {
    await declares(
      "class =!=[A]\nobject =!=\ntrait :: {\n  def size = 0\n}\nenum +++ { case ::(** : Int) }\npackage object ++ {}\n",
      [
        "class =!=",
        "class =!=$",
        "interface ::",
        "method ::.size",
        "enum +++",
        "class +++.::",
        "property +++.::.**",
        "class ++",
      ],
    );
    await declares(
      "object O {\n  val ++ = 1\n  var -- = 2\n  val :: : Int\n  var ** : Int\n  val a, +- = 1\n  val -+, b = 1\n  type & = Int\n  object ~\n  class C(val ^ : Int)\n}\n",
      [
        "class O",
        "property O.++",
        "property O.--",
        "property O.::",
        "property O.**",
        "property O.a",
        "property O.+-",
        "property O.-+",
        "property O.b",
        "type O.&",
        "class O.~",
        "class O.C",
        "property O.C.^",
      ],
    );
  });

  it("keeps a backquoted name with a dot or a dollar in one piece", async () => {
    await declares(
      "object `a.b` {\n  val `c$d` = 1\n}\nobject a {\n  object b\n}\n",
      ["class `a.b`", "property `a.b`.`c$d`", "class a", "class a.b"],
    );
  });

  it("takes the receiver of an extension from the list without using", async () => {
    await declares("extension (using Ord)(x: Int)\n  def f = x\n", [
      "method Int.f",
    ]);
    await declares("extension [A](using Order[A])(x: A)\n  def f = x\n", [
      "method A.f",
    ]);
    await declares("extension (using c: Ctx)(s: String)\n  def f = s\n", [
      "method String.f",
    ]);
  });

  it("keeps extensions that differ only in type-parameter bounds apart", async () => {
    await declares(
      "extension [A <: Int](x: List[A])\n  def f = 1\nextension [A <: String](x: List[A])\n  def f = 2\nextension [B](x: Set[B])\n  def g = 3\n",
      [
        "method [A<:Int]List[A].f",
        "method [A<:String]List[A].f",
        "method Set[B].g",
      ],
    );
  });

  it("declares nothing in an extension without a receiver, and keeps the rest", async () => {
    const result = await analyze(
      "a.scala",
      "extension (using Ord)\n  def f = 1\n\ndef g = 2\n",
    );
    assert.deepEqual(declared(result), ["function g"]);
  });

  it("reports an enum case with parameters as a class, and no plain case", async () => {
    await declares(
      "enum Shape:\n  case Circle(r: Double)\n  case Point extends Shape\n  case A, B\n",
      ["enum Shape", "class Shape.Circle", "property Shape.Circle.r"],
    );
  });

  it("marks a term that shares the name of a type beside it", async () => {
    await declares("type Tag[A] = Int\nlazy val Tag = 1\n", [
      "type Tag",
      "variable Tag$",
    ]);
    await declares("class E\ndef E(a: Int) = a\n", [
      "class E",
      "function E$(Int)",
    ]);
    await declares(
      "object O {\n  trait T\n  var T = 1\n  class C\n  given C: Show with\n    def show = 1\n}\n",
      [
        "class O",
        "interface O.T",
        "property O.T$",
        "class O.C",
        "property O.C$",
        "method O.C$.show",
      ],
    );
  });

  it("reports the members of every declaring body", async () => {
    await declares(
      "package p {\n  package object q { val a = 1 }\n  trait T { def b: Int }\n  class C { var c = 1 }\n  enum E { case X(d: Int); def e = 1 }\n  given Show with\n    def f = 1\n  extension (x: Int) def g = x\n}\n",
      [
        "class p.q",
        "property p.q.a",
        "interface p.T",
        "method p.T.b",
        "class p.C",
        "property p.C.c",
        "enum p.E",
        "class p.E.X",
        "property p.E.X.d",
        "method p.E.e",
        "method p.given Show.f",
        "method p.Int.g",
      ],
    );
  });

  it("declares nothing local to any expression", async () => {
    const bodies = [
      "x match { case 1 => val t = 2 }",
      "given Show[Int] = x match { case 1 => val t = 2; ??? }",
      "if a then\n    val t = 1",
      "for x <- xs do\n    val t = 1",
      "try { val t = 1 } finally { val u = 1 }",
      "while (a) { val t = 1 }",
      "new B { val t = 1 }",
      "xs.map { case x => val t = 1; t }",
      "{ val t = 1 }",
      "(x: Int) => { val t = 1 }",
      "if (a) { val t = 1 } else { val u = 1 }",
      "xs match\n    case Nil =>\n      val t = 1",
    ];
    for (const body of bodies) {
      const result = await analyze("a.scala", `object A {\n  ${body}\n}\n`);
      assert.deepEqual(
        declared(result).filter((item) => /\.[tu]$/.test(item)),
        [],
        body,
      );
    }
  });

  it("keeps a clean definition when the whole file is one syntax error", async () => {
    const result = await analyze("a.scala", "object C:\nelse\n");
    assert.equal(result.status, "partial");
    assert.deepEqual(declared(result), ["class C"]);
  });

  it("takes only the first parameter list of a case class as members", async () => {
    await declares(
      "case class B(x: Int)(y: Int)\nclass C(val a: Int)(val b: Int, c: Int)\n",
      ["class B", "property B.x", "class C", "property C.a", "property C.b"],
    );
  });

  it("reports the names a val or var pattern binds, and no value it refers to", async () => {
    await declares(
      "val Some(c) = x\nval h :: t = l\nval (a, (b, d)) = y\nvar Foo(e, Bar(f)) = z\nval p @ (q, r) = w\nval (s: Int, u) = v\nval Array(g, rest @ _*) = arr\nval Person(name = n) = m\nval (Red, `Blue`, i) = o\nval Color.Green = 1\n",
      [..."chtabdefpqrsug".split(""), "rest", "n", "i"].map(
        (name) => `variable ${name}`,
      ),
    );
  });
});

describe("Dart constructors, operators and headers", () => {
  async function declares(content: string, expected: readonly string[]) {
    const result = await analyze("a.dart", content);
    assert.deepEqual(declared(result), expected, content);
    assert.deepEqual(findings(result), [], content);
  }

  it("names an extension type without its type parameters or constructor", async () => {
    await declares("extension type Id._(int v) {\n  int get a => v;\n}\n", [
      "class Id",
      "method Id.Id._",
      "accessor Id.a",
    ]);
    await declares("extension type Box<T>(T v) {\n  void open() {}\n}\n", [
      "class Box",
      "method Box.open",
    ]);
    await declares("extension type const P.of(int v) implements int {}\n", [
      "class P",
      "method P.P.of",
    ]);
  });

  it("reports the named primary constructor of a class", async () => {
    await declares("class Q.named(int a);\n", ["class Q", "method Q.Q.named"]);
  });

  it("keeps a factory, a getter, both minus operators and bounded extensions apart", async () => {
    await declares(
      "class B {\n  B();\n  factory B.from() => B();\n  int get from => 1;\n  B operator -() => this;\n  B operator -(B o) => this;\n}\n",
      [
        "class B",
        "method B.B",
        "method B.B.from",
        "accessor B.from",
        "method B.unary-",
        "method B.operator-",
      ],
    );
    await declares(
      "extension<T extends num> on List<T> { int f() => 0; }\nextension<T extends String> on List<T> { int f() => 1; }\nextension<E> on Set<E> { int g() => 1; }\n",
      [
        "method <T extends num>List<T>.f",
        "method <T extends String>List<T>.f",
        "method Set<E>.g",
      ],
    );
  });

  it("declares nothing local to a block", async () => {
    await declares(
      "var f = () {\n  void g() {}\n};\nvoid h() {\n  switch (x) {\n    case 1:\n      void i() {}\n  }\n}\n",
      ["variable f", "function h"],
    );
  });
});
