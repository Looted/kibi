// executable_for TEST-cfamily-conditional-passes
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validateSourceAnalysisResultV2 } from "@getkibi/plugin-sdk";

const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");
const { conditionals, deadBranches, exclusive, passTexts } = await import(
  "../dist/preprocessor-passes.js"
);
const extractor = createTreeSitterSymbolExtractor();

const file = (...lines: string[]) => `${lines.join("\n")}\n`;
/** A file written on one line, with ` / ` between its lines. */
const of = (text: string) => file(...text.split(" / "));

async function analyze(path: string, content: string) {
  const input = { path, content };
  const result = await extractor.analyze(input);
  assert.deepEqual(validateSourceAnalysisResultV2(result, input), result);
  return result;
}

/** `locator start-end` of every symbol, with its clause lines. */
async function read(path: string, content: string) {
  const result = await analyze(path, content);
  return result.symbols.map((item) =>
    [
      `${item.qualifiedName} ${item.startLine}-${item.endLine}`,
      ...(item.clauses ?? []).map(
        (clause) => `${clause.startLine}-${clause.endLine}`,
      ),
    ].join(" "),
  );
}

/** `code start-end` of every finding, without the common prefix. */
async function findings(path: string, content: string) {
  const result = await analyze(path, content);
  return result.diagnostics.map(
    (item) =>
      `${item.code.replace("TREESITTER_", "")} ${item.range?.startLine}-${item.range?.endLine}`,
  );
}

/** The lines each pass keeps, by their text. */
const kept = (content: string) =>
  passTexts(content)?.branches.map((text) =>
    text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
  );

