// Blanking hides text from the grammar, so it must never hide a declaration.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

const { blankIdioms } = await import("../dist/preprocessor-idioms.js");
const { passTexts } = await import("../dist/preprocessor-passes.js");

/** Only the extern template statements blanked. */
const blankExternTemplates = (content: string): string =>
  blankIdioms(content, { header: false, externTemplates: true });

/** A C file as the grammar is given it: only the header idioms blanked. */
const blankHeaderIdioms = (content: string): string =>
  blankIdioms(content, { header: true, externTemplates: false });
const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");

const extractor = createTreeSitterSymbolExtractor();

async function names(content: string): Promise<string[]> {
  const read = await extractor.analyze({
    path: "a.cpp",
    language: "cpp",
    content,
  });
  return read.symbols.map((symbol) => symbol.name);
}

// Whole statements, unfinished ones, and ones the next line could join.
const STATEMENTS = [
  "extern template class V<T>;",
  "extern template class V<T>",
  "extern template class API_EXPORT V<A<B>>;",
  "extern template struct ns::V<(N > 2)>;",
  "extern template void f<int>(int);",
  "extern template void f<int>(int)",
  "extern template void f<int>",
  "extern template void",
  "extern template class",
  "extern template void g<int /* c */>(int);",
  "extern template class W<N / 2>;",
  "extern template class W<'a'>;",
  'extern template std::vector<int> make<int>(\n    const int&, const char* = ";");',
  "extern template void\nBox<int>::put(int) const noexcept;",
  "extern template int value<int>;",
];

// Where a statement can stand.
const CONTEXTS: ReadonlyArray<(statement: string) => string> = [
  (statement) => statement,
  (statement) => `#define DECLARE(T) \\\n  ${statement}`,
  (statement) => `#define DECLARE(T) \\\n  ${statement} \\\n  int in_macro;`,
  (statement) => `#define DECLARE(T) /* one\n  two */ \\\n${statement}`,
  (statement) => `/*\n${statement}\n*/`,
  (statement) => `// joined \\\n${statement}`,
  (statement) => `const char* text = R"x(\n${statement}\n)x";`,
  (statement) => `const char* text = "\\\n${statement.replaceAll('"', "")}";`,
  (statement) => `namespace ns {\n${statement}\n}`,
  (statement) => `${statement}\n#define AFTER 1`,
  (statement) => `/* opened above\n closed here */ ${statement}`,
  (statement) => `${statement} /* opened here\n closed below */`,
  (statement) => `#ifndef G\n#define G /* h\n i */\n${statement}\n#endif`,
  (statement) => `#if 0\n${statement}\n#endif /* t\n */`,
];

const AFTER = [
  "void kept_one();",
  "int real_function(int a) ;",
  "struct Kept {};",
].join("\n");

const samples = CONTEXTS.flatMap((context) =>
  STATEMENTS.map((statement) => `${context(statement)}\n${AFTER}\n`),
);

/** The lines a directive or a backslash continuation holds. */
function directiveLines(content: string): string[] {
  let continued = false;
  return content.split("\n").filter((line) => {
    const held = continued || /^\s*#/.test(line);
    continued = line.endsWith("\\");
    return held;
  });
}

