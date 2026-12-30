// executable_for TEST-source-analysis-v2-contract
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { validateSourceAnalysisResultV2 } from "@getkibi/plugin-sdk";
import { objcClasses, readObjc } from "../dist/objc-reading.js";

const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");
const extractor = createTreeSitterSymbolExtractor();

async function analyze(content: string, path = "Thing.m") {
  const input = { path, content };
  const result = await extractor.analyze(input);
  assert.deepEqual(validateSourceAnalysisResultV2(result, input), result);
  return result;
}

const fixture = async (name: string) =>
  analyze(
    await readFile(new URL(`./fixtures/objc/${name}`, import.meta.url), "utf8"),
  );

type Result = Awaited<ReturnType<typeof analyze>>;
function declared(result: Result) {
  return result.symbols.map((item) => `${item.kind} ${item.qualifiedName}`);
}
const findings = (result: Result) =>
  result.diagnostics.map(
    (item) =>
      `${item.code.replace("TREESITTER_", "")}@${item.range?.startLine}`,
  );

describe("Objective-C declarations", () => {
  it("reads types, classes, categories, protocols, methods and properties", async () => {
    const result = await fixture("Sample.m");
    assert.deepEqual(declared(result), [
      "enum enum.Kind",
      "enum enum.Option",
      "enum enum.Side",
      "type typedef.Done",
      "class struct.Point",
      "interface protocol.Delegate",
      "method protocol.Delegate.done:",
      "method protocol.Delegate.maybe",
      "property Thing.block",
      "property Thing.count",
      "property Thing.total",
      "method Thing.+shared",
      "property Thing.shared",
      "method Thing.init",
      "method Thing.hidden",
      "class Thing",
      "method Thing.name",
      "method Thing.trace",
      "method Thing.quiet",
      "method Thing.+make",
      "method Thing.-make",
      "method Thing.add:to:",
      "method Thing.::",
      "class Thing(Extra)",
      "method Thing.more",
      "function helper",
    ]);
    assert.deepEqual(findings(result), [
      "PREPROCESSOR_INCLUDE_UNAVAILABLE@1",
      "PREPROCESSOR_CONDITION_UNRESOLVED@39",
      "PREPROCESSOR_CONDITION_UNRESOLVED@41",
    ]);
  });

  it("reports a macro it cannot read at its own lines and reads around it", async () => {
    const result = await fixture("Macros.m");
    assert.deepEqual(declared(result), [
      "class Module",
      "method Module.first",
      "method Module.second",
      "class Converters(Location)",
      "method Converters.location:",
      "function last",
    ]);
    assert.deepEqual(
      result.diagnostics.map(
        (item) =>
          `${item.code.replace("TREESITTER_", "")}@${item.range?.startLine}-${item.range?.endLine}`,
      ),
      [
        "MACRO_UNREAD@2-3",
        "MACRO_UNREAD@4-7",
        "MACRO_UNREAD@10-13",
        "MACRO_UNREAD@19-19",
        "MACRO_UNREAD@20-20",
      ],
    );
  });

  it("reads each branch of a conditional that cuts a method apart", async () => {
    const result = await analyze(
      "@implementation A\n#if DEBUG\n- (void)run:(int)x {\n#else\n- (void)run {\n#endif\n}\n@end\n",
    );
    assert.deepEqual(declared(result), [
      "class A",
      "method A.run:",
      "method A.run",
    ]);
  });

  it("lists a forward declaration of a class or protocol as neither", async () => {
    const result = await analyze(
      "@class A, B;\n@protocol C, D;\n@protocol E;\n",
    );
    assert.deepEqual(declared(result), []);
    assert.deepEqual(findings(result), []);
  });
});

describe("the names of an Objective-C declaration", () => {
  it("takes them past comments and attributes", async () => {
    const result = await analyze(
      "@interface /* c */ A\n- /* d */ (void)run;\n@end\n__attribute__((x))\n@interface B\n@end\n",
    );
    assert.deepEqual(declared(result), ["class A", "method A.run", "class B"]);
  });

  it("places a method at the first word of its selector", async () => {
    const result = await analyze(
      "@interface A\n- (void)add:(int)x to:(int)y;\n- (void):(int)a :(int)b;\n@end\n",
    );
    assert.deepEqual(
      result.symbols
        .filter((item) => item.kind === "method")
        .map((item) => [
          item.name,
          item.nameRange?.startColumn,
          item.nameRange?.endColumn,
        ]),
      [
        ["add:to:", 8, 11],
        ["::", 8, 15],
      ],
    );
  });

  it("gives a member of a class without a name no container", async () => {
    const result = await analyze("@implementation\n- (void)x {}\n@end\n");
    assert.deepEqual(declared(result), ["method x"]);
  });

  it("lists no property that has no name", async () => {
    const result = await analyze(
      "@interface A\n@property int :3;\n@property int named;\n@end\n",
    );
    assert.deepEqual(declared(result), ["class A", "property A.named"]);
  });
});

