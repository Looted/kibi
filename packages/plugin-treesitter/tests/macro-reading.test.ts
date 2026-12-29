// executable_for TEST-cfamily-class-heads
import assert from "node:assert/strict";
import { describe, it } from "node:test";

await import("../dist/preprocessor-idioms.js");
const { classBodies, isMacro, opensClass, pastClassHeads, skeleton } =
  await import("../dist/macro-reading.js");
const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");
const extractor = createTreeSitterSymbolExtractor();

const lines = (...text: string[]) => text.join("\n");

async function read(content: string) {
  const result = await extractor.analyze({
    path: "a.cpp",
    content,
    language: "cpp",
  });
  return {
    status: result.status,
    names: result.symbols.map((symbol) => symbol.qualifiedName),
  };
}

describe("annotation macros of class heads", () => {
  it("are read past, so the class has its own name", async () => {
    for (const [source, names] of [
      ["class API_X Foo { void m(); };", ["Foo", "Foo.m()"]],
      ["struct API_X Foo { int a; };", ["struct.Foo"]],
      ["union API_X Foo { int a; };", ["union.Foo"]],
      ["class API_X ALIGN_X(8) Foo final { void m(); };", ["Foo", "Foo.m()"]],
      ["class API_X Foo : public Base {};", ["Foo"]],
      ["class FINAL_X Foo {};", ["Foo"]],
      ["class API_X /* why */ Foo { void m(); };", ["Foo", "Foo.m()"]],
    ] as const) {
      const found = await read(source);
      assert.deepEqual(found.names, names, source);
      assert.equal(found.status, "ok", source);
    }
  });

  it("leave a variable of an upper-case struct type as written", () => {
    for (const source of [
      "struct STAT_T st{};",
      "struct STAT_T st{1, 2};",
      "struct STAT_T st{ f(1), {2} };",
      "struct PUBLIC_KEY key{};",
      "struct API_INFO api{};",
      "struct OPS_T ops{ [](int a) { return a; } };",
      "struct CAPITAL_T Value{};",
      "struct X_T a : 3;",
      "struct X_T *p;",
      "class final_t Foo {};",
      "class API_X final : B {};",
      "// class API_X Foo {};",
      'const char *s = "class API_X Foo {}";',
      "#define D class API_X Foo {};",
      "class Plain Foo {};",
      "class API_X plain Foo {};",
    ])
      assert.equal(pastClassHeads(source), source, source);
  });

  it("tell an export word from a part of one", () => {
    for (const macro of [
      "LIB_API",
      "EXPORTS",
      "X_EXPORT",
      "DLLEXPORT",
      "DLLIMPORT",
      "MY_DLL",
      "PUBLIC",
      "X_VISIBILITY",
      "VISIBLE",
      "ABI_X",
    ])
      assert.ok(
        !pastClassHeads(`struct ${macro} Empty {};`).includes(macro),
        macro,
      );
  });

  it("keep every line and column", () => {
    assert.equal(
      pastClassHeads("class API_X\n  D_X(1) Foo {\n  int a;\n};"),
      "class      \n         Foo {\n  int a;\n};",
    );
    assert.equal(
      pastClassHeads("struct A_X S { struct B_X T { int a; } t; };"),
      "struct     S { struct     T { int a; } t; };",
    );
    // A body cut off before anything told may be a long initializer.
    const long = `struct API_X Foo {${" ".repeat(5_000)}};`;
    assert.equal(pastClassHeads(long), long);
  });
});