describe("one pass for each conditional branch", () => {
  it("keeps conditionals of whole declarations in one text", () => {
    const source = of(
      "#ifdef X / a; / #else / #ifndef Y / b; / #else / c; / #endif / #endif / #if 0 / d; / #elif false // no / e; / #endif",
    );
    assert.deepEqual(kept(source), [["a;", "b;", "c;", "d;", "// no", "e;"]]);
  });

  it("reads every way the branches that are cut can come out", () => {
    const nested = of(
      "#ifdef X / #ifndef X / a / #else / b / #endif / #else / c / #endif / #if Z / d / #endif",
    );
    // Inside `#ifdef X` the name is defined: `a` is in no build.
    assert.deepEqual(kept(nested), [["b", "d"], ["b"], ["c", "d"], ["c"]]);
    // One name, however it is asked about.
    for (const [one, other] of [
      ["#ifdef A", "#ifndef A"],
      ["#if defined(A)", "#if !defined A"],
      ["#if (A)", "#if !(A)"],
      ["#ifdef A", "#if !defined(A)"],
    ])
      assert.deepEqual(
        kept(of(`${one} / x / #endif / ${other} / y / #endif`)),
        [["x"], ["y"]],
        `${one} ${other}`,
      );
    // Defined as zero: `#ifdef` holds and `#if` does not.
    assert.deepEqual(kept(of("#ifdef A / x / #endif / #if A / y / #endif")), [
      ["x", "y"],
      ["x"],
      [],
    ]);
    // A later `#elif` is taken only when the earlier conditions are not.
    assert.deepEqual(
      kept(of("#if A / x / #elif B / y / #endif / #if A / z / #endif")),
      [["x", "z"], ["y"], []],
    );
  });

  it("settles a whole conditional by what the cut ones settle", () => {
    const source = of(
      "#ifdef A / x / #endif / #ifdef A / a; / #elif B / b; / #else / c; / #endif",
    );
    assert.deepEqual(kept(source), [
      ["x", "a;"],
      ["b;", "c;"],
    ]);
  });

  it("gives words that change no locator one branch a pass", () => {
    const words = "#ifdef W / static / #elif V / inline / #endif / f;";
    assert.deepEqual(kept(of(words)), [
      ["static", "f;"],
      ["inline", "f;"],
    ]);
    // Every reading takes one, after all have had their turn too.
    const often = of(
      `#ifdef C / { / #endif / #ifdef D / { / #endif / ${words}`,
    );
    assert.ok(passTexts(often)?.keeps.flat().every(Number.isInteger));
  });

  it("counts a nested branch only in a reading that holds its parent", () => {
    for (const text of [
      "#ifdef A / #ifdef B / static / #else / __attribute__((x)) / #endif / #else / extern / #endif / f;",
      "#ifdef A / #ifdef B / #ifdef C / static / #elif D / inline / #else / virtual / #endif / #else / explicit / #endif / #elif E / extern / #else / friend / #endif / f;",
      "#ifdef A / { / #ifdef B / static / #else / inline / #endif / #else / { / #ifdef B / extern / #else / friend / #endif / #endif / }",
    ]) {
      const lines = of(text).split("\n");
      const texts = passTexts(of(text))?.branches.map((one) => one.split("\n"));
      for (const [at, line] of lines.entries())
        if (!line.startsWith("#"))
          assert.ok(
            texts?.some((one) => one[at] === line),
            `${text}: ${line}`,
          );
    }
    // A branch around many is kept until they have been: 21 readings, not 40.
    const arms = Array.from({ length: 19 }, (_, at) => `#elif B${at}\ny,\n`);
    const long = `#ifdef A\nx,\n#else\n#if B\ny,\n${arms.join("")}#endif\n#endif\n`;
    assert.equal(passTexts(long)?.branches.length, 21);
    const two =
      "#ifdef A / #ifdef B / static / #else / inline / #endif / #endif";
    assert.deepEqual(passTexts(of(two))?.keeps, [
      [0, 1],
      [0, 3],
    ]);
    const deep = of(
      "#ifdef A / #ifdef B / static / #else / inline / #endif / #else / extern / #endif",
    );
    // Each of the outer two is read before the second of the inner two.
    const [, second, ...more] = passTexts(deep, 75_000)?.branches ?? [];
    assert.ok(second?.includes("extern") && more.length === 0);
    assert.equal(passTexts(deep)?.branches.length, 3);
    const unheld = of(
      "#if 0 / static / #endif / #ifdef B / static / #else / extern / #endif / #ifdef C / x, / #elif D / y, / #else / z, / #endif",
    );
    assert.equal(passTexts(unheld, 1, new Set([0]))?.branches.length, 3);
  });

  it("splits at every spelling of a later branch", () => {
    assert.deepEqual(
      conditionals(
        of("#ifdef A / #elifdef B / #elifndef C / #else / #endif"),
      )?.[0]?.directives,
      [0, 1, 2, 3, 4],
    );
  });

  it("continues a directive only by a backslash that ends its line", () => {
    const ends = (text: string) => conditionals(of(text))?.[0]?.ends;
    assert.deepEqual(ends("#if X == '\\n' / a / #endif"), [0, 2]);
    assert.deepEqual(ends("#if A \\ /   && B / #endif"), [1, 2]);
  });

  it("blanks a directive with the lines it continues on, and keeps lines", () => {
    const content =
      "#if defined(A) && \\\r\n    B\r\nx\r\n#endif\r\n#define C\r\n";
    const [text] = passTexts(content)?.branches as string[];
    assert.equal(
      text,
      "                   \r\n     \r\nx\r\n      \r\n#define C\r\n",
    );
  });

  it("ends a directive at the last line, whatever it ends on", () => {
    for (const content of ["#if X\nint a;\n#endif \\", "#if X\n#endif /*"]) {
      assert.equal(passTexts(content)?.branches.length, 1, content);
    }
  });

  it("reads once a file it cannot take apart", () => {
    for (const content of [
      "int a;\n",
      "#if X\n",
      "#endif\n",
      "#else\n",
      // The two trigraphs that can change a directive.
      "/* a */ ??=define A\n#if X\n#endif\n",
      "#if X\n#endif\n// ??/ \r\n",
      "#if X\n#endif\n// ??/\n",
    ])
      assert.equal(passTexts(content), undefined, content);
    for (const line of ["a ??= b;", "// what??!", "??/ x", "??'"])
      assert.ok(passTexts(`#if X\n${line}\n#endif\n`), line);
    // C# has no trigraphs, and `??=` may start a line there.
    const sharp = "??= y;\n#if X\n// c\n{\n#endif\n// ??/\n";
    assert.equal(conditionals(sharp), undefined);
    assert.deepEqual(deadBranches("??=define A\n#if 0\n#endif\n"), []);
    const [text] = passTexts(sharp, 1, new Set(), true)?.branches as string[];
    assert.equal(text, "??= y;\n     \n// c\n{\n      \n// ??/\n");
    assert.deepEqual(conditionals(sharp, true)?.[0]?.directives, [1, 4]);
  });

  const stops = (content: string, nodes?: number) => {
    const { branches, stopped } = passTexts(content, nodes) as NonNullable<
      ReturnType<typeof passTexts>
    >;
    return [branches.length, stopped?.directives[0]];
  };
  const chain = (arms: number) =>
    `#if X\n{\n${Array.from({ length: arms }, (_, at) => `#elif X${at}\n{\n`).join("")}#endif\n`;

  it("stops at the most passes, text or syntax nodes one analysis reads", () => {
    assert.deepEqual(stops(chain(30)), [32, undefined]);
    assert.deepEqual(stops(chain(31)), [0, 0]);
    const long = `#if X\n{\n#else\n}\n#endif\n// ${"x".repeat(399_000)}\n`;
    assert.deepEqual(stops(long), [2, undefined]);
    assert.deepEqual(stops(long + long.slice(0, 2_000)), [0, 0]);
    assert.deepEqual(stops(chain(2), 37_500), [4, undefined]);
    assert.deepEqual(stops(chain(2), 37_501), [0, 0]);
    const nest = (deep: number) =>
      `${"#if X\n".repeat(deep)}${"#endif\n".repeat(deep)}`;
    assert.deepEqual(stops(nest(64)), [1, undefined]);
    assert.deepEqual(stops(nest(65)), [0, 64]);
    // The place is the conditional that makes too many readings, not the one
    // with most branches.
    const apart = (name: string) => `#if ${name}\n{\n#endif\n`;
    assert.deepEqual(
      stops(`${chain(8)}${["B", "C", "D"].map(apart).join("")}`),
      [0, 22],
    );
    const words = `#if A\n${"static\n#elif A\n".repeat(32)}#endif\n`;
    assert.deepEqual(stops(`#if B\n#endif\n${words}`), [0, 2]);
  });

  it("takes as cut what a branch leaves to the code around it", () => {
    /** The readings of a lone conditional, and whether it is a finding. */
    const read = (text: string, before = "", after = "") => {
      const found = passTexts(
        `${before}#if X\n  ${text}  \n#endif\n${after}`,
      ) as NonNullable<ReturnType<typeof passTexts>>;
      return `${found.branches.length}${found.depends.length}`;
    };
    const each = (expected: string, texts: string) => {
      for (const text of texts.split(" ~ "))
        assert.equal(read(text), expected, text);
    };
    // Words no locator depends on: no finding.
    each("10", ' ~ static\n inline ~ template <class T> ~ extern "C"');
    each(
      "10",
      "public : ~ private slots: ~ signals: ~ [AB] [B] ~ [[a]] ~ private  slots:",
    );
    each("10", "__attribute__ ((a(1))) ~ __declspec (x) ~ alignas(8)");
    each("10", "__declspec (f(1), (g(22))) ~ X, ~ AB = 1, C, ~ #define A {");
    each("10", "a.b == C || d != e || ~ a | ~ #define B \\\n  }");
    // Whole declarations and statements: one text.
    each("11", "int a; ~ if (x) { f(a[0]); } ~ case 10 : ~ default :");
    each(
      "11",
      "*p = 0; ~ ~Foo() {} ~ ::std::string s; ~ default: ~ case (A): ~ case B::c:",
    );
    each("21", "int [3] ~ ABC (1) ~ ABC_API ~ __int64 ~ const ~ volatile ~ &");
    each("21", "long ~ noexcept ~ unsigned ~ template<> struct F<T<int>>");
    each("10", "AB,\n\nCD,");
    each("10", "[[nodiscard]] ~ template<int N, int M> ~ AB = 10, C,");
    each("21", "{ ~ } ~ f( ~ a[ ~ } else { ~ else x(); ~ , int b; ~ : Base {}");
    each("21", ".Sub; ~ -> int; ~ = 1; ~ Foo:: ~ Foo. ~ a = ~ a < ~ int f()");
    each("21", "Foo ~ class K ~ namespace n ~ operator ~ { return 1; }");
    each("21", "} x; {; ~ if (a) { x; ~ case x: y ~ a; b ~ int x, y,");
    each("21", "f(); X, ~ X, y ~ x(); y || ~ a || b");
    // Between brackets a word can be part of a signature.
    assert.equal(read("const", "void f(\n", "char *p);\n"), "21");
    assert.equal(read("static", "g(a[0]); f();\n"), "10");
    for (const before of ["F<a\n", "void* operator\n\n", "a[\n\n"])
      assert.equal(read("new", before), "21", before);
    assert.equal(read("new", "F<a>\nx = a < b;\np->x;\n"), "10");
    for (const before of ["f(g(),\n", "F<G<a>,\n", "a = f((b),\n"])
      assert.equal(read("new", before), "21", before);
    for (const before of ["", "F<a>\n", "F<G<\n;\n", "void operator+(int);\n"])
      assert.equal(read("new", before), "10", before);
    // At the start of a branch brackets are attributes, past it they are not.
    assert.equal(read("static [3]"), "21");
    each("10", "extern ~ template <class T = V<int>> ~ a  b || ~ A|B|");
    assert.equal(read("", "f(\n", ");\n"), "10");
    assert.equal(read("a;", "", "{\n}\n"), "11");
    assert.equal(read("a;", "", "int b\n"), "11");
  });

  it("chooses what asks the same as a conditional around it", () => {
    const readings = (text: string) =>
      passTexts(of(text))?.branches.length as number;
    // Whole declarations take one reading until a tie makes them a choice.
    const asked = "#ifdef A / int b; / #endif";
    assert.ok(
      readings(`#ifdef A / int a; / ${asked} / #elif B / int c; / #endif`) > 1,
    );
    const twice = "#ifdef A / x; / #elif B / y; / #endif";
    assert.ok(readings(`#ifdef A / int a; / ${twice} / #endif`) > 1);
    // Words no locator holds need no tie.
    const words = "#ifdef A / static / #endif";
    assert.equal(readings(`#ifdef A / int a; / ${words} / #endif`), 1);
  });

  it("reads a branch of any length in linear time", () => {
    const parts =
      "a  ~ a || ~ || ~ a | ~ A = 1,  ~ a, ~ case  ~ template<  ~ template<a<b>  ~ [[a]] ~ [a]  ~ __declspec(  ~ __declspec((a)  ~ static  ~ x<  ~ a[ ~ (";
    const started = Date.now();
    for (const part of parts.split(" ~ "))
      passTexts(`#ifdef X\n${part.repeat(3_000)} {\n#endif\n`);
    for (const spaces of [
      `(${" ".repeat(3_000)}`,
      `defined ${"(".repeat(3_000)}`,
      `defined${" ".repeat(20_000)}`,
    ])
      passTexts(`#if ${spaces}!\n#endif\n`);
    assert.ok(Date.now() - started < 5_000);
  });

  it("forks no reading for a conditional in a branch that is not taken", () => {
    const branches = (text: string) => kept(of(text));
    assert.deepEqual(
      branches("#ifdef A / a / #else / #ifdef B / b / #endif / #endif"),
      [["a"], ["b"], []],
    );
    // The whole conditional around `y` is ruled out where A is defined.
    assert.deepEqual(
      branches(
        "#ifdef A / x / #endif / #ifndef A / #ifdef B / y / #endif / z; / #endif",
      ),
      [["x"], ["y", "z;"], ["z;"]],
    );
    // A later `#elif` does not rule out an earlier branch.
    assert.deepEqual(
      branches("#ifdef B / x / #endif / #if A / a; / #elif B / #endif"),
      [["x", "a;"], ["a;"]],
    );
  });

  it("keeps nothing of a branch that no text holds", () => {
    const source = of(
      "#ifdef A / { / #ifdef B / { / #endif / #if C / c; / #endif / #ifdef W / static / #endif / #endif",
    );
    assert.deepEqual(passTexts(source)?.keeps, [[0, 2, 5, 8], [0, 5, 8], []]);
    // Nor of what a branch that is never taken holds.
    const dead = of("#if 0 / #ifdef B / { / #endif / #else / #endif");
    assert.deepEqual(passTexts(dead, 1, new Set([0]))?.keeps, [[4]]);
    // A later `#elif` rules out the earlier conditions, not the later ones.
    const chain = of(
      "#if A / { / #elif B / { / #endif / #ifdef B / { / #endif",
    );
    assert.equal(passTexts(chain)?.branches.length, 5);
  });

  it("knows what a conditional sits in", () => {
    const cuts = "#ifdef B / { / #endif / #ifdef C / } / #endif";
    // Where A is defined the two in the middle are not reached: five readings.
    const around = of(`#ifdef A / x / #endif / #ifndef A / ${cuts} / #endif`);
    assert.equal(passTexts(around, 30_000)?.stopped, undefined);
    // Nor are they inside a branch that is never taken.
    const dead = of(`#if 0 / ${cuts} / #endif`);
    assert.equal(passTexts(dead, 150_000, new Set([0]))?.stopped, undefined);
    // After an `#else`, and after a directive of three lines.
    const after = of(
      "#ifdef A / #else / #ifdef B / b { / #endif / #endif / #ifdef W / #define M \\ /   { \\ /   } / #endif",
    );
    assert.deepEqual(passTexts(after)?.keeps, [
      [0, 6, 1, 6],
      [1, 2, 6],
    ]);
    // What is in an `#else` branch is reached only where that branch is.
    const inside = of("#ifdef A / #else / #ifdef B / b { / #endif / #endif");
    assert.equal(passTexts(inside, 50_000)?.stopped, undefined);
    // A later `#elif` that names a test is not ruled out by the first.
    assert.equal(
      passTexts(
        of("#if A / { / #elif defined B / { / #endif / #ifdef B / { / #endif"),
      )?.branches.length,
      4,
    );
  });

  it("reads each condition for what it tests", () => {
    const count = (one: string, other: string) =>
      kept(of(`#if ${one} / x / #endif / #if ${other} / y / #endif`))?.length;
    for (const [one, other] of [
      ["! (AB)", "defined ( AB ) && 0"],
      ["AB > 1", "AB>1"],
      ["defined AB", "! defined(AB)"],
      ["trueish", "!trueish"],
    ])
      assert.equal(
        count(one as string, other as string) === 4,
        /&&/.test(other as string),
        one,
      );
    for (const [one, other] of [
      ["0", "0"],
      ["1", "1"],
      ["true", "false"],
      ["A > 1", "B > 1"],
      ["1 > 0", "A"],
    ])
      assert.equal(count(one as string, other as string), 4, one);
  });

  it("takes as dead only what is written `0` or `false`", () => {
    const dead = (test: string) =>
      deadBranches(file(`#${test}`, "#endif 0")).map((item) => item.branch);
    assert.deepEqual(dead("if 0"), [0]);
    assert.deepEqual(dead("if false"), [0]);
    for (const test of ["if 0 + X", "if X == 0", "if 00", "ifdef false"])
      assert.deepEqual(dead(test), [], test);
    assert.deepEqual(dead("if X\n#elif 0"), [1]);
    assert.deepEqual(deadBranches("#if 0\n"), []);
  });

  it("bounds the branches and turns of one conditional", () => {
    const long = (word: string, arms: number) =>
      `#if X\n${word}\n${`#elif X\n${word}\n`.repeat(arms - 1)}#endif\n`;
    const stopped = (content: string) =>
      passTexts(content)?.stopped?.directives[0];
    assert.equal(stopped(long("{", 64)), undefined);
    assert.equal(stopped(long("{", 65)), 0);
    assert.equal(stopped(long("static", 32)), undefined);
    assert.equal(stopped(long("static", 33)), 0);
    assert.equal(stopped(long("a;", 40)), undefined);
    assert.deepEqual(
      passTexts(`#if A\na;\n#endif\n//${"x".repeat(800_000)}\n`),
      {
        branches: [],
        keeps: [],
        depends: [],
        stopped: { directives: [0, 2], ends: [0, 2] },
      },
    );
  });

  it("says where conditions could not be tied", () => {
    const cut = (test: string) => `${test} / { / #endif`;
    const [plain, more] = [cut("#if A"), cut("#if A > 1")];
    for (const [at, ...parts] of [
      [3, plain, more],
      [0, cut("#if A&&B"), cut("#ifdef A")],
      [undefined, more, "#if B / x; / #endif"],
      [undefined, more, more],
      [undefined, "#if A / x; / #endif / #if A == 2 / y; / #endif"],
      [4, plain, "x; / #if A > 1 / y; / #endif"],
      [undefined, plain, "#if A > 1 / static / #endif"],
      [undefined, plain, plain, "#define A"],
      [4, plain, "#define A(x) 1", plain],
      [undefined, plain, "#define AB", plain],
      [4, plain, "#define A 1", plain],
      [4, plain, "#undef A", plain],
      // A name defined before its first test is not what the build was given.
      [1, "#define A 1", plain],
      [undefined, "#define B", plain],
    ] as const)
      assert.equal(
        passTexts(of(parts.join(" / ")))?.untied?.directives[0],
        at,
        parts.join(" / "),
      );
  });

  it("tells whether two lines can be in one build", () => {
    const all = conditionals(
      of("a / #if X / b / c / #else / d / #endif / #if Y / e / #endif"),
    ) as NonNullable<ReturnType<typeof conditionals>>;
    const together = exclusive(all);
    const can = (pairs: string) =>
      pairs.split(", ").map((pair) => {
        const [first, second] = pair.split(" ").map(Number);
        return together(first as number, second as number);
      });
    // A directive's own line goes with the branch it opens: `1 5`.
    assert.deepEqual(can("2 5, 5 2, 1 5"), [true, true, true]);
    // Nor does the `#endif` line, the last of the file's or not: `6 2, 9 8`.
    assert.deepEqual(can("2 3, 0 5, 2 8, 5 8, 6 2, 9 8"), Array(6).fill(false));
    const one = conditionals(
      file("#if X", "b", "#else", "d", "#endif"),
    ) as NonNullable<ReturnType<typeof conditionals>>;
    assert.equal(exclusive(one)(4, 1), false);
  });
});