const readAppleMacros = (text: string) => readObjc(text).text;

describe("one symbol for what a file declares twice", () => {
  it("is a class with its extension and implementation", async () => {
    const result = await analyze(
      "@interface F\n- (void)a;\n@end\n@interface F ()\n- (void)b;\n@end\n@implementation F\n- (void)a {}\n@end\n@interface F (Cat)\n@end\n@implementation F (Cat)\n@end\n@protocol F\n@end\n",
    );
    assert.deepEqual(declared(result).sort(), [
      "class F",
      "class F(Cat)",
      "interface protocol.F",
      "method F.a",
      "method F.b",
    ]);
  });
});

describe("a macro beside a name", () => {
  const read = async (content: string) => {
    const result = await analyze(content);
    return [declared(result), findings(result)];
  };

  it("leaves a method its selector wherever the macro stands", async () => {
    for (const [method, name] of [
      ["(void)reload MY_DEPRECATED", "reload"],
      ["(void)add:(int)x MY_DEPRECATED", "add:"],
      ["(void)add:(int)x to:(int)y MY_DEPRECATED", "add:to:"],
      ['(void)b MY_MSG("x")', "b"],
      ["(void) MY_MACRO name", "name"],
      ["(void)d:(int)x MY_X y:(int)z", "d:y:"],
      ["(void)f NS_SWIFT_NAME(g()) MY_X", "f"],
      ["(void)add:(int)MY_UNUSED x to:(int)y", "add:to:"],
    ] as const) {
      for (const [content, scope] of [
        [`@interface F\n- ${method};\n@end\n`, "F"],
        [`@protocol P\n- ${method};\n@end\n`, "protocol.P"],
        [`@implementation F\n- ${method} { }\n@end\n`, "F"],
      ] as const)
        assert.deepEqual(
          await read(content),
          [
            [
              `${scope === "F" ? "class" : "interface"} ${scope}`,
              `method ${scope}.${name}`,
            ],
            ["MACRO_UNREAD@2"],
          ],
          content,
        );
    }
  });

  it("reads the annotations it knows after a method without a finding", async () => {
    for (const [method, name] of [
      ["(void)a __deprecated", "a"],
      ["(void)c __attribute__((deprecated))", "c"],
      ["(void)e:(int)x, ... NS_REQUIRES_NIL_TERMINATION", "e:"],
    ] as const)
      assert.deepEqual(
        await read(`@interface F\n- ${method};\n@end\n`),
        [["class F", `method F.${name}`], []],
        method,
      );
  });

  it("leaves each property its name", async () => {
    for (const [property, names] of [
      ["(nonatomic) int a, b MY_DEPRECATED", ["a", "b"]],
      ["(nonatomic) int c MY_DEPRECATED, d", ["c", "d"]],
      ["(copy) void (^blk)(void) MY_DEPRECATED", ["blk"]],
      ["int MY_MACRO n", ["n"]],
      ['int e MY_MSG("x")', ["e"]],
      ["(nonatomic) NSString *s MY_DEPRECATED", ["s"]],
      ["(nonatomic) MY_MACRO NSString *t", ["t"]],
      ["(nonatomic) NSString * MY_MACRO u", ["u"]],
      ["(nonatomic) dispatch_queue_t q RCT_DEPRECATED", ["q"]],
      ["NSArray<NSString *> *names MY_X", ["names"]],
    ] as const)
      assert.deepEqual(
        await read(`@interface F\n@property ${property};\n@end\n`),
        [
          ["class F", ...names.map((n) => `property F.${n}`)],
          ["MACRO_UNREAD@2"],
        ],
        property,
      );
  });

  it("keeps a name that is spelled like a macro", async () => {
    for (const [property, name] of [
      ["(nonatomic) NSString *URL_STRING", "URL_STRING"],
      ["const CGFloat MAX_VALUE", "MAX_VALUE"],
      ["BOOL ENABLED", "ENABLED"],
      ["int n __deprecated", "n"],
    ] as const)
      assert.deepEqual(
        await read(`@interface F\n@property ${property};\n@end\n`),
        [["class F", `property F.${name}`], []],
        property,
      );
    assert.deepEqual(
      await read(
        "@implementation F\n- (void)run { int y = a\n  - (b) * MY_C;\n}\n@end\n",
      ),
      [["class F", "method F.run"], []],
    );
  });

  it("reads past an export macro of a head", async () => {
    for (const [content, names] of [
      [
        "@interface MYLIB_EXPORT Exported : NSObject\n- (void)x;\n@end\n",
        ["class Exported", "method Exported.x"],
      ],
      [
        "MYLIB_EXPORT\n@interface A : NSObject\n- (void)x;\n@end\n",
        ["class A", "method A.x"],
      ],
      ["MY_EXPORT @protocol P\n@end\n", ["interface protocol.P"]],
      ["@protocol MY_EXPORT P <NSObject>\n@end\n", ["interface protocol.P"]],
      ["enum MY_EXPORT E { a };\n", ["enum enum.E"]],
    ] as const)
      assert.deepEqual(await read(content), [[...names], []], content);
    // What may open something is left as it is written.
    assert.equal(
      readAppleMacros("RCT_EXTERN_C_END\n@protocol P\n"),
      "RCT_EXTERN_C_END\n@protocol P\n",
    );
  });

  it("makes a property and its getter one symbol", async () => {
    for (const [content, names] of [
      [
        "@interface F\n@property (getter=isOn, readonly) BOOL on;\n@end\n@interface F ()\n@property (readwrite) BOOL on;\n@end\n@implementation F\n- (BOOL)isOn { return YES; }\n@end\n",
        ["property F.on", "class F"],
      ],
      [
        "@interface F\n@property BOOL on;\n@end\n@interface F ()\n- (BOOL)on;\n@end\n",
        ["class F", "property F.on"],
      ],
      [
        "@interface F\n@property BOOL on;\n@end\n@implementation F (Cat)\n- (BOOL)on { return YES; }\n@end\n",
        ["class F", "class F(Cat)", "method F.on"],
      ],
      [
        "@interface F (Cat)\n@property (getter=isOn) BOOL on;\n@end\n@implementation F (Cat)\n- (BOOL)isOn { return YES; }\n@end\n",
        ["property F.on", "class F(Cat)"],
      ],
      [
        "@interface F\n@property (getter = isOn) BOOL on;\n@end\n@interface F ()\n- (BOOL)isOn;\n@end\n",
        ["class F", "property F.on"],
      ],
      [
        "@interface F\n@property (getter=isOn) BOOL on;\n@end\n@implementation F\n- (BOOL)isOn { return YES; }\n@end\n",
        ["property F.on", "class F"],
      ],
      [
        "@interface F\n@property (class, readonly) F *shared;\n+ (F *)shared;\n@end\n@implementation F\n+ (F *)shared { return 0; }\n@end\n",
        ["class F", "method F.shared"],
      ],
      [
        "@interface F\n@property (class, getter=isOn, readonly) BOOL on;\n@end\n@implementation F\n+ (BOOL)isOn { return YES; }\n@end\n",
        ["property F.on", "class F"],
      ],
      [
        "@interface F\n@property (class) int n;\n- (int)n;\n@end\n",
        ["class F", "property F.n", "method F.-n"],
      ],
    ] as const)
      assert.deepEqual(declared(await analyze(content)), [...names], content);
  });
});

