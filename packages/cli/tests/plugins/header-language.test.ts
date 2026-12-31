// executable_for TEST-header-language-by-content
import { describe, expect, test } from "bun:test";
import { classifySource } from "../../src/plugins/source-classification.js";

/** How a `.h` header that no language is named for is classified. */
function header(content: string) {
  return classifySource("include/shared.h", content);
}

describe("the language of a .h header", () => {
  test("is C unless its code shows C++ or Objective-C", () => {
    const cases: [string, "c" | "cpp" | "objc" | "objcpp"][] = [
      ["", "c"],
      ["int shared(void);", "c"],
      ['#ifdef __cplusplus\nextern "C" {\n#endif\nint f(void);\n', "c"],
      ["// class Foo, @interface A\nint x;\n", "c"],
      ["class Foo {\npublic:\n  int x;\n};\n", "cpp"],
      ["@interface A : NSObject\n@end", "objc"],
      ["namespace n {}\n@interface A\n@end", "objcpp"],
    ];
    for (const [content, language] of cases)
      expect([content, header(content)]).toStrictEqual([
        content,
        { kind: "language", language, source: "content" },
      ]);
  });

  test("is never left ambiguous", () => {
    for (const content of [
      "",
      "1;\n",
      "% notes only\n",
      "#!/usr/bin/env python\nint x;\n",
      "not a program at all",
    ])
      expect(header(content).kind).not.toBe("ambiguous");
  });

  test("takes no sign from a literal, a comment or an attribute", () => {
    for (const content of [
      `void f(int c) { switch (c) { case '"': puts("std::x"); } }`,
      `char q = '\\''; const char *s = "class A::b";`,
      `int x;\n/* std::vector\n${"a".repeat(70_000)}\n*/`,
      "int x; // nullptr \\\nstd::x\n",
      'const char *s = R"(\nnamespace n\n)";',
      'const char *s = u8R"x(\n)"\nnamespace n\n)x";',
      "[[gnu::unused]] static int x;",
      '[[deprecated("std::x")]] int f(void);',
    ])
      expect([content, header(content)]).toStrictEqual([
        content,
        { kind: "language", language: "c", source: "content" },
      ]);
  });

  test("still reads C++ after a literal, a comment or an attribute", () => {
    for (const content of [
      "char q = '\"';\nstd::string s;",
      '/* say "x" */ class A {};',
      "virtual[[nodiscard]]int f();",
      "int a = 1'000'000;\nnamespace n {}",
      "// it's here\nclass A {};",
      '/* a " */\nclass A {};',
      "#error can't\nclass A {};",
      'const char *s = STR"(";\nclass A {};',
      'const char *s = LR"(a)";\nclass A {};',
      "[[nodiscard]] int f();\nnamespace n {}",
      'long double operator""_km(long double);',
    ])
      expect([content, header(content)]).toStrictEqual([
        content,
        { kind: "language", language: "cpp", source: "content" },
      ]);
  });

  test("reads a long run of one piece of text once", () => {
    const start = performance.now();
    for (const piece of ['\\"', "\\'", "//\\\n", "\n", "\r", "  ", "ab"])
      expect(header(piece.repeat(32_768)).kind).toBe("language");
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
