import { describe, expect, test } from "bun:test";
import {
  codeLines,
  perlOrPrologByContent,
  plainCommentLanguage,
} from "../src/declaration-text.js";
import {
  firmEditOwnCode,
  plainCommentOnlyEdit,
} from "../src/firm-edit-review.js";

type PlainCommentLanguage = Parameters<typeof codeLines>[1];

/** Whether a line comment alone in a file is taken out as plain. */
function plainLineComment(comment: string, marker = "//"): boolean {
  const language =
    marker === "#"
      ? "python"
      : marker === "--"
        ? "lua"
        : marker === "%"
          ? "prolog"
          : "javascript";
  return codeLines(comment, language)?.stripped[0] === null;
}

/** Whether a one-line block comment alone on a line is taken out as plain. */
function plainBlockComment(comment: string): boolean {
  const language = comment.startsWith("<#")
    ? "powershell"
    : comment.startsWith("--")
      ? "lua"
      : "javascript";
  return codeLines(comment, language)?.stripped[0] === null;
}

const stripped = (language: PlainCommentLanguage, ...lines: string[]) =>
  codeLines(lines.join("\n"), language)?.stripped;

/** A file the lexer cannot vouch for is compared as written. */
function refused(language: PlainCommentLanguage, ...texts: string[]) {
  for (const text of texts)
    expect([language, text, codeLines(text, language)]).toEqual([
      language,
      text,
      undefined,
    ]);
}

/** Lines the lexer reads and leaves as they are. */
function kept(language: PlainCommentLanguage, ...texts: string[]) {
  for (const text of texts)
    expect([language, text, codeLines(text, language)?.stripped]).toEqual([
      language,
      text,
      text.split("\n"),
    ]);
}

describe("plainCommentLanguage", () => {
  test("covers every extension Kibi reads declarations from", () => {
    const languages: Record<string, PlainCommentLanguage> = {
      bash: "bash",
      sh: "bash",
      c: "c",
      m: "c",
      h: "cpp",
      cc: "cpp",
      cpp: "cpp",
      cxx: "cpp",
      hh: "cpp",
      hpp: "cpp",
      hxx: "cpp",
      mm: "cpp",
      cs: "csharp",
      dart: "dart",
      ex: "elixir",
      exs: "elixir",
      gd: "gdscript",
      go: "go",
      hcl: "hcl",
      tf: "hcl",
      java: "java",
      kt: "kotlin",
      kts: "kotlin",
      lua: "lua",
      php: "php",
      ps1: "powershell",
      psm1: "powershell",
      pl: "perl-or-prolog",
      plt: "prolog",
      py: "python",
      pyi: "python",
      rb: "ruby",
      rs: "rust",
      sc: "scala",
      scala: "scala",
      swift: "swift",
      zig: "zig",
    };
    for (const [extension, language] of Object.entries(languages))
      expect([extension, plainCommentLanguage(`src/a.${extension}`)]).toEqual([
        extension,
        language,
      ]);
    for (const file of ["a.css", "a.sql", "a.json", "a.html", "a.yaml", "a.md"])
      expect(plainCommentLanguage(file)).toBeUndefined();
  });
});

describe("plain line and block comments", () => {
  test("a marker and a space open prose; a doubled or extended one does not", () => {
    expect(plainLineComment("# keys expire", "#")).toBe(true);
    expect(plainLineComment("-- keys expire", "--")).toBe(true);
    expect(plainLineComment("% keys expire", "%")).toBe(true);
    for (const [comment, marker] of [
      ["## doc", "#"],
      ["#!/bin/sh", "#"],
      ["#no space", "#"],
      ["--- doc", "--"],
      ["%% section", "%"],
      ["%! foo(+X)", "%"],
      ["/// doc", "//"],
      ["//! doc", "//"],
    ])
      expect([comment, plainLineComment(comment as string, marker)]).toEqual([
        comment,
        false,
      ]);
  });

  test("tool comments of every ecosystem are code", () => {
    for (const comment of [
      "type: ignore",
      "-*- coding: utf-8 -*-",
      "coding utf-8",
      "frozen_string_literal: true",
      "shellcheck disable=SC2086",
      "shellcheck source",
      "pylint off",
      "mypy strict",
      "pyright strict",
      "ruff format off",
      "flake8 off",
      "bandit skip",
      "nosec",
      "isort skip",
      "fmt off",
      "black off",
      "yapf off",
      "rubocop todo",
      "clippy off",
      "rustfmt skip",
      "phpstan off",
      "psalm off",
      "phpcs off",
      "sqlfluff off",
      "swiftlint off",
      "swiftformat off",
      "ktlint off",
      "detekt off",
      "golangci off",
      "staticcheck off",
      "credo off",
      "dialyzer off",
      "checkstyle off",
      "PMD off",
      "suppress warning",
      "ReSharper off",
      "nocov",
      "gdlint off",
      "gdformat off",
      "clang-format off",
      "IWYU keep",
      "coverity suppress",
      "gcov off",
      "lcov off",
      "ARGSUSED",
      "NOTREACHED",
      "VARARGS",
      "PRINTFLIKE",
      "LINTLIBRARY",
      "falls through",
      "fall through",
      "FALL THRU",
      "drop through",
      "typed strict",
      "sorbet strict",
      "vim set ts",
      "emacs mode",
      "tfsec off",
      "checkov skip",
      "trivy skip",
      "zizmor off",
      "gitleaks allow",
      "trufflehog off",
      "skipcq",
      "sourcery skip",
      "autopep8 off",
      "pytype skip",
      "pyre strict",
      "formatter off",
      "GraphQL",
      "+build linux",
      "go:build linux",
    ])
      expect([comment, plainLineComment(`# ${comment}`, "#")]).toEqual([
        comment,
        false,
      ]);
  });

  test("a one-line block comment with a space and prose is plain", () => {
    for (const comment of [
      "/* note */",
      "/* note*/",
      "<# note #>",
      "--[[ note ]]",
    ])
      expect([comment, plainBlockComment(comment)]).toEqual([comment, true]);
  });

  test("every other block comment is code", () => {
    for (const comment of [
      "/** doc */",
      "/*! banner */",
      "/*@__PURE__*/",
      "/*#__PURE__*/",
      "/* @__PURE__ */",
      "/* #__PURE__ */",
      "/* eslint-disable */",
      "/* istanbul ignore next */",
      "/*no space*/",
      "/**/",
      "/* two\n lines */",
      "/* global window */",
      "/* globals a, b */",
      "/* exported name */",
      "/* env node */",
      "/* webpackIgnore */",
      "<#no space#>",
      "<# two\nlines #>",
      "--[=[ note ]=]",
      "--[[note]]",
    ])
      expect([comment, plainBlockComment(comment)]).toEqual([comment, false]);
  });
});