describe("the words Kibi takes for a macro beside a name", () => {
  const unread = (content: string) =>
    readObjc(content).unread.map(([, name]) => name);

  it("reads a method header up to its end, however it is spaced", () => {
    for (const [content, names] of [
      ["-(void)run NEW_M;", ["NEW_M"]],
      ["  - (void)run NEW_M;", ["NEW_M"]],
      ["- (void)run [[deprecated]] NEW_M;", ["NEW_M"]],
      ['- (void)run NEW_M [[deprecated("a b")]];', ["NEW_M"]],
      ["- (void)NEW_M at:(int)x;", ["NEW_M"]],
      ["- (void)run:(int)x, ... NEW_M;", ["NEW_M"]],
      ["- (void)run NEW_M", []],
      ["- (void)run * NEW_M;", []],
      ["int f(void) { return a - (int) sizeof x; }", []],
      ["- MY_X DEPRECATED;", ["MY_X"]],
      ["- MY_X : (int)x;", []],
      ["int f(int a) {\n  return a\n    - MY_X zed;\n}", []],
      ["int f(void) { return 1; }\n- zed MY_X;", ["MY_X"]],
      ["{\n- (void)run NEW_M;", ["NEW_M"]],
      ["- (void)zed:(int)x MY_A MY_B:(int)y;", ["MY_A"]],
      ["- (void)MY_X:(int)a;", []],
      ["- (void)a:(int)x ABC b:(int)y;", ["ABC"]],
      ["- (void)ABC run;", ["ABC"]],
    ] as const)
      assert.deepEqual(unread(content), [...names], content);
  });

  it("reads each declarator of a property by itself", () => {
    for (const [content, names] of [
      ["@property void ( ^ done)(void) NEW_M;", ["NEW_M"]],
      ["@property int a NEW_M, (*fp)(void);", ["NEW_M"]],
      ["@property void (^done)(int first, T SECOND_ONE);", []],
      ["@property NSArray<FOO_T *> *items;", []],
      ['@property int x DEPRECATED("m");', ["DEPRECATED"]],
      ["@property int x __attribute__((unused));", []],
      ["@property int x ABC;", ["ABC"]],
      ["@property int x y_z;", []],
      ["@property FOO_T value;", []],
      ["@property IBOutlet UILabel *  MY_LABEL;", []],
      ["@property int x NEW_M", []],
      ["@property int AB(1) x;", ["AB"]],
      ['@property int x msg("m");', ["msg"]],
    ] as const)
      assert.deepEqual(unread(content), [...names], content);
  });

  it("blanks a line before a head only when it holds export macros alone", () => {
    for (const [content, expected] of [
      ["MY_EXPORT(a, b)\n@interface A", "               \n@interface A"],
      ["A_EXPORT  B_EXPORT\n@interface A", "                  \n@interface A"],
      [
        "MY_EXPORT OTHER_ONE\n@interface A",
        "MY_EXPORT OTHER_ONE\n@interface A",
      ],
      [
        "@interface NS_SWIFT_NAME(Y) MY_EXPORT A",
        `@interface${" ".repeat(28)}A`,
      ],
    ] as const)
      assert.equal(readAppleMacros(content), expected, content);
  });
});

