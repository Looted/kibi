// executable_for TEST-kibi-tree-sitter-language-packs
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SourceAnalysisResultV2 } from "@getkibi/plugin-sdk";
import { validateSourceAnalysisResultV2 } from "@getkibi/plugin-sdk";

const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");
const { blankIdioms, blankForParsing, readSource } = await import(
  "../dist/preprocessor-idioms.js"
);

/** Only the extern template statements blanked. */
const blankExternTemplates = (content: string): string =>
  blankIdioms(content, { header: false, externTemplates: true });

/** A C file as the grammar is given it: only the header idioms blanked. */
const blankHeaderIdioms = (content: string): string =>
  blankIdioms(content, { header: true, externTemplates: false });
// Loaded before the first analysis, like the idioms above: see
// stryker.treesitter.conf.mjs.
await import("../dist/declarations-cfamily.js");
await import("../dist/preprocessor-passes.js");
await import("../dist/macro-reading.js");
await import("../dist/declarations-objc.js");
await import("../dist/objc-reading.js");
const extractor = createTreeSitterSymbolExtractor();

async function analyze(
  path: string,
  content: string,
  language?: string,
): Promise<SourceAnalysisResultV2> {
  const input = { path, content, ...(language ? { language } : {}) };
  const result = await extractor.analyze(input);
  assert.deepEqual(validateSourceAnalysisResultV2(result, input), result);
  return result;
}
const codesOf = (result: SourceAnalysisResultV2): string[] =>
  result.diagnostics.map((entry) => entry.code);

const HEADER = `/* match.h: scoring */
#ifndef MATCH_H
#define MATCH_H MATCH_H

#ifdef __cplusplus
extern "C" {
#endif

typedef double score_t;

int has_match(const char *needle, const char *haystack);

#if 0
int retired(void);
#endif

#ifdef __cplusplus
}
#endif

#endif /* MATCH_H */
`;

describe("C and C++ header idioms", () => {
  it("reads a guarded header as the code the compiler sees", async () => {
    const cases: ReadonlyArray<readonly [string, string | undefined]> = [
      ["src/match.h", "c"],
      ["src/match.h", "cpp"],
      ["src/match.hpp", undefined],
    ];
    for (const [path, language] of cases) {
      const result = await analyze(path, HEADER, language);
      assert.equal(result.status, "ok", JSON.stringify(result.diagnostics));
      assert.deepEqual(
        result.symbols.map((entry) => [entry.name, entry.startLine]),
        [
          ["score_t", 9],
          ["has_match", 11],
          ["retired", 14],
        ],
      );
    }
  });

  it("keeps every line and column where it was", () => {
    const blanked = blankHeaderIdioms(HEADER);
    assert.equal(blanked.length, HEADER.length);
    assert.deepEqual(
      blanked.split("\n").map((line) => line.length),
      HEADER.split("\n").map((line) => line.length),
    );
    assert.equal(blanked.split("\n")[8], "typedef double score_t;");
    assert.equal(blanked.split("\n")[1]?.trim(), "");
    assert.equal(
      blankHeaderIdioms("a\r\n#if 0\r\nb\r\n#endif\r\n"),
      "a\r\n     \r\n \r\n      \r\n",
    );
  });

  it("leaves a guard whose #define has a body, and lexes comments and digraphs", () => {
    const body = "#ifndef run\n#define run system\nint f(void);\n#endif\n";
    assert.equal(blankHeaderIdioms(body), body);
    for (const guard of ["#define G 1", "#define G G"])
      assert.equal(
        blankHeaderIdioms(`#ifndef G\n${guard}\nint f(void);\n#endif\n`)
          .split("\n")[1]
          ?.trim(),
        "",
      );
    // `%:endif` closes `#if 0`; a `//` comment ending in `\` goes on.
    assert.equal(
      blankHeaderIdioms("#if 0\n%:endif\nint f(void);\n").split("\n")[2],
      "int f(void);",
    );
    const spliced = "#if 0\n// a\\\n#endif\nint g;\n#endif\n";
    assert.equal(blankHeaderIdioms(spliced).split("\n")[4], "      ");
  });

  it("accepts the defined() spellings of both guards", () => {
    for (const open of ["#if !defined(G)", "#if !defined G", "# ifndef G"]) {
      const text = `${open}\n#define G\nint f(void);\n#endif\n`;
      assert.equal(blankHeaderIdioms(text).split("\n")[2], "int f(void);");
      assert.equal(blankHeaderIdioms(text).split("\n")[0]?.trim(), "");
    }
    for (const open of [
      "#if defined(__cplusplus)",
      "#if defined __cplusplus",
    ]) {
      const text = `${open}\n}\n#endif\n`;
      assert.equal(blankHeaderIdioms(text).trim(), "");
    }
  });

  it("leaves conditions it cannot decide as written", () => {
    const cases = [
      // The guard has an #else branch.
      "#ifndef G\n#define G\nint a;\n#else\nint b;\n#endif\n",
      // The define names another macro.
      "#ifndef G\n#define H\nint a;\n#endif\n",
      // Code follows the guard's #endif.
      "#ifndef G\n#define G\nint a;\n#endif\nint b;\n",
      // A continued directive line.
      "#ifndef G\n#define G \\\n 1\nint a;\n#endif\n",
      "#if 0 \\\n|| 1\nint a;\n#endif\n",
      "#if 0\n#define X \\\n 1\n#endif\n",
      // A __cplusplus block that declares something.
      '#ifdef __cplusplus\nextern "C" {\nint a;\n#endif\n',
      // __cplusplus with an else branch, and an unclosed #if 0.
      '#ifdef __cplusplus\nextern "C" {\n#else\n#endif\n',
      "#if 0\nint a;\n",
      // A guard-shaped file that never closes.
      "#ifndef G\n#define G\nint a;\n",
      // Only one code line.
      "#ifndef G\n",
    ];
    for (const text of cases) {
      assert.equal(blankHeaderIdioms(text), text, text);
    }
  });

  it("ignores directive-like text in comments and strings", () => {
    const text =
      '// #if 0\nconst char *s = "#if 0";\n/* #ifndef G\n#define G */\nint a;\n';
    assert.equal(blankHeaderIdioms(text), text);
    // An unterminated comment or string reads to the end without failing.
    assert.equal(blankHeaderIdioms("/* open"), "/* open");
    assert.equal(blankHeaderIdioms("char c = 'a\\'"), "char c = 'a\\'");
    assert.equal(blankHeaderIdioms("// end"), "// end");
  });

  it("still reports a condition it does not decide", async () => {
    const result = await analyze(
      "a.c",
      "#ifdef FEATURE\nint feature(void);\n#endif\n",
    );
    assert.deepEqual(codesOf(result), [
      "TREESITTER_PREPROCESSOR_CONDITION_UNRESOLVED",
    ]);
  });
});