describe("a block comment taken out of JavaScript", () => {
  test("never joins two tokens", () => {
    expect(
      stripped(
        "typescript",
        "  /* n */ return a;",
        "  return b; /* n */",
        "  foo(a /* n */, c);",
        "  foo(/* n */ a);",
        "  x = /* n */ 1;",
        "  x = 1 /* n */;",
        "  return/* n */value;",
        "  a+/* n */+b;",
        "  [/* n */a];",
        "  {/* n */ }",
        "  /* n */",
        "  /* a */ x /* b */ // c",
        "/* one */ /* two */",
        "  y; /* n */ // TODO: z",
      ),
    ).toEqual([
      "  return a;",
      "  return b;",
      "  foo(a, c);",
      "  foo(a);",
      "  x = 1;",
      "  x = 1;",
      "  return value;",
      "  a+ +b;",
      "  [a];",
      "  {}",
      null,
      "  x",
      null,
      "  y; // TODO: z",
    ]);
  });

  test("a file with an unclosed or multi-line block comment keeps it", () => {
    kept("typescript", "a /* one\ntwo */ b");
    refused("typescript", "a /* open");
  });

  test("a symbol differing by a one-line block comment is the same code", () => {
    const own = (text: string) =>
      firmEditOwnCode(text, { startLine: 1, endLine: 3 }, [], "a.ts");
    const base = "function f() {\n  return 1;\n}";
    expect(
      plainCommentOnlyEdit(
        own(base),
        own(base.replace("return 1;", "return 1 /* one */;")),
      ),
    ).toBe(true);
  });
});

describe("C family", () => {
  test("strips line and block comments, never text in literals", () => {
    for (const language of ["c", "cpp"] as const)
      expect(
        stripped(
          language,
          'char *a = "// x", b = \'"\'; // one',
          "int n = 1'000; /* two */",
          "  // alone",
          '#include "a.h" // three',
          "/* /* does not nest */ int m; // four",
        ),
      ).toEqual([
        'char *a = "// x", b = \'"\';',
        "int n = 1'000;",
        null,
        '#include "a.h"',
        "int m;",
      ]);
    expect(stripped("cpp", 'auto r = R"x(\n// no\n)x"; // y')).toEqual([
      'auto r = R"x(',
      "// no",
      ')x";',
    ]);
  });

  test("refuses what it cannot read", () => {
    for (const language of ["c", "cpp"] as const)
      refused(
        language,
        "#error don't // x",
        'char *a = "open',
        "/* open // x",
        "// splices \\\nfoo();",
        "// splices ??/\nfoo();",
      );
    refused("cpp", 'auto r = R"x( // no )y";');
  });

  test("a comment in a macro continuation stays", () => {
    kept("c", "#define A(x) \\\n  // note");
  });
});

describe("C#", () => {
  test("steps over verbatim, interpolated and raw strings", () => {
    expect(
      stripped(
        "csharp",
        'var a = @"c:\\ // ""x"" "; // one',
        'var b = $"{n} {{ // no"; // two',
        'var c = $@"a {n} // no"; // three',
        'var d = """ "quoted" // no """; // four',
        "var e = '\"'; /* five */",
      ),
    ).toEqual([
      'var a = @"c:\\ // ""x"" ";',
      'var b = $"{n} {{ // no";',
      'var c = $@"a {n} // no";',
      'var d = """ "quoted" // no """;',
      "var e = '\"';",
    ]);
    refused(
      "csharp",
      'var a = $"{d["k"]}"; // x',
      'var a = $@"{d["k"]}"; // x',
      'var a = $"""{n}"""; // x',
      'var a = """" four """"; // x',
      "#region don't",
      "/* open",
    );
  });
});

describe("Java", () => {
  test("steps over text blocks and refuses escaped delimiters", () => {
    expect(
      stripped(
        "java",
        'String a = """\n  // no "x"\n  """; // one',
        'String b = ""; // two',
      ),
    ).toEqual(['String a = """', '  // no "x"', '  """;', 'String b = "";']);
    refused(
      "java",
      "// \\u000a System.exit(0);",
      "// \\uu002A\\u002f",
      'String a = """ open',
      "/* open",
    );
  });
});

describe("Go", () => {
  test("steps over raw strings and keeps directives", () => {
    expect(
      stripped(
        "go",
        "func f() {",
        "\ta := `\n\t// no\n\t` // one",
        "\tr := '\"' // two",
        "}",
      ),
    ).toEqual(["func f() {", "\ta := `", "\t// no", "\t`", "\tr := '\"'", "}"]);
    kept("go", "//go:build linux", "// +build linux", "// Output: 1");
    refused("go", "a := `open", "/* open");
  });
});