describe("Objective-C++ declarations", () => {
  const read = async (content: string) =>
    declared(await analyze(content, "Thing.mm"));

  it("reads what C++ declares beside what Objective-C declares", async () => {
    assert.deepEqual(
      await read(`namespace app {
class Shared {
public:
  void run(int x);
  void run(const char *s);
};
template <typename T> T clamp(T v) { return v; }
}
void app::Shared::run(int x) {}
@interface Bridge : NSObject {
  app::Shared _shared;
}
@property (getter=isOn) BOOL on;
- (void)add:(std::vector<int>)items to:(id)target;
@end
@implementation Bridge
- (BOOL)isOn { auto f = [=]() { return [self run:@{@"a": @1}]; }; return YES; }
- (void)add:(std::vector<int>)items to:(id)target {}
@end
extern "C" void helper(void) {}
`),
      [
        "class app.Shared",
        "method app.Shared.run(const char*)",
        "function app.clamp(T)",
        "method app.Shared.run(int)",
        "property Bridge.on",
        "class Bridge",
        "method Bridge.add:to:",
        "function helper(void)",
      ],
    );
  });

  // Overloads are told apart by their parameters; a selector needs no such
  // thing, and a class method and an instance method are told by their sign.
  it("names a method by its selector, not by its sign as if an overload", async () => {
    assert.deepEqual(
      await read(
        "@interface F\n- (void)a:(int)x;\n+ (id)shared;\n- (void)shared;\n@end\n",
      ),
      ["class F", "method F.a:", "method F.+shared", "method F.-shared"],
    );
  });

  it("keeps two C++ classes of one name apart from an Objective-C class", async () => {
    assert.deepEqual(
      await read(
        "namespace a { struct F { int x; }; }\nnamespace b { class F {}; }\n@interface F\n@end\n@implementation F\n@end\n",
      ),
      ["class struct.a.F", "class b.F", "class F"],
    );
  });

  it("reports a macro it does not know beside a selector at its line", async () => {
    const result = await analyze(
      "class C {};\n@interface F\n- (void)run MY_UNREAD;\n@end\n",
      "Thing.mm",
    );
    assert.deepEqual(declared(result), ["class C", "class F", "method F.run"]);
    assert.deepEqual(findings(result), ["MACRO_UNREAD@3"]);
  });

  it("reads the functions of every branch of a conditional", async () => {
    assert.deepEqual(
      await read(
        "#if DEBUG\nstatic void onlyDebug() {}\n#else\nstatic void onlyRelease() {}\n#endif\n",
      ),
      ["function onlyDebug()", "function onlyRelease()"],
    );
  });

  it("lists operators and destructors, in a class and out of it", async () => {
    assert.deepEqual(
      await read(
        "struct V { ~V(); V operator+(V o); };\nV::~V() {}\nV V::operator+(V o) { return o; }\nbool operator!(V v) { return true; }\n@implementation F\nbool V::operator<(V o) { return true; }\n@end\n",
      ),
      [
        "class struct.V",
        "method V.~V()",
        "method V.operator+(V)",
        "function operator!(V)",
        "class F",
        "method V.operator<(V)",
      ],
    );
  });

  it("lists a macro with a body as C++ does", async () => {
    const source =
      "TEST(Suite, Name)\n{\n  run(9);\n}\nTEST_F(A, b) {\n}\nMM(a)(b)\n{\n}\n";
    const result = await analyze(source, "Thing.mm");
    assert.deepEqual(declared(result), [
      "function TEST(Suite,Name)",
      "function TEST_F(A,b)",
      "function MM(a)(b)",
    ]);
    assert.deepEqual(findings(result), []);
    assert.deepEqual(
      declared(await analyze(source, "Thing.cpp")),
      declared(result),
    );
  });

  const unreadLines = async (content: string, path: string) =>
    ((await analyze(content, path)).uncoveredRanges ?? [])
      .map(({ startLine, endLine }) => [startLine, endLine] as const)
      .sort(([a], [b]) => a - b);

  it("reports a macro with a body over all of its lines", async () => {
    const source =
      "@implementation F\nRCT_EXPORT_METHOD(x)\n{\n  run(9);\n}\n@end\nRCT_EXPORT_METHOD(add:(int)a)\n{\n  run(9);\n}\n";
    for (const path of ["Thing.m", "Thing.mm"])
      assert.deepEqual(
        await unreadLines(source, path),
        [
          [2, 5],
          [7, 10],
        ],
        path,
      );
  });

  it("reports a macro beside a name over all of its lines", async () => {
    const source =
      "@interface F\n- (void)a\n  MY_UNREAD(\n  1,\n  2);\n@property int b\n  OTHER_UNREAD(\n  1);\n@end\n";
    for (const path of ["Thing.m", "Thing.mm"])
      assert.deepEqual(
        await unreadLines(source, path),
        [
          [3, 5],
          [7, 8],
        ],
        path,
      );
  });

  // As `.cpp` does: only a name spelled as a macro stands for a macro call.
  it("lists a name not spelled as a macro beside an unknown macro", async () => {
    const result = await analyze(
      "struct T { static DWORD WINAPI Main(LPVOID p) { return 0; } };\nstruct S { void LOCKS_EXCLUDED(mu) m() {} };\nEXPORT(int) g() { return 0; }\n",
      "Thing.mm",
    );
    assert.deepEqual(declared(result), [
      "class struct.T",
      "class struct.S",
      "method T.Main(LPVOID)",
      "method S.m()",
      "function g()",
    ]);
    assert.deepEqual(findings(result), [
      "MACRO_UNREAD@1",
      "MACRO_UNREAD@2",
      "MACRO_UNREAD@3",
    ]);
  });

  // A conversion operator has no type before its name and is no macro call.
  it("lists a conversion operator without a finding", async () => {
    const result = await analyze(
      "struct V { operator bool() { return true; } };\n",
      "Thing.mm",
    );
    assert.deepEqual(declared(result), [
      "class struct.V",
      "method V.operator bool()",
    ]);
    assert.deepEqual(findings(result), []);
  });

  it("reads `#ifdef` before the first member of a class", async () => {
    const result = await analyze(
      "@interface F\n/*\n*/ #ifdef W\n- (void)draw;\n#endif\n@end\n",
      "Thing.mm",
    );
    assert.deepEqual(declared(result), ["class F", "method F.draw"]);
    assert.deepEqual(findings(result), ["PREPROCESSOR_CONDITION_UNRESOLVED@3"]);
  });

  it("keeps a class whole around C++ definitions inside it", async () => {
    assert.deepEqual(
      await read(
        '@implementation F\nK::K() {}\nK::~K() {}\nclass Inner;\nenum class E { A };\ntemplate <class T> void f(T t) {}\nusing X = int;\nextern "C" void c() {}\nnamespace n { void g() {} }\n- (void)a {}\n@end\n',
      ),
      [
        "class F",
        "function K.K()",
        "function K.~K()",
        "class Inner",
        "enum enum.E",
        "function f(T)",
        "type typedef.X",
        "function c()",
        "function n.g()",
        "method F.a",
      ],
    );
  });

  // Only a definition with a body and no type can be a macro call.
  it("lists a name spelled as a macro that opens no untyped body", async () => {
    const result = await analyze(
      "enum MY_KIND { kA };\nstruct MY_THING {};\ntemplate <class T> concept MY_SMALL = true;\nint RUN_ME(int x) { return x; }\nstruct BIG_S { BIG_S() {} };\n",
      "Thing.mm",
    );
    assert.deepEqual(declared(result), [
      "enum enum.MY_KIND",
      "class struct.MY_THING",
      "type MY_SMALL",
      "function RUN_ME(int)",
      "class struct.BIG_S",
      "method BIG_S.BIG_S()",
    ]);
    assert.deepEqual(findings(result), []);
  });

  // An operator written without its parentheses has neither a type nor a
  // function declarator.
  it("reports an operator it cannot read, which has no type", async () => {
    const result = await analyze("operator T* {}\n", "Thing.mm");
    assert.deepEqual(declared(result), []);
    assert.deepEqual(findings(result), ["MACRO_UNREAD@1"]);
    assert.match(result.diagnostics[0]?.message ?? "", /macro here \(\);/);
  });

  it("reads what C++ declares only at file scope, inside one too", async () => {
    const result = await analyze(
      '@implementation F\nS::operator bool() const { return true; }\nS::operator int() {}\nstatic_assert(sizeof(int) == 4, "x");\nnamespace fs = std::filesystem;\nextern template class Box<int>;\ntemplate class Box<long>;\nextern template void f<int>(int);\ntemplate void f<long>(long);\nasm("nop");\n- (void)a {}\n@end\n',
      "Thing.mm",
    );
    assert.deepEqual(declared(result), [
      "class F",
      "function S.operator bool() const",
      "function S.operator int()",
      "method F.a",
    ]);
    assert.deepEqual(findings(result), []);
  });

  it("lists no local of a block outside a method", async () => {
    const names = await read("static id x = ^{ Lock m(mu); };\n");
    assert.ok(!names.join().includes("m(mu)"));
  });

  it("lists no local of a method or a block", async () => {
    assert.deepEqual(
      await read(
        "@implementation F\n- (void)a { std::lock_guard<std::mutex> l(mutex_); run(^{ Lock m(mu); }); }\n@end\n",
      ),
      ["class F", "method F.a"],
    );
  });

  it("lists no local of a macro with a body", async () => {
    assert.deepEqual(await read("TEST(Suite, Name) {\n  Lock lock(mu);\n}\n"), [
      "function TEST(Suite,Name)",
    ]);
  });

  it("lists every declaration in a method or a block of a .m file", async () => {
    assert.deepEqual(
      declared(
        await analyze(
          "@implementation F\n- (void)a {\n  Lock held(mutex);\n  run(^{\n    int m(other_t);\n  });\n}\n@end\n",
          "F.m",
        ),
      ),
      ["class F", "method F.a", "function held", "function m"],
    );
  });

  it("reads a header said to be Objective-C++ with both", async () => {
    const result = await extractor.analyze({
      path: "Mixed.h",
      language: "objective-c++",
      content:
        "#include <string>\nnamespace n { struct S {}; }\n@interface F\n@property n::S value;\n@end\n",
    });
    assert.deepEqual(declared(result), [
      "class struct.n.S",
      "class F",
      "property F.value",
    ]);
  });
});