describe("a file whose conditionals cut its syntax", () => {
  const cut = of(
    "#include <x.h> / int shared(void) { / #ifdef X /   if (one()) { / #else /   if (two()) { / #endif /   } /   return 0; / } / int after(void) { return 1; }",
  );

  it("is read, with the findings of its directives", async () => {
    for (const path of ["a.c", "a.cpp"]) {
      assert.deepEqual(
        (await read(path, cut)).map((item) => item.replace("(void)", "")),
        ["shared 2-10", "after 11-11"],
      );
      assert.deepEqual(await findings(path, cut), [
        "PREPROCESSOR_INCLUDE_UNAVAILABLE 1-2",
        "PREPROCESSOR_CONDITION_UNRESOLVED 3-7",
      ]);
    }
  });

  it("keeps the errors of a file that no pass reads whole", async () => {
    const source = of(
      "int ok(void) { return 0; } / #if A / } / #else / int fine; / #endif",
    );
    const found = await findings("a.c", source);
    assert.ok(found.some((item) => item.startsWith("SYNTAX_ERROR")));
  });

  it("reads C# branch by branch, with no finding", async () => {
    const source = of(
      "class C { / #if A /   void F(int x) { / #else /   void F(int x) { / #endif /   } / }",
    );
    assert.deepEqual(await read("a.cs", source), ["C 1-8", "C.F(int) 3-7"]);
    assert.deepEqual(await findings("a.cs", source), []);
  });

  it("reads every nested words-only branch, with no finding", async () => {
    for (const [path, source] of [
      [
        "a.c",
        "#ifdef A / #ifdef B / static / #else / __attribute__((x)) / #endif / #else / extern / #endif / int f(void) { return 0; } / int g( / #ifdef A / void) {} / #else / void) {} / #endif",
      ],
      [
        "a.cs",
        "#if A / #if B / public / #else / internal / #endif / #else / #endif / class K {} / class L { void f() { s ??= s; } / #if A / void g( / #else / void g( / #endif / ) {} }",
      ],
    ] as const)
      assert.ok(
        !(await findings(path, of(source))).some((item) =>
          item.startsWith("CONDITIONAL_BRANCH"),
        ),
        path,
      );
  });

  it("reads a C# file that ends on its last directive", async () => {
    const source = "#if A\nclass C {}\n#endif";
    assert.deepEqual(await read("a.cs", source), ["C 2-2"]);
    assert.deepEqual(await findings("a.cs", source), []);
  });
});