describe("Rust", () => {
  test("steps over raw and byte strings, characters and lifetimes", () => {
    expect(
      stripped(
        "rust",
        'let a = r#"// "no" "#; // one',
        'let b = br"\\"; // two',
        "let c = ['\"', '\\'', b'x', '\\u{7f}']; // three",
        "fn f<'a>(x: &'a str) {} // four",
        'let d = "multi\n// no"; /* five */',
      ),
    ).toEqual([
      'let a = r#"// "no" "#;',
      'let b = br"\\";',
      "let c = ['\"', '\\'', b'x', '\\u{7f}'];",
      "fn f<'a>(x: &'a str) {}",
      'let d = "multi',
      '// no";',
    ]);
    kept("rust", "/// doc\n//! crate doc\n/** doc */\n#[derive(Debug)]");
    refused("rust", "/* a /* nested */ b */", 'r#"open', "/* open", "'");
  });
});

describe("Kotlin and Scala", () => {
  test("step over raw strings, interpolations and backticked names", () => {
    for (const language of ["kotlin", "scala"] as const) {
      expect(
        stripped(
          language,
          'val a = """\n// no ${x} $y\n""" // one',
          'val b = "${x} // no" + \'"\' // two',
          "val `it's` = 1 /* three */",
        ),
      ).toEqual([
        'val a = """',
        "// no ${x} $y",
        '"""',
        'val b = "${x} // no" + \'"\'',
        "val `it's` = 1",
      ]);
      refused(
        language,
        'val a = "${m["k"]}" // x',
        'val a = """${m["k"]}""" // x',
        "/* a /* nested */ */",
        "/* open",
      );
    }
    refused(
      "scala",
      'raw"\\" // x',
      "<a>// x</a>",
      "<br/> // x",
      "'{ x } // y",
    );
  });
});

describe("Swift", () => {
  test("steps over extended and multiline strings", () => {
    expect(
      stripped(
        "swift",
        'let a = #"// "no" "# // one',
        'let b = ##"""\n// no\n"""## // two',
        'let c = "\\(f(x)) // no" // three',
        'let d = """\n// no \\(x)\n""" // four',
        "let e = a / b // five",
      ),
    ).toEqual([
      'let a = #"// "no" "#',
      'let b = ##"""',
      "// no",
      '"""##',
      'let c = "\\(f(x)) // no"',
      'let d = """',
      "// no \\(x)",
      '"""',
      "let e = a / b",
    ]);
    refused(
      "swift",
      'let a = "\\(d["k"])" // x',
      'let r = /"/; let s = "// no"',
      'let r = #/a "// no"/#',
      "/* a /* nested */ */",
      "/* open",
      "'x'",
    );
  });
});

describe("Dart", () => {
  test("steps over raw and triple-quoted strings", () => {
    expect(
      stripped(
        "dart",
        "var a = r'\\'; // one",
        'var b = r"\\"; // two',
        "var c = r'''\n// no\n'''; // three",
        'var d = r"""\n// no\n"""; // four',
        "var e = '''\n// no ${x}\n'''; // five",
        'var f = """\n// no\n"""; // six',
        "var g = 'a ${x} $y // no' \"// no ${z}\"; /* seven */",
      ),
    ).toEqual([
      "var a = r'\\';",
      'var b = r"\\";',
      "var c = r'''",
      "// no",
      "''';",
      'var d = r"""',
      "// no",
      '""";',
      "var e = '''",
      "// no ${x}",
      "''';",
      'var f = """',
      "// no",
      '""";',
      "var g = 'a ${x} $y // no' \"// no ${z}\";",
    ]);
    refused(
      "dart",
      "var a = '${m['k']}'; // x",
      "/* a /* nested */ */",
      "/* open",
    );
  });
});

describe("Zig", () => {
  test("steps over multiline string lines", () => {
    expect(
      stripped("zig", 'const a =\n    \\\\// no "\n;  // one', "'\"' // two"),
    ).toEqual(["const a =", '    \\\\// no "', ";", "'\"'"]);
    kept("zig", "/// doc\n//! top");
    refused("zig", "'open");
  });
});

describe("Python", () => {
  test("steps over every string form", () => {
    expect(
      stripped(
        "python",
        "a = '# no'  # one",
        '"""\n# no\n"""  # two',
        "'''\n# no\n'''",
        'b = f"{x[\'k\']} {{ # no" + Rb"\\""  # three',
        'c = rf"{x:{w}} # no"  # four',
        'd = f"""\n{x} # no\n"""',
        "# alone",
      ),
    ).toEqual([
      "a = '# no'",
      '"""',
      "# no",
      '"""',
      "'''",
      "# no",
      "'''",
      'b = f"{x[\'k\']} {{ # no" + Rb"\\""',
      'c = rf"{x:{w}} # no"',
      'd = f"""',
      "{x} # no",
      '"""',
      null,
    ]);
    kept(
      "python",
      "# type: ignore",
      "# -*- coding: utf-8 -*-",
      "# noqa",
      "x = 1  # pylint off",
      "#!/usr/bin/env python",
    );
    refused(
      "python",
      'f"{"#"}"',
      "f'{ # x'",
      "a = 'open",
      '"""open',
      '"""\n# no',
    );
  });

  test("a comment after a backslash continuation stays", () => {
    kept("python", "a = 1 + \\\n# note");
  });
});

describe("GDScript", () => {
  test("strips comments outside strings", () => {
    expect(
      stripped(
        "gdscript",
        'var a = "# no" # one',
        'var b = """\n# no\n""" # two',
        "var c = '''\n# no\n'''",
        "var d = '#' # three",
      ),
    ).toEqual([
      'var a = "# no"',
      'var b = """',
      "# no",
      '"""',
      "var c = '''",
      "# no",
      "'''",
      "var d = '#'",
    ]);
    kept("gdscript", "## doc");
    refused("gdscript", '"open');
  });
});

