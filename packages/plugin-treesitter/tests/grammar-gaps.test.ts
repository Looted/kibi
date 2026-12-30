// executable_for TEST-source-analysis-v2-contract
// Valid code that a grammar used to refuse, or to read without its names.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

const { createTreeSitterSymbolExtractor } = await import("../dist/index.js");
const extractor = createTreeSitterSymbolExtractor();

async function read(path: string, lines: string[], language?: string) {
  const result = await extractor.analyze({
    path,
    content: `${lines.join("\n")}\n`,
    ...(language ? { language } : {}),
  });
  return {
    status: result.status,
    names: result.symbols.map((symbol) => symbol.qualifiedName),
  };
}

const reads = async (
  path: string,
  lines: string[],
  names: string[],
  language?: string,
) =>
  assert.deepEqual(
    await read(path, lines, language),
    { status: "ok", names },
    lines.join("\n"),
  );

describe("valid code the grammars read", () => {
  it("reads Bash arithmetic bases, substrings and tests", async () => {
    for (const line of [
      "(( 10#$x > 1 ))",
      "echo ${s:$a:$b}",
      "[[ $c = *Debug* && $d = 1 ]]",
      "[[ -z $z && $a = *x || $b = y* ]]",
      '[[ $p = "$q"/* ]]',
      '[[ $c =~ "$root"/(.*)$ ]]',
      '[[ $c =~ "a \\" b"c && 1 ]]',
      '[[ $c =~ "$root" ]]',
      '[[ $c =~ "$(helper)" && 1 ]]',
      "[[ $a = x && $b = y || -n $c ]]",
      // Quotes and expansions inside and after a quoted regex part.
      '[[ ":$PATH:" =~ ":$(dirname "$0"):" ]]',
      '[[ $x =~ "$(basename "$f")" ]]',
      '[[ $x =~ "$(basename "$f")"/foo ]]',
      '[[ $x =~ "${a["k"]}" ]]',
      '[[ $x =~ "${x//"/"/_}" ]]',
      '[[ $x =~ "${y:-"d"}" ]]',
      '[[ $x =~ "a"}b ]]',
      '[[ " $x " =~ " "${item}" " ]]',
      '[[ $x =~ "a "$b" c" ]]',
      '[[ $x =~ "$a"" x" ]]',
      '[[ $x =~ "a"/"b c" ]]',
    ])
      await reads(
        "a.sh",
        ["run() {", `  ${line}`, "}", "next() { :; }"],
        ["run", "next"],
      );
  });

  it("reads a Ruby symbol of any character", async () => {
    // The alias keeps the file partly analyzed; no syntax error does.
    const result = await extractor.analyze({
      path: "a.rb",
      content: "class A\n  alias_method :☠, :exit\n  def run; end\nend\n",
    });
    assert.deepEqual(
      [
        result.diagnostics.map((item) => item.code),
        result.symbols.map((symbol) => symbol.qualifiedName),
      ],
      [["TREESITTER_RUBY_DYNAMIC_METHODS_UNAVAILABLE"], ["A", "A.run"]],
    );
  });

  it("reads a reserved word as a key inside a PHP string", async () => {
    await reads(
      "a.php",
      ["<?php", "function f($frame) {", '  echo "$frame[class]";', "}"],
      ["f"],
    );
  });

  it("reads a Prolog bar in an argument and a declared prefix operator", async () => {
    await reads(
      "a.plt",
      [":- op(300, fy, ~).", "p(~A) :- q(A | b).", "r([H|T])."],
      ["p/1", "r/1"],
    );
    await reads("a.plt", ["... --> [] ; [_], ... ."], [".../2"]);
  });

  it("reads a long run of GDScript comment lines in linear time", async () => {
    // Every comment looks ahead a limited way; unlimited, this run of 20,000
    // takes longer than one analysis is given.
    const block = (comments: number, ...after: string[]) => [
      "func f():",
      "\tif a:",
      "\t\tpass",
      ...Array<string>(comments).fill("# x"),
      ...after,
    ];
    await reads("a.gd", block(20000, "\t\tpass"), ["f"]);
    await reads("a.gd", block(100, "\telse:", "\t\tpass"), ["f"]);
  });

  it("reads GDScript after a comment at the start of a line", async () => {
    await reads(
      "a.gd",
      [
        "func f(x):",
        "\tfor i in x:",
        "\t\tif i:",
        "\t\t\tpass",
        "# one",
        "",
        "# two",
        "\t\telse:",
        "\t\t\tpass",
        "# three",
        "\t\tcontinue",
        "\tmatch x:",
        "\t\t1:",
        "\t\t\tpass",
        "# four",
        "\t\t_:",
        "\t\t\tpass",
        "func g():",
        "\tpass",
      ],
      ["f", "g"],
    );
  });

  it("reads onready as a GDScript name", async () => {
    await reads(
      "a.gd",
      [
        "@onready var a = 1",
        "onready var b = 2",
        "func f(onready):",
        "\tonready = onready or 1",
      ],
      ["f"],
    );
  });

  it("reads PowerShell case-sensitive containment operators", async () => {
    for (const operator of ["-cin", "-iin", "-cnotin", "-inotin"])
      await reads(
        "a.ps1",
        ["function Get-A {", `  if ($a ${operator} $b) { 1 }`, "}"],
        ["Get-A"],
      );
  });

  it("reads past a comment inside a using module specification", async () => {
    for (const comment of ["<# it's #>", "<# } #>", "<# { # #>"])
      await reads(
        "a.ps1",
        [
          "using module @{",
          `  ModuleName = 'A' ${comment}`,
          "}",
          "function Get-A {}",
        ],
        ["Get-A"],
      );
  });

  it("takes no value after -vb and -db", async () => {
    // The path is the first argument that no parameter takes.
    for (const flag of ["-vb", "-db", "-wi", "-cf"])
      assert.equal(
        (await read("a.ps1", [`Set-Item ${flag} function:gta {}`])).status,
        "partial",
        flag,
      );
    assert.equal(
      (await read("a.ps1", ["Set-Item -other function:gta {}"])).status,
      "ok",
    );
  });
});