describe("one locator for the branches of one declaration", () => {
  it("has a clause for each branch", async () => {
    const plain = of("#if A / void f() {} / #else / void f() {} / #endif");
    for (const path of ["a.c", "a.cpp"]) {
      const symbols = await read(path, plain);
      assert.equal(symbols.length, 1);
      assert.match(symbols[0] as string, /^f(\(\))? 2-4 2-2 4-4$/);
    }
    const inClass = of(
      "class K { / #if A /   void f() {} / #else /   void f() {} / #endif / }",
    );
    assert.deepEqual(await read("a.cs", inClass), [
      "K 1-7",
      "K.f() 3-5 3-3 5-5",
    ]);
  });

  it("keeps apart the ones a single build has together", async () => {
    const source = of(
      "#if A / void f() {} / #else / void f() {} / #endif / void f() {}",
    );
    assert.deepEqual(await read("a.cpp", source), [
      "f()@2:5 2-2",
      "f()@4:5 4-4",
      "f()@6:5 6-6",
    ]);
  });

  it("merges by kind and signature", async () => {
    const source = of(
      "#if A / void f(int x) {} / using T = int; / #else / void f(long x) {} / class T {}; / #endif",
    );
    assert.deepEqual(await read("a.cpp", source), [
      "f(int) 2-2",
      "typedef.T 3-3",
      "f(long) 5-5",
      "T 6-6",
    ]);
  });

  it("keeps every part of a member the branches declare and one line defines", async () => {
    const source = of(
      "#ifdef X / struct A { void f(); }; / #else / struct A { void f(); int y; }; / #endif / void A::f() {}",
    );
    const { symbols } = await analyze("a.cpp", source);
    const member = symbols.find((item) => item.qualifiedName === "A.f()");
    assert.equal(member?.apart, true);
    assert.deepEqual([member?.startLine, member?.endLine], [2, 6]);
    assert.deepEqual(
      member?.clauses?.map((part) => [part.startLine, part.endLine]),
      [
        [2, 2],
        [4, 4],
        [6, 6],
      ],
    );
  });
});