describe("Ruby", () => {
  test("steps over strings, regexes and documentation blocks", () => {
    expect(
      stripped(
        "ruby",
        "def f",
        '  a = "# #{x} no" # one',
        "  b = '# no' # two",
        "  c = 1 # three",
        "  d = x =~ /a[/]b#{y}/ # four",
        "  e = a / b / c # five",
        '  f = "multi\n  # no" # six',
        "end",
        "=begin\n# no\n=end",
      ),
    ).toEqual([
      "def f",
      '  a = "# #{x} no"',
      "  b = '# no'",
      "  c = 1",
      "  d = x =~ /a[/]b#{y}/",
      "  e = a / b / c",
      '  f = "multi',
      '  # no"',
      "end",
      "=begin",
      "# no",
      "=end",
    ]);
    kept("ruby", "# frozen_string_literal: true", "# rubocop todo");
    refused(
      "ruby",
      "=begin\n# no",
      "__END__\n# data",
      "a = <<~SQL\n# no\nSQL",
      "a = <<-'A'",
      "a = %w[# 'no']",
      "a = %(# no)",
      'a = ?" # x',
      "a = ?# + 1",
      "a = $' # x",
      'a.gsub /"/, "# no"',
      "r = /\n# x\n/x",
      'a = "#{h["#"]}" # x',
      "a = `# #{x}",
      "a = 'open",
    );
  });
});

describe("Ruby and shell nesting", () => {
  test("plain strings nested in an interpolation are stepped over", () => {
    expect(
      stripped(
        "ruby",
        "def f",
        '  a = "#{h["k"]} #{x.join(\' \')} # no" # one',
        "  b = %w[# no] + %i(a) + %W{b} # two",
        "end",
      ),
    ).toEqual([
      "def f",
      '  a = "#{h["k"]} #{x.join(\' \')} # no"',
      "  b = %w[# no] + %i(a) + %W{b}",
      "end",
    ]);
    expect(
      stripped(
        "bash",
        'd="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd) # no" # one',
        'e="$(echo \'#\' "#" (x))" # two',
      ),
    ).toEqual([
      'd="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd) # no"',
      'e="$(echo \'#\' "#" (x))"',
    ]);
  });
});

describe("Elixir", () => {
  test("steps over plain strings nested in an interpolation", () => {
    expect(stripped("elixir", 'a = "#{m["k"]} # no" # one')).toEqual([
      'a = "#{m["k"]} # no"',
    ]);
  });

  test("steps over heredocs, sigils and character literals", () => {
    expect(
      stripped(
        "elixir",
        'a = "# #{x} no" # one',
        "b = '# no' # two",
        '@doc """\n# no #{x}\n""" # three',
        "c = '''\n# no\n''' # four",
        'd = [?#, ?", ?\\\\] # five',
        "e = ~r/a+/ <> ~w(a b) <> ~s[c] <> ~S{d} <> ~r|e| <> ~w<f> # six",
        'f = ~s"g" # seven',
        "if empty?(x), do: 1 # eight",
      ),
    ).toEqual([
      'a = "# #{x} no"',
      "b = '# no'",
      '@doc """',
      "# no #{x}",
      '"""',
      "c = '''",
      "# no",
      "'''",
      'd = [?#, ?", ?\\\\]',
      "e = ~r/a+/ <> ~w(a b) <> ~s[c] <> ~S{d} <> ~r|e| <> ~w<f>",
      'f = ~s"g"',
      "if empty?(x), do: 1",
    ]);
    refused(
      "elixir",
      "a = ~r/#/ # x",
      'a = ~s"""\n# no\n"""',
      'a = """\n#{m["k"]}\n"""',
      '"""\n# open',
      "'''\n# open",
      'a = "#{m["#"]}" # x',
      "a = 'open",
    );
  });
});

describe("Bash", () => {
  test("a `#` starts a comment only at the start of a word", () => {
    expect(
      stripped(
        "bash",
        "echo $# ${#x} ${x#pat} a#b 16#ff \\# # one",
        "echo '# no' \"# no $(date) $((n+1)) ${y}\" $'\\'# no' # two",
        "echo `date` ;# three",
        "x='multi\n# no' # four",
        "# alone",
        "cat <<< 'x' # five",
      ),
    ).toEqual([
      "echo $# ${#x} ${x#pat} a#b 16#ff \\#",
      "echo '# no' \"# no $(date) $((n+1)) ${y}\" $'\\'# no'",
      "echo `date` ;",
      "x='multi",
      "# no'",
      null,
      "cat <<< 'x'",
    ]);
    kept(
      "bash",
      "#!/usr/bin/env bash",
      "# shellcheck disable=SC2086",
      "cmd a \\\n# note\n  b",
    );
    refused(
      "bash",
      "cat <<EOF\n# no\nEOF",
      "cat <<-'EOF'",
      'echo "$(echo # )" # x',
      'echo "`echo`" # x',
      "echo ${x:-'}'} 'open",
      "echo 'open",
    );
  });
});

describe("PowerShell", () => {
  test("strips line and block comments outside strings", () => {
    expect(
      stripped(
        "powershell",
        '$a = "# no `" ""x""" # one',
        "$b = '# no ''x''' <# two #>",
        '$c = @"\n# no\n"@ # three',
        "$d = @'\n# no\n'@",
        "$e = `# + 1 # four",
        "<#\n# no\n#>",
      ),
    ).toEqual([
      '$a = "# no `" ""x"""',
      "$b = '# no ''x'''",
      '$c = @"',
      "# no",
      '"@',
      "$d = @'",
      "# no",
      "'@",
      "$e = `# + 1",
      "<#",
      "# no",
      "#>",
    ]);
    kept("powershell", "#Requires -Version 7", "cmd `\n# note\n  -a");
    refused(
      "powershell",
      "<# open",
      '$a = @" x "@',
      '$a = "$("b") # no"',
      "$a = ‘x’ # y",
      "cmd --% # x",
      "a=1#x",
      "'open",
    );
  });
});