describe("Terraform blocks without an address", () => {
  it("reads nested blocks as part of their resource and skips state refactoring blocks", async () => {
    const result = await analyze(
      "main.tf",
      [
        'variable "name" {',
        "  validation {",
        "    condition = true",
        '    error_message = "x"',
        "  }",
        "}",
        'resource "aws_s3_bucket" "this" {',
        "  lifecycle {",
        "    prevent_destroy = true",
        "  }",
        '  dynamic "rule" {',
        "    for_each = []",
        "    content {}",
        "  }",
        "}",
        "moved {",
        "  from = aws_s3_bucket.old",
        "  to   = aws_s3_bucket.this",
        "}",
        "import {",
        "  to = aws_s3_bucket.this",
        '  id = "b"',
        "}",
        "removed {",
        "  from = aws_s3_bucket.gone",
        "}",
        'check "health" {',
        "  assert {",
        "    condition     = true",
        '    error_message = "x"',
        "  }",
        "}",
      ].join("\n"),
    );
    assert.equal(result.status, "ok", JSON.stringify(result.diagnostics));
    assert.deepEqual(
      result.symbols.map((entry) => [entry.qualifiedName, entry.startLine]),
      [
        ['terraform:variable["name"]', 1],
        ['terraform:resource["aws_s3_bucket","this"]', 7],
      ],
    );
  });

  it("keeps resources between nested HCL blocks bound past the diagnostic cap", async () => {
    // 70 generic HCL blocks with a nested block each, so 70 local gaps: the
    // coalesced ranges must not cover the block headers.
    const content = Array.from(
      { length: 70 },
      (_, index) => `job "j${index}" {\n  task {\n    a = 1\n  }\n}`,
    ).join("\n");
    const result = await analyze("jobs.hcl", content);
    assert.equal(result.diagnostics.length, 64);
    assert.equal(result.symbols.length, 70);
    const swallowed = result.symbols.filter((entry) =>
      result.uncoveredRanges.some(
        (range) =>
          entry.startLine >= range.startLine &&
          entry.startLine <= range.endLine,
      ),
    );
    // Six merges are needed, and each swallows exactly one header; without
    // the symbol-aware order one span would cover every later block.
    assert.equal(swallowed.length, 6);
  });

  it("merges overlapping and same-line gaps before closing any gap between them", async () => {
    const nested = Array.from(
      { length: 40 },
      (_, index) =>
        `job "j${index}" {\n  task {\n    inner {\n      a = 1\n    }\n  }\n}`,
    ).join("\n");
    const result = await analyze("jobs.hcl", nested);
    assert.equal(result.diagnostics.length, 40);
    assert.equal(result.symbols.length, 40);
    assert(
      result.diagnostics.every(
        (entry) => entry.code === "TREESITTER_LOCAL_GAPS_SUMMARIZED",
      ),
    );
    const sameLine = Array.from(
      { length: 70 },
      (_, index) => `exec("a${index}"); exec("b${index}")`,
    ).join("\n");
    const python = await analyze("exec.py", sameLine);
    assert.equal(python.diagnostics.length, 64);
    assert.equal(python.diagnostics[0]?.range?.startColumn, 0);
  });

  it("keeps whole-file findings before the cap as they are when coalescing", async () => {
    const content = [
      "x = (",
      "y = )",
      ...Array.from({ length: 70 }, (_, index) => `exec("a${index}")`),
    ].join("\n");
    const result = await analyze("a.py", content);
    assert.equal(result.diagnostics.length, 64);
    assert.deepEqual(
      result.diagnostics.slice(0, 3).map((entry) => entry.code),
      [
        "TREESITTER_DECLARATION_PARSE_ERROR",
        "TREESITTER_SYNTAX_ERROR",
        "TREESITTER_LOCAL_GAPS_SUMMARIZED",
      ],
    );
  });
});

