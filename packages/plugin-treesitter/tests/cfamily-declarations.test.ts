// executable_for TEST-source-analysis-v2-contract
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateSourceAnalysisResultV2 } from "@getkibi/plugin-sdk";

const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");
const { inExternTemplate } = await import("../dist/declarations-cfamily.js");
const extractor = createTreeSitterSymbolExtractor();

async function analyze(path: string, content: string) {
  const input = { path, content };
  const result = await extractor.analyze(input);
  assert.deepEqual(validateSourceAnalysisResultV2(result, input), result);
  return result;
}

/** `kind locator` of every symbol, of a file read without a finding. */
async function declared(path: string, lines: readonly string[]) {
  const result = await analyze(path, `${lines.join("\n")}\n`);
  assert.deepEqual(result.diagnostics, []);
  return result.symbols.map((item) => `${item.kind} ${item.qualifiedName}`);
}

/** Where each symbol and its name stand. */
async function placed(path: string, content: string) {
  const result = await analyze(path, content);
  return result.symbols.map((item) => [
    item.name,
    item.startLine,
    item.endLine,
    `${item.nameRange?.startLine}:${item.nameRange?.startColumn}`,
    `${item.nameRange?.endLine}:${item.nameRange?.endColumn}`,
  ]);
}

describe("C++ declarations beside the tag queries", () => {
  it("reads types defined out of line, specialized, and unions", async () => {
    assert.deepEqual(
      await declared("a.cpp", [
        "namespace n {",
        "struct A::B { int x; };",
        "class A::C : public D {};",
        "enum A::E { x };",
        "union A::U { int i; };",
        "union V { int i; };",
        "struct A::B::Deep {};",
        "template <> struct S<int> {};",
        "template <class T> struct S<T*> {};",
        "template <> class N::R<int> {};",
        "struct A::Forward;",
        "struct { int y; } anonymous;",
        "}",
      ]),
      [
        "class struct.n.A.B",
        "class n.A.C",
        "enum enum.n.A.E",
        "class union.n.A.U",
        "class union.n.V",
        "class struct.n.A.B.Deep",
        "class struct.n.S<int>",
        "class struct.n.S<T*>",
        "class n.N.R<int>",
      ],
    );
  });

  it("reads a union once, wherever it is written", async () => {
    assert.deepEqual(
      await declared("a.cpp", [
        "union U { int i; } value;",
        "typedef union W { int i; } T;",
        "struct H { union Inner { int i; } field; };",
      ]),
      [
        "class union.U",
        "class union.W",
        "type typedef.T",
        "class struct.H",
        "class union.H.Inner",
      ],
    );
  });

  it("reads aliases, concepts and every typedef shape", async () => {
    assert.deepEqual(
      await declared("a.cpp", [
        "using X = int;",
        "template <class T> using V = T*;",
        "class K { using Item = int; typedef Item* Ptr; };",
        "template <class T> concept Small = true;",
        "typedef void (*Callback)(int);",
        "typedef int Table[4];",
        "typedef int (Signature)(int);",
        "typedef unsigned long uint64_t;",
        "typedef struct s *One, Two[2];",
        "using B::inherited;",
      ]),
      [
        "type typedef.X",
        "type typedef.V",
        "class K",
        "type typedef.K.Item",
        "type typedef.K.Ptr",
        "type Small",
        "type typedef.Callback",
        "type typedef.Table",
        "type typedef.Signature",
        "type typedef.uint64_t",
        "type typedef.One",
        "type typedef.Two",
      ],
    );
  });

  it("reads functions defined out of line, specialized or parenthesized", async () => {
    assert.deepEqual(
      await declared("a.cpp", [
        "void A::B::C::f() {}",
        "void A::B::C::D::g(int x) const {}",
        "A::B::~B() {}",
        "template <> void h<1>() {}",
        "template <> void A::i<int>(int) {}",
        "template <typename T> void A<T>::j() {}",
        "int (max)(int a) { return a; }",
        "int (*pointer)(int);",
      ]),
      [
        "function A.B.C.f()",
        "function A.B.C.D.g(int) const",
        "function A.B.~B()",
        "function h<1>()",
        "function A.i<int>(int)",
        "function A.j()",
        "function max(int)",
      ],
    );
  });

  it("reads names behind a calling convention or an array", async () => {
    assert.deepEqual(
      await declared("a.cpp", [
        "typedef void (__stdcall *Hook)(int);",
        "typedef int (__cdecl Sig)(int);",
        "typedef int size_t[4];",
        "int (__stdcall g)(int a) { return a; }",
        "typedef int *const Fixed;",
        "struct A { operator int*; };",
      ]),
      [
        "type typedef.Hook",
        "type typedef.Sig",
        "type typedef.size_t",
        "function g(int)",
        "type typedef.Fixed",
        "class struct.A",
      ],
    );
  });

  it("names a specialization by its template's name", async () => {
    const result = await analyze("a.cpp", "template <> void h<1>() {}\n");
    assert.deepEqual(
      result.symbols.map((item) => [item.name, item.qualifiedName]),
      [["h", "h<1>()"]],
    );
  });

  it("gives no alias for a declarator it cannot read", async () => {
    const result = await analyze("a.cpp", "typedef int (A::*Member)(int);\n");
    assert.deepEqual(result.symbols, []);
    assert.notDeepEqual(result.diagnostics, []);
  });

  it("reads conversion functions", async () => {
    assert.deepEqual(
      await declared("a.cpp", [
        "struct A {",
        "  operator int() const;",
        "  explicit operator bool() const { return true; }",
        "  operator const char*();",
        "  operator T<int>&();",
        "};",
        "B::operator bool() const { return true; }",
        "n::B::operator int*() {}",
      ]),
      [
        "class struct.A",
        "method A.operator int() const",
        "method A.operator bool() const",
        "method A.operator const char*()",
        "method A.operator T<int>&()",
        "function B.operator bool() const",
        "function n.B.operator int*()",
      ],
    );
  });

  it("leaves names declared inside a function body to the queries", async () => {
    assert.deepEqual(
      await declared("a.cpp", [
        "void f() {",
        "  using X = int;",
        "  typedef int (*P)(int);",
        "  union L { int i; };",
        "  struct A::B { int x; };",
        "}",
      ]),
      ["function f()"],
    );
  });

  // `T name(argument);` in a body reads as a function declaration too.
  it("lists no local that a function body builds with arguments", async () => {
    assert.deepEqual(
      await declared("a.cpp", [
        "void f() {",
        "  std::lock_guard<std::mutex> a(mutex);",
        "  Lock b(mu_), c(*this);",
        "  T d(x /* n */ * y);",
        "  T e(int(y));",
        "  T g(argv[1]);",
        "  T h(BIO_new(method()));",
        "  if (ok) { Lock i(mu); }",
        "  try { Lock p(mu); } catch (...) {}",
        "  T* q(r);",
        "  void* s(r);",
        "  static Lock t(mu);",
        "  public = 1;",
        "  Lock u(mu /* n */);",
        '  out: print("public:");',
        "  auto j = [&] { Lock k(mu); };",
        "}",
        "A::A() { Lock l(mu); }",
        "A::~A() { Lock m(mu); }",
        "struct B { B() { Lock n(mu); } };",
        "TEST(Suite, Name) { x.run(); Lock o(mu); }",
      ]),
      [
        "function f()",
        "function A.A()",
        "function A.~A()",
        "class struct.B",
        "method B.B()",
        "function TEST(Suite,Name)",
      ],
    );
  });

  it("lists a prototype in a function body that no variable could be", async () => {
    const prototypes = [
      "extern int a(k);",
      "void b(k);",
      "int c();",
      "int d(int x);",
      "int e(const T);",
      "int g(Key k);",
      "int h(Key*);",
      "int i(Key&);",
      "int j(struct S);",
      "int k(int (*call)(int));",
      "int m(...);",
      "int n(unsigned);",
      "int o(int x, other);",
      "int p(union U);",
      "int q(enum E);",
      "int r(class C);",
      "int s(/* none */);",
      "extern T* t(k);",
    ];
    assert.deepEqual(
      await declared("a.cpp", ["void f() {", ...prototypes, "}"]),
      [
        "function f()",
        "function a(k)",
        "function b(k)",
        "function c()",
        "function d(int)",
        "function e(const T)",
        "function g(Key)",
        "function h(Key*)",
        "function i(Key)",
        "function struct.j(struct S)",
        "function k",
        "function m(...)",
        "function n(unsigned)",
        "function o(int,other)",
        "function union.p(union U)",
        "function enum.q(enum E)",
        "enum enum.E",
        "function r(class C)",
        "class C",
        "function s()",
        "function t(k)",
      ],
    );
  });

  // A head that is only a macro call may open a namespace: a call alone, such
  // as `REGISTER(Foo);`, does not tell.
  it("tells the body of a macro head by a statement a namespace cannot hold", async () => {
    const lines = async (statement: string, head = "BEGIN_NS(x)") =>
      declared("a.cpp", [
        `${head} {`,
        "  Foo make(Bar);",
        `  ${statement}`,
        "}",
      ]);
    for (const statement of [
      "return;",
      "if (a) b();",
      "for (;;) {}",
      "for (int a : b) {}",
      "while (a) {}",
      "do {} while (a);",
      "switch (a) {}",
      "throw a;",
      "try {} catch (...) {}",
      "co_return;",
      "co_await a;",
      "a = b;",
      "a.b = c;",
      "a[0] = c;",
      "*a = c;",
      "++a;",
      "delete a;",
      "a.run();",
      "a->run();",
      "a.b().c();",
      "log() << a;",
      "LOG(INFO) << a;",
    ])
      assert.ok(
        !(await lines(statement)).includes("function make(Bar)"),
        statement,
      );
    for (const statement of [
      "REGISTER(Foo);",
      "DECLARE_FLAG(verbose);",
      "run();",
      "a + b;",
      "a;",
      "BENCHMARK(x)->Arg(1);",
      "BENCHMARK(x)->Arg(1)->Arg(2);",
      "REG(y).z = 2;",
      "REG(y)[0] = 2;",
      "int n = 0;",
      "Status Open(Options);",
      ";",
    ])
      assert.ok(
        (await lines(statement)).includes("function make(Bar)"),
        statement,
      );
    // A macro before the head is read as its type.
    assert.ok(
      (await lines("R(Foo);", "ABSL_BEGIN\nBEGIN(y)")).includes(
        "function make(Bar)",
      ),
    );
    // A qualified argument does not make the head a qualified name.
    assert.ok(
      (await lines("R(Foo);", "BEGIN_NS(a::b)")).includes("function make(Bar)"),
    );
  });

  it("lists no local of a gtest body, and of no other macro head by its name", async () => {
    const lines = async (head: string) =>
      (
        await declared("a.cpp", [`${head} {`, "  Lock lock(mu);", "}"])
      ).includes("function lock(mu)");
    for (const head of [
      "TEST(a, b)",
      "TEST_F(a, b)",
      "TEST_P(a, b)",
      "TYPED_TEST(a, b)",
      "TYPED_TEST_P(a, b)",
      "GTEST_TEST(a, b)",
      "GTEST_TEST_F(a, b)",
      "TEST(a, /* n */ b)",
      "ABSL_BEGIN\nTEST(a, b)",
    ])
      assert.ok(!(await lines(head)), head);
    for (const head of [
      "TEST(a)",
      "TEST(a, b, c)",
      "TEST(a /* , */)",
      "GTEST_TEST_P(a, b)",
      "MY_TEST(a, b)",
      "TEST_CASE(a, b)",
      "TYPED_TEST_SUITE(a, b)",
      "BEGIN_NS(a, b)",
    ])
      assert.ok(await lines(head), head);
  });

  it("keeps the members of a block that a macro opens inside a class", async () => {
    const block = [
      "  DECLARE_STRUCT(Inner) {",
      "    Foo make(Bar);",
      "    Status Open(Options);",
      "  };",
    ];
    for (const lines of [
      ["class Outer {", ...block, "  Foo last(Bar);", "};"],
      ["struct Outer {", ...block, "};"],
      ["union Outer {", ...block, "};"],
      ["struct Outer {", "#ifdef X", ...block, "#endif", "};"],
      ['extern "C" {', "struct Outer {", ...block, "};", "}"],
      ["template <class T> struct Outer {", ...block, "};"],
      ["struct Outer {", "public:", "  PUBLIC_API", ...block, "};"],
      ["struct {", ...block, "} outer;"],
    ])
      for (const file of ["a.cpp", "a.mm"]) {
        const { symbols } = await analyze(file, `${lines.join("\n")}\n`);
        for (const name of ["make(Bar)", "Open(Options)"])
          assert.ok(
            symbols.some((item) => item.qualifiedName?.endsWith(name)),
            `${file} ${lines.join(" ")}: ${name}`,
          );
      }
  });

  it("lists no local of a constructor, destructor or conversion of a class", async () => {
    const body = "{ Lock local(mu); }";
    for (const source of [
      `class A { A() ${body} ~A() ${body} operator bool() ${body} };`,
      `class GUID { GUID() ${body} API GUID(int a) ${body} };`,
      `class API_EXPORT GUID { explicit GUID(int a) : m(a) ${body} };`,
      `template <class T> struct V { V() ${body} template <class U> V(U u) ${body} };`,
      `template <> struct V<int> { V() ${body} };`,
      `struct O::I { I() ${body} };`,
      `struct O { struct I { I() ${body} }; };`,
      `union U { U() ${body} };`,
      `struct B { B() try : m(1) ${body} catch (...) ${body} };`,
      `O::I::I() ${body}\ntemplate <class T> V<T>::V() ${body}`,
      `struct N {\n#if A\n  template <class T> N(T t) ${body}\n#endif\n};`,
      `struct N {\n#if A\n#elif B\n  N() ${body}\n#else\n  N(int) ${body}\n#endif\n};`,
    ]) {
      const { symbols } = await analyze("a.cpp", `${source}\n`);
      assert.ok(!symbols.some((item) => item.name === "local"), source);
    }
  });

  it("lists no local of a function, whatever its head", async () => {
    for (const head of [
      "union MY_UNION one()",
      "enum MY_ENUM one()",
      "struct MY_T { int a; } one()",
      "int LOCK_ALL(x)",
      "MY_STR one()",
      "API_T& one()",
    ])
      assert.ok(
        !(await declared("a.cpp", [`${head} { Lock a(mu); }`])).includes(
          "function a(mu)",
        ),
        head,
      );
  });

  it("keeps a definition that stands in a body", async () => {
    assert.deepEqual(
      await declared("a.cpp", ["void f() {", "  int g(k) { return 0; }", "}"]),
      ["function f()", "function g(k)"],
    );
  });

  it("lists no local of a lambda outside a function", async () => {
    assert.deepEqual(
      await declared("a.cpp", ["auto g = [] { Lock a(mu); };"]),
      [],
    );
  });

  it("reports a parameter list it cannot read as partial", async () => {
    for (const name of ["a", "A_B"]) {
      const result = await analyze("a.cpp", `void f() { T ${name}(;); }\n`);
      assert.equal(result.status, "partial", name);
    }
  });

  // Broken text can leave no translation unit above a declaration.
  it("reads a file the grammar gives up on as partial", async () => {
    for (const source of [
      "T a(k); ;=::-> < [ ; , : ",
      'T a(k); donamespace ->@-> \\"] ',
      'ifT a(k);( enum  } \\" = ',
    ])
      assert.equal(
        (await analyze("a.cpp", `${source}\n`)).status,
        "partial",
        source,
      );
  });

  it("takes no `#if` condition for a statement", async () => {
    const result = await analyze(
      "a.cpp",
      "BEGIN_NS(x) {\n  Foo make(Bar);\n#if A << 2\n#endif\n}\n",
    );
    assert.ok(result.symbols.some((item) => item.name === "make"));
  });

  it("lists no local of a function-try-block", async () => {
    assert.deepEqual(
      await declared("a.cpp", [
        "void f() try { Lock a(mu); } catch (...) { Lock b(mu); }",
        "A::A() try : m(1) { Lock c(mu); } catch (...) {}",
        "struct B { B() try { { Lock d(mu); } } catch (...) {} };",
        "BENCH(S, N) try { Lock e(mu); } catch (...) {}",
      ]),
      [
        "function f()",
        "function A.A()",
        "class struct.B",
        "method B.B()",
        "function BENCH(S,N)",
      ],
    );
  });

  it("lists in a body what only a function can be written as", async () => {
    const functions = [
      "T a(k) noexcept;",
      "T b(k) const;",
      "T c(k) &&;",
      "T e(k) -> int;",
      "T g(k) throw();",
      "T h(k) override;",
      "T j(Bar(*)(int));",
      "T k(void (&)(T));",
      "T l(T (&)[3]);",
      "T m(int[]);",
      "T n(T[]);",
      "T o(int[3]);",
      "T p(T*);",
      "T q(T&&);",
      "T r(Bar(int));",
      "T s(int(int));",
      "T t(k)const;",
      "void u(k) [[x]];",
      "void v(k) __attribute__((x));",
      "T w(k) noexcept [[x]];",
    ];
    const { symbols } = await analyze(
      "a.cpp",
      `void f() {\n${functions.join("\n")}\n}\n`,
    );
    assert.deepEqual(
      symbols.slice(1).map((item) => item.name.split("(")[0]),
      [..."abceghjklmnopqrstuvw"],
    );
    // Each of these can be an argument, `Widget w(Widget());` among them.
    assert.deepEqual(
      await declared("a.cpp", [
        "void f() {",
        "  T a(argv[1]), b(x[1][2]), c(make()), d(int(y)), e(Widget());",
        "  Lock g(mu) /* n */;",
        "  Foo h(x) __attribute__((unused)), i(y) [[maybe_unused]];",
        "  Foo* j(x) [[a]] [[b]];",
        "  Foo k(x) /* n */ __attribute__((unused));",
        "}",
      ]),
      ["function f()"],
    );
  });

  // The grammar reads each of these heads as a function with a body.
  it("keeps the members of a class head or namespace read as a function", async () => {
    for (const [lines, member] of [
      [
        ["class API Foo : public Bar {", " public:", "  Status Add(k);", "};"],
        "Add",
      ],
      [["NS_BEGIN(a) {", "  Status Add(k);", "}"], "Add"],
      [
        ["class API_EXPORT Foo : public Bar {", "  Status Add(k);", "};"],
        "Add",
      ],
      [['extern "C" {', "  Status Add(k);", "}"], "Add"],
      // A head whose macro is not spelled as one.
      [["class Api Foo {", "  Status Add(k);", "};"], "Add"],
      [
        ["class Api Widget(Base) {", " public:", "  Status Add(k);", "};"],
        "Add",
      ],
      [
        ["class Api Widget(Base) {", " public :", "  Status Add(k);", "};"],
        "Add",
      ],
      [["struct API Widget(Base) {", "  Status Add(k);", "};"], "Add"],
      [["class API Widget(Base) {", "  Status Add(k);", "};"], "Add"],
    ] as const) {
      const result = await analyze("a.cpp", `${lines.join("\n")}\n`);
      assert.ok(
        result.symbols.some((item) => item.name === member),
        lines[0],
      );
    }
  });

  // `class API name() {` can be a class head whose macro was not read.
  it("keeps a name where the head of the body could be a class's", async () => {
    const result = await analyze(
      "a.cpp",
      "struct stat one() { Lock a(mu); }\nstruct FILE_INFO two() { Lock b(mu); }\n",
    );
    assert.deepEqual(
      result.symbols.map((item) => item.name),
      ["one", "two", "b"],
    );
  });

  it("lists every declaration of a C function body", async () => {
    for (const file of ["a.c", "a.m"]) {
      assert.deepEqual(
        await declared(file, [
          "void f(void) {",
          "  int a(other_t);",
          "  size_t b(FILE_t);",
          "  int *c(other_t);",
          "  LOCK d(mu);",
          "  STACK_OF(X)",
          "  e(other_t);",
          "  int",
          "  g(k);",
          // A call on its own is no declaration.
          "  UNUSED(x);",
          "  release(path);",
          // Read as one declaration with the macro, which lost its `;`.
          "  Py_END",
          "  drop(path);",
          "}",
        ]),
        ["f", "a", "b", "c", "d", "e", "g", "drop"].map(
          (name) => `function ${name}`,
        ),
        file,
      );
    }
    assert.deepEqual(
      await declared("a.cpp", ["void f() {", "  int a(other_t);", "}"]),
      ["function f()"],
    );
    // Only a parameter list ends with `...` after a name.
    assert.deepEqual(
      (await declared("a.cpp", ["void f() {", "  T a(k, ...);", "}"])).length,
      2,
    );
  });

  it("places each name, and the whole declaration", async () => {
    assert.deepEqual(
      await placed(
        "a.cpp",
        "struct A {\n  operator bool() const;\n};\ntemplate <> struct S<int> {};\nusing X =\n  int;\n",
      ),
      [
        ["A", 1, 3, "1:7", "1:8"],
        ["operator bool", 2, 2, "2:2", "2:15"],
        ["S", 4, 4, "4:19", "4:20"],
        ["X", 5, 6, "5:6", "5:7"],
      ],
    );
  });

  it("reads the same declarations with comments between the tokens", async () => {
    assert.deepEqual(
      await declared("a.cpp", [
        "struct /*a*/ A /*b*/ :: /*c*/ B /*d*/ { };",
        "using /*e*/ X /*f*/ = /*g*/ int;",
        "typedef /*h*/ void ( /*i*/ * /*j*/ Cb /*k*/ ) (int);",
        "void /*l*/ P /*m*/ :: /*n*/ Q::R::f /*o*/ () {}",
        "int ( /*p*/ g /*q*/ ) (void);",
      ]),
      [
        "class struct.A.B",
        "type typedef.X",
        "type typedef.Cb",
        "function P.Q.R.f()",
        "function g(void)",
      ],
    );
  });
});

