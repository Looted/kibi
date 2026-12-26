// executable_for TEST-kibi-tree-sitter-language-packs
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SourceAnalysisResultV2 } from "@getkibi/plugin-sdk";
import { validateSourceAnalysisResultV2 } from "@getkibi/plugin-sdk";

const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");
const { blankHeaderIdioms } = await import("../dist/preprocessor-idioms.js");
// Loaded before the first analysis, like the idioms above: see
// stryker.treesitter.conf.mjs.
await import("../dist/declarations-cfamily.js");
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
      indices.includes(index) ? line.replace(/[^\r]/g, " ") : line,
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
