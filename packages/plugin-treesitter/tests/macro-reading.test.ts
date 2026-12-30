// executable_for TEST-cfamily-macro-reading
import assert from "node:assert/strict";
import { describe, it } from "node:test";

await import("../dist/preprocessor-idioms.js");
const {
  around,
  body,
  causedByMacros,
  classBodies,
  contain,
  isMacro,
  mayEnclose,
  mayPair,
  pairedMacros,
  opensClass,
  pastArguments,
  pastClassHeads,
  skeleton,
  split,
  unbalancedDefines,
} = await import("../dist/macro-reading.js");
const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");
const extractor = createTreeSitterSymbolExtractor();

const lines = (...text: string[]) => text.join("\n");
/** The lines of each contained part, without its macros. */
const rows = (found: ReturnType<typeof contain>) =>
  found?.places.map(([from, to]) => [from, to]);

async function read(content: string, path = "a.cpp") {
  const result = await extractor.analyze({
    path,
    content,
    language: path.endsWith(".c") ? "c" : "cpp",
  });
  const at = (message: RegExp) =>
    result.diagnostics
      .filter(
        (item) =>
          item.code === "TREESITTER_MACRO_UNREAD" && message.test(item.message),
      )
      .map((item) => `${item.range?.startLine}-${item.range?.endLine}`);
  return {
    status: result.status,
    names: result.symbols.map((symbol) => symbol.qualifiedName),
    /** The lines of the parts left out, and of the names not listed. */
    parts: at(/cannot read a macro/),
    calls: at(/macro call/),
    refused: result.diagnostics.some((item) =>
      /SYNTAX_ERROR|DECLARATION_PARSE_ERROR/.test(item.code),
    ),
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

describe("a macro call where a name stands", () => {
  it("is not listed, and its place is a finding", async () => {
    for (const source of [
      "class A { MAKE_PARSER(float, parse_float); };",
      "class A { DECLARE_X(); };",
    ]) {
      const found = await read(source);
      assert.ok(!found.names.join().includes("_"), source);
      assert.deepEqual(found.calls, ["1-1"], source);
      assert.equal(found.status, "partial", source);
    }
  });

  it("is listed as written where parameters follow it", async () => {
    for (const [source, names] of [
      [
        "void C_SYMBOL(Trace)(const void* a);",
        ["C_SYMBOL(Trace)(const void*)"],
      ],
      ["void UPB_PRIVATE(init)(int a) { a = 1; }", ["UPB_PRIVATE(init)(int)"]],
      [
        "void UPB_PRIVATE(init)(int);\nvoid UPB_PRIVATE(init)(int a) {}",
        ["UPB_PRIVATE(init)(int)"],
      ],
      [
        "void FNAME( a , b )(void) {}\nvoid FNAME(c)(void) {}",
        ["FNAME(a,b)(void)", "FNAME(c)(void)"],
      ],
      ["struct S { int FNAME(get)(); };", ["struct.S", "S.FNAME(get)()"]],
    ] as const) {
      const found = await read(source);
      assert.deepEqual(found.names, names, source);
      assert.deepEqual([found.calls, found.status], [[], "ok"], source);
    }
    // A definition out of line joins its declaration.
    for (const [source, name] of [
      [
        "struct S { void MK(get)(int v); };\nvoid S::MK(get)(int v) {}",
        "S.MK(get)(int)",
      ],
      [
        "namespace n { void MK(get)(int v); }\nvoid n::MK(get)(int v) {}",
        "n.MK(get)(int)",
      ],
      [
        "template <class T> struct B { void MK(get)(int v) const; };\ntemplate <class T> void B<T>::MK(get)(int v) const {}",
        "B.MK(get)(int) const",
      ],
    ] as const) {
      const { names } = await read(source);
      const called = names.filter((item) => item?.includes("("));
      assert.equal(called.join(), name, source);
    }
    // Reformatting the arguments of the macro renames nothing.
    for (const [spaced, plain] of [
      ["MK( a /* c */ )", "MK(a)"],
      ["MK(int *)", "MK(int*)"],
      ["MK(a :: b)", "MK(a::b)"],
      ["MK(a, // c\n b)", "MK(a,b)"],
      ["MK /* c */ (a)", "MK(a)"],
    ]) {
      const found = await read(`void ${spaced}(int v) {}`);
      assert.deepEqual(found.names, [`${plain}(int)`], spaced);
    }
    // A macro's return type on a line of its own stays in the name, unique.
    const typed = await read(
      lines(
        "NOINLINE T_X(Long)",
        "    N_X(one)(int a) { return 0; }",
        "NOINLINE T_X(Long)",
        "    N_X(two)(int a) { return 0; }",
      ),
      "a.c",
    );
    assert.deepEqual(typed.names, ["T_X(Long)N_X(one)", "T_X(Long)N_X(two)"]);
    const c = await read(
      "void BLASNAME(dot)(int);\nvoid BLASNAME(dot)(int n) {}\nvoid BLASNAME(axpy)(int n) {}",
      "a.c",
    );
    assert.deepEqual(c.names, ["BLASNAME(dot)", "BLASNAME(axpy)"]);
  });

  it("lists a name that could be either, and reports its place", async () => {
    for (const source of [
      "struct S { upb_Message UPB_PRIVATE(base); };",
      "struct S { int x_ ; T GUARD_X(mu_); };",
    ]) {
      const found = await read(source);
      assert.match(found.names.join(), /_(PRIVATE|X)\((base|mu_)\)/, source);
      assert.deepEqual(found.calls, ["1-1"], source);
    }
  });

  it("leaves declarations of upper-case functions and constructors", async () => {
    for (const [source, names] of [
      ["int SSL_X(void);", ["SSL_X(void)"]],
      ["int SSL_X(HANDLE);", ["SSL_X(HANDLE)"]],
      ["int SSL_X(Type);", ["SSL_X(Type)"]],
      ["int SSL_X(int n);", ["SSL_X(int)"]],
      ["int SSL_X(const t);", ["SSL_X(const t)"]],
      ["int NPY_X(ARG_X);", ["NPY_X(ARG_X)"]],
      ["int URL(url_t);", ["URL(url_t)"]],
      ["struct S { int ID(id) const; };", ["struct.S", "S.ID(id) const"]],
      ["struct S { virtual int ID(id); };", ["struct.S", "S.ID(id)"]],
      ["struct S { int ID(id) = 0; };", ["struct.S", "S.ID(id)"]],
      ["int SSL_X();", ["SSL_X()"]],
      ["int SSL_X(a) { return 0; }", ["SSL_X(a)"]],
      ["int *SSL_X(a) { return 0; }", ["SSL_X(a)"]],
      ["int upb_private(base);", ["upb_private(base)"]],
      [
        "class HO_X { HO_X(); HO_X(mode m); };",
        ["HO_X", "HO_X.HO_X()", "HO_X.HO_X(mode)"],
      ],
      ["TEST(Suite, Name) {}", ["TEST(Suite,Name)"]],
      [
        "struct UU_ID<int> { UU_ID(int); };",
        ["struct.UU_ID<int>", "UU_ID<int>.UU_ID(int)"],
      ],
      [
        "struct URL::IMPL_X { IMPL_X(int); };",
        ["struct.URL.IMPL_X", "URL.IMPL_X.IMPL_X(int)"],
      ],
    ] as const) {
      const found = await read(source);
      assert.deepEqual(found.names, names, source);
      assert.deepEqual(found.calls, [], source);
    }
  });
});

describe("a part that only its macros keep from parsing", () => {
  const PLACE = "DECLARE_THING(a b) int y;";

  it("is a finding, and the rest of the file is read", async () => {
    const found = await read(
      lines(
        "namespace n {",
        "int before() { return 1; }",
        PLACE,
        "int after() { return 2; }",
        "}",
      ),
    );
    assert.deepEqual(found.names, ["n.before()", "n.after()"]);
    assert.deepEqual(found.parts, ["3-3"]);
    assert.equal(found.refused, false);
  });

  it("is found inside bodies, each on its own lines", async () => {
    const found = await read(
      lines(
        "struct S {",
        `  ${PLACE}`,
        "  int kept() { return 0; }",
        "};",
        "enum E { a, b };",
        "void f() {",
        "  int z = 0;",
        "  MAKE_X(a b)",
        "    ;",
        "}",
      ),
    );
    assert.deepEqual(found.names, ["struct.S", "S.kept()", "enum.E", "f()"]);
    assert.deepEqual(found.parts, ["2-2", "8-9"]);
    assert.equal(found.refused, false);
  });

  it("keeps the names it had read in the part, and the directives", async () => {
    const found = await read(
      lines(
        "int f() {",
        "#ifdef A",
        "  CHECK_X(a b);",
        "#endif",
        "  return 0;",
        "}",
        "API_X_Y(c d)",
        "int g(int a);",
      ),
    );
    assert.deepEqual(found.names, ["f()", "g(int)"]);
    assert.deepEqual(found.parts, ["3-3", "7-8"]);
    assert.equal(found.refused, false);
  });

  it("leaves a file refused where no macro explains a part", async () => {
    for (const source of [
      // No macro at all.
      lines(PLACE, "int f() { return (; }"),
      // Removing the macro does not make the part read.
      lines(PLACE, "int f() { X_Y(1) return (; }"),
      // Brackets that do not balance.
      lines(PLACE, "void g( { X_Y(1); }"),
      lines(PLACE, "MACRO_X }"),
      // A macro of a pair, inside the part.
      lines(PLACE, "int x MY_BEGIN_X(a b) y;"),
    ]) {
      const found = await read(source);
      assert.equal(found.refused, true, source);
      assert.deepEqual(found.parts, [], source);
    }
  });

  it("leaves a file refused where a macro could reach past its part", async () => {
    for (const above of [
      "MY_NAMESPACE_BEGIN",
      "OPEN_X(n)",
      "BSSL_NAMESPACE_BEGIN",
      "int a; NS_X_BEGIN",
      "A_X\n  NS_X_BEGIN",
    ]) {
      const found = await read(lines(above, "int k();", PLACE, "int h();"));
      assert.deepEqual(found.parts, [], above);
      assert.equal(found.refused, true, above);
    }
    for (const below of [
      "CLOSER_X",
      "CLOSER_X\n",
      "namespace m {\n  DONE_X(1)\n}",
      "#define LATE_X {\nLATE_X\nint z;",
    ]) {
      const found = await read(lines(PLACE, below));
      assert.deepEqual(found.parts, [], below);
    }
  });

  it("leaves a file refused where two macros could open and close something", async () => {
    for (const source of [
      lines("NSA", "int f() { return 0; }", "NSZ", "int h();"),
      lines("OBJ_X(Foo)", " public:", "  void m() {}", "OBJ_X_E", "int h();"),
    ]) {
      const found = await read(source);
      assert.deepEqual([found.parts, found.refused], [[], true], source);
    }
    // One before a body names what it opens.
    const tests = lines("T_X(a, b) int c;", "T_X(c, d)", "{ int d; }");
    assert.notDeepEqual((await read(tests)).parts, []);
  });

  it("contains beside macros that could reach nothing", async () => {
    for (const beside of [
      // Part of one statement with what follows.
      "int END_X = 1;",
      "END_X = 1;",
      "END_X\n  (1);",
      "void f() {\n  END_X\n  << 1;\n}",
      // It annotates what follows.
      "#define A_X\nstruct T {\n  int a;\n};",
      "END_X;",
      "void BEGIN_X(int a);",
    ]) {
      const found = await read(lines(beside, PLACE));
      assert.equal(found.parts.length, 1, beside);
    }
  });

  it("looks into bodies only so deep", async () => {
    const nested = (depth: number) =>
      lines(
        "namespace n {".repeat(depth),
        PLACE,
        "int kept();",
        "}".repeat(depth),
      );
    assert.deepEqual((await read(nested(8))).parts, ["2-2"]);
    assert.deepEqual((await read(nested(9))).parts, ["1-4"]);
  });

  it("leaves a file refused where leaving a part out would give a name a position", async () => {
    // As written only the first `Run()` is read. Without the call the second
    // is read too, and the two would share the locator.
    const found = await read(
      lines(
        "class W::I {",
        "  explicit I(",
        "          e)",
        "      : e_(std::move(e)) {}",
        "};",
        "void Run() {",
        "}",
        "void Run() {",
        "  GPR_UNREACHABLE_CODE(return false);",
        "}",
      ),
    );
    assert.equal(found.refused, true);
    assert.deepEqual(found.parts, []);
    assert.ok(found.names.includes("Run()"), found.names.join());
  });

  it("leaves a file refused where leaving a part out would move a name", async () => {
    // Without the call, `Backend` is read outside the class that the
    // grammar had read it in.
    const found = await read(
      lines(
        "namespace grpc_core {",
        "class TlsDomain final",
        "    : public InstrumentDomain<TlsDomain> {",
        '  GRPC_INSTRUMENT_DOMAIN_LABELS("grpc.tls.handshake.result",',
        '                                "grpc.tls.handshake.resumed");',
        "  using Backend = LowContentionBackend;",
        "};",
        "}  // namespace grpc_core",
      ),
    );
    assert.equal(found.refused, true);
    assert.deepEqual(found.parts, []);
  });
});

describe("containment", () => {
  // A `?` after the macro `X_Y`, or `!!` anywhere, does not read.
  const parses = (text: string) => !/X_Y[\s\S]*\?|!!/.test(text);
  const everywhere = [[0, 99]] as const;

  it("blanks the part and keeps lines, columns and comments", () => {
    assert.deepEqual(
      contain("a; /* k */\nX_Y ? b; // j\nc;", everywhere, parses),
      {
        text: "a; /* k */\n         // j\nc;",
        places: [[1, 1, ["X_Y"]]],
      },
    );
    assert.deepEqual(
      contain("a;\nX_Y ?\n#if A\n b;\n#endif\n", everywhere, parses)?.text,
      "a;\n     \n#if A\n   \n#endif\n",
    );
  });

  it("tries only the parts on the lines the grammar could not read", () => {
    const source = "X_Y ? a;\nb;\nX_Y ? c;";
    assert.deepEqual(rows(contain(source, [[2, 2]], parses)), [[2, 2]]);
    assert.deepEqual(rows(contain(source, [[0, 0]], parses)), [[0, 0]]);
    assert.deepEqual(rows(contain(source, everywhere, parses)), [
      [0, 0],
      [2, 2],
    ]);
    assert.equal(contain(source, [[1, 1]], parses), undefined);
  });

  it("splits statements where they end", () => {
    // A body never reads empty, so each statement stays whole.
    const at = (source: string) =>
      contain(
        source,
        everywhere,
        (text) => !/X_Y[\s\S]*\?|\{\}/.test(text),
      )?.places.map(([from, to]) => [from, to]);
    for (const [source, places] of [
      ["if (a) { X_Y ?; } else { b; }\nc;", [[0, 0]]],
      ["do { X_Y ?; }\nwhile (a);\nc;", [[0, 1]]],
      ["struct S { X_Y ?; }\n  v;\nc;", [[0, 1]]],
      ["T t = { X_Y ? }\n  ;\nc;", [[0, 1]]],
      ["for (;;) X_Y ?;\nc;", [[0, 0]]],
      ["a[X_Y ?];\nc;", [[0, 0]]],
      ["X_Y ?", [[0, 0]]],
      ["a;\n\n  X_Y ? ;\n\nc;", [[2, 2]]],
    ] as const)
      assert.deepEqual(at(source), places, source);
  });

  it("gives a member the body it stands in", () => {
    const seen: string[] = [];
    const log = (text: string) => {
      seen.push(text);
      return parses(text);
    };
    for (const [source, member] of [
      ["class C final : public B { X_Y ?; };", "struct C { X_Y ?;};"],
      ["enum class E { X_Y ? };", "enum E_ { X_Y ? };"],
      ["void g(int a) { X_Y ?; }", "void f_(){ X_Y ?;}"],
      ['extern "C" { X_Y ?; }', " X_Y ?;"],
      ["namespace n { X_Y ?; }", " X_Y ?;"],
    ] as const) {
      seen.length = 0;
      contain(source, everywhere, log);
      assert.ok(seen.includes(member), `${source}: ${JSON.stringify(seen)}`);
    }
  });

  it("is nothing where one part has no macro to blame", () => {
    for (const source of [
      "a;",
      "X_Y ? a;\nb !! c;",
      "X_Y(!!) a;\nX_Y ? (;",
      "struct S { X_Y ?; b !!; };",
      "X_Y ? (;",
    ])
      assert.equal(contain(source, everywhere, parses), undefined, source);
  });

  it("looks for a pair outside the classes of Objective-C only", () => {
    const unread = (text: string) => !/AA|BB/.test(text);
    const pair = "AA\nx;\nBB\nc;";
    const inBody = `struct S {\n${pair}\n};`;
    const none = { heads: new Map(), breaks: new Set<number>() };
    assert.equal(contain(pair, everywhere, unread), undefined);
    assert.equal(contain(inBody, everywhere, unread), undefined);
    assert.equal(contain(pair, everywhere, unread, undefined, none), undefined);
    const head = "@interface A\n";
    const inClass = {
      heads: new Map([[0, ["@interface E_\n", "\n@end"] as const]]),
      breaks: new Set([head.length]),
    };
    assert.deepEqual(
      rows(contain(head + pair, everywhere, unread, undefined, inClass)),
      [
        [1, 2],
        [3, 4],
      ],
    );
  });

  it("starts a member only outside brackets and braces", () => {
    const code = "a; f(b c) {d e}";
    const breaks = new Set(["b", "c", "e"].map((at) => code.indexOf(at)));
    assert.deepEqual(split(code, 0, code.length, breaks), [
      [0, 2],
      [2, code.length],
    ]);
    assert.deepEqual(split("a b", 0, 3, new Set([2])), [
      [0, 2],
      [2, 3],
    ]);
  });

  it("reads each part in linear time", () => {
    const parts = [
      "class A_X ",
      "class A_X(",
      "struct A_X((a) ",
      "A_X ",
      "A_X(",
      "A_X()\n",
      "#define A_X ",
      ";",
      "{",
      " ",
    ];
    const started = Date.now();
    for (const part of parts) {
      pastClassHeads(`${part.repeat(3_000)}!`);
      contain(`${part.repeat(3_000)}!`, everywhere, () => true);
    }
    assert.ok(Date.now() - started < 5_000);
  });
});

describe("two macros that could open and close", () => {
  it("are alone on their lines, in a part, around declarations", () => {
    const pairs = (code: string, from = 0, to = code.length) =>
      mayPair(code, [[from, to]]);
    for (const code of [
      "AA\nx;\nBB",
      "  AA(a, f(b, c), d)\nx;\nBB  (x)  \n",
      "AA\nBB\nx;\nCC",
      "AA(lib,\n v1)\nx;\nBB(lib,\n v1)",
      "AA(V(MAJ(12)))\nx;\nBB(V(MAJ(12)))",
      "x = 1,\ny;\nAA\nx;\nBB",
    ])
      assert.equal(pairs(code), true, code);
    for (const code of [
      "x;",
      "a\nx;\nb",
      "AA\nx;\nint BB",
      "AA\n\n{\nx;\n}\nBB",
      "AA\nBB\n;",
      "x = {\nAA(1),\nBB({2;})\n};",
      "ff(\nAA\n);\ngg(\nBB\n);",
    ])
      assert.equal(pairs(code), false, code);
    // A macro that only touches a part is not in it.
    assert.equal(pairs("AA\nx;\nBB", 2), false);
    assert.equal(pairs("AA\nx;\nBB", 0, 6), false);
  });
});

describe("two macros that open and close something", () => {
  const found = (...text: string[]) => {
    const pair = pairedMacros(lines(...text));
    return pair?.places.map(([from, , [name], other]) => [from, name, other]);
  };
  /** The text a pair is read as, around one declaration. */
  const written = (define: string[], opener: string, closer: string) =>
    pairedMacros(lines(...define, opener, "int a;", closer))
      ?.text.split("\n")
      .slice(define.length);
  const defined = (opens: string, closes: string) =>
    written(
      [`#define NS_BEGIN ${opens}`, `#define NS_END ${closes}`],
      "NS_BEGIN",
      "NS_END",
    );

  it("are paired by the words of their names", () => {
    for (const [opener, closer] of [
      ["AA_BEGIN", "AA_END"],
      ["AA_START", "AA_END"],
      ["AA_START", "AA_STOP"],
      ["AA_OPEN", "AA_CLOSE"],
      ["AA_PUSH", "AA_POP"],
      ["AA_ENTER", "AA_LEAVE"],
      ["Py_BEGIN_THREADS", "Py_END_THREADS"],
      ["aa_begin", "aa_end"],
      ["AA_BEGIN_ENDING", "AA_END_ENDING"],
      ["AA_BEGIN_APPEND", "AA_END_APPEND"],
      ["BEGIN", "END"],
      ["AA_BEGIN(x)", "AA_END(x)"],
    ] as const)
      assert.deepEqual(
        found(opener, "int a;", closer),
        [
          [0, opener.replace("(x)", ""), 2],
          [2, closer.replace("(x)", ""), 0],
        ],
        opener,
      );
    for (const [opener, closer] of [
      ["AA_BEGIN", "AA_CLOSE"],
      ["AA_BEGIN", "BB_END"],
      ["A_B_BEGIN", "AB_END"],
      ["AA_END", "AA_BEGIN"],
      ["AA_BEGINNING", "AA_END"],
      ["begin", "end"],
      ["AA_BEGIN {", "} AA_END"],
    ] as const)
      assert.equal(found(opener, "int a;", closer), undefined, opener);
    // The inner pair of two that cross is the one that is closed.
    assert.deepEqual(found("A_BEGIN", "B_BEGIN", "A_END", "B_END"), [
      [1, "B_BEGIN", 3],
      [3, "B_END", 1],
    ]);
    assert.deepEqual(found("A_BEGIN", "B_BEGIN", "B_END", "A_END"), [
      [0, "A_BEGIN", 3],
      [1, "B_BEGIN", 2],
      [2, "B_END", 1],
      [3, "A_END", 0],
    ]);
    const nested = pairedMacros(lines("A_BEGIN", "B_BEGIN", "B_END", "A_END"));
    assert.equal(nested?.text, "       \n       \n     \n     ");
    // One pair the file defines and one it does not.
    const mixed = pairedMacros(
      lines(
        "#define A_BEGIN namespace n {",
        "#define A_END }",
        "A_BEGIN",
        "B_BEGIN",
        "B_END",
        "A_END",
      ),
    );
    assert.equal(mixed?.rewritten, true);
    assert.equal(found("A_BEGIN", "int f() {", "A_END", "}"), undefined);
  });

  it("give each line of a pair, and as findings only where unexplained", () => {
    const bare = pairedMacros(lines("A_BEGIN", "int a;", "A_END"));
    assert.deepEqual(
      [bare?.lines, bare?.places],
      [
        [
          [0, 0, []],
          [2, 2, []],
        ],
        [
          [0, 0, ["A_BEGIN"], 2],
          [2, 2, ["A_END"], 0],
        ],
      ],
    );
    const empty = pairedMacros(
      lines("#define A_BEGIN", "#define A_END", "A_BEGIN", "A_END"),
    );
    assert.deepEqual(
      [empty?.lines, empty?.places],
      [
        [
          [2, 2, []],
          [3, 3, []],
        ],
        [],
      ],
    );
  });

  it("stand where a statement starts, and alone", () => {
    for (const before of ["", "int x;", "struct S {", "}", "LIST(x)\n"])
      assert.ok(found(before, "A_BEGIN", "int a;", "A_END"), before);
    for (const before of [
      "x =",
      "f(a,",
      "int x",
      "int y = f(a)",
      "int a; int b",
      "int x =\nLIST(a)",
      "SOME_ATTR",
    ])
      assert.equal(found(before, "A_BEGIN", "A_END"), undefined, before);
    for (const after of ["{", "  (x);", "(a::b);", "= 1;"])
      assert.equal(found("A_BEGIN", after, "A_END"), undefined, after);
    for (const after of ["[[nodiscard]] int f();", "  ::n::T t;"])
      assert.ok(found("A_BEGIN", after, "A_END"), after);
    assert.equal(
      pairedMacros("    A_BEGIN(x)\nint a;\nA_END  ")?.text,
      "              \nint a;\n       ",
    );
  });

  it("end a statement where they stood", () => {
    const source = lines("X_Y(a b)", "       ", "int z;");
    const rowsOf = (ends?: number[]) =>
      rows(contain(source, [[0, 0]], (piece) => !piece.includes("a b"), ends));
    assert.deepEqual(rowsOf(), [[0, 2]]);
    assert.deepEqual(rowsOf([9]), [[0, 1]]);
  });

  it("are written as the namespaces the file defines them to be", () => {
    for (const [opens, closes, open, close] of [
      ["namespace lib {", "}", "namespace lib {", "}"],
      [
        "namespace a { inline namespace v1 {",
        "} }",
        "namespace a {inline namespace v1 {",
        "}}",
      ],
      ["namespace a::b {", "}", "namespace a::b {", "}"],
      ["namespace {", "}", "namespace {", "}"],
      ["namespace lib{", "}", "namespace lib {", "}"],
      [
        "inline  namespace  a ::  b {",
        "}",
        "inline  namespace  a ::  b {",
        "}",
      ],
      ["namespace\\\nlib {", "}", "namespace lib {", "}"],
      [
        "namespace __attribute__((a(b(cd))))lib {",
        "}",
        "namespace  lib {",
        "}",
      ],
      [
        'namespace lib { __attribute__((visibility("x")))',
        '} _Pragma("pop")',
        "namespace lib {",
        "}",
      ],
      ["\\\n  namespace lib {", "}", "namespace lib {", "}"],
    ] as const) {
      const read = defined(opens, closes)?.filter((line) => line !== "");
      assert.deepEqual(read?.slice(-3), [open, "int a;", close], opens);
    }
    // Linkage blocks and empty definitions add nothing to a locator.
    for (const [opens, closes] of [
      ['extern "C" {', "}"],
      ['extern"C++"{', "}"],
      ['extern  "C" {', "}"],
      ["", ""],
      ["  ", "  "],
    ] as const)
      assert.deepEqual(defined(opens, closes), [
        "        ",
        "int a;",
        "      ",
      ]);
    const pair = pairedMacros(
      lines(
        "#define A_BEGIN namespace n {",
        "#define A_END }",
        "A_BEGIN",
        "A_END",
      ),
    );
    assert.deepEqual(
      [pair?.places, pair?.rewritten, pair?.ends],
      [[], true, []],
    );
    const blanked = pairedMacros(lines("A_BEGIN", "A_END"));
    assert.deepEqual([blanked?.rewritten, blanked?.ends], [false, [0, 8]]);
    // The same definitions in two branches are one definition.
    for (const [opens, closes, read] of [
      [
        ["namespace n {", "namespace n {"],
        ["}", "}"],
        ["namespace n {", "}"],
      ],
      [
        ['extern "C" {', ""],
        ["", "}"],
        ["        ", "      "],
      ],
    ] as const) {
      const two = written(
        [
          ...opens.map((body) => `#define NS_BEGIN ${body}`),
          ...closes.map((body) => `  #  define  NS_END(x, y) ${body}`),
        ],
        "NS_BEGIN",
        "NS_END",
      );
      assert.deepEqual(two, [read[0], "int a;", read[1]]);
    }
    // A name that only holds a parameter's letters is not the parameter.
    const named = written(
      ["#define NS_BEGIN(abc) namespace a {", "#define NS_END }"],
      "NS_BEGIN",
      "NS_END",
    );
    assert.deepEqual(named, ["namespace a {", "int a;", "}"]);
  });

  it("stay as written where the definitions give something else", () => {
    for (const [opens, closes] of [
      ["do {", "} while (0)"],
      ["namespace a { namespace b {", "}"],
      ["namespace a {", "} }"],
      ["namespace a { int x;", "}"],
      ["namespace a {", "x }"],
      ["namespace a {", "} x"],
      ["namespace a { namespace b {", "};"],
    ] as const)
      assert.equal(defined(opens, closes), undefined, opens);
  });

  it("are left unnamed where the definitions do not say", () => {
    const blank = ["        ", "int a;", "      "];
    for (const define of [
      ["#define NS_BEGIN namespace lib {"],
      ["#define NS_END }"],
      ["#define NS_BEGIN f();", "#define NS_END g();"],
      ["#define NS_BEGIN(x, name) namespace name {", "#define NS_END }"],
      [
        "#define NS_BEGIN namespace a {",
        "#define NS_BEGIN namespace b {",
        "#define NS_END }",
      ],
    ])
      assert.deepEqual(
        written([...define], "NS_BEGIN", "NS_END"),
        blank,
        define[0],
      );
  });

  const PAIR = [
    "#define NS_BEGIN namespace lib {",
    "#define NS_END }",
  ] as const;
  /** What the lines of a pair are written as after these. */
  const followed = (...before: string[]) =>
    written(before, "NS_BEGIN", "NS_END");
  const named = ["namespace lib {", "int a;", "}"];
  const unnamed = ["        ", "int a;", "      "];
  const branches = (...words: string[]) =>
    words.flatMap((word) => [word, ...PAIR]);

  it("leave a variadic namespace unnamed", () => {
    for (const [parameters, body] of [
      ["...", "__VA_ARGS__"],
      ["a, ...", "__VA_ARGS__"],
      ["...", "a __VA_OPT__(::b)"],
      ["args...", "args"],
      ["args...", "__VA_ARGS__"],
    ])
      assert.deepEqual(
        followed(
          `#define NS_BEGIN(${parameters}) namespace ${body} {`,
          "#define NS_END }",
        ),
        unnamed,
        `${parameters} ${body}`,
      );
    // Without `...` the word is a name like another.
    assert.deepEqual(
      followed(
        "#define NS_BEGIN(x) namespace __VA_ARGS__ {",
        "#define NS_END }",
      ),
      ["namespace __VA_ARGS__ {", "int a;", "}"],
    );
  });

  it("follow only the definitions in force where they stand", () => {
    for (const before of [
      ["#if 0", ...PAIR, "#endif"],
      ["#if 0", "#define NS_BEGIN", "#define NS_END", "#endif"],
      [...PAIR, "#undef NS_BEGIN"],
      [...PAIR, "# undef NS_END"],
      ["#ifdef A", ...PAIR, "#endif"],
      ["#ifndef NS_BEGIN", ...PAIR, "#endif", "int before;"],
      ["#if defined(A)", ...PAIR, "#elif B", ...PAIR, "#endif"],
      [...branches("#ifdef A"), "#else", "#define NS_END }", "#endif"],
      [...PAIR, "#ifdef A", "#undef NS_BEGIN", "#endif"],
      [...PAIR, "#ifdef A", "#define NS_BEGIN", "#endif"],
      ["#ifdef A", "#ifdef B", ...PAIR, "#endif", "#else", ...PAIR, "#endif"],
      // An include guard holds what it defines: it ends before the use.
      ["#ifndef G", "#define G", ...PAIR, "#endif"],
    ])
      assert.deepEqual(followed(...before), unnamed, before.join(" "));
    for (const before of [
      [...branches("#ifdef A", "#else"), "#endif"],
      [...branches("#if A", "#elif B", "#else"), "#endif"],
      [...branches("#if 0", "#else"), "#endif"],
      ["#if 0", "#define NS_BEGIN", "#endif", ...PAIR],
      [...PAIR, "#if 0", "#undef NS_BEGIN", "#endif"],
      ["#ifdef A", "#undef NS_BEGIN", "#endif", ...PAIR],
      [...PAIR, "#undef NS_BEGIN", PAIR[0]],
      ["#define NS_BEGIN namespace\\", "lib {", "#define NS_END }"],
    ])
      assert.deepEqual(
        followed(...before)?.filter((line) => line !== ""),
        named,
        before.join(" "),
      );
    // A definition after the use, and one in the branch the use is in.
    assert.deepEqual(
      pairedMacros(lines("NS_BEGIN", "int a;", "NS_END", ...PAIR))?.places
        .length,
      2,
    );
    assert.equal(
      pairedMacros(
        lines("#ifdef A", ...PAIR, "NS_BEGIN", "int a;", "NS_END", "#endif"),
      )?.places.length,
      0,
    );
  });

  it("follow definitions from the conditionals around a use", () => {
    for (const text of [
      [...PAIR, "#ifdef A", "NS_BEGIN", "int a;", "NS_END", "#endif"],
      [
        "#ifdef A",
        ...PAIR,
        "#ifdef B",
        "NS_BEGIN",
        "NS_END",
        "#endif",
        "#endif",
      ],
    ])
      assert.equal(pairedMacros(lines(...text))?.places.length, 0, text.join());
  });

  it("follow a definition over its lines", () => {
    for (const define of [
      ["#define NS_BEGIN namespace \\\r", "  lib {\r", "#define NS_END }\r"],
      ["#define NS_BEGIN /*", "  doc */ namespace lib {", "#define NS_END }"],
      [
        "#define NS_BEGIN /*",
        "  doc",
        "*/ namespace lib { \\",
        "",
        "#define NS_END }",
      ],
    ]) {
      const pair = pairedMacros(
        lines(...define, "NS_BEGIN", "int a;", "NS_END"),
      );
      const read = pair?.text.split("\n").slice(define.length);
      assert.equal(
        read?.[0]?.replace(/ +/g, " "),
        "namespace lib {",
        define[0],
      );
    }
  });

  it("read directives however they are spelled", () => {
    for (const before of [
      ["%:ifdef A", ...PAIR, "%:endif"],
      ["  #  ifdef A", ...PAIR, "  #  endif"],
      [...PAIR, "  #  undef   NS_BEGIN  "],
      [
        ...branches("#if 0x1", "#else"),
        "#endif",
        "#ifdef A",
        PAIR[0],
        "#endif",
      ],
      ["#ifdef 0", ...PAIR, "#endif"],
      // A branch that is left open, and an `#endif` with none.
      ["#ifdef A", PAIR[0], "#else", PAIR[1]],
    ])
      assert.deepEqual(followed(...before), unnamed, before.join(" "));
    for (const before of [
      ["#endif", "#else", "#elif A", ...PAIR],
      [...PAIR, "x #define NS_BEGIN;"],
      ["#if  0", "#undef NS_BEGIN", "#  else", ...PAIR, "#endif"],
      [...PAIR, "#elif 0"],
      ["#ifdef A", ...PAIR],
    ])
      assert.deepEqual(followed(...before), named, before.join(" "));
  });

  it("are not held back by the include guard of the file", () => {
    const pair = pairedMacros(
      lines(
        "// A header.",
        "#ifndef G_H",
        "#define G_H",
        ...PAIR,
        "NS_BEGIN",
        "int a;",
        "NS_END",
        "#endif // G_H",
        "",
      ),
    );
    assert.deepEqual([pair?.places.length, pair?.rewritten], [0, true]);
  });

  it("are findings that say what the names between them may lack", async () => {
    const result = await extractor.analyze({
      path: "a.cpp",
      content: lines("LIB_NS_BEGIN", "int f();", "LIB_NS_END", ""),
      language: "cpp",
    });
    assert.deepEqual(
      result.symbols.map((symbol) => symbol.qualifiedName),
      ["f()"],
    );
    assert.deepEqual(
      result.diagnostics.map((item) => [item.range?.startLine, item.message]),
      [
        [
          1,
          "Kibi cannot read a macro here (LIB_NS_BEGIN); the names up to line 3 are listed without what it may add, such as a namespace.",
        ],
        [
          3,
          "Kibi cannot read a macro here (LIB_NS_END); it closes what line 1 opens.",
        ],
      ],
    );
  });

  it("give the names between them the namespace of the file", async () => {
    const found = await read(
      lines(
        "#define LIB_NS_BEGIN namespace lib {",
        "#define LIB_NS_END }",
        "LIB_NS_BEGIN",
        "int f();",
        "LIB_NS_END",
      ),
    );
    assert.deepEqual(found.names, ["lib.f()"]);
    assert.equal(found.status, "ok");
  });

  it("leave a part between them to be left out on its own", async () => {
    for (const define of [
      [],
      ["#define A_NS_BEGIN namespace lib {", "#define A_NS_END }"],
    ]) {
      const found = await read(
        lines(
          ...define,
          "A_NS_BEGIN",
          "DECLARE_THING(a b) int y;",
          "int g();",
          "A_NS_END",
        ),
      );
      const row = define.length + 2;
      assert.deepEqual(found.names, [define.length > 0 ? "lib.g()" : "g()"]);
      assert.ok(found.parts.includes(`${row}-${row}`), found.parts.join());
      assert.equal(found.refused, false);
    }
  });

  it("stay as written where reading them apart would lose a declaration", async () => {
    // As written, `A_BEGIN` is the return type of `run`; alone, it is a call.
    for (const define of [
      [],
      ["#define A_BEGIN namespace lib {", "#define A_END }"],
    ]) {
      for (const [declared, name] of [
        ["run(int a);", "run(int)"],
        ["run(a);", "run(a)"],
      ] as const) {
        const found = await read(
          lines(...define, "A_BEGIN", declared, "A_END"),
        );
        assert.deepEqual(found.names, [name], define.join());
        assert.equal(found.refused, true);
        assert.deepEqual(found.parts, []);
      }
    }
  });

  it("leave the file refused where a part cannot be left out", async () => {
    const found = await read(
      lines("A_NS_BEGIN", "int g();", "A_NS_END", "int f() { return (; }"),
    );
    assert.equal(found.refused, true);
    assert.deepEqual(found.parts, []);
  });
});

describe("what a macro could reach", () => {
  it("finds the defines that leave brackets open", () => {
    const found = unbalancedDefines(
      lines(
        "#define A {",
        "  #  define  B(a, b) }",
        "#define C(x) f(x)",
        "#define D \\",
        "namespace n {",
        "#define E\\",
        "E2 [",
        "x #define F {",
        "#define G )(",
        "#define H ({[]})",
        "#define I (}",
        "#define J(a) \\\r",
        "  (",
      ),
    );
    assert.deepEqual([...found].sort(), ["A", "B", "D", "E", "G", "I", "J"]);
  });

  it("is a macro on lines of its own that could enclose others", () => {
    const none = new Set<string>();
    for (const code of [
      "X_BEGIN\nint a;",
      "X_BEGIN_ALL(a)\nint a;",
      "int a;\nFOO\n",
      "int a;\nFOO",
      "{ FOO\n} x",
      "int a { FOO\n}",
      "FOO\nX_END\nint a;",
      "int a;\n}\nFOO\n",
    ])
      assert.equal(mayEnclose(code, none), true, code);
    for (const code of [
      "int a;",
      "FOO\nint a;",
      "FOO int a;\n}",
      "int a; FOO }",
      "X_BEGIN int a;\nint b;",
      "X_BEGIN\n(a);",
      "X_BEGIN\n* p;",
      "FOO\n= 1;",
      "FOO;",
      "begin\nint a;",
      "a X_BEGIN\nint a;",
      "",
    ])
      assert.equal(mayEnclose(code, none), false, code);
    assert.equal(mayEnclose("OPENER\nint a;", new Set(["OPENER"])), true);
  });
});

describe("where statements and bodies end", () => {
  const parts = (code: string) =>
    split(code, 0, code.length).map(([from, to]) =>
      code.slice(from, to).trim(),
    );
  it("keeps one statement whole", () => {
    for (const code of [
      "a[;] = 1;",
      "for (;;) x();",
      "x = {1};",
      "x ={ {1} };",
      "f([](int) { a; }, 1);",
      "struct S {} s;",
      "struct S {} *a, b[2];",
      "struct S {} ;",
      "struct S {} = {0};",
      "class API(x) Foo {} ab;",
      "if (a) {}else {}",
      "if (a) {} else {}",
      "do {} while (a);",
      "[] {} ();".replace("()", ")"),
      "a {}.b;",
      "for ((a); ;) x();",
      "x(a{} b);",
    ])
      assert.deepEqual(parts(code), [code], code);
  });

  it("splits one from the next", () => {
    const two: [string, string, string][] = [
      ["a; b;", "a;", "b;"],
      ["a); b;", "a);", "b;"],
      ["a {} b {}", "a {}", "b {}"],
      ["void f(int a = 1) {} int b;", "void f(int a = 1) {}", "int b;"],
      ["namespace n {} int x;", "namespace n {}", "int x;"],
      ["struct S f() const {} int x;", "struct S f() const {}", "int x;"],
      ["struct S {} int f(); ", "struct S {}", "int f();"],
      ["struct S {} f(); ", "struct S {}", "f();"],
      ["{ {} } a;", "{ {} }", "a;"],
      ["} a;", "}", "a;"],
    ];
    for (const [code, first, second] of two)
      assert.deepEqual(parts(code), [first, second], code);
    assert.deepEqual(split("a; ", 0, 3), [[0, 2]]);
    assert.deepEqual(parts("x = {}; y {} z;"), ["x = {};", "y {}", "z;"]);
  });

  it("finds the braces of a body", () => {
    const found = (code: string) => body(code, 0, code.length);
    assert.deepEqual(found("{}"), [0, 1]);
    assert.deepEqual(found("{ {} }"), [0, 5]);
    assert.deepEqual(found("{(})}"), [0, 4]);
    assert.deepEqual(found("{ a = {1}; }"), [0, 11]);
    assert.deepEqual(found("f(a = 1) {}"), [9, 10]);
    assert.deepEqual(found("f({}) {a}"), [6, 8]);
    assert.deepEqual(found("x[{}] {y}"), [6, 8]);
    assert.deepEqual(found("} {x}"), [2, 4]);
    assert.equal(found("x = {1};"), undefined);
    assert.equal(found("x ={1};"), undefined);
    assert.equal(found("a;"), undefined);
    assert.equal(found("{ a;"), undefined);
    assert.equal(body("a { b }", 0, 6), undefined);
    assert.deepEqual(body("x = 1; {}", 6, 9), [7, 8]);
  });

  it("names what a member stands in", () => {
    const cases: [string, string][] = [
      ["class A", "struct A {"],
      ["class Ab ", "struct Ab {"],
      ["struct  API_X  Foo\n", "struct Foo {"],
      ["class Foo  final ", "struct Foo {"],
      ["class Foo final  \n", "struct Foo {"],
      ["class Foo:public Base<int> ", "struct Foo {"],
      ["union U final : B, C ", "struct U {"],
      ["template <class T> class Box ", "struct Box {"],
      ["enum class K ", "enum E_ {"],
      ["void f(struct A a) ", ""],
      ["int g() const ", "void f_(){"],
      ["namespace n ", ""],
      ['extern "C" ', ""],
      ["int x ", ""],
    ];
    for (const [head, before] of cases)
      assert.equal(around(head)[0], before, head);
  });
});

describe("whether macros explain a part", () => {
  const tried = (piece: string, answer = false) => {
    const seen: string[] = [];
    const found = causedByMacros(piece, piece, ["<", ">"], (text) => {
      seen.push(text);
      return answer;
    });
    return { found, seen };
  };

  it("takes each macro out, or puts one word in its place", () => {
    assert.deepEqual(tried("a X_A(Y_B(1),\n2) b X_C X_D"), {
      found: false,
      seen: [
        "<a            \n   b        >",
        "<a x          \n   b x   x  >",
        "<a ;          \n   b ;   ;  >",
      ],
    });
    assert.equal(tried("X_A b", true).found, true);
  });

  it("blames none where there is none, or a pair, or a bracket is open", () => {
    for (const piece of ["a b", "X_BEGIN a", "X_A {"])
      assert.deepEqual(tried(piece, true), { found: false, seen: [] }, piece);
  });
});

describe("names and members at the edges", () => {
  it("keeps a declaration whose arguments are not all names", async () => {
    for (const content of [
      "void INIT_X(Foo, int count);",
      "void INIT_X(foo value);",
      "void INIT_X(value, Foo);",
    ]) {
      const { names, calls } = await read(content);
      assert.deepEqual([names.length, calls], [1, []], content);
    }
  });

  it("reads a call in a class that has no name", async () => {
    const { calls } = await read("struct { FOO_X(); } s;");
    assert.deepEqual(calls, ["1-1"]);
  });

  it("takes a part whole where every member of it reads", () => {
    const parses = (text: string) =>
      !text.includes("X_A") || text.includes("{}");
    const written = "class X_A A { int a; };";
    // The macros are named, each once, and not those in their arguments.
    const many = "class X_A A { X_B(X_C) Y_D X_B(1); };";
    assert.deepEqual(contain(written, [[0, 0]], parses)?.places, [
      [0, 0, ["X_A"]],
    ]);
    assert.deepEqual(contain(many, [[0, 0]], parses)?.places, [
      [0, 0, ["X_A", "X_B", "Y_D"]],
    ]);
    const none = (text: string) => !text.includes("x_a") || text.includes("{}");
    assert.equal(contain("class x_a A { int a; };", [[0, 0]], none), undefined);
    // One part that no macro explains keeps the whole file as written.
    const two = "class X_A A { int a; };\nclass x_a B { int a; };";
    const either = (text: string) => parses(text) && none(text);
    assert.equal(contain(two, [[0, 1]], either), undefined);
  });
});

describe("macro places among many findings", () => {
  const calls = (count: number) =>
    lines(
      "struct S {",
      ...Array.from({ length: count }, (_, at) => `  int F_X(x${at});`),
      "};",
    );

  it("lists each at its own lines, past the cap on findings", async () => {
    const found = await read(calls(100));
    assert.deepEqual(
      found.calls,
      Array.from({ length: 100 }, (_, at) => `${at + 2}-${at + 2}`),
    );
  });

  it("lists two calls on one line apart", async () => {
    const found = await read("struct S { int F_X(a); int F_X(a); };");
    assert.deepEqual(found.calls, ["1-1", "1-1"]);
  });
});

describe("statements that start after an access label", () => {
  it("let a macro there reach past its part", () => {
    const none = new Set<string>();
    for (const label of ["public", "private", "protected", "signals", "slots"])
      assert.equal(
        mayEnclose(`class A { ${label}: X_BEGIN\n int a; };`, none),
        true,
        label,
      );
    assert.equal(mayEnclose("a = b ? x::X_BEGIN\n: c;", none), false);
    assert.equal(mayEnclose("int slots::X_BEGIN\n a;", none), false);
  });
});

describe("a place read more than once", () => {
  it("is listed once", async () => {
    const found = await read(
      lines(
        "struct S { int F_X(a); };",
        "#if A",
        "int f() {",
        "#else",
        "int g() {",
        "#endif",
        "  return 0; }",
      ),
    );
    assert.ok(found.names.includes("g()"), found.names.join());
    assert.deepEqual(found.calls, ["1-1"]);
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