describe("heads with more than macros before the name", () => {
  it("are read past", async () => {
    for (const [source, names] of [
      ["class API_X ns::S { void f(); };", ["ns.S", "ns.S.f()"]],
      ["class API_X [[deprecated]] S { void f(); };", ["S", "S.f()"]],
      ["class [[deprecated]] API_X S { void f(); };", ["S", "S.f()"]],
      ["class alignas(8) API_X S { void f(); };", ["S", "S.f()"]],
      ["class ALIGN_X(sizeof(max(a, b))) Foo { int a; };", ["Foo"]],
      ["class LIB_API Foo;", ["Foo"]],
      [
        "struct __attribute__((packed)) MY_ALIGN Foo { int a; };",
        ["struct.Foo"],
      ],
      ["class __declspec(dllexport) MY_PACKED Widget { int a; };", ["Widget"]],
    ] as const) {
      const found = await read(source);
      assert.deepEqual(found.names, names, source);
    }
  });

  it("stay as written where they could declare a variable", () => {
    for (const source of [
      "struct LIB_API Foo;",
      "class STAT_T Foo;",
      "class LIB_API foo;",
      "class LIB_API ns::foo;",
      "class LIB_API ns :: foo;",
      "class LIB_API foo ;",
      "class LIB_API foo\n;",
      "class alignas(8) Foo { int a; };",
      "class [[x]] Foo { int a; };",
      "struct PACKED Empty {};",
    ])
      assert.equal(pastClassHeads(source), source, source);
  });
});

describe("a forward declaration", () => {
  it("is read past beside an export macro and any other", () => {
    for (const source of [
      "class LIB_API Foo ;",
      "class LIB_API ALIGN_X Foo;",
      "class LIB_API ns::Foo\n;",
    ])
      assert.notEqual(pastClassHeads(source), source, source);
  });
});

describe("a file that reads without error only as written", () => {
  it("is read as written", async () => {
    const found = await read("struct OPTS_T o{ sizeof(a){1} };\nvoid f() {}");
    assert.equal(found.status, "ok");
    assert.deepEqual(found.names, ["f()"]);
  });
});

describe("a head among directives", () => {
  it("is not read past, which would blank one", () => {
    for (const source of [
      lines(
        "#ifdef W",
        "class API_X",
        "#else",
        "class API_Y",
        "#endif",
        "Foo {",
        "};",
      ),
      lines("#if W", "class API_X", "#endif // W", "Foo {", "};"),
      lines("class API_X", "  #ifdef W", "  API_Y", "  #endif", "Foo {", "};"),
      lines("class", "  %:ifdef W", "  Py_ABI", "  %:endif", "Foo {", "};"),
    ])
      assert.equal(pastClassHeads(source), source, source);
  });
});

describe("a forward declaration inside a block", () => {
  it("is read past in namespaces and linkage only", () => {
    for (const source of [
      "namespace n { class LIB_API Foo; }",
      'extern "C" { class LIB_API Foo; }',
      "namespace a::b {\nnamespace {\nclass LIB_API Foo;\n}\n}",
      "class A {}; class LIB_API Foo;",
      "namespace n { class LIB_API Foo; class LIB_API Bar; }",
    ])
      assert.ok(!pastClassHeads(source).includes("LIB_API"), source);
    for (const source of [
      "class Own { class DLL_HANDLE Handle; };",
      "class Own { int a; void f(); class DLL_HANDLE Handle; };",
      "void f() { class DLL_HANDLE Handle; }",
      "namespace n { class Own { class DLL_HANDLE Handle; }; }",
      "namespace n { void f(); struct S { class LIB_API Foo; }; }",
    ])
      assert.equal(pastClassHeads(source), source, source);
  });
});