describe("C declarations beside the tag queries", () => {
  it("reads unions, typedef shapes and parenthesized names", async () => {
    assert.deepEqual(
      await declared("a.c", [
        "union u { int i; };",
        "typedef void (*callback)(int);",
        "typedef struct s { int x; } S, *PS;",
        "int *(f)(void) { return 0; }",
        "void (g)(void);",
      ]),
      [
        "class union.u",
        "type typedef.callback",
        "class struct.s",
        "type typedef.S",
        "type typedef.PS",
        "function f",
        "function g",
      ],
    );
  });
});

describe("one locator for one declaration", () => {
  it("points a forward declaration's locator at the definition", async () => {
    const source =
      "class A {\n  class B;\n  class Only;\n};\nclass A::B {\n  int x;\n};\n";
    const result = await analyze("a.cpp", source);
    assert.deepEqual(result.diagnostics, []);
    assert.deepEqual(
      result.symbols.map((item) => [
        item.qualifiedName,
        item.nameRange?.startLine,
      ]),
      [
        ["A", 1],
        ["A.Only", 3],
        ["A.B", 5],
      ],
    );
  });

  it("points a member's locator at its definition out of line", async () => {
    const result = await analyze(
      "a.cpp",
      "class O::P::I {\n  void f();\n  ~I();\n};\nvoid O::P::I::f() {}\nO::P::I::~I() {}\n",
    );
    assert.deepEqual(result.diagnostics, []);
    assert.deepEqual(
      result.symbols.map((item) => [
        item.kind,
        item.qualifiedName,
        item.nameRange?.startLine,
      ]),
      [
        ["class", "O.P.I", 1],
        ["method", "O.P.I.f()", 5],
        ["method", "O.P.I.~I()", 6],
      ],
    );
  });

  it("keeps the queried locator and suffixes only the added one", async () => {
    const result = await analyze(
      "a.cpp",
      "typedef struct s X;\nusing X = int;\n",
    );
    assert.deepEqual(
      result.symbols.map((item) => item.qualifiedName),
      ["typedef.X", "typedef.X@2:6"],
    );
    assert.deepEqual(
      result.diagnostics.map((item) => item.code),
      ["TREESITTER_LOCATOR_COLLISION"],
    );
  });

  it("suffixes every one of two added declarations", async () => {
    const result = await analyze("a.cpp", "using X = int;\nusing X = long;\n");
    assert.deepEqual(
      result.symbols.map((item) => item.qualifiedName),
      ["typedef.X@1:6", "typedef.X@2:6"],
    );
  });

  it("does not take a definition's place for a second definition", async () => {
    const result = await analyze(
      "a.cpp",
      "class A { class B {}; };\nclass A::B {};\n",
    );
    assert.deepEqual(
      result.symbols.map((item) => item.qualifiedName),
      ["A", "A.B", "A.B@2:9"],
    );
  });

  it("joins two forward declarations with the definition", async () => {
    const result = await analyze(
      "a.cpp",
      "class A { class B; class B; };\nclass A::B {};\n",
    );
    assert.deepEqual(
      result.symbols.map((item) => item.qualifiedName),
      ["A", "A.B"],
    );
  });
});