/** The locators alone. */
async function locators(path: string, content: string) {
  return (await analyze(path, content)).symbols.map(
    (item) => item.qualifiedName as string,
  );
}

describe("a declaration that reads differently in each pass", () => {
  it("is reported with every signature a pass gives it", async () => {
    const parameters = of(
      "class K { / #if B /   void g() { / #else /   void g() { / #endif /   } /   void f(int a / #if A /     , int b / #else /     , long b / #endif /   ) {} / };",
    );
    for (const path of ["a.cs", "a.cpp"]) {
      const found = await locators(path, parameters);
      for (const locator of ["K.f(int,int)", "K.f(int,long)"])
        assert.ok(found.includes(locator), `${path} ${locator}`);
    }
  });

  it("stays one symbol, over every pass's lines, where the locator is one", async () => {
    const source = of(
      "void f(int x) / { / #if A /   if (x) { /   } / } / #else /   while (x) { /   } /  / } / #endif",
    );
    assert.deepEqual(await read("a.c", source), ["f 1-11"]);
  });
});

describe("a conditional that cannot stand alone", () => {
  it("ties a condition asked in another way", async () => {
    const source = of(
      "#ifdef A / namespace a { / #endif / class K {} / #if defined(A) / } / #endif",
    );
    assert.deepEqual((await locators("a.cs", source)).sort(), ["K", "a.K"]);
    assert.deepEqual(await findings("a.cs", source), []);
    // Unrelated names give combinations with a brace too many: they are no
    // build, the others are read, and the conditionals are named.
    const unrelated = source.replace("defined(A)", "B");
    assert.deepEqual((await locators("a.cs", unrelated)).sort(), ["K", "a.K"]);
    assert.deepEqual(await findings("a.cs", unrelated), [
      "PREPROCESSOR_CONDITION_UNRESOLVED 1-3",
      "PREPROCESSOR_CONDITION_UNRESOLVED 5-7",
    ]);
  });

  it("leaves a conditional that only adds a modifier as it was", async () => {
    const source = of(
      "#ifdef _WIN32 / __declspec(dllexport) / #endif / void f() {}",
    );
    assert.deepEqual(await locators("a.cpp", source), ["f()"]);
    assert.equal((await analyze("a.cpp", source)).status, "ok");
  });
});