describe("Lua", () => {
  test("strips line and level-0 block comments, never long strings", () => {
    expect(
      stripped(
        "lua",
        'a = "-- no" -- one',
        "b = '-- no' --[[ two ]]",
        "c = [==[\n-- no\n]==] -- three",
        "d = a // b - -1",
        "--[[\n-- no\n]]",
        "--[=[ kept ]=]",
      ),
    ).toEqual([
      'a = "-- no"',
      "b = '-- no'",
      "c = [==[",
      "-- no",
      "]==]",
      "d = a // b - -1",
      "--[[",
      "-- no",
      "]]",
      "--[=[ kept ]=]",
    ]);
    kept("lua", "--- doc");
    refused("lua", "--[[ open", "--[==[ open", "[[ open -- x", "'open");
  });
});

describe("HCL", () => {
  test("strips the three comment forms outside strings", () => {
    expect(
      stripped(
        "hcl",
        'a = "# // no" # one',
        'b = "${var.m["k#"]} $${x %{if y}z%{endif}" // two',
        "c = 1 /* three */",
      ),
    ).toEqual([
      'a = "# // no"',
      'b = "${var.m["k#"]} $${x %{if y}z%{endif}"',
      "c = 1",
    ]);
    kept("hcl", "# tfsec:ignore:x", "# checkov skip");
    refused("hcl", "a = <<EOF\n# no\nEOF", "/* open", '"open', "a = 'x'");
  });
});

describe("PHP", () => {
  test("strips comments of a file that is PHP throughout", () => {
    expect(
      stripped(
        "php",
        "<?php",
        "$a = \"# {$x} ${y} no\" . '// no'; // one",
        "$b = `ls`; # two",
        "#[Attribute] /* three */",
        "$c = 'multi\n# no';",
        "?>",
      ),
    ).toEqual([
      "<?php",
      "$a = \"# {$x} ${y} no\" . '// no';",
      "$b = `ls`;",
      "#[Attribute]",
      "$c = 'multi",
      "# no';",
      "?>",
    ]);
    refused(
      "php",
      "<p># title</p>",
      "<?php // a ?> <b>x</b>",
      "<?php\n$a = <<<X\n# no\nX;",
      '<?php\n$a = "{$x["k"]}"; // y',
      "<?php /* open",
      "<?php 'open",
    );
  });
});

describe("Prolog", () => {
  test("strips `%` and block comments outside quotes and character codes", () => {
    expect(
      stripped(
        "prolog",
        "a(\"% no\", 'it''s % no', `%`). % one",
        "b(0'%, 0'', 0'\\\\, 0''', 16'FF, x0'). % no quote') % two",
        "c :- d. /* three */",
        "% alone",
      ),
    ).toEqual([
      "a(\"% no\", 'it''s % no', `%`).",
      "b(0'%, 0'', 0'\\\\, 0''', 16'FF, x0'). % no quote')",
      "c :- d.",
      null,
    ]);
  });

  test("keeps documentation blocks whole", () => {
    kept(
      "prolog",
      "%!  keys(+X) is det.\n%   Expires a key.\n%   Never early.",
      "%%  keys(+X)\n% Expires a key.",
      "/** <module> Keys */",
    );
    expect(stripped("prolog", "%! a\n% doc\nx.\n% free")).toEqual([
      "%! a",
      "% doc",
      "x.",
      null,
    ]);
  });

  test("refuses nesting, quasi quotations and open literals", () => {
    refused(
      "prolog",
      "/* a /* b */ */",
      "/* open",
      "x({|string||% no|}).",
      "a('open).",
    );
  });

  test("a `.pl` file is read only when it is Prolog", () => {
    const prolog = ":- module(k, []).\n% note";
    expect(stripped("perl-or-prolog", prolog)).toEqual([
      ":- module(k, []).",
      null,
    ]);
    expect(
      stripped("perl-or-prolog", "#!/usr/bin/env swipl\na. % note"),
    ).toEqual(["#!/usr/bin/env swipl", "a."]);
    refused(
      "perl-or-prolog",
      "use strict;\nmy $x = $y % 3;",
      "#!/usr/bin/perl\na. % note",
      "#!/bin/sh\n:- x.",
      "% nothing else",
      ":- a.\nuse strict;",
    );
    expect(perlOrPrologByContent("sub f {")).toBe("perl");
    expect(perlOrPrologByContent("a(b).")).toBe("prolog");
    expect(perlOrPrologByContent("")).toBeUndefined();
  });
});

describe("edges of the rule", () => {
  test("each line marker and both script languages are read", () => {
    for (const language of ["javascript", "typescript"] as const)
      expect(
        stripped(language, "// a", "x(); /* b */", "// c \\", "// d"),
      ).toEqual([null, "x();", null, null]);
    for (const [language, note] of [
      ["rust", "// a"],
      ["python", "# a"],
      ["lua", "-- a"],
      ["prolog", "% a"],
    ] as const)
      expect([language, stripped(language, note, "x")]).toEqual([
        language,
        [null, "x"],
      ]);
  });

  test("tool words and linter openers, spelled every way", () => {
    for (const comment of ["// FALLTHR", "// drop-through", "// dropthrough"])
      expect([comment, plainLineComment(comment)]).toEqual([comment, false]);
    for (const comment of ["/*  global x */", "<# a: b #>", "--[[ a: b ]]"])
      expect([comment, plainBlockComment(comment)]).toEqual([comment, false]);
    expect(plainBlockComment("/* see env */")).toBe(true);
    expect(plainBlockComment("/* in the global scope */")).toBe(true);
  });

  test("a block comment after a call keeps its space", () => {
    expect(stripped("c", "f(x) /* n */ y;")).toEqual(["f(x) y;"]);
  });

  test("only a line that ends in a continuation keeps the comment below", () => {
    expect(stripped("python", "p = 'a\\\\b'", "# note")).toEqual([
      "p = 'a\\\\b'",
      null,
    ]);
    kept("python", "a = 1 + \\   \n# note");
    expect(stripped("python", "a = \\", "1  # note")).toEqual(["a = \\", "1"]);
  });

  test("a percent sign inside prose starts no documentation block", () => {
    expect(stripped("prolog", "x.", "% a %% b", "% c")).toEqual([
      "x.",
      null,
      null,
    ]);
  });

  test("a `.pl` shebang and the sniffed prefix are read from the start", () => {
    refused("perl-or-prolog", "#!/bin/sh\n#!swipl\n:- a.");
    expect(
      perlOrPrologByContent(`a(b).\n${" ".repeat(70_000)}\nuse strict;`),
    ).toBe("prolog");
  });
});

