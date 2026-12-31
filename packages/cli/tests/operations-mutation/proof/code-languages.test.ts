import { describe, expect, test } from "bun:test";
import {
  CODE_LANGUAGE_NAMES,
  PLUGIN_LANGUAGE_PACKS,
  PLUGIN_REFERENCE_LANGUAGES,
  PLUGIN_REFERENCE_LANGUAGE_NAMES,
  codeLanguage,
  languageName,
  pluginReferenceLanguage,
  prologLoadSpecs,
  stripPrologExtension,
  unsupportedLanguageReason,
} from "../../../src/operations/proof/code-languages.js";

describe("codeLanguage", () => {
  test("maps every JavaScript and TypeScript extension", () => {
    for (const ext of [
      "js",
      "jsx",
      "ts",
      "tsx",
      "mjs",
      "cjs",
      "mts",
      "cts",
      "MJSX",
      "TS",
    ]) {
      expect(codeLanguage(`a/b.${ext}`)).toBe("js");
    }
  });

  test("maps Python and Prolog and nothing else", () => {
    expect(codeLanguage("x.py")).toBe("python");
    expect(codeLanguage("x.PY")).toBe("python");
    expect(codeLanguage("x.pl")).toBe("prolog");
    expect(codeLanguage("x.PLT")).toBe("prolog");
    for (const file of [
      "x.ts.bak",
      "x.pyc",
      "x.plx",
      "x.pro",
      "x.xjs",
      "x.json",
      "x.ats",
      "x.s",
      "ts",
      "x.pyi",
      "x.p",
    ]) {
      expect(codeLanguage(file)).toBeNull();
    }
  });
});

describe("prologLoadSpecs", () => {
  test("reads each load directive form", () => {
    const source = [
      ":- use_module(library( lists )).",
      ":- ensure_loaded('src/a.pl').",
      ':- consult("src/b").',
      ":- load_files(rules/c, []).",
      ":- reexport (library(apply)).",
      ":- include( d ).",
      ":- [e, 'f.pl', \"g\",  ].",
      ":- ['h'].",
    ].join("\n");
    expect(prologLoadSpecs(source)).toStrictEqual([
      { library: "lists" },
      { path: "src/a.pl" },
      { path: "src/b" },
      { path: "rules/c" },
      { library: "apply" },
      { path: "d" },
      { path: "e" },
      { path: "f.pl" },
      { path: "g" },
      { path: "h" },
    ]);
  });

  test("ignores look-alikes and empty specs", () => {
    expect(
      prologLoadSpecs(
        "xuse_module(a). use_module(Var). use_module(''). use_module(\"\"). consult_all(x). :- [ , ].",
      ),
    ).toStrictEqual([]);
  });

  test("keeps going after a match", () => {
    expect(prologLoadSpecs("use_module(a), use_module(b)")).toStrictEqual([
      { path: "a" },
      { path: "b" },
    ]);
    expect(prologLoadSpecs(":- [a].\n:- [b].")).toStrictEqual([
      { path: "a" },
      { path: "b" },
    ]);
  });

  test("reads a load list without spacing and strips only edge quotes", () => {
    expect(prologLoadSpecs(":-[a].")).toStrictEqual([{ path: "a" }]);
    expect(prologLoadSpecs(":- ['a'b\"c\"].")).toStrictEqual([
      { path: "a'b\"c" },
    ]);
  });

  test("reads library names and paths up to their delimiter", () => {
    expect(
      prologLoadSpecs(
        "use_module(library(http/json)) use_module(a_b/c9) use_module('it''s')",
      ),
    ).toStrictEqual([
      { library: "http/json" },
      { path: "a_b/c9" },
      { path: "it" },
    ]);
    // A malformed library spec falls through to the plain-atom form.
    expect(prologLoadSpecs("use_module(library(x y))")).toStrictEqual([
      { path: "library" },
    ]);
  });
});

describe("stripPrologExtension", () => {
  test("normalizes and strips Prolog extensions only", () => {
    expect(stripPrologExtension("a/./b/../c.pl")).toBe("a/c");
    expect(stripPrologExtension("c.PLT")).toBe("c");
    expect(stripPrologExtension("c.pro")).toBe("c");
    expect(stripPrologExtension("c.pl.bak")).toBe("c.pl.bak");
    expect(stripPrologExtension("c.py")).toBe("c.py");
  });
});