/** Asserts that exactly the lines at `indices` are blanked. */
function blanks(text: string, ...indices: number[]): void {
  const want = text
    .split("\n")
    .map((line, index) =>
      indices.includes(index)
        ? // Comments stay as they are written.
          line.replace(/\/\*.*?\*\/|\/\/.*|[^\r]/g, (text) =>
            text.length > 1 ? text : " ",
          )
        : line,
    )
    .join("\n");
  assert.equal(blankHeaderIdioms(text), want, JSON.stringify(text));
}

describe("C and C++ header idioms: exact reads", () => {
  it("finds directives only at the start of a line", () => {
    blanks("  #if 0\nb\n  #endif\n", 0, 1, 2);
    blanks("a #if 0\nb\n#endif\n");
    blanks("#if 0/1\nb\n#endif\n");
    // A line break other than a CRLF's in the line: not a directive.
    blanks("#if \r0\nb\n#endif\n");
    blanks(`#if 0${String.fromCharCode(0x2028)}x\nb\n#endif\n`);
    blanks("#if 0\r\nb\r\n#endif\r\n", 0, 1, 2);
    blanks("#if 0 // off\nb\n#endif // off\n", 0, 1, 2);
    blanks("#if ifdef __cplusplus\n}\n#endif\n");
  });

  it("reads comments as the compiler does", () => {
    blanks("#if/**/0\nb\n#endif\n", 0, 1, 2);
    blanks("/*/\n#if 0\n*/\nint a;\n#endif\n");
    blanks("#if 0\nb\n#endif\nint a; /* open", 0, 1, 2);
    // A backslash and blanks at the end splice a line comment.
    blanks("// a\\x\n#if 0\nb\n#endif\n", 1, 2, 3);
    blanks("// a\\\v\n#if 0\nb\n#endif\n");
    blanks("// a\\ \t\f\n#if 0\nb\n#endif\n");
  });

  it("reads string and character literals as the compiler does", () => {
    blanks("int c = '/*';\n#if 0\nb\n#endif\n", 1, 2, 3);
    blanks('char *s = "/*";\n#if 0\nb\n#endif\n', 1, 2, 3);
    blanks('char *s = "a"; /*\n#if 0\nb\n#endif\n*/\n');
    blanks('char *s = "a\\"b"; /*\n#if 0\nb\n#endif\n*/\n');
    blanks('char *s = "ab"; /*\n#if 0\nb\n#endif\n*/\n');
    // A literal ends at the line end unless a backslash and blanks splice
    // it: then the `/*` on the next line is in the literal.
    for (const splice of ["", " \t", "\v", "\r"])
      blanks(`char *s = "a\\${splice}\n/*";\n#if 0\nb\n#endif\n`, 2, 3, 4);
    for (const end of ["", "\\x", `\\${" ".repeat(90)}`])
      blanks(`char *s = "a${end}\n/*";\n#if 0\nb\n#endif\n`);
    blanks('#if 0\nb\n#endif\nchar *s = "open', 0, 1, 2);
  });

  it("reads #if 0 with every branch and nesting", () => {
    blanks("#if 0\n#ifdef X\n#else\n#endif\n#endif\n", 0, 1, 2, 3, 4);
    for (const branch of ["#else", "#elif 1", "#elifdef X", "#elifndef X"])
      blanks(`#if 0\na\n${branch}\nb\n#endif\n`);
    blanks("#if 0\n#if 0\nb\n#endif\n", 1, 2, 3);
    blanks("int a;\n#if 0\nb\n#endif\n#if 0\nc\n#endif\n", 1, 2, 3, 4, 5, 6);
  });

  it("refuses trigraphs and nothing else", () => {
    blanks("??=if 0\nb\n??=endif\n");
    blanks("#if 0\nb??x\n#endif\n", 0, 1, 2);
    blanks("");
    blanks("int a;\nint b;\n");
  });

  it("blanks exactly an include guard's three lines", () => {
    blanks("#ifndef G\n#define G\nint f;\n#endif\n", 0, 1, 3);
    blanks("#ifndef MY__H\n#define MY__H\nint f;\n#endif\n", 0, 1, 3);
    blanks("#ifndef H__\n#define H__\nint f;\n#endif\n", 0, 1, 3);
    blanks("#ifndef __H\n#define __H\nint f;\n#endif\n");
    for (const open of [
      "#if ! defined(GG)",
      "#if !defined( GG )",
      "#if !defined GG",
    ])
      blanks(`${open}\n#define GG\nint f;\n#endif\n`, 0, 1, 3);
    for (const define of ["#define G 1", "#define G G", "#define G  1"])
      blanks(`#ifndef G\n${define}\nint f;\n#endif\n`, 0, 1, 3);
    for (const text of [
      "#ifndef G\n#define G 2\nint f;\n#endif\n",
      "#ifndef G\n#define G 1 2\nint f;\n#endif\n",
      "#ifndef G\n#undef G\nint f;\n#endif\n",
      "#ifndef G\nint f;\n#endif\n",
      "#ifndef G junk\n#define G\nint f;\n#endif\n",
      "#elifndef G\n#define G\nint f;\n#endif\n",
      "#if ifndef G\n#define G\nint f;\n#endif\n",
    ])
      blanks(text);
  });

  it("blanks exactly a C++ linkage guard", () => {
    for (const open of [
      "#ifdef __cplusplus",
      "#if defined( __cplusplus )",
      "#if defined __cplusplus",
    ])
      for (const body of [
        'extern "C" {',
        'extern  "C"  {',
        'extern "C"{',
        "  }",
      ])
        blanks(`int a;\n${open}\n\n${body}\n\n#endif\nint b;\n`, 1, 2, 3, 4, 5);
    blanks("#ifdef X\n}\n#endif\n");
    blanks("#ifdef __cplusplus_x\n}\n#endif\n");
    blanks('#ifdef __cplusplus\nextern "C" {\nint a;\n#endif\n');
  });
});