describe("the Apple macros Kibi knows", () => {
  it("blanks annotations with their arguments and keeps every place", () => {
    const text =
      'API_AVAILABLE(ios(13.0), macos(10.15))\r\n@interface A NS_SWIFT_NAME(B) // NS_INLINE\n@"API_AVAILABLE"';
    const read = readAppleMacros(text);
    assert.equal(read.length, text.length);
    assert.equal(
      read,
      `${" ".repeat(38)}\r\n@interface A ${" ".repeat(16)} // NS_INLINE\n@"API_AVAILABLE"`,
    );
  });

  it("writes an enum macro as the enum it declares", () => {
    for (const macro of [
      "NS_ENUM",
      "NS_OPTIONS",
      "NS_CLOSED_ENUM",
      "NS_ERROR_ENUM",
      "CF_ENUM",
      "CF_OPTIONS",
      "CF_CLOSED_ENUM",
    ]) {
      const text = `typedef ${macro}(NSInteger, Kind) { A };`;
      assert.equal(
        readAppleMacros(text).replace(/ +/g, " "),
        "enum Kind { A };",
        macro,
      );
    }
    assert.equal(
      readAppleMacros("NS_ENUM(unsigned int, Kind) { A };").replace(/ +/g, " "),
      "enum Kind { A };",
    );
    assert.equal(
      readAppleMacros("typedef NS_ENUM(NSInteger) { A };").replace(/ +/g, " "),
      "enum { A };",
    );
    const plain = "MY_ENUM(NSInteger, Kind) { A };";
    assert.equal(readAppleMacros(plain), plain);
  });

  it("keeps the line ends of arguments that span lines", () => {
    assert.equal(
      readAppleMacros("API_AVAILABLE(ios(1),\r\nmacos(2))\nx;"),
      `${" ".repeat(21)}\r\n${" ".repeat(9)}\nx;`,
    );
  });

  it("reads an enum macro however it is spaced", () => {
    for (const [text, read] of [
      ["typedef  NS_ENUM  (  NSInteger  ,  Kind  ) {A};", "enum Kind {A};"],
      ["typedef\nNS_ENUM(NSInteger,Kind){A};", "enum \n Kind {A};"],
      ["NS_ENUM (unsigned long long, Kind) {A};", "enum Kind {A};"],
      ["NS_ENUM(NSInteger)\n\n{A = (1)};", "enum \n\n{A = (1)};"],
      ["NS_ENUM( NSInteger ) {A = (1)};", "enum {A = (1)};"],
    ] as const)
      assert.equal(
        readAppleMacros(text).replace(/ +/g, " ").trim(),
        read.replace(/ +/g, " "),
        text,
      );
    for (const text of ["MY_NS_ENUM(a, B)", "NS_ENUM(NSInteger) x;"])
      assert.equal(readAppleMacros(text), text);
  });

  it("finds each head and member where it starts", () => {
    const code = [
      "  @interface A<T<U>> (B) : C <D>  ",
      "",
      "  {",
      " int x;",
      "}",
      "  -  (void)a;",
      " x = y - (z);",
      "@end",
    ].join("\n");
    const { heads, breaks } = objcClasses(code);
    assert.deepEqual(
      [...heads],
      [
        [2, ["@interface E_\n", "\n@end"]],
        [code.indexOf("@end"), ["", ""]],
      ],
    );
    assert.deepEqual(
      [...breaks].sort((a, b) => a - b),
      [0, code.indexOf("  -  ("), code.indexOf("@end"), code.length],
    );
  });

  it("finds where classes and their members start", () => {
    const code =
      "@protocol P;\n@interface A<T> : B <C> {\n int x;\n}\n- (void)a;\n@end\n@implementation A (D) X();\n@end\n";
    const { heads, breaks } = objcClasses(code);
    assert.deepEqual(
      [...heads].map(([at, [before]]) => [code.slice(at, at + 6), before]),
      [
        ["@inter", "@interface E_\n"],
        ["@end\n@", ""],
        ["@imple", "@implementation E_\n"],
        ["@end\n", ""],
      ],
    );
    assert.ok(breaks.has(code.indexOf("- (void)a")));
    assert.ok(breaks.has(code.indexOf(" X();")));
    assert.ok(!breaks.has(code.indexOf(" {\n int")));
  });
});