/** `locator: clause lines` of every symbol whose two parts are apart. */
async function parted(path: string, content: string) {
  const result = await analyze(path, content);
  return result.symbols.flatMap((item) =>
    item.apart
      ? [
          `${item.qualifiedName}: ${item.clauses
            ?.map((part) => `${part.startLine}-${part.endLine}`)
            .join(" ")}`,
        ]
      : [],
  );
}

describe("one declaration written in two places", () => {
  it("has the lines of the member's declaration and of its definition", async () => {
    const source = [
      "class A {",
      "  void f(int v = 1);",
      "  virtual void g();",
      "  class B;",
      "  int size;",
      "};",
      "class A::B {};",
      "void A::f(int v) {}",
      "void A::g() {}",
      "",
    ].join("\n");
    assert.deepEqual(await parted("a.cpp", source), [
      "A.B: 4-4 7-7",
      "A.f(int): 2-2 8-8",
      "A.g(): 3-3 9-9",
    ]);
  });

  it("has every prototype of a function", async () => {
    const source = "void g(void);\nint x;\nvoid g(void);\nvoid g(void) {}\n";
    assert.deepEqual(await parted("a.c", source), ["g: 1-1 3-3 4-4"]);
  });

  it("is one span when the two share a line", async () => {
    assert.deepEqual(
      await parted("a.cpp", "class A { void f(); }; void A::f() {}\n"),
      [],
    );
  });
});