/** What may be blanked of each line, for a file given by its lines. */
function statements(...lines: string[]): string[] {
  return readSource(lines.join("\n")).statements.split("\n");
}

function code(...lines: string[]): string[] {
  return readSource(lines.join("\n")).code;
}

describe("reading the file before blanking", () => {
  it("lists no comment where there is none", () => {
    assert.deepEqual(readSource('int a = "/* b */";\n').comments, []);
  });

  it("blanks only what it is asked for", () => {
    const guard = "#ifdef __cplusplus\n}\n#endif\n";
    const instantiation = "extern template class V<int>;\n";
    const content = `${guard}${instantiation}`;
    assert.ok(blankHeaderIdioms(content).endsWith(instantiation));
    assert.ok(blankExternTemplates(content).startsWith(guard));
  });

  it("ends a statement before the line of the next instantiation", () => {
    // Inside brackets, where the shape alone would let the first one through.
    for (const next of ["extern template", " \t extern  template"]) {
      const content = `extern template class V<\n${next}>;`;
      assert.equal(blankExternTemplates(content), content);
    }
  });

  it("makes comments spaces and literals zeros, line by line", () => {
    const lines = ["a /* b", "c */ d // e", "f \"g\" 'h';"];
    assert.deepEqual(statements(...lines), [
      "a     ",
      "     d     ",
      "f 000 000;",
    ]);
    assert.deepEqual(code(...lines), ["a     ", "     d ", "f \"g\" 'h';"]);
    assert.deepEqual(statements("a /* b"), ["a     "]);
    // The comment goes on, and so does the line.
    assert.deepEqual(statements("a // b \\", "c", "d"), ["a       ", "#", "d"]);
  });

  it("tells apart what only looks like a comment or a literal", () => {
    assert.deepEqual(code("a // e"), ["a "]);
    assert.deepEqual(statements('f(")"R"(a)" b) c'), ["f(000R00000 b) c"]);
    // The close is looked for after the opening, not over it.
    assert.deepEqual(statements('f()R"R(a)R" b'), ["f()R0000000 b"]);
    assert.deepEqual(statements('1"a" b'), ["1000 b"]);
    assert.deepEqual(statements(`1'000 /* c */ ${"x".repeat(100)}`), [
      `1'000         ${"x".repeat(100)}`,
    ]);
    assert.deepEqual(statements('R="(a" b'), ["R=0000 b"]);
    assert.deepEqual(statements('R" "(x" y'), ["R000(x000"]);
    assert.deepEqual(statements("1 + 'a' b"), ["1 + 000 b"]);
    assert.deepEqual(statements("V#x"), ["V#x"]);
    assert.deepEqual(statements("#define A \\", "b /* c", "d */ e", "f"), [
      "###########",
      "######",
      "######",
      "f",
    ]);
    assert.deepEqual(statements("x", "#define A /* b", "c */ d", "e"), [
      "x",
      "##############",
      "######",
      "e",
    ]);
  });

  it("keeps a carriage return where it was", () => {
    assert.deepEqual(statements("a // b\r", '"c\r', "d /* e\r", "*/"), [
      "a     \r",
      "00\r",
      "d     \r",
      "  ",
    ]);
  });

  it("ends a literal at its quote, its line or a splice", () => {
    assert.deepEqual(statements('"a\\"b" c', "'d", "e"), [
      "000000 c",
      "00",
      "e",
    ]);
    assert.deepEqual(statements('"a \\', 'b" c'), ["0000", "####"]);
    assert.deepEqual(statements('"a \\  ', 'b" c'), ["000000", "####"]);
    assert.deepEqual(statements('"a'), ["00"]);
  });

  it("blanks a raw string whole, whatever it holds", () => {
    for (const prefix of ["R", "u8R", "uR", "UR", "LR"]) {
      const [first, second, third] = code(
        `${prefix}"(one`,
        '#if 0 "',
        ')" two',
      );
      assert.equal(first?.trim(), prefix);
      assert.equal(second?.trim(), "");
      assert.equal(third?.trim(), "two");
    }
    assert.deepEqual(statements('x = R"ab(c)a" d)ab" e;'), [
      "x = R00000000000000 e;",
    ]);
    assert.deepEqual(statements('R"(a', "b"), ["R000", "0"]);
    // `xR` is a name, and a delimiter is at most sixteen characters.
    assert.deepEqual(statements('xR"(a)" b'), ["xR00000 b"]);
    assert.deepEqual(statements('R"a b(" c'), ["R000000 c"]);
    const long = "d".repeat(16);
    assert.deepEqual(code(`R"${long}(a`, `)${long}" b`)[0]?.trim(), "R");
    const longer = "d".repeat(17);
    assert.equal(code(`R"${longer}(a"`)[0], `R"${longer}(a"`);
  });

  it("reads a digit separator as part of its number", () => {
    for (const number of ["1'000", "0x1F'FF", ".5'5", "n = 12.5e1'0"]) {
      assert.deepEqual(statements(`${number} /* c */`), [`${number}        `]);
    }
    assert.deepEqual(statements("a1'b' c"), ["a1000 c"]);
    assert.deepEqual(statements("u8'a' c"), ["u8000 c"]);
    assert.deepEqual(statements("x.y'b' c"), ["x.y000 c"]);
    assert.deepEqual(statements("f(a, 'b') c"), ["f(a, 000) c"]);
  });

  it("marks every line of a directive or a continuation", () => {
    assert.deepEqual(statements("#define A \\", "b", "c"), [
      "###########",
      "#",
      "c",
    ]);
    assert.deepEqual(statements("  #if x", "y"), ["#######", "y"]);
    assert.deepEqual(statements("%:define A", "??=define B", "z # w"), [
      "##########",
      "###########",
      "z # w",
    ]);
    assert.deepEqual(statements("a \\ ", "b", "c"), ["a \\ ", "#", "c"]);
    assert.deepEqual(statements("#define A /* b", "c */ d", "e"), [
      "##############",
      "######",
      "e",
    ]);
    assert.deepEqual(statements("/* b", "c */ #if x", "d"), [
      "    ",
      "##########",
      "d",
    ]);
    // A comment in plain code carries no continuation.
    assert.deepEqual(statements("a /* b", "c */ d", "e"), [
      "a     ",
      "     d",
      "e",
    ]);
    // An unfinished literal ends with its line, and its directive with it.
    assert.deepEqual(statements("#error don't", "a"), ["############", "a"]);
  });

  it("opens no directive on a line that goes on from another", () => {
    assert.deepEqual(code("#define S(x) \\", "  #x", "#if 1"), [
      "#define S(x) \\",
      "x",
      "#if 1",
    ]);
  });
});