describe("a macro Kibi does not know, in every gap of a declaration", () => {
  const MACROS = ["MY_X", "ABC", "__lower_x", 'MY_X("a")'];
  const interface_ = (body: string) => `@interface F\n${body};\n@end\n`;
  const TYPES =
    "int|unsigned|long long|unsigned long long int|BOOL|NSString *|NSArray<NSString*> *|const char *|struct S";
  const METHODS = [
    ["zed", "F.zed"],
    ["zed : (int) x", "F.zed:"],
    ["zed : (int) x and : (int) y", "F.zed:and:"],
    ["zed : x : (int) y", "F.zed::"],
  ];
  const DECLARATIONS = [
    ...TYPES.split("|").map((type) => [
      `@property (nonatomic) ${type} zed`,
      "F.zed",
    ]),
    ["@property void (^zed)(int)", "F.zed"],
    ...["- (void) ", "- "].flatMap((head) =>
      METHODS.map(([rest, name]) => [head + rest, name]),
    ),
  ] as [string, string][];
  const readsAsLabel = (macro: string, before: string, after: string) =>
    macro === "ABC" && (before === "(int)" || before === ":" || after === ":");

  it("names the declaration rightly or reports the file", async () => {
    for (const [declaration, name] of DECLARATIONS)
      for (const [macro, tokens] of MACROS.map(
        (macro) => [macro, declaration.split(" ")] as const,
      ))
        for (let gap = 1; gap <= tokens.length; gap += 1) {
          const [before, after = ""] = [tokens[gap - 1], tokens[gap]];
          if (readsAsLabel(macro, before as string, after)) continue;
          const content = interface_(
            [...tokens.slice(0, gap), macro, ...tokens.slice(gap)].join(" "),
          );
          const result = await analyze(content);
          const read = declared(result).slice(1).join();
          const right = read.replace(/^\w+ /, "") === name;
          assert.ok(result.status !== "ok" || right, `${content}: ${read}`);
        }
  });

  it("keeps an all-capitals name, and a property beside another's getter", async () => {
    for (const [body, ...names] of [
      ["@property int ID", "F.ID"],
      ["@property NSString *URL", "F.URL"],
      ["@property unsigned int MY_ID", "F.MY_ID"],
      ["@property long long URL", "F.URL"],
      ["@property IBOutlet id ID", "F.ID"],
      ["- (void)a:(int)x URL:(int)y", "F.a:URL:"],
      ["- ID", "F.ID"],
      ["@property (getter=on) int up;\n@property int on", "F.up", "F.on"],
    ] as [string, ...string[]][]) {
      const result = await analyze(interface_(body));
      const read = result.symbols.slice(1).map((item) => item.qualifiedName);
      assert.deepEqual([result.status, read], ["ok", names], body);
    }
  });
});