describe("edges of each language's rule", () => {
  test("a check for one language does not refuse another", () => {
    expect(stripped("python", "x = 1  # \\u000a")).toEqual(["x = 1"]);
    expect(stripped("python", "a = '</p>'  # one")).toEqual(["a = '</p>'"]);
    expect(stripped("java", "// ends in \\", "x();")).toEqual([null, "x();"]);
  });

  test("only a comment that ends in a splice refuses a C file", () => {
    expect(stripped("c", "x; // a \\ b")).toEqual(["x;"]);
    expect(stripped("c", "x; // a ??/ b")).toEqual(["x;"]);
    refused("c", "// a ??/");
    refused("c", "// a \\  ");
  });

  test("Java refuses a delimiter written with one `u`", () => {
    refused("java", "// \\u000a", "// \\uuuu000d");
  });

  test("a PHP file is read only when it is PHP from start to end", () => {
    expect(stripped("php", "#!/usr/bin/env php", "<?php // a")).toEqual([
      "#!/usr/bin/env php",
      "<?php",
    ]);
    refused(
      "php",
      "<p></p>\n<?php // a",
      "<?php // a\n?>\n\n <b>",
      "<?php ?>x",
    );
  });

  test("shell commands nest their strings", () => {
    expect(stripped("bash", 'a="$(x "$(y "$(z \'#\')")") # no" # one')).toEqual(
      ['a="$(x "$(y "$(z \'#\')")") # no"'],
    );
  });
});

describe("Prolog documentation blocks", () => {
  test("only a comment on its own line starts one", () => {
    expect(stripped("prolog", "a. %% x", "% note")).toEqual(["a. %% x", null]);
    expect(stripped("prolog", "%% x", "% more", "a.", "% note")).toEqual([
      "%% x",
      "% more",
      "a.",
      null,
    ]);
  });
});

describe("comments a doc tool reads", () => {
  test("Go reads the comment on a declaration and none in a function body", () => {
    expect(
      stripped("go", "x()", "", "// Add adds.", "// Twice.", "func Add() {}"),
    ).toEqual(["x()", "", "// Add adds.", "// Twice.", "func Add() {}"]);
    expect(
      stripped(
        "go",
        "func a() {",
        "\t// one",
        "\tif x {",
        "\t\t// two",
        "\t\ty() // three",
        "\t}",
        "}",
      ),
    ).toEqual(["func a() {", null, "\tif x {", null, "\t\ty()", "\t}", "}"]);
    expect(
      stripped(
        "go",
        "type T struct {",
        "\t// the name",
        "\tName string",
        "\tAge int // years",
        "}",
      ),
    ).toEqual([
      "type T struct {",
      "\t// the name",
      "\tName string",
      "\tAge int // years",
      "}",
    ]);
    expect(stripped("go", "/* Add adds. */", "func Add() {}")).toEqual([
      "/* Add adds. */",
      "func Add() {}",
    ]);
    expect(stripped("go", "// apart", "", "func Add() {}")).toEqual([
      null,
      "",
      "func Add() {}",
    ]);
  });

  test("a Go body is found past a long signature", () => {
    expect(
      stripped("go", "func a(", "\tb int,", ") {", "\t// c", "\tb++", "}"),
    ).toEqual(["func a(", "\tb int,", ") {", null, "\tb++", "}"]);
    expect(
      stripped("go", "func a() {}", "var (", "\t// b", "\tb = 1", ")"),
    ).toEqual(["func a() {}", "var (", "\t// b", "\tb = 1", ")"]);
  });

  test("Ruby reads the comment on a declaration and none in a method", () => {
    expect(
      stripped(
        "ruby",
        "class A",
        "  # the limit",
        "  LIMIT = 1 # per day",
        "  # Adds.",
        "  private def add(b)",
        "    # inside",
        "    b + 1 # one more",
        "    # last",
        "  end",
        "end",
      ),
    ).toEqual([
      "class A",
      "  # the limit",
      "  LIMIT = 1 # per day",
      "  # Adds.",
      "  private def add(b)",
      null,
      "    b + 1",
      null,
      "  end",
      "end",
    ]);
  });

  test("terraform-docs reads the comment above a top-level block", () => {
    expect(
      stripped(
        "hcl",
        "# The name.",
        'variable "a" {',
        "  # inside",
        "  type = string",
        "}",
      ),
    ).toEqual(["# The name.", 'variable "a" {', null, "  type = string", "}"]);
  });

  test("a help, LDoc or shdoc block is code as a whole", () => {
    for (const [language, ...lines] of [
      ["powershell", "# .SYNOPSIS", "# Adds two numbers."],
      ["powershell", "<# .EXAMPLE #>", "# Add 1 2"],
      ["lua", "--- Adds.", "-- Twice."],
      ["bash", "# @description Adds.", "# Twice."],
    ] as const)
      expect(stripped(language, ...lines, "", "x")).toEqual([
        ...lines,
        "",
        "x",
      ]);
    expect(stripped("powershell", "# Adds .NET types.", "x")).toEqual([
      null,
      "x",
    ]);
  });
});