describe("blanking keeps what the file declares", () => {
  it("only turns text into spaces, never inside a directive", () => {
    for (const sample of samples) {
      for (const blank of [blankExternTemplates, blankHeaderIdioms]) {
        const out = blank(sample);
        assert.equal(out.length, sample.length, sample);
        for (const [index, char] of [...out].entries())
          if (char !== sample[index]) assert.equal(char, " ", sample);
        assert.equal(out.split("\n").length, sample.split("\n").length);
      }
      assert.deepEqual(
        directiveLines(blankExternTemplates(sample)),
        directiveLines(sample),
        sample,
      );
    }
  });

  it("reads every declaration after whatever it blanked", async () => {
    let blanked = 0;
    for (const sample of samples) {
      if (blankExternTemplates(sample) === sample) continue;
      blanked += 1;
      const read = await names(sample);
      for (const name of ["kept_one", "real_function", "Kept"])
        assert.ok(read.includes(name), `${name} is gone from\n${sample}`);
    }
    assert.ok(blanked > 20, `only ${blanked} samples were blanked`);
  });

  it("leaves a statement that might run into the next one", () => {
    for (const unfinished of [
      "extern template class V<int>",
      "extern template void f<int>",
      "extern template void f<int>(int)",
      "extern template void",
    ]) {
      const content = `${unfinished}\nint real_function(int a) ;\n`;
      assert.equal(blankExternTemplates(content), content);
    }
    const braced = "extern template class V<int>\nstruct S {};\n";
    assert.equal(blankExternTemplates(braced), braced);
  });

  it("reads past an instantiation with comments, a slash or a literal", () => {
    for (const statement of [
      "extern template void g<int /* c */>(int);",
      "extern template void g<int>(int); // why",
      "extern template class V<N / 2>;",
      "extern template class V<'a'>;",
      "extern template class ABSL_EXPORT A<B<int>>;",
      "extern template std::string* Check(\n    const int&, const char*);",
      "extern template __declspec(dllexport) void f<int>(int) const ABSL_NORETURN;",
    ]) {
      const out = blankExternTemplates(statement);
      assert.equal(
        out.replace(/\/\/ why|\/\* c \*\//g, "").trim(),
        "",
        statement,
      );
    }
  });

  it("leaves a trigraph file as written", () => {
    const content = "??=define A 1\nextern template class V<int>;\n";
    assert.equal(blankExternTemplates(content), content);
  });

  it("opens no directive inside a raw string or a continued line", () => {
    for (const content of [
      'const char* text = R"(\n#if 0\n)";\nvoid kept_one();\n#endif\n',
      "#define A \\\n#if 0\nvoid kept_one();\n#endif\n",
      "#define A /* one\n */ #if 0\nvoid kept_one();\n#endif\n",
    ])
      assert.equal(blankHeaderIdioms(content), content);
    // A digit separator opens no character literal.
    const separated = "int n = 1'000; /*\n#if 0\n*/\nvoid kept_one();\n";
    assert.equal(blankHeaderIdioms(separated), separated);
  });

  it("never takes the line after a statement without its semicolon", () => {
    for (const content of [
      "extern template int V<int>::x\nint f<int>(int);\n",
      "extern template void f<int>(int)\nint g<int>(int);\n",
      "extern template void f(int)\nMACRO(x);\n",
    ])
      assert.equal(blankExternTemplates(content), content);
  });

  it("reads large and unfinished input in time linear in its size", () => {
    const inputs = [
      "extern template x<int>\n".repeat(40_000),
      `${"extern template x<int>\n".repeat(40_000)};\n`,
      `extern template ${"a<b> ".repeat(100_000)};\n`,
      "// a \\\n".repeat(100_000),
      "extern template class V<int>;\n#ifdef __cplusplus\n".repeat(20_000),
      "#if 0\n".repeat(40_000),
      `extern template class V<int>;\n${" ".repeat(300_000)}extern template class V<int>;`,
      `int a;\n/* ${"x".repeat(300_000)} */\nextern template class V<int>;`,
      `extern template void${"\n".repeat(1_900)}f<int>(int);\n`.repeat(100),
    ];
    const startedAt = performance.now();
    for (const content of inputs) {
      blankExternTemplates(content);
      blankHeaderIdioms(content);
    }
    // Quadratic reading takes minutes on these.
    assert.ok(performance.now() - startedAt < 8_000);
  });
});

// Comments and continuations around the directives of a conditional.
const CONDITIONALS = [
  "#if A\nint left(void) {\n#else\nint right(void) {\n#endif\n  return 0;\n}",
  "#if A /* a\n b */\nvoid left();\n#else /* c\n d */\nvoid right();\n#endif /* e\n f */",
  "#if A /* a\n */ && B\nvoid left();\n#else\nvoid right();\n#endif",
  "#if A \\\n  && B\nvoid left();\n#elif C // d\nvoid right();\n#endif",
  "#if 0 /*\n*/ || 1\nvoid left();\nvoid right();\n#endif",
  "/* g\n */ #if A\nvoid left(); /* h\n */\n#else\n/* i */ void right();\n#endif",
];

describe("a pass over one branch of each conditional", () => {
  it("writes spaces over code only, and reads every branch", async () => {
    for (const conditional of CONDITIONALS) {
      const content = `${conditional}\n${AFTER}\n`;
      for (const text of passTexts(content)?.branches ?? []) {
        assert.equal(text.length, content.length, content);
        for (const [index, char] of [...text].entries())
          if (char !== content[index]) assert.equal(char, " ", content);
        for (const comment of content.match(/\/\*[\s\S]*?\*\/|\/\/.*/g) ?? [])
          assert.ok(text.includes(comment), content);
      }
      const read = await names(content);
      for (const name of ["left", "right", "kept_one", "Kept"])
        assert.ok(read.includes(name), `${name} is gone from\n${content}`);
    }
  });
});