/** The statement is blanked whole, or the text is left as written. */
function blanked(statement: string): boolean {
  const out = blankExternTemplates(statement);
  if (out === statement) return false;
  assert.equal(out, statement.replace(/[^\r\n]/g, " "), statement);
  return true;
}

describe("an instantiation that may not stand alone", () => {
  // A break outside brackets may stand between an instantiation that lost its
  // `;` and the next declaration, however the two lines read.
  it("leaves a head that another declaration may follow", async () => {
    for (const content of [
      "extern template MY_INSTANTIATION\nstd::vector<int> Kept();\n",
      "extern template MY_INSTANTIATION\n::std::vector<int> Kept();\n",
      "extern template MY_INSTANTIATION\nstd::vector<int> (Kept)(int);\n",
      "extern template MY_INSTANTIATION\nstd::vector<int> (*Kept())(int);\n",
      "extern template MY_INSTANTIATION\nstd::vector<int> (max)(int);\n",
      "extern template MY_INSTANTIATION(x)\n(max)(int);\n",
      "extern template void\nVec<int> Kept();\n",
      "extern template MY_INSTANTIATION\nvoid\nKept<int>();\n",
      "extern template MY_INSTANTIATION\ndecltype(x) Kept<int>();\n",
      "extern template MY_INSTANTIATION\nVec<int>\nKept();\n",
      "extern template\n  MY_INSTANTIATION\n  Vec<int> Kept();\n",
      "extern template class\n  EXPORT\n  V<int>\n  Kept<int>;\n",
      "extern template class EXPORT\nV<int>\nKept<int>;\n",
      "extern template void f<int>(int)\nBEGIN_NS;\n",
      "extern\ntemplate void f<int>(int);\n",
      "extern template\n  void f<int>(int);\n",
      "extern template\n\n  class ns::V<int>;\n",
      "extern template void f<int>(int)\n;\n",
      "extern template class V<int>\n;\n",
      // One declaration each, which a rule about lines cannot tell from two.
      "extern template void\n  f<int>(int);\n",
      "extern template CORE_EXPORT void\n  Box<int>::put(int);\n",
      "extern template void\n  ns::\n  f<int>(int);\n",
      "extern template void f\n<int>(int);\n",
      "extern template class\n  ns::V<int>;\n",
    ])
      assert.equal(blankExternTemplates(content), content);
  });

  it("reads past a break inside brackets", () => {
    for (const statement of [
      "extern template void f<int,\n  char>(int,\n  char);",
      "extern template class V<\n  int>;",
      "extern template void f<int>(int) noexcept(true);",
      "extern template void f<int>(int) const;",
    ])
      assert.equal(blankExternTemplates(statement).trim(), "", statement);
  });

  // Without the instantiation, what stands above it would take what follows.
  it("blanks only after a statement, brace or directive has ended", async () => {
    const instantiation = "extern template class V<int>;\n";
    const namespace = "namespace ns { void Kept(); }\n";
    for (const [above, below, kept] of [
      ["ABSL_NAMESPACE_BEGIN", "using Kept = int;\n", ["typedef.Kept"]],
      [
        "ABSL_NAMESPACE_BEGIN",
        "template <class T> void Kept(T);\n",
        ["Kept(T)"],
      ],
      ["ABSL_NAMESPACE_BEGIN", "template <class T> class Kept {};\n", ["Kept"]],
      // Read as written, this one yields no name, rather than a wrong one.
      ["ABSL_NAMESPACE_BEGIN", namespace, []],
      ["__declspec(dllexport)", namespace, ["ns.Kept()"]],
      ["[[gnu::x]]", namespace, ["ns.Kept()"]],
      ["__extension__", namespace, ["ns.Kept()"]],
      ["template <class T>", namespace, ["ns.Kept()"]],
    ] as const) {
      const content = `${above}\n${instantiation}${below}`;
      assert.equal(blankExternTemplates(content), content, above);
      const read = await analyze("a.cpp", content);
      assert.deepEqual(
        read.symbols.map((symbol) => symbol.qualifiedName),
        kept,
        content,
      );
    }
    for (const above of [
      "",
      " \n\n",
      "int a;\n// why\n",
      "namespace n {\n",
      "}\n",
      "#define A 1\n",
    ])
      assert.equal(
        blankExternTemplates(`${above}${instantiation}`).trim(),
        above.trim(),
        above,
      );
  });
});