describe("one spelling for a locator", () => {
  const locators = async (lines: readonly string[]) =>
    (await analyze("a.cpp", `${lines.join("\n")}\n`)).symbols.map(
      (item) => item.qualifiedName,
    );

  it("leaves comments and spacing out of scopes and conversions", async () => {
    assert.deepEqual(
      await locators([
        "void M<K *,  V>::g() {}",
        "void M<K *,",
        "  V>::h() {}",
        "template <> struct S<T /* e */, Ts...> { using X = int; };",
        "struct A { operator /*c*/ const char*() const; };",
        "namespace p /*c*/ :: q { using Y = int; }",
      ]),
      [
        "M<K*,V>.g()",
        "M<K*,V>.h()",
        "struct.S<T,Ts...>",
        "typedef.S<T,Ts...>.X",
        "struct.A",
        "A.operator const char*() const",
        "typedef.p.q.Y",
      ],
    );
  });

  it("leaves out the spaces only the layout put in an argument", async () => {
    assert.deepEqual(
      await locators([
        "template <class T> struct S<decltype(",
        "  f( T{ } ) ), T> {};",
        "template <class... Ts> void Q<Ts ...>::g() {}",
      ]),
      ["struct.S<decltype(f(T{})),T>", "Q.g()"],
    );
  });

  it("gives a primary template's member the member's own locator", async () => {
    assert.deepEqual(
      await locators([
        "template <class T> struct Box { void put(T); void get(T*); };",
        "template <class T> void Box<T>::put(T) {}",
        "template <class U> void Box<U>::get(U *) {}",
        "template <class T, int N> void Array<T, N>::fill(T) {}",
        "template <class... Ts> void Pack<Ts...>::take() {}",
      ]),
      [
        "struct.Box",
        "Box.put(T)",
        "Box.get(T*)",
        "Array.fill(T)",
        "Pack.take()",
      ],
    );
  });

  it("keeps a specialization apart", async () => {
    assert.deepEqual(
      await locators([
        "template <class T> void Box<T*>::put(T) {}",
        "template <class T, class U> void Pair<U, T>::swap() {}",
        "template <> void Box<int>::put(int) {}",
      ]),
      ["Box<T*>.put(T)", "Pair<U,T>.swap()", "Box<int>.put(int)"],
    );
  });

  it("keeps the words that comments stand between", async () => {
    assert.deepEqual(
      await locators([
        "struct A { operator /* a b */ const/* c */char*() const; };",
        "struct B { operator // to a number",
        "  int() const; };",
        "struct C { friend void (helper)() {} };",
      ]),
      [
        "struct.A",
        "A.operator const char*() const",
        "struct.B",
        "B.operator int() const",
        "struct.C",
        "C.helper()",
      ],
    );
  });

  it("joins a definition to a declaration whose locator has a comment", async () => {
    assert.deepEqual(
      await locators([
        "template <class K> struct A { void f(std:: /*s*/ string, K); };",
        "template <class K> void A<K>::f(std::string, K) {}",
        "struct P::/*s*/",
        "  I { template <class T> struct J { void g(T); }; };",
        "template <class T> void P::I::J<T>::g(T) {}",
      ]),
      [
        "struct.A",
        "A.f(std::/*s*/ string,K)",
        "struct.P.I",
        "struct.P./*s*/\n  I.J",
        "P./*s*/\n  I.J.g(T)",
      ],
    );
  });

  it("reads nothing from an instantiation or a friend's redeclaration", async () => {
    assert.deepEqual(
      await locators([
        "template void g<int>(int);",
        "template Box<long>::Box();",
        "struct S {",
        "  friend void swap<>(S&, S&);",
        "  friend void helper() {}",
        "};",
      ]),
      ["struct.S", "S.helper()"],
    );
  });

  it("reads no function from a pointer to a member", async () => {
    assert.deepEqual(
      await locators([
        "template <void (C::*on)()> class N {};",
        "template <class R, class C, R (C::*method)()> struct A {};",
      ]),
      ["N", "struct.A"],
    );
  });

  it("keeps a variadic primary's specializations apart", async () => {
    assert.deepEqual(
      await locators([
        "template <class... Ts> struct S;",
        "template <class A> struct S<A> { using X = int; void f(); };",
        "template <class A, class B> struct S<A, B> { using X = long; };",
        "template <class A> void S<A>::f() {}",
        "template <class... Ts> struct P { void g(); };",
        "template <class... Ts> void P<Ts...>::g() {}",
      ]),
      [
        "struct.S<A>",
        "typedef.S<A>.X",
        "struct.S<A,B>",
        "typedef.S<A,B>.X",
        "S<A>.f()",
        "struct.P",
        "P.g()",
      ],
    );
  });

  it("finds a specialization written by a qualified name", async () => {
    assert.deepEqual(
      await locators([
        "template <class T> struct n::Q<T> {};",
        "template <class T> void n::Q<T>::g() {}",
        "template <class T> void Q<T>::h() {}",
      ]),
      ["struct.n.Q<T>", "n.Q<T>.g()", "Q.h()"],
    );
  });

  it("tells apart specializations of one name in two scopes", async () => {
    assert.deepEqual(
      await locators([
        "namespace other { template <class A> struct Traits<A> {}; }",
        "namespace a::b { template <class A> struct Deep<A> {}; }",
        "template <class A> void Traits<A>::f() {}",
        "template <class A> void a::b::Deep<A>::g() {}",
      ]),
      [
        "struct.other.Traits<A>",
        "struct.a.b.Deep<A>",
        "Traits.f()",
        "a.b.Deep<A>.g()",
      ],
    );
  });

  it("reads past an extern template, which declares nothing", async () => {
    assert.deepEqual(
      await declared("a.cpp", [
        "extern template void g<char>(char);",
        "  extern  template class Box<int>;",
        "extern template void Box<int>::put(",
        "  int);",
        "using X = int;",
      ]),
      ["type typedef.X"],
    );
    const kept = await analyze(
      "a.cpp",
      "extern template A& A::operator<<(const char& v);\n",
    );
    assert.deepEqual(
      kept.symbols.map((item) => item.qualifiedName),
      ["A.operator<<(const char&)"],
    );
  });

  it("blanks only a statement that starts its line, in place", async () => {
    const after = await analyze(
      "a.cpp",
      "extern template void g<char>(char); using X = int;\n",
    );
    assert.equal(after.symbols[0]?.nameRange?.startColumn, 42);
    const inside = await analyze(
      "a.cpp",
      "using Y = int; extern template void g<char>(char);\n",
    );
    assert.equal(inside.status, "partial");
  });

  it("adds nothing for a declaration of an extern template statement", async () => {
    for (const statement of [
      "extern template void* make<long>(void*);",
      "extern template void* make<int>(void*)\nnoexcept;",
      "extern /* why */ template\n  // and\n  void* make<char>(void*);",
      "namespace n {\nextern template void* make<long>(void*);\n}",
      "extern template void* \\\nmake<long>(void*);",
      "extern \\\ntemplate void* make<long>(void*);",
      "extern \\\r\ntemplate void* \\\r\nmake<long>(void*);",
      // First on its line is a start too: a macro written with no `;` often
      // stands on the line before, and it does not end a statement.
      "BEGIN_NAMESPACE\nextern template void* make<long>(void*);",
      "__extension__ extern template void* make<long>(void*);",
      "int a; __extension__  extern template void* make<long>(void*);",
    ])
      assert.deepEqual(await locators([statement]), [], statement);
  });

  it("keeps what follows a macro, a comment or a literal naming the words", async () => {
    const macro = ["#define EXTERN_V(T) \\", "  extern template class V<T>"];
    const comment = [
      `/* ${"x".repeat(100)}`,
      " extern template",
      `${"x".repeat(3_000)} */`,
    ];
    for (const before of [
      macro,
      macro.map((line) => `${line}\r`),
      comment,
      ['static const char* S = "extern template";'],
      ['static const char* R_ = R"(', "extern template", ')";'],
    ])
      for (const [path, declaration, locator] of [
        ["a.cpp", "using Items = int;", "type typedef.Items"],
        [
          "a.cpp",
          "struct Outer::Inner { int n; };",
          "class struct.Outer.Inner",
        ],
        ["a.cpp", "template <class T> concept C = true;", "type C"],
        ["a.cpp", "typedef void (*Callback)(int);", "type typedef.Callback"],
        ["a.cpp", "union U { int i; };", "class union.U"],
        ["a.cpp", "template <> struct Slot<int> {};", "class struct.Slot<int>"],
        ["a.c", "typedef int *ptr_t;", "type typedef.ptr_t"],
      ] as const) {
        const result = await analyze(
          path,
          `${[...before, declaration].join("\n")}\n`,
        );
        assert.ok(
          result.symbols.some(
            (item) => `${item.kind} ${item.qualifiedName}` === locator,
          ),
          `${before.join("\n")} before ${declaration}`,
        );
      }
  });

  it("reads no comment, literal or directive as the words", () => {
    const stands = (content: string) => {
      const inside = inExternTemplate(content);
      return [...content].some((_, index) => inside(index));
    };
    const blanks = " \t\f\v";
    for (const content of [
      `// \\${blanks}\r\nextern template x`,
      `s = "a \\${blanks}\nextern template x"`,
      `s = 'a \\${blanks}\nextern template x'`,
      's = "a \\\nextern template x"',
      "s = 'a \\\nextern template x'",
      `#define A \\${blanks}\n  extern template x`,
      's = "\\t extern template x"',
      "s = '\\t extern template x'",
      's = "extern template x',
      "s = 'extern template x",
      "s = 'x extern template x'",
      's = uR"(a " extern template x)"',
      's = UR"(a " extern template x)"',
      's = LR"(a " extern template x)"',
      's = R"(\nextern template x',
      'extern "C" template',
      "\v#define A extern template x",
      // Unclosed at the end of the file, or carried on by a backslash, with
      // the words first on their line.
      "/*\nextern template x",
      's = "a \\\nextern template x',
      "s = 'a \\\nextern template x",
      's = "\\t\\\nextern template x"',
      "s = '\\t\\\nextern template x'",
      "\v#define A \\\nextern template x",
    ])
      assert.ok(!stands(content), JSON.stringify(content));
    // A raw string ends at its own closing form, and the statement after it
    // is read.
    for (const prefix of ["", "u", "U", "L", "u8"])
      for (const delimiter of ["", "d"]) {
        const raw = `s = ${prefix}R"${delimiter}(a"\nextern template x\n)${delimiter}";\n`;
        const inside = inExternTemplate(`${raw}extern template y;`);
        assert.ok(![...raw].some((_, index) => inside(index)), raw);
        assert.ok(inside(raw.length), raw);
      }
    for (const content of [
      "extern // why\ntemplate x",
      "#define A 1\nextern template x",
      "n = 1'000'000; extern template x",
      "n = 10'000; extern template x",
    ])
      assert.ok(stands(content), JSON.stringify(content));
    // Places are those of the file, whatever stood before them.
    const content =
      "#define LONG_NAME 1\nint \\\nz;\nint a; extern template x;\nint b;";
    const inside = inExternTemplate(content);
    assert.equal(
      [...content].map((one, index) => (inside(index) ? "~" : one)).join(""),
      "#define LONG_NAME 1\nint \\\nz;\nint a; ~~~~~~~~~~~~~~~~~;\nint b;",
    );
  });

  it("keeps what follows a macro call holding an extern template", async () => {
    for (const call of [
      "ABSL_X(extern template class V<int>)",
      "ABSL_X(\n  extern template class V<int>\n)",
    ]) {
      const result = await analyze("a.cpp", `${call}\nusing Kept = int;\n`);
      assert.deepEqual(
        result.symbols.map((item) => item.qualifiedName),
        ["typedef.Kept"],
        call,
      );
    }
  });

  it("judges a statement by the text since the one before it", () => {
    const at = (before: string) =>
      inExternTemplate(`${before} name`)(before.length + 1);
    for (const inside of [
      "extern template void*",
      "extern template void f(int)\nnoexcept",
      "int a;\nextern /* ; */ template // }\n  void*",
      "#define A 1\nextern template",
      "extern/* */template void",
      "extern \\\ntemplate void",
      "extern \\ \t\f\v\ntemplate void",
      "extern \\\r\ntemplate void",
      "  extern template void f(T (*g)(int),",
      "extern template void f(char c = '#',",
      `extern template ${" ".repeat(2_000)}`,
      "int n = 1'000; extern template void f(char c = ';',",
      "extern template void f(int n = 1'000, char c = ';',",
      'extern template void f(const char* s = "a;\\"b}",',
      'extern template void f(const char* s = R"x(;)")x",',
      "// '\nextern template void",
    ])
      assert.ok(at(inside), inside);
    for (const outside of [
      "extern template class V<int>;",
      "extern template class V<int> {",
      "namespace n { extern template class V<int>; }",
      "#define D extern template",
      "  #define D extern template\nvoid",
      "// extern template\nvoid",
      "/* extern template */ void",
      "int externtemplate",
      "extern templates",
      "xextern template",
      "extern template void f(Box b = {",
      "ABSL_X(\nextern template void f(int)\n)",
      "ABSL_X(extern template class V<int>)",
      "ABSL_X(extern template class V<int>)",
      "ABSL_X(\n  extern template class V<int>\n)\n",
      "int i = sizeof(extern template",
      "#define A \\\n  extern template",
      "#define A \\\r\n  extern template",
      "#define A \\ \n  extern template",
      "#define A \\\n \\\n  extern template",
      "#define A /* one\ntwo */ extern template",
      "  %: define A extern template",
      `/* ${"x".repeat(2_000)} extern template ${"x".repeat(3_000)} */`,
      "// \\\nextern template",
      "// \\\r\nextern template",
      "/* extern template",
      'const char* s = "extern template",',
      "const char c = 'extern template',",
      'auto s = R"(extern template)",',
      'auto s = u8R"d(x)" extern template )d",',
      'auto s = R"(\nextern template\n)",',
      'auto s = "a \\\nextern template",',
      'auto s = "a \\ \r\nextern template",',
    ])
      assert.ok(!at(outside), outside);
  });

  // Node's engine reads these as written, where Bun's may step around a slow
  // pattern: a look back from every place in a long run is quadratic.
  it("reads long comments, runs of space and unended statements in one pass", () => {
    const inputs = [
      `// ${"x".repeat(300_000)}\n`,
      `/* ${"x".repeat(300_000)} */`,
      " ".repeat(300_000),
      "\n".repeat(300_000),
      `extern${" ".repeat(300_000)}x`,
      `extern${"\n".repeat(300_000)}x`,
      `${" ".repeat(300_000)}__extension__${" ".repeat(300_000)}extern x`,
      `\\${" ".repeat(300_000)}x`,
      "extern template int x\n".repeat(20_000),
      "extern template void f(\n".repeat(20_000),
    ];
    const startedAt = performance.now();
    for (const content of inputs) inExternTemplate(content)(content.length - 1);
    // Quadratic reading takes minutes on these.
    assert.ok(performance.now() - startedAt < 8_000);
  });

  it("reads a parenthesized qualified name", async () => {
    assert.deepEqual(
      await locators([
        "void (A::parenthesized)() {}",
        "int (::max)(int a) { return a; }",
      ]),
      ["A.parenthesized()", "max(int)"],
    );
  });
});