describe("a branch that no reading compiles", () => {
  it("is a finding at its place", async () => {
    const source = of(
      "#if !B / class K { public void / #if B / wa() => F(); / #else / wb() => F(); / #endif / } / #endif",
    );
    assert.deepEqual(await locators("a.cs", source), ["K", "K.wb()"]);
    assert.deepEqual(await findings("a.cs", source), [
      "CONDITIONAL_BRANCH_UNREAD 3-5",
    ]);
  });
});

describe("a word that can be part of a locator", () => {
  it("is read both with and without its branch", async () => {
    for (const [path, text, expected] of [
      [
        "a.cpp",
        "struct S { int g() / #ifdef A / const / #endif / { return 0; } };",
        ["struct.S", "S.g() const", "S.g()"],
      ],
      [
        "a.cpp",
        "struct F<unsigned / #ifdef A / long / #endif / > {};",
        ["struct.F<unsigned long>", "struct.F<unsigned>"],
      ],
      [
        "a.cs",
        "class K { void / #if A / ALPHA / #else / BETA / #endif / () {} }",
        ["K", "K.ALPHA()", "K.BETA()"],
      ],
    ] as const)
      assert.deepEqual(await locators(path, of(text)), expected, text);
  });
});

describe("a branch written as false", () => {
  it("is read like any other", async () => {
    const source = of("#if 0 / void a() { / #else / void b() { / #endif / }");
    for (const path of ["a.c", "a.cpp"])
      assert.deepEqual(
        (await locators(path, source)).map((name) => name.replace("()", "")),
        ["a", "b"],
      );
    assert.deepEqual(await locators("a.cs", `class K {\n${source}}\n`), [
      "K",
      "K.a()",
      "K.b()",
    ]);
  });
});