describe("the bodies of the heads read past", () => {
  it("are the braces after each", () => {
    const code =
      "class API_X A { struct B_X T { int i; } t; }; class LIB_API F;";
    assert.deepEqual(classBodies(code), [
      [code.indexOf("{"), code.lastIndexOf("}")],
      [code.indexOf("{ int"), code.indexOf(" t;") - 1],
    ]);
    assert.deepEqual(classBodies("int x;"), []);
    assert.deepEqual(
      classBodies(lines("#if A", "class API_X S {", "};", "#endif")),
      [[20, 22]],
    );
    // Neither a body nor the end of a declaration follows.
    assert.deepEqual(classBodies("class API_X S<int>"), []);
    for (const inside of [
      lines("  #ifdef B", "  # if C", "  int c;", "  # endif", "  #endif"),
      'const char *s = "#endif";',
    ]) {
      const source = lines("class API_X S {", inside, "};");
      assert.equal(classBodies(source)?.length, 1, source);
    }
  });

  it("cannot be told where a branch opens or ends between them", () => {
    for (const source of [
      lines("class API_X S {", "  # if B", "};"),
      lines("  #ifdef B", "class API_X S {", "  #endif", "};"),
      lines("#if A", "class API_X S {", "  # else", "#endif", "};"),
    ])
      assert.equal(classBodies(source), undefined, source);
  });

  it("cannot be told where one closes elsewhere, or not at all", () => {
    for (const source of [
      "class API_X S : public B { int a;",
      lines(
        "#ifdef W",
        "class API_X S {",
        "#else",
        "class S {",
        "#endif",
        "};",
      ),
      lines(
        "#ifdef W",
        "class S {",
        "#else",
        "class API_X S {",
        "#endif",
        "};}",
      ),
      lines("#if A", "class API_X S {", "#elif B", "}", "#endif"),
    ])
      assert.equal(classBodies(source), undefined, source);
  });
});

describe("a declaration that would gain a class", () => {
  const open = lines(
    "#ifdef W",
    "class API_X Sh : public B {",
    "#else",
    "class Sh {",
    "#endif",
    "  void m() {}",
    "};",
    "void after() {}",
  );
  const broken = "int f() { return (; }";

  it("keeps its names where the braces of a head are unmatched", async () => {
    for (const [source, names] of [
      [lines(open, broken), ["after()"]],
      [lines("namespace n {", open, broken, "}"), ["after()"]],
    ] as const) {
      const found = await read(source);
      assert.ok(found.names.includes(names[0]), found.names.join());
    }
  });

  it("gains none outside the body of a head read past", async () => {
    const found = await read(
      lines("class API_X S : public B {", "  void m() {}", "};", broken),
    );
    assert.ok(found.names.includes("S.m()"), found.names.join());
  });
});

describe("a name that the grammar reads another way", () => {
  // It reads without error as written too, with the class name as a function.
  it("is kept by reading the file as written", async () => {
    const found = await read("class API_X S {};");
    assert.deepEqual(found.names, ["S"]);
  });
});

describe("what a macro name is", () => {
  it("takes upper-case, reserved and prefixed spellings", () => {
    for (const word of "AB A1 X_Y GUARDED_BY __x __inline_all PyObject_HEAD Py_A1".split(
      " ",
    ))
      assert.equal(isMacro(word), true, word);
    for (const word of "A aAB ABc Ab __1 _AB Py_b x_AB NULL BOOL __int64".split(
      " ",
    ))
      assert.equal(isMacro(word), false, word);
  });
});

describe("the code of a file", () => {
  it("blanks directives, those they go on over too", () => {
    const written = lines(
      "  #define A \\",
      "  { \\",
      "  }",
      "a # b;",
      "%:x",
      "int y;",
    );
    assert.deepEqual(
      skeleton(written)
        .split("\n")
        .map((l) => l.trim()),
      ["", "", "", "a # b;", "", "int y;"],
    );
  });
});