describe("where a doc comment ends and a body starts", () => {
  test("a run is read to its end", () => {
    const struct = ["type T struct {", "\t// a", "\t// b", "}"];
    expect(stripped("go", ...struct)).toEqual([
      "type T struct {",
      null,
      null,
      "}",
    ]);
    expect(stripped("go", "x()", "// at the end")).toEqual(["x()", null]);
    expect(stripped("hcl", "a = 1", "# at the end")).toEqual(["a = 1", null]);
    expect(stripped("go", "func a() {", "\tx() /* b */ /* c */", "}")).toEqual([
      "func a() {",
      "\tx()",
      "}",
    ]);
    kept("go", "/* a */ /* b */\nfunc A() {}");
  });

  test("only an enclosing method or function makes a body", () => {
    kept(
      "ruby",
      "class A\n  def a\n  end\n  # doc\n  B = 1\nend",
      "KEYS = { def: [\n  # doc\n  1,\n] }",
    );
    kept("go", "var h = map[int]func(){\n\t// doc\n\t1: nil,\n}");
    for (const opener of [
      "def a",
      "  private def a",
      "  module_function def a",
    ])
      expect(stripped("ruby", opener, "    # in", "    x", "  end")).toEqual([
        opener,
        null,
        "    x",
        "  end",
      ]);
    expect(
      stripped("ruby", "def a", "# at the margin", "", "  # in", "  x", "end"),
    ).toEqual(["def a", null, "", null, "  x", "end"]);
  });

  test("a help, LDoc or shdoc line is read only where it opens a comment", () => {
    for (const [language, ...lines] of [
      ["powershell", "  #.SYNOPSIS", "# Adds."],
      ["bash", "#@description", "# Adds."],
    ] as const)
      kept(language, [...lines, "", "x"].join("\n"));
    for (const [language, first, second] of [
      ["powershell", "# the C# .NET types", "# Adds."],
      ["bash", "# see bug#@x", "# Adds."],
      ["lua", "-- a --- b", "-- Adds."],
    ] as const)
      expect([language, stripped(language, first, second, "x")?.[1]]).toEqual([
        language,
        null,
      ]);
    expect(stripped("lua", "--- doc", "", "-- apart", "x")).toEqual([
      "--- doc",
      "",
      null,
      "x",
    ]);
  });
});

describe("which lines hold only comments", () => {
  test("a line with code beside its comment is not one", () => {
    kept("hcl", "# doc\nx { # t\n}".replace("# t", "#t"));
    kept("hcl", "# doc\n/*b*/ x = 1");
    expect(stripped("hcl", "# one", "/* a */ /* b */")).toEqual([null, null]);
  });

  test("a blank line with spaces and a doubled space do not hide a method", () => {
    for (const lines of [
      ["class A", "  def a", " ", "    # in", "    x"],
      ["class A", "  private  def a", "    # in", "    x"],
    ])
      expect(stripped("ruby", ...lines)?.at(-2)).toBeNull();
  });
});

describe("places a comment marker may be something else", () => {
  /** Lines read or refused, never stripped. */
  const untouched = (language: PlainCommentLanguage, ...texts: string[]) => {
    for (const text of texts)
      expect([
        language,
        text,
        codeLines(text, language)?.stripped.join("\n") ?? text,
      ]).toEqual([language, text, text]);
  };

  test("a Go example keeps every comment, its output among them", () => {
    untouched(
      "go",
      "func ExampleF() {\n\tf()\n\t// Output:\n\t// one\n}",
      "func ExampleF() {\n\t// Unordered output:\n\t// b\n\t// a\n}",
      "func ExampleF() {\n\tif x {\n\t\tf() // one\n\t}\n}",
    );
    expect(stripped("go", "func TestF() {", "\t// one", "}")?.[1]).toBeNull();
  });

  test("shell words, parameters and patterns", () => {
    untouched(
      "bash",
      "echo $(date)# one",
      "echo $((1))# one",
      "cat <(ls)# one",
      "rm a\\ # one",
      "echo a\\;# one",
      'echo \\"# one',
      "echo ${x:-$y # one}",
      "echo ${x:-$(date) # one}",
      "echo ${x:-{ # one}",
      "[[ $x =~ (a| # one) ]]",
    );
    expect(
      stripped(
        "bash",
        "a=${x//\\//_} b=${y:-'z'} c=${#d[@]} e=${f:-${g}} # one",
        "h;# two",
        "i \\\\ # three",
      ),
    ).toEqual([
      "a=${x//\\//_} b=${y:-'z'} c=${#d[@]} e=${f:-${g}}",
      "h;",
      "i \\\\",
    ]);
  });

  test("a Ruby regex that opens with a blank or `=`", () => {
    for (const before of [
      "s.split(",
      "a(1, ",
      "[",
      "x = ",
      "return ",
      "s.split ",
    ])
      for (const regex of ["/ # one/", "/= # one/"])
        untouched("ruby", `def f\n  ${before}${regex}\nend`);
  });

  test("PowerShell help, escapes and words", () => {
    untouched(
      "powershell",
      "# .synopsis\n# Gets the thing\n\nx",
      "del a` # one",
      "echo a<# one #>",
    );
    expect(stripped("powershell", "x = <# one #> y")).toEqual(["x = y"]);
    // After `=` or `,` it may still be inside a word.
    untouched("powershell", "echo --x=<# one #>", "echo a,<# one #>");
  });

  test("a regex after `)`, `++` or `--`", () => {
    for (const language of ["javascript", "typescript"] as const) {
      untouched(
        language,
        "if (a) /[/* one */]/.test(s);",
        "if (a) /[// one]/.test(s);",
        'i++ / 2 + g("/", "/* one */");',
        'i-- / 2 + g("/", "/* one */");',
      );
      expect(stripped(language, "x = (a) / 2; // one")).toEqual([
        "x = (a) / 2;",
      ]);
      expect(stripped(language, "i++; // one")).toEqual(["i++;"]);
    }
  });

  test("Swift regexes and C header names", () => {
    untouched(
      "swift",
      "let r = /[/* one */]/",
      "let r = /a[// one]/",
      "let r = /a\\// one",
    );
    expect(stripped("swift", "let a = b/c[0] // one")).toEqual([
      "let a = b/c[0]",
    ]);
    for (const language of ["c", "cpp"] as const)
      untouched(
        language,
        "#include <x// one>",
        "#  import <x/* one */>",
        "#if __has_include(<x// one>)",
      );
    expect(stripped("c", "#include <a.h> // one")).toEqual(["#include <a.h>"]);
  });

  test("markers a tool reads", () => {
    for (const comment of [
      "// $NON-NLS-1$",
      "// no break",
      "// nobreak",
      "// falls through",
      "// fall through",
    ])
      expect([comment, plainLineComment(comment)]).toEqual([comment, false]);
  });
});