describe("an `#if 0` block without `#else`", () => {
  const block = (...lines: string[]) => ["#if 0", ...lines, "#endif"];
  const both = async (content: string) => ({
    symbols: await locators("a.cpp", content),
    findings: await findings("a.cpp", content),
  });

  it("is read like any other branch, with no finding", async () => {
    const source = file(...block("int old(void);"), "int f(void);");
    for (const [path, expected] of [
      ["a.c", ["old", "f"]],
      ["a.cpp", ["old(void)", "f(void)"]],
    ] as const) {
      assert.deepEqual(await locators(path, source), expected);
      assert.equal((await analyze(path, source)).status, "ok");
    }
    // Members of a class are no code by themselves; in their place they are.
    const members = of(
      "class K { / #if 0 / public: /   void old(); / #endif /   void f(); / };",
    );
    assert.deepEqual(await both(members), {
      symbols: ["K", "K.old()", "K.f()"],
      findings: [],
    });
    // An old copy does not rename the live declaration.
    const old = file(...block("void f(void) {}"), "void f(void) {}");
    assert.deepEqual(await both(old), {
      symbols: ["f(void)"],
      findings: [],
    });
  });

  it("names a block that is no code and reads the rest", async () => {
    const source = of(
      "#if 0 / int old(void); / #endif / #if 0 / This is an old note, don't use. / #endif / int f(void);",
    );
    assert.deepEqual(await both(source), {
      symbols: ["old(void)", "f(void)"],
      findings: ["DISABLED_BLOCK_UNREAD 4-6"],
    });
    // And one that only breaks the file in its place is blanked.
    const broken = file("enum E {", "  A,", ...block("int x;"), "  B", "};");
    assert.deepEqual(await both(broken), {
      symbols: ["enum.E"],
      findings: ["DISABLED_BLOCK_UNREAD 3-5"],
    });
  });

  it("is still read in a file that has an error elsewhere", async () => {
    const good = file(...block("int old(void);"), "int f(void) {");
    assert.ok((await locators("a.cpp", good)).includes("old(void)"));
    assert.ok(
      !(await findings("a.cpp", good)).some((item) =>
        item.startsWith("DISABLED"),
      ),
    );
    const mixed = of(
      "#if 0 / int old(void); / #endif / #if 0 / some words / #endif / int f(void) {",
    );
    assert.ok((await locators("a.cpp", mixed)).includes("old(void)"));
    assert.ok(
      (await findings("a.cpp", mixed)).includes("DISABLED_BLOCK_UNREAD 4-6"),
    );
  });

  it("is named even where errors fill the findings", async () => {
    const source = file(
      ...block("some words"),
      ...Array.from({ length: 100 }, (_, index) => `int a${index} = = ;`),
    );
    const found = await findings("a.cpp", source);
    assert.ok(found.includes("DISABLED_BLOCK_UNREAD 1-3"), found.join("\n"));
    assert.ok(found.some((item) => item.startsWith("SYNTAX_ERROR")));
  });
});

describe("the limits of one analysis", () => {
  const arms = (count: number, body: string) =>
    `#if A\nvoid f() {\n${Array.from({ length: count }, (_, at) => `#elif A${at}\nvoid f() {\n`).join("")}#endif\n}\n${body}\n`;

  it("names the place however many other findings the file has", async () => {
    const source = arms(32, "int a = ;\nint b;\n".repeat(100));
    const found = await findings("a.cpp", source);
    assert.ok(found.includes("CONDITIONAL_PASS_LIMIT 1-67"), found.join("\n"));
  });
});