describe("what follows a class head", () => {
  const opens = (code: string, exported = false) =>
    opensClass(code, 0, exported);
  it("is a body or a base list", () => {
    for (const code of [
      "{ int a; }",
      " final { int a; }",
      "<int> {}",
      ":B {",
      ": public ::B<int> {",
      "::x {",
      "{ struct { int a; } b; int c; }",
      "{ f();",
      "{",
      "{ f() const noexcept  -> std::vector<int>* & {} };",
      "{ S(x) : a_{1} LIFETIMEBOUND {} };",
      "{ public : int a{} };",
      "{ public: int a{} };",
      "{ auto m() -> std::pair<int, std::array<int, 2>> {} };",
      "{ auto m() -> int(*)[3] {} };",
      "{ void m() requires (sizeof(int) > 1) && Z<T> {} };",
      "{ auto m() -> std::pair<A<int>, int> {} };",
      "{ auto m() -> int(*)[30] {} };",
      "{ T& operator[](int i) { return a[i]; } };",
    ])
      assert.equal(opens(code), true, code);
    assert.equal(opens("{}", true), true);
    assert.equal(opens("{ }", true), true);
  });

  it("is not one that is cut off before anything tells", () => {
    assert.equal(opens(`{${" ".repeat(3_999)}`), true);
    assert.equal(opens(`{${" ".repeat(4_000)}`), false);
  });

  it("is not the braces of a variable or the width of a bit field", () => {
    for (const code of [
      "{}",
      "{ }",
      "{1};",
      "{ f(a; ) };",
      "{ { a; } };",
      ": 3;",
      ": 3 {",
      ":8; x ? y : z {",
      ": a; {",
      "{ (a), {1} };",
      "{ { f(x) {0} } };",
      "{ f()(1) };",
      "{ [](int a) { return a; } };",
      "{ x = [] { return 1; } };",
      "{ x = []{ return 1; } };",
      "{[](int a) { return a; } };",
      "{ [] (int a) { return a; } };",
      "{ (a)->b, {1} };",
      "{ 1, [&](auto v) -> int { return v; } };",
      "{ 1 }; class A { public: };",
    ])
      assert.equal(opens(code), false, code);
    assert.equal(opens("{ {} };", true), false);
  });

  it("is read past only between annotation macros", () => {
    const past = (text: string) => pastClassHeads(text).replace(/ +/g, " ");
    assert.equal(past("class  API_X  Foo {"), "class Foo {");
    assert.equal(past("struct API_X(a(b,c), d) Foo {"), "struct Foo {");
    assert.equal(past("union API_X (f()) ALIGNED(8)\nFoo {"), "union \nFoo {");
    assert.equal(past("class API_X Foo final {"), "class Foo final {");
    assert.equal(past("class API_X Foo final{"), "class Foo final{");
    assert.equal(past("class x_Y Foo {"), "class x_Y Foo {");
    assert.equal(past("class API_X Foo<int> {};"), "class Foo<int> {};");
    for (const text of [
      "class API_X foo Bar {",
      "class API_X Foo Bar {",
      "struct T {int t;}; struct API_X v {1};",
      "class API_X final {",
      "class Name Foo {",
      "struct API_X value {1};",
      "class NODE_T Foo;",
      "// class API_X Foo {",
      "int x;",
    ])
      assert.equal(pastClassHeads(text), text, text);
  });
});