describe("a member or a macro the grammar takes for code", () => {
  const protocol = (open: string) =>
    `@protocol P\n${open}\n- (void)m;\n#else\n- n;\n#endif\n@end\n`;

  it("reads the methods of a condition, and a macro body that reads as code", async () => {
    const opens = ["#ifndef X", "#if 1\n#elifdef Y", "/*\n*/#ifdef X"];
    for (const open of [...opens, "\\\n#ifdef X"]) {
      const names = declared(await analyze(protocol(open))).slice(1);
      assert.deepEqual(names, ["method protocol.P.m", "method protocol.P.n"]);
    }
    const bare = await analyze("/*\n*/ #ifdef X\n- (void)m;\n#endif");
    assert.deepEqual(findings(bare), ["PREPROCESSOR_CONDITION_UNRESOLVED@2"]);
    const macro = await analyze(
      "@implementation F\nRCT_EXPORT_METHOD(go)\n{\n  @throw [E a:1\n             b:2];\n}\n@end\n",
    );
    assert.deepEqual(declared(macro), ["class F"]);
    assert.deepEqual(findings(macro), ["MACRO_UNREAD@2"]);
    assert.match(`${macro.diagnostics[0]?.message}`, /\(RCT_EXPORT_METHOD\)/);
    // A pattern that backtracks over adjacent comments takes exponential time.
    const started = Date.now();
    const line = "/*a*/".repeat(200);
    const result = await analyze(`@interface F\n${line}\n@end\n`);
    assert.deepEqual(declared(result), ["class F"]);
    assert.ok(Date.now() - started < 5000);
  });
});