describe("C# declarations beside the tag queries", () => {
  it("reads enums, delegates, events and indexers", async () => {
    assert.deepEqual(
      await declared("a.cs", [
        "namespace N {",
        "  public enum E : byte { a }",
        "  delegate void D(int x);",
        "  class C {",
        "    public enum Inner { a }",
        "    public delegate int Make<T>(T x);",
        "    public event System.EventHandler One, Two;",
        "    public event System.EventHandler Added { add { } remove { } }",
        "    public int this[int i] => i;",
        "    public int this[ref string s, [A] int i] => i;",
        "    public int this[params long[] xs] => 0;",
        "  }",
        "}",
      ]),
      [
        "enum N.E",
        "type N.D",
        "class N.C",
        "enum N.C.Inner",
        "type N.C.Make<T>",
        "property N.C.One",
        "property N.C.Two",
        "property N.C.Added",
        "property N.C.this[int]",
        "property N.C.this[ref string,int]",
        "property N.C.this[params long[]]",
      ],
    );
  });

  it("tells a generic delegate and an explicit member apart by name", async () => {
    assert.deepEqual(
      await declared("a.cs", [
        "delegate void Handler();",
        "delegate void Handler<T>(T x);",
        "class C : IFoo, IList {",
        "  public event System.Action Done;",
        "  event System.Action IFoo.Done { add {} remove {} }",
        "  public int this[int i] => i;",
        "  int IList.this[int i] => i;",
        "}",
      ]),
      [
        "type Handler",
        "type Handler<T>",
        "class C",
        "property C.Done",
        "property C.IFoo.Done",
        "property C.this[int]",
        "property C.IList.this[int]",
      ],
    );
  });

  it("reads operators and conversions, each by its parameters", async () => {
    assert.deepEqual(
      await declared("a.cs", [
        "class C {",
        "  public static bool operator ==(C a, C b) => true;",
        "  public static C operator +(C a, C b) { return a; }",
        "  public static C operator +(C a, int b) => a;",
        "  public static C operator checked -(C a) => a;",
        "  public static bool operator true(C a) => true;",
        "  public static implicit operator int(C c) => 0;",
        "  public static explicit operator C(int c) => null;",
        "  public static explicit operator checked long(C c) => 0;",
        "}",
      ]),
      [
        "class C",
        "method C.operator==(C,C)",
        "method C.operator+(C,C)",
        "method C.operator+(C,int)",
        "method C.operator checked -(C)",
        "method C.operator true(C)",
        "method C.operator int(C)",
        "method C.operator C(int)",
        "method C.operator checked long(C)",
      ],
    );
  });

  it("places an operator's name from the word operator", async () => {
    assert.deepEqual(
      await placed(
        "a.cs",
        "class C {\n  public static C operator +(C a) => a;\n  public int this[int i] => i;\n}\n",
      ),
      [
        ["C", 1, 4, "1:6", "1:7"],
        ["operator+", 2, 2, "2:18", "2:28"],
        ["this", 3, 3, "3:13", "3:17"],
      ],
    );
  });
});