describe("what counts as one explicit instantiation", () => {
  it("takes a class named with its template arguments", () => {
    for (const statement of [
      "extern template class V<int>;",
      "  extern  template  struct  V <int> ;",
      "extern template union V<int>;",
      "extern template class ::ns::V<int>;",
      "extern template class ns :: V<int>;",
      "extern template class A<T>::B<U>;",
      "extern template class A<T>::template B<U>;",
      "extern template class API V<int>;",
      "extern template class API_2 EXPORT(x) V<int>;",
      "extern template class EXPORT (x) V<int>;",
      "extern template class [[deprecated]] V<int>;",
      "extern template class V<(a > b)>;",
      "extern template class V<'a'>;",
      "extern template class V<(a < b)>;",
      "extern template class API  V<int>;",
      "extern template class :: V<int>;",
      "extern template class A <T>::B<U>;",
      "extern template class A<T> ::B<U>;",
      "extern template class A<T>:: B<U>;",
      "extern template class A<T>::template  B<U>;",
      "extern template class V<a[1 > 0]>;",
      "extern template class V<A<B<int>>>;",
      "extern template class V<int,\n  int>;",
    ])
      assert.ok(blanked(statement), statement);
  });

  it("leaves a class statement of any other shape", () => {
    for (const statement of [
      "extern template class V;",
      "extern template class V<int> x;",
      "extern template class V<int> class W<int>;",
      "extern template class V<int>\nint x;",
      "extern template class V<int> \r\n  W<int>;",
      "extern template class V<int;",
      "extern template class V<int>);",
      "extern template class V<int> f(int);",
      "extern template classes V<int>;",
      "extern template class V<int>\n ::W<int>;",
      "extern template\nclass V<int>;",
      "extern template class V<int>\n::W<int>;",
    ])
      assert.ok(!blanked(statement), statement);
  });

  it("takes a function with one parameter list and its qualifiers", () => {
    for (const statement of [
      "extern template void f<int>(int);",
      "extern template void f(int);",
      "extern template void Box<int>::put(int) const;",
      "extern template void Box<int>::put(int) volatile & noexcept;",
      "extern template void Box<int>::put(int) && noexcept(true);",
      "extern template void f<int>(int) throw();",
      "extern template void f<int>(int) override final;",
      "extern template void f<int>(int) AB X2_Y GUARDED(mu);",
      'extern template void f<int>(const char* = R"(a)");',
      "extern template decltype(a) f<int>(int);",
      "extern template decltype (a) f<int>(int);",
      "extern template __declspec (dllexport) void f<int>(int);",
      "extern template __attribute__((weak)) void f<int>(int);",
      "extern template alignas(8) int f<int>(int);",
      "extern template classy f<int>(int);",
      "extern template const struct S* f<int>(int);",
      "extern template void f<int>(int)noexcept(true);",
      "extern template void f<int>(int,\n  int);",
    ])
      assert.ok(blanked(statement), statement);
  });

  it("leaves a function statement that may be two", () => {
    for (const statement of [
      "extern template void\nint real(int);",
      "extern template\nint real(int);",
      "extern template void f<int>\nint real(int);",
      "extern template void f<int>\r\nint real(int);",
      "extern template void f<int>(int)\nint real(int);",
      "extern template void f<int>(int)\nINT real(int);",
      "extern template void f<int>(int) X;",
      "extern template void f<int>(int) Xy;",
      "extern template void f<int>(int) x(int);",
      "extern template int value<int>;",
      "extern template void\nf<int>(int);",
      "extern template void f<int>\n(int);",
    ])
      assert.ok(!blanked(statement), statement);
  });

  it("leaves operators and whatever a brace or a label breaks", () => {
    for (const statement of [
      "extern template A& A::operator<<(const char& v);",
      "extern template class V<decltype(X{})>;",
      "extern template class V<int>\npublic:\n;",
      "xx extern template class V<int>;",
    ])
      assert.equal(blankExternTemplates(statement), statement);
  });

  it("leaves a trigraph file as written", () => {
    const content = "??=define A 1\nextern template class V<int>;\n";
    assert.equal(blankExternTemplates(content), content);
  });

  it("blanks each statement and keeps what stands between", () => {
    assert.equal(
      blankExternTemplates(
        "a;\nextern template class V<int>;\nb;\nextern template class W<int>;\nc;\n",
      ),
      `a;\n${" ".repeat(29)}\nb;\n${" ".repeat(29)}\nc;\n`,
    );
  });
});

