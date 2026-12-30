// executable_for TEST-kibi-plugin-offer-upgraded-project
import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  PLUGIN_LANGUAGE_PACKS,
  PLUGIN_REFERENCE_LANGUAGES,
  sourceFit,
  workspacePackRelevance,
} from "../src/source-languages";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const names = (languages: readonly { readonly name: string }[]) =>
  languages.map((language) => language.name);
const counted = (files: readonly string[]) =>
  files.filter((file) => sourceFit([file]).packs.length > 0);

describe("language tables", () => {
  test("name the languages source proofs read through the plugin", () => {
    const read = (file: string) =>
      PLUGIN_REFERENCE_LANGUAGES.filter((language) =>
        language.pattern.test(file),
      ).map((language) => language.name);
    for (const [file, language] of [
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
      ["a.hcl", "Terraform/HCL"],
    ] as const) {
      expect(read(file)).toEqual([language]);
      // Only the extension decides.
      expect(read(`${file}.txt`)).toEqual([]);
      expect(read(file.replace(".", "-"))).toEqual([]);
    }
  });

  test("name the grammar pack of each extension", () => {
    const packs: Record<string, readonly string[]> = {
      go: ["go"],
      rust: ["rs"],
      java: ["java"],
      csharp: ["cs"],
      php: ["php"],
      c: ["c"],
      cpp: ["cc", "cpp", "cxx", "hh", "hpp", "hxx"],
      bash: ["bash", "sh"],
      ruby: ["rb"],
      gdscript: ["gd"],
      kotlin: ["kt", "kts"],
      swift: ["swift"],
      dart: ["dart"],
      lua: ["lua"],
      scala: ["scala", "sc"],
      elixir: ["ex", "exs"],
      powershell: ["ps1", "psm1"],
      zig: ["zig"],
      objc: ["m"],
      objcpp: ["mm"],
      hcl: ["tf", "hcl"],
      python: ["py", "pyi"],
      prolog: ["pl", "plt"],
    };
    expect(
      PLUGIN_LANGUAGE_PACKS.map((language): string => language.pack),
    ).toEqual(Object.keys(packs).map((pack) => `@getkibi/lang-${pack}`));
    expect(names(PLUGIN_LANGUAGE_PACKS)).toEqual([
      "Go",
      "Rust",
      "Java",
      "C#",
      "PHP",
      "C",
      "C++",
      "Bash",
      "Ruby",
      "GDScript",
      "Kotlin",
      "Swift",
      "Dart",
      "Lua",
      "Scala",
      "Elixir",
      "PowerShell",
      "Zig",
      "Objective-C",
      "Objective-C++",
      "Terraform/HCL",
      "Python",
      "SWI-Prolog",
    ]);
    const packsReading = (file: string): string[] =>
      PLUGIN_LANGUAGE_PACKS.filter((language) =>
        language.pattern.test(file),
      ).map((language) => language.pack);
    for (const [pack, extensions] of Object.entries(packs))
      for (const extension of extensions) {
        expect(packsReading(`a.${extension}`)).toEqual([
          `@getkibi/lang-${pack}`,
        ]);
        expect(packsReading(`a.${extension}.txt`)).toEqual([]);
        expect(packsReading(`a-${extension}`)).toEqual([]);
      }
  });
});

describe("the sources the plugin reads", () => {
  test("leave out tests, build output and the knowledge base", () => {
    const left = [
      ...[
        "node_modules",
        "dist",
        "build",
        "target",
        "bin",
        "obj",
        "vendor",
        "coverage",
        "test",
        "tests",
        "__tests__",
        "e2e",
        "fixture",
        "fixtures",
      ].flatMap((folder) => [`${folder}/a.go`, `src/${folder}/a.go`]),
      ".kb/a.go",
      "src/a_test.go",
      "src/ATest.java",
      "src/ATests.cs",
      "src/a.test.go",
      "src/a.spec.rs",
    ];
    expect(counted(left)).toEqual([]);
    const kept = [
      "mytests/a.go",
      "src/distant/a.go",
      "src/.kb/a.go",
      "src/a_test.go.d/b.go",
      "src/ATest.java.d/B.java",
      "src/a.test.d/b.go",
      "src/contest.rs",
    ];
    expect(counted(kept)).toEqual(kept);
  });

  test("are grouped by language, without what the project declined", () => {
    const fit = sourceFit(
      ["a.go", "b.go", "c.h", "d.py", "e.cpp", "README.md"],
      new Set(["@getkibi/lang-python"]),
    );
    expect(fit.references.map((l) => [l.name, l.found])).toEqual([
      ["Go", ["a.go", "b.go"]],
      ["C", ["c.h"]],
    ]);
    expect(fit.packs.map((l) => [l.pack, l.found])).toEqual([
      ["@getkibi/lang-go", ["a.go", "b.go"]],
      ["@getkibi/lang-cpp", ["e.cpp"]],
    ]);
  });

  test("take .pl for Prolog only beside a .plt file or a pack.pl", () => {
    expect(sourceFit(["a.pl", "xpack.pl", "a.plt.pl"]).packs).toEqual([]);
    for (const proof of ["t/a.PLT", "pack.pl", "lib/pack.pl"])
      expect(names(sourceFit(["a.pl", proof]).packs)).toEqual(["SWI-Prolog"]);
  });

  test("count a generated file only when the knowledge base names it", () => {
    const relevance = {
      generated: new Set(["gen.go", "used.go"]),
      referenced: new Set(["used.go"]),
    };
    expect(
      sourceFit(["gen.go", "used.go"], new Set(), relevance).packs[0]?.found,
    ).toEqual(["used.go"]);
  });

  test("find the generated ones and those the knowledge base names", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-relevance-"));
    roots.push(root);
    spawnSync("git", ["init", "-q"], { cwd: root });
    const header = "// Code generated by x. DO NOT EDIT.\n";
    const files = {
      "a.go": header,
      "b.go": header,
      "c.go": "package c\n",
      "d.go": "package d\n",
      "tests/e.go": header,
      "notes.md": header,
      ".kb/symbols.yaml": "sourceFile: b.go\n",
      "docs/x.md": "a.go\n",
    };
    for (const [file, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), content);
    }
    const relevance = workspacePackRelevance(root, Object.keys(files), {
      generatedPaths: ["d.go"],
    });
    expect([...relevance.generated]).toEqual(["a.go", "b.go", "d.go"]);
    expect([...relevance.referenced]).toEqual(["b.go"]);
    expect([
      ...workspacePackRelevance(root, Object.keys(files)).generated,
    ]).toEqual(["a.go", "b.go"]);
  });
});