describe("how far those doubts reach", () => {
  test("a division stays one where no comment can hide in a regex", () => {
    const after = stripped("javascript", "i++ / 2;", "// one");
    expect(after).toEqual(["i++ / 2;", null]);
    expect(stripped("javascript", "x = (a) / b[w/x] // one")).toEqual([
      "x = (a) / b[w/x]",
    ]);
    expect(codeLines("i++ / 2; // one", "javascript")).toBeUndefined();
  });

  test("only a Go function named Example keeps its comments", () => {
    const lines = ['\tif s == "func Example" {', "\t\t// one", "\t}", "}"];
    expect(stripped("go", "func f() {", ...lines)?.[2]).toBeNull();
    expect(
      stripped("swift", "func ExampleF() {", "  // one", "}")?.[1],
    ).toBeNull();
  });
});

describe("comments a test or notebook tool reads", () => {
  test("Go analysistest expectations stay code", () => {
    for (const comment of [
      '// want "one"',
      "// want `one`",
      '/* want "one" */',
    ])
      kept("go", `func f() {\n\tbad() ${comment}\n}`);
    expect(
      stripped("go", "func f() {", "\tbad() // we want this", "}")?.[1],
    ).toBe("\tbad()");
    expect(
      stripped("go", "func f() {", "\tbad() // a // want x", "}")?.[1],
    ).toBe("\tbad()");
    expect(stripped("rust", "x(); // want this")).toEqual(["x();"]);
  });

  test("notebook cell markers stay code", () => {
    for (const marker of [
      "# %%",
      "# %% one",
      "# In[1]",
      "# In [ ]",
      "# In[12]",
      "#   %%",
      "# <codecell>",
    ])
      kept("python", `def f():\n    pass\n    ${marker}`);
    kept("javascript", "f();\n// %% one");
    expect(stripped("python", "x = 1  # 50%% of In[1]")).toEqual(["x = 1"]);
  });
});

describe("literals and groups that hide where a comment is", () => {
  const untouched = (language: PlainCommentLanguage, text: string) =>
    expect([
      text,
      codeLines(text, language)?.stripped.join("\n") ?? text,
    ]).toEqual([text, text]);

  test("a Go example is found whatever its literals and layout hold", () => {
    for (const before of [
      "\tfmt.Println(`a\nb`)",
      "\tfmt.Println(`\n}\nfunc f() {`)",
      "\tfmt.Println(\"}\", '}') /* } */",
      "loop:",
      "var x = 1",
    ])
      untouched("go", `func ExampleF() {\n${before}\n\t// Output:\n\t// a\n}`);
    expect(
      stripped("go", "func ExampleF() {", "}", "func f() {", "\t// a", "}"),
    ).toEqual(["func ExampleF() {", "}", "func f() {", null, "}"]);
  });

  test("a brace or a func inside a Go literal does not move a body", () => {
    untouched(
      "go",
      "var s = `\nfunc f() {\n`\ntype T struct {\n\t// doc\n\tA int\n}",
    );
    expect(
      stripped("go", "func f() {", "\tg(`", "x`)", "\t// a", "}")?.[3],
    ).toBeNull();
  });

  test("shell globs, PowerShell escapes and quotes after `)`", () => {
    for (const glob of ["@", "?", "*", "+", "!"])
      untouched("bash", `ls ${glob}(a| # one)`);
    untouched("bash", "ls @((a)| # one)");
    expect(stripped("bash", "x=( a ) b+=( c ) # one")).toEqual([
      "x=( a ) b+=( c )",
    ]);
    untouched("powershell", "del a` <# one #>");
    for (const quote of ['"', "'", "`"])
      untouched(
        "javascript",
        `if (a) /${quote}/.test(s), g(${quote}/* one */${quote}, /${quote}/);`,
      );
  });
});

describe("a Go example's braces", () => {
  test("braces in comments, strings and runes do not end it", () => {
    for (const before of [
      "// a } b",
      'g("}}")',
      "g('\\x41','}')",
      "if x {\n\t}",
    ]) {
      const text = `var a = 1\nfunc g() {\n}\nfunc ExampleF() {\n\t${before}\n\t// a\n\tf()\n}`;
      const lines = codeLines(text, "go")?.stripped;
      expect([before, lines?.join("\n")]).toEqual([before, text]);
    }
  });

  test("what a literal leaves behind keeps its place on the line", () => {
    expect(
      stripped(
        "go",
        "func f() {",
        "\tg(`",
        "x`, y)",
        "\t// a",
        "\th()",
        "}",
      )?.[3],
    ).toBeNull();
  });
});