describe("a forward declaration and the class it names", () => {
  /** `locator first-last` with the lines of each place, and the status. */
  async function read(...lines: string[]) {
    const result = await analyze("a.cpp", `${lines.join("\n")}\n`);
    return [
      result.status,
      ...result.symbols.map((item) => {
        const places = item.clauses?.map(({ startLine }) => startLine);
        return `${item.qualifiedName} ${item.startLine}-${item.endLine}${places ? ` at ${places.join(",")}` : ""}`;
      }),
    ];
  }

  it("are one symbol, with the lines of each and none between", async () => {
    for (const [source, symbol] of [
      [["class Foo;", "int x();", "class Foo {};"], "Foo 1-3 at 1,3"],
      [["class Foo {};", "int x();", "class Foo;"], "Foo 1-3 at 1,3"],
      [["class Foo;", "int x();", "class Foo;"], "Foo 1-3 at 1,3"],
      [
        ["enum class E : int;", "int x();", "enum class E : int { A };"],
        "enum.E 1-3 at 1,3",
      ],
      [
        [
          "template <class T> class V;",
          "int x();",
          "template <class T> class V {};",
        ],
        "V 1-3 at 1,3",
      ],
    ] as const)
      assert.deepEqual(
        (await read(...source)).sort(),
        [symbol, "ok", "x() 2-2"].sort(),
        source[0],
      );
    // Each branch of an `#if` is a place of its own.
    assert.deepEqual(
      (await read("class Foo {};", "#ifdef W", "class Foo;", "#endif")).slice(
        1,
      ),
      ["Foo 1-3 at 1,3"],
    );
    // A friend declaration is no symbol, and a struct's forward one neither.
    assert.deepEqual(
      await read(
        "class Foo;",
        "class Bar { friend class Foo; };",
        "class Foo {};",
      ),
      ["ok", "Bar 2-2", "Foo 1-3 at 1,3"],
    );
    assert.deepEqual(await read("struct S;", "struct S {};"), [
      "ok",
      "struct.S 2-2",
    ]);
  });

  it("joins them in each namespace", async () => {
    assert.deepEqual(
      await read(
        "namespace n { class Foo; class Foo; }",
        "namespace n { class Foo {}; }",
        "class Foo;",
      ),
      ["ok", "n.Foo 1-2 at 1,2", "Foo 3-3"],
    );
  });

  it("stays apart from another type, and from another use of the name", async () => {
    // The locator of a `struct` says so, and a `class` does not.
    assert.deepEqual(await read("class Foo;", "struct Foo {};"), [
      "ok",
      "Foo 1-1",
      "struct.Foo 2-2",
    ]);
    for (const source of [
      ["class Foo;", "class Foo {};", "class Foo {};"],
      ["namespace { class Foo; }", "class Foo {};"],
      ["class Foo {};", "void f() { class Foo; }"],
    ]) {
      const [status, ...symbols] = await read(...source);
      assert.equal(status, "partial", source[0]);
      assert.ok(
        symbols.filter((symbol) => /^Foo@\d+:\d+ /.test(String(symbol)))
          .length > 1,
        source[1],
      );
    }
  });

  it("keeps a class apart from a function or a specialization of its name", async () => {
    assert.deepEqual(await read("class Foo {};", "Foo* Foo();"), [
      "ok",
      "Foo 1-1",
      "Foo() 2-2",
    ]);
    assert.deepEqual(
      await read("template <class T> class S;", "template <> class S<int> {};"),
      ["ok", "S 1-1", "S<int> 2-2"],
    );
  });

  it("takes a statement that is only the type for a forward declaration", async () => {
    for (const forward of [
      "class Foo;",
      "static class Foo;",
      'extern "C" { class Foo; }',
      "#ifdef W\nclass Foo;\n#endif",
    ]) {
      const [, ...symbols] = await read(forward, "class Foo {};");
      assert.equal(symbols.length, 1, `${forward}: ${symbols}`);
      assert.match(String(symbols[0]), /^Foo \d-\d at /, forward);
    }
    assert.deepEqual(await read("struct X { class B; int i; class B {}; };"), [
      "ok",
      "struct.X 1-1",
      "X.B 1-1",
    ]);
  });

  it("lists no use of a type that the file declares", async () => {
    for (const use of [
      "std::vector<class Foo> g_list;",
      "class Foo x;",
      "class Foo *p;",
      "int z = sizeof(class Foo);",
    ])
      assert.deepEqual(
        await read("class Foo {};", "int x();", use),
        ["ok", "Foo 1-1", "x() 2-2"],
        use,
      );
    // Declared in a scope around it, also only forward.
    assert.deepEqual(
      await read("class Foo;", "namespace n { std::vector<class Foo> g; }"),
      ["ok", "Foo 1-1"],
    );
    assert.deepEqual(
      await read("union __packed U { int a; };", "void f() { union U u; }"),
      ["ok", "union.U 1-1", "f() 2-2"],
    );
    assert.deepEqual(
      await read("union U { int a; };", "union U g;", "union U *p;"),
      ["ok", "union.U 1-1"],
    );
  });

  it("keeps a use where the file declares no such type there", async () => {
    assert.deepEqual(await read("union U u;"), ["ok", "union.U 1-1"]);
    assert.deepEqual(await read("std::vector<class Foo> g;"), [
      "ok",
      "Foo 1-1",
    ]);
    // Declared in another namespace.
    assert.deepEqual(
      await read("namespace a { class Foo {}; }", "class Foo x;"),
      ["ok", "a.Foo 1-1", "Foo 2-2"],
    );
  });

  it("joins nothing that is in a disabled branch", async () => {
    assert.deepEqual(
      await read("class Foo;", "#if 0", "class Foo { int old; };", "#endif"),
      ["ok", "Foo 1-1"],
    );
  });

  it("joins no keyword that C takes for a name", async () => {
    const result = await analyze(
      "a.c",
      "enum class A {\n  a,\n};\nenum class B {\n  b,\n};\n",
    );
    assert.equal(
      result.symbols.filter((item) => item.name === "class").length,
      2,
    );
  });

  it("is one symbol with a definition that a macro follows the name of", async () => {
    for (const head of [
      "class Foo FINAL { int a; };",
      "class Foo FINAL : public B { int a; };",
      "class Foo FINAL { Foo(); ~Foo(); };",
      "class Foo FINAL { void f() {} };",
      "class Foo XY(a, b) { public: int a; };",
    ]) {
      const [status, ...symbols] = await read("class Foo;", head);
      assert.equal(status, "ok", head);
      // One symbol, with the lines of both.
      assert.match(String(symbols[0]), /^Foo 1-2 /, `${head}: ${symbols}`);
    }
  });

  it("keeps a class that the grammar cannot read, wherever it is declared too", async () => {
    // With a word after its name a class is read as a declaration or as a
    // function, so it is no proven use and its line stays listed.
    for (const head of [
      "class Foo sealed { int a; };",
      "class Foo sealed : B {};",
      "class Foo FINAL {};",
      "class Foo FINAL(x) { int a; };",
      "class Foo ALIGN(8) { int a; };",
      "class Foo X(a, b) { public: int a; }",
    ])
      for (const source of [
        ["class Foo;", head],
        [head, "class Foo;"],
      ]) {
        const [status, ...symbols] = await read(...source);
        assert.equal(status, "partial", source.join(" "));
        for (const line of [1, 2])
          assert.ok(
            symbols.some((symbol) => String(symbol).startsWith(`Foo@${line}:`)),
            `${source.join(" ")}: ${symbols}`,
          );
      }
    const [, ...inClass] = await read(
      "class O { class Foo; class Foo FINAL : B {}; };",
    );
    assert.equal(
      inClass.filter((symbol) => /^O\.Foo@/.test(String(symbol))).length,
      2,
    );
    const [status, ...enums] = await read(
      "enum E : int;",
      "enum E FLAGS { A, B };",
    );
    assert.equal(status, "partial");
    assert.equal(enums.length, 2);
    assert.deepEqual(
      await read(
        "class Widget;",
        "namespace a { class Widget FINAL { int x; }; }",
      ),
      ["ok", "Widget 1-1", "a.Widget 2-2"],
    );
    assert.deepEqual(
      await read(
        "namespace b { class Foo FINAL { int a; }; }",
        "class LIB_API Foo { int b; };",
      ),
      ["ok", "b.Foo 1-1", "Foo 2-2"],
    );
  });

  it("keeps the line of each branch of an `#if`", async () => {
    assert.deepEqual(
      (
        await read(
          "#ifdef A",
          "int x;",
          "#elifdef B",
          "class Foo;",
          "#endif",
          "class Foo { };",
        )
      ).slice(1),
      ["Foo 4-6 at 4,6"],
    );
    assert.deepEqual(
      (
        await read(
          "#ifdef A",
          "class Foo {};",
          "#else",
          "class Foo MACRO { int a; };",
          "#endif",
        )
      ).slice(1),
      ["Foo 2-4 at 2,4"],
    );
  });

  it("lists no function's or declaration's mention of a declared type", async () => {
    for (const use of [
      "void g(class Foo);",
      "void g(class Foo a);",
      "typedef class Foo Bar;",
      "class Foo f() { return {}; }",
      "class Foo f(int a, const T& b) { return {}; }",
      "class Foo y = {1};",
      "class Foo z(1);",
      "auto c = (class Foo*)0;",
    ]) {
      const [status, first, ...rest] = await read("class Foo {};", use);
      assert.equal(status, "ok", use);
      assert.equal(first, "Foo 1-1", use);
      assert.ok(
        rest.every((symbol) => !String(symbol).startsWith("Foo")),
        `${use}: ${rest}`,
      );
    }
  });

  it("keeps a return type a use before a macro invocation", async () => {
    for (const invocation of [
      "EXPORT_SYMBOL(get_state);",
      'MODULE_LICENSE("GPL");',
      "REGISTER(make);",
    ]) {
      const [status, ...symbols] = await read(
        "enum state { OFF, ON };",
        "static enum state get_state(void) { return OFF; }",
        invocation,
      );
      assert.equal(status, "ok", invocation);
      assert.ok(
        !symbols.some((symbol) => String(symbol).includes("@")),
        `${invocation}: ${symbols}`,
      );
    }
  });

  it("takes the type of a `new` for a use", async () => {
    assert.deepEqual(await read("class Foo {};", "auto p = new class Foo;"), [
      "ok",
      "Foo 1-1",
    ]);
  });
});