describe("class heads where errors remain", () => {
  // `!!!` never reads, so both ways of reading the file are compared.
  const broken = "int f() { return (; }";

  it("are read past when that loses no declaration", async () => {
    const found = await read(
      lines("namespace n {", "class API_X Foo { void m(); };", "}", broken),
    );
    assert.ok(found.names.includes("n.Foo.m()"), found.names.join());
  });

  it("read a class whose members all have bodies", async () => {
    for (const [source, names] of [
      ["class LIB_EXPORT C {\n  void m() {}\n};", ["C", "C.m()"]],
      [
        "struct LIB_X P {\n  P() : a_{1} {}\n  int get() const noexcept { return a_; }\n};",
        ["struct.P", "P.P()", "P.get() const"],
      ],
      ["struct LIB_API Empty {};", ["struct.Empty"]],
    ] as const) {
      const found = await read(source);
      assert.deepEqual(found.names.slice(0, names.length), names, source);
    }
  });

  it("count declarations of two branches as the one they are listed as", async () => {
    const found = await read(
      lines(
        "#ifdef A",
        "class ThreadLocal {",
        "  int size() const { return 0; }",
        "};",
        "#else",
        "class API_X ThreadLocal {",
        "  int size() const { return 1; }",
        "};",
        "#endif",
        broken,
      ),
    );
    assert.deepEqual(found.names, ["ThreadLocal", "ThreadLocal.size() const"]);
  });

  it("give way where a declaration would be lost", async () => {
    const found = await read(
      lines(
        "BSSL_NAMESPACE_BEGIN",
        "namespace der {",
        "class OPENSSL_EXPORT Input {",
        "};",
        "class OPENSSL_EXPORT ByteReader {",
        " public:",
        "  explicit ByteReader(Input in);",
        "};",
      ),
    );
    // Past the heads the constructor is not listed.
    assert.ok(found.names.includes("ByteReader(Input)"), found.names.join());
  });

  it("give way where a declaration would lose its namespace", async () => {
    const found = await read(
      lines(
        "namespace internal {",
        "struct Statistics {",
        "}  // namespace internal",
        "#pragma warning(disable : 4324)",
        "class BENCHMARK_EXPORT BENCHMARK_INTERNAL_CACHELINE_ALIGNED State {",
        "  BENCHMARK_DEPRECATED_MSG(\"use 'range(1)' instead\")",
        "    this->TearDown(st);",
        "  }",
        "  virtual void TearDown(State& st) { TearDown(const_cast<const State&>(st)); }",
      ),
    );
    assert.ok(
      found.names.includes("internal.TearDown(State&)"),
      found.names.join(),
    );
  });
});

describe("a name followed by template arguments or by an operator", () => {
  it("names a function where a parameter list follows", () => {
    for (const source of [
      "template <> struct RES_T get<int>(int x) { return r; }",
      "struct FOO_T get<std::vector<int>>(int x) { return r; }",
      "struct FOO_T operator<(FOO_T a, FOO_T b) { return a; }",
    ])
      assert.equal(pastClassHeads(source), source);
    for (const source of [
      "template <> struct API_X S<int> {};",
      "struct API_X S<decltype(f())> {};",
    ])
      assert.notEqual(pastClassHeads(source), source, source);
  });
});

describe("a name that turns positional past the heads", () => {
  it("is lost, so the file is read as written", async () => {
    // As written the second class is listed under the macro, so the first has
    // its plain name. Past the heads they would share it.
    const found = await read(
      lines(
        "#ifdef P",
        "class Base {};",
        "#endif",
        "#ifdef W",
        "class API_X Base { void join(); };",
        "#endif",
      ),
    );
    assert.ok(found.names.includes("Base"), found.names.join());
    assert.ok(found.names.includes("API_X"), found.names.join());
  });
});

describe("the braces of a file, scanned once", () => {
  it("pairs each with its own, whatever closes nothing", () => {
    const source = lines(
      "}",
      "}",
      "class API_X A {",
      "  void f() { }",
      "};",
      "#if B",
      "class API_X C {",
      "};",
      "#endif",
    );
    assert.deepEqual(classBodies(source), [
      [source.indexOf("{"), source.indexOf("};")],
      [source.lastIndexOf("{"), source.lastIndexOf("}")],
    ]);
    // A body that opens on the line of a condition closes outside its branch.
    assert.equal(
      classBodies(lines("#if B", "class API_X C {", "#endif", "};")),
      undefined,
    );
    assert.equal(
      classBodies(lines("class API_X C {", "#if B", "};", "#endif")),
      undefined,
    );
  });
});

describe("a use of a type that reading past a head declares", () => {
  it("is no declaration to keep", async () => {
    // As written the union is only used, so the use is listed as it.
    const found = await read(
      lines("union __packed U { int a; };", "void f() { union U u; }"),
    );
    assert.deepEqual(found.names, ["union.U", "f()"]);
    assert.equal(found.status, "ok");
  });
});