describe("plugin languages", () => {
  test("names each reference language", () => {
    const cases: Array<[string, string | null]> = [
      ["a.go", "Go"],
      ["a.java", "Java"],
      ["a.cs", "C#"],
      ["a.rs", "Rust"],
      ["a.php", "PHP"],
      ["a.c", "C"],
      ["a.H", "C"],
      ["a.bash", "Bash"],
      ["a.sh", "Bash"],
      ["a.tf", "Terraform/HCL"],
      ["a.HCL", "Terraform/HCL"],
      ["a.go.txt", null],
      ["a.cpp", null],
      ["a.ts", null],
    ];
    for (const [file, name] of cases) {
      expect(pluginReferenceLanguage(file)).toBe(name);
    }
    expect(
      PLUGIN_REFERENCE_LANGUAGES.map((language) => language.name),
    ).toStrictEqual([
      "Go",
      "Java",
      "C#",
      "Rust",
      "PHP",
      "C",
      "Bash",
      "Terraform/HCL",
    ]);
    expect(PLUGIN_REFERENCE_LANGUAGE_NAMES).toBe(
      "Go, Java, C#, Rust, PHP, C, Bash and Terraform/HCL",
    );
  });

  test("maps files to language packs", () => {
    const pack = (file: string): string | null =>
      PLUGIN_LANGUAGE_PACKS.find((entry) => entry.pattern.test(file))?.pack ??
      null;
    const cases: Array<[string, string | null]> = [
      ["a.go", "@getkibi/lang-go"],
      ["a.rs", "@getkibi/lang-rust"],
      ["a.java", "@getkibi/lang-java"],
      ["a.cs", "@getkibi/lang-csharp"],
      ["a.php", "@getkibi/lang-php"],
      ["a.c", "@getkibi/lang-c"],
      ["a.h", null],
      ["a.cc", "@getkibi/lang-cpp"],
      ["a.cpp", "@getkibi/lang-cpp"],
      ["a.cxx", "@getkibi/lang-cpp"],
      ["a.hh", "@getkibi/lang-cpp"],
      ["a.hpp", "@getkibi/lang-cpp"],
      ["a.HXX", "@getkibi/lang-cpp"],
      ["a.bash", "@getkibi/lang-bash"],
      ["a.sh", "@getkibi/lang-bash"],
      ["a.rb", "@getkibi/lang-ruby"],
      ["a.gd", "@getkibi/lang-gdscript"],
      ["a.GD", "@getkibi/lang-gdscript"],
      ["a.gdshader", null],
      ["a.kt", "@getkibi/lang-kotlin"],
      ["a.kts", "@getkibi/lang-kotlin"],
      ["a.swift", "@getkibi/lang-swift"],
      ["a.dart", "@getkibi/lang-dart"],
      ["a.lua", "@getkibi/lang-lua"],
      ["a.scala", "@getkibi/lang-scala"],
      ["a.sc", "@getkibi/lang-scala"],
      ["a.ex", "@getkibi/lang-elixir"],
      ["a.exs", "@getkibi/lang-elixir"],
      ["a.ps1", "@getkibi/lang-powershell"],
      ["a.psm1", "@getkibi/lang-powershell"],
      ["a.psd1", null],
      ["a.zig", "@getkibi/lang-zig"],
      ["a.zon", null],
      ["a.m", "@getkibi/lang-objc"],
      ["a.mm", "@getkibi/lang-objcpp"],
      ["a.mmd", null],
      ["a.tf", "@getkibi/lang-hcl"],
      ["a.hcl", "@getkibi/lang-hcl"],
      ["a.py", "@getkibi/lang-python"],
      ["a.pyi", "@getkibi/lang-python"],
      ["a.pl", "@getkibi/lang-prolog"],
      ["a.plt", "@getkibi/lang-prolog"],
      ["a.go.bak", null],
      ["a.pyx", null],
    ];
    for (const [file, name] of cases) expect(pack(file)).toBe(name);
    expect(
      PLUGIN_LANGUAGE_PACKS.map(({ pack, name }) => [pack, name]),
    ).toStrictEqual([
      ["@getkibi/lang-go", "Go"],
      ["@getkibi/lang-rust", "Rust"],
      ["@getkibi/lang-java", "Java"],
      ["@getkibi/lang-csharp", "C#"],
      ["@getkibi/lang-php", "PHP"],
      ["@getkibi/lang-c", "C"],
      ["@getkibi/lang-cpp", "C++"],
      ["@getkibi/lang-bash", "Bash"],
      ["@getkibi/lang-ruby", "Ruby"],
      ["@getkibi/lang-gdscript", "GDScript"],
      ["@getkibi/lang-kotlin", "Kotlin"],
      ["@getkibi/lang-swift", "Swift"],
      ["@getkibi/lang-dart", "Dart"],
      ["@getkibi/lang-lua", "Lua"],
      ["@getkibi/lang-scala", "Scala"],
      ["@getkibi/lang-elixir", "Elixir"],
      ["@getkibi/lang-powershell", "PowerShell"],
      ["@getkibi/lang-zig", "Zig"],
      ["@getkibi/lang-objc", "Objective-C"],
      ["@getkibi/lang-objcpp", "Objective-C++"],
      ["@getkibi/lang-hcl", "Terraform/HCL"],
      ["@getkibi/lang-python", "Python"],
      ["@getkibi/lang-prolog", "SWI-Prolog"],
    ]);
  });
});

describe("language names and refusals", () => {
  test("names a file's language", () => {
    expect(CODE_LANGUAGE_NAMES).toStrictEqual({
      js: "TypeScript or JavaScript",
      python: "Python",
      prolog: "SWI-Prolog",
    });
    expect(languageName("a.ts")).toBe("TypeScript or JavaScript");
    expect(languageName("a.py")).toBe("Python");
    expect(languageName("a.pl")).toBe("SWI-Prolog");
    expect(languageName("a.go")).toBe("an unsupported language");
  });

  test("lists the supported languages and the refused files", () => {
    expect(
      unsupportedLanguageReason(
        "The reader",
        ["js", "python", "prolog"],
        ["a.go", "b.go", "c.go", "d.go", "e.go"],
      ),
    ).toBe(
      "The reader reads TypeScript, JavaScript, Python and SWI-Prolog files, not a.go, b.go, c.go and 2 more",
    );
    expect(
      unsupportedLanguageReason("R", ["python"], ["a.go", "b.go", "c.go"]),
    ).toBe("R reads Python files, not a.go, b.go, c.go");
    expect(
      unsupportedLanguageReason("R", ["js"], ["a.go", "b.go", "c.go", "d.go"]),
    ).toBe(
      "R reads TypeScript, JavaScript files, not a.go, b.go, c.go and 1 more",
    );
    expect(unsupportedLanguageReason("R", [], [])).toBe(
      "R reads no files, not ",
    );
  });
});