describe("blanking leaves comments as they are", () => {
  it("reads a block whose last line goes on past the end of the file", async () => {
    const before = "int before();\n";
    for (const [content, names] of [
      [`${before}#if 0\n#endif // x \\`, ["before()"]],
      [`${before}#if 0\n#endif /* x`, ["before()"]],
      [`${before}#if 0\n#endif /* x\nint ghost;\n`, ["before()"]],
      [`#ifndef G\n#define G\n${before}#endif // x \\`, ["before()"]],
      ["#ifdef __cplusplus\n}\n#endif // x \\", []],
    ] as const) {
      // Blanked, the comment with it, and every line kept.
      const given = blankForParsing(content, "cpp");
      assert.equal(given.length, content.length);
      assert.equal(given.split("\n").length, content.split("\n").length);
      assert.doesNotMatch(given, /#|x|ghost/);
      const result = await analyze("a.cpp", content);
      assert.equal(result.status, "ok", content);
      assert.deepEqual(
        result.symbols.map((symbol) => symbol.qualifiedName),
        names,
      );
    }
  });

  it("leaves a comment that ends the file where nothing is blanked", () => {
    for (const content of ["#if 0\n#endif\nint a; // x \\", "int a; /* x"])
      assert.ok(blankHeaderIdioms(content).endsWith(content.slice(-6)));
  });

  it("blanks around a comment that crosses what is blanked", () => {
    assert.equal(
      blankExternTemplates("/* a\n b */ extern template class V<int>;\nx;"),
      `/* a\n b */ ${" ".repeat(29)}\nx;`,
    );
    assert.equal(
      blankExternTemplates("extern template class V</* a */int>; // b"),
      `${" ".repeat(24)}/* a */${" ".repeat(5)} // b`,
    );
    assert.equal(
      blankHeaderIdioms("#if 0\nx\n#endif /* t\n */\ny;"),
      "     \n \n       /* t\n */\ny;",
    );
    assert.equal(
      blankHeaderIdioms("#ifndef G\n#define G /* h\n i */\ny;\n#endif"),
      "         \n          /* h\n i */\ny;\n      ",
    );
  });

  it("leaves a directive a comment carries on to more code", () => {
    for (const content of [
      "#ifndef G\n#define G /* h\n i */ 5\ny;\n#endif",
      "#ifndef G /* h\n i */ && X\n#define G\ny;\n#endif",
      "#if 0 // a\n#endif /* t\n */ junk\ny;",
      "#ifdef __cplusplus /* a\n\n b */ x\n}\n#endif",
    ])
      assert.equal(blankHeaderIdioms(content), content, content);
  });
});

describe("where blanking stops", () => {
  it("reads a splice behind a carriage return or at the very start", () => {
    assert.deepEqual(statements("a \\\r", "b"), ["a \\\r", "#"]);
    assert.deepEqual(statements("\\", "b"), ["\\", "#"]);
  });

  it("opens a comment only at a slash and a literal only at a quote", () => {
    assert.deepEqual(statements('"*x" y'), ["0000 y"]);
    assert.deepEqual(statements('"/x" y'), ["0000 y"]);
    assert.deepEqual(statements("a / b c"), ["a / b c"]);
    assert.deepEqual(code("a / b c"), ["a / b c"]);
  });

  it("leaves a statement that never ends or ends in a brace", () => {
    for (const content of [
      "extern template class V<int>",
      "extern template class V<int> {};",
      "extern template class V<int>};",
    ])
      assert.equal(blankExternTemplates(content), content);
  });

  it("leaves a statement of 2,000 characters or more", () => {
    // The `;` stands this many characters after the start.
    const long = (end: number) =>
      `extern template class V<${"a".repeat(end - 25)}>;`;
    assert.equal(long(1999).indexOf(";"), 1999);
    assert.ok(blanked(long(1999)));
    assert.ok(!blanked(long(2000)));
    const after = `${" ".repeat(3000)}\nextern template class V<int>;`;
    assert.notEqual(blankExternTemplates(after), after);
  });

  it("keeps a directive whose comment carries code two lines down", () => {
    const content = "#ifndef G\n#define G /* h\n\n i */ 5\ny;\n#endif";
    assert.equal(blankHeaderIdioms(content), content);
    const condition = "#if 0 /*\n*/ || 1\nx\n#endif";
    assert.equal(blankHeaderIdioms(condition), condition);
    assert.equal(
      blankHeaderIdioms("#if 0 /*\n */\nx\n#endif"),
      "      /*\n */\n \n      ",
    );
    // A lone carriage return ends no line.
    blanks("#if \r0\nb\n#endif\n// defined\n");
  });

  it("blanks only what each function is for", () => {
    const template = "extern template class V<int>;";
    const disabled = "#if 0\nx\n#endif";
    assert.equal(blankHeaderIdioms(template), template);
    assert.equal(blankExternTemplates(disabled), disabled);
    const both = `${disabled}\n${template}`;
    assert.equal(blankForParsing(both, "c"), `     \n \n      \n${template}`);
    assert.equal(blankForParsing(both, "cpp").trim(), "");
  });
});

describe("specifiers before a conversion function defined outside its class", () => {
  /** The text the grammar is given, and where the specifiers were taken. */
  const conversions = (content: string, language: "c" | "cpp" = "cpp") => {
    const found = new Map<number, number>();
    const text = blankForParsing(content, language, false, found);
    return { text, found: [...found] };
  };
  const rest = "S::operator bool() const { return h; }";
  /** `content` with each of these words blank. */
  const without = (content: string, ...words: string[]) =>
    words.reduce(
      (text, word) => text.replace(word, " ".repeat(word.length)),
      content,
    );

  it("are blank, and each place is told", () => {
    for (const word of [
      "inline",
      "__inline",
      "__inline__",
      "__forceinline",
      "constexpr",
      "consteval",
      "static",
      "extern",
      "explicit",
      "explicit(sizeof(int) > 2)",
    ]) {
      const source = `int x;\n${word} ${rest}`;
      assert.deepEqual(
        conversions(source),
        {
          text: without(source, word),
          found: [[8 + word.length, 7]],
        },
        word,
      );
    }
    const two = "inline constexpr ::n::T<int>::operator int() { return 0; }";
    assert.equal(conversions(two).text, without(two, "inline", "constexpr"));
  });

  it("are found past a comment or a block that is not compiled", () => {
    for (const between of [" // c\n", " /* c */ ", "\n#if 0\nx\n#endif\n"]) {
      const source = `inline${between}${rest}`;
      assert.deepEqual(
        conversions(source),
        {
          text: without(source, "inline"),
          found: [[6 + between.length, 0]],
        },
        between,
      );
    }
  });

  it("are taken from no comment or directive, nor from before one", () => {
    for (const source of [
      `// not static\n${rest}`,
      `int x = 0; // made explicit\n${rest}`,
      `#define API inline\n${rest}`,
      `#define API \\\n  inline\n${rest}`,
      `static\n#ifdef A\n#endif\n${rest}`,
      `const char* s = "inline S::operator T";`,
    ])
      assert.deepEqual(
        conversions(source),
        { text: source, found: [] },
        source,
      );
  });

  it("stay where no conversion function follows, and in C", () => {
    for (const source of [
      "struct S { inline operator bool() const; };",
      "static void* S::operator new(size_t n) { return 0; }",
      "static void S::operator delete(void* p) {}",
      "inline bool S::ok() const { return true; }",
    ])
      assert.deepEqual(
        conversions(source),
        { text: source, found: [] },
        source,
      );
    const source = `inline ${rest}`;
    assert.deepEqual(conversions(source, "c"), { text: source, found: [] });
    assert.equal(blankForParsing(source, "cpp"), source);
  });
});
