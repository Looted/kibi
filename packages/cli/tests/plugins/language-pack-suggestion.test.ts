import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PLUGIN_LANGUAGE_PACKS } from "../../src/operations/proof/code-languages.js";
import {
  describeReferenceLanguageSuggestion,
  referenceLanguageSuggestion,
} from "../../src/plugins/reference-language-suggestion.js";

const active = {
  plugins: [
    {
      package: "@getkibi/plugin-treesitter",
      capabilities: {
        "kibi.symbol-extractor.v2": { mode: "augment" as const },
        "kibi.reference-extractor.v1": { mode: "augment" as const },
      },
    },
  ],
};
const pinned = new Map([
  ["@getkibi/lang-go", "1.0.0"],
  ["@getkibi/lang-php", "1.0.0"],
]);

// executable_for TEST-kibi-tree-sitter-language-packs
describe("language pack suggestions", () => {
  it("names a pack the tracked sources need when it is missing or not the pinned version", () => {
    const files = ["cmd/main.go", "web/index.php", "cmd/main_test.go"];
    const missing = referenceLanguageSuggestion(
      files,
      active,
      () => null,
      pinned,
    );
    if (missing === null) throw new Error("expected a suggestion");
    expect(missing.capabilities).toEqual([]);
    expect(missing.packs).toEqual([
      "@getkibi/lang-go@1.0.0",
      "@getkibi/lang-php@1.0.0",
    ]);
    expect(describeReferenceLanguageSuggestion(missing)).toBe(
      "1 Go, 1 PHP source file(s); @getkibi/plugin-treesitter reads them only with the grammar pack(s) @getkibi/lang-go@1.0.0, @getkibi/lang-php@1.0.0 installed: npm install --save-dev @getkibi/lang-go@1.0.0 @getkibi/lang-php@1.0.0",
    );

    const stale = referenceLanguageSuggestion(
      files,
      active,
      (name) => (name === "@getkibi/lang-go" ? "0.9.0" : "1.0.0"),
      pinned,
    );
    expect(stale?.packs).toEqual(["@getkibi/lang-go@1.0.0"]);

    expect(
      referenceLanguageSuggestion(files, active, () => "1.0.0", pinned),
    ).toBeNull();
  });

  it("never counts Kibi's own .kb files or unconfirmed .pl files as Prolog", () => {
    const suggestion = referenceLanguageSuggestion(
      [".kb/schema/entities.pl", "tools/build.pl", "cmd/main.go"],
      active,
      () => null,
      pinned,
    );
    expect(suggestion?.packs).toEqual(["@getkibi/lang-go@1.0.0"]);
    expect(
      referenceLanguageSuggestion(
        [".kb/schema/entities.pl", "tools/build.pl", "cmd/main.go"],
        active,
        () => "1.0.0",
        pinned,
      ),
    ).toBeNull();
  });

  it("suggests the plugin for symbols alone in a language it cannot prove", () => {
    const suggestion = referenceLanguageSuggestion(
      [
        "app/models/user.rb",
        "src/engine.cpp",
        "player/player.gd",
        "scripts/init.lua",
        "lib/app.ex",
        "tools/build.ps1",
        "src/main.zig",
        "ios/App.m",
        "ios/Bridge.mm",
      ],
      {},
    );
    expect(suggestion?.capabilities).toEqual(["kibi.symbol-extractor.v2"]);
    expect(suggestion?.packs).toEqual([
      "@getkibi/lang-cpp",
      "@getkibi/lang-ruby",
      "@getkibi/lang-gdscript",
      "@getkibi/lang-lua",
      "@getkibi/lang-elixir",
      "@getkibi/lang-powershell",
      "@getkibi/lang-zig",
      "@getkibi/lang-objc",
      "@getkibi/lang-objcpp",
    ]);
    expect(
      describeReferenceLanguageSuggestion(
        suggestion as NonNullable<typeof suggestion>,
      ),
    ).toContain("symbols for them need @getkibi/plugin-treesitter");
    // `.pl` alone may be Perl; Prolog needs a .plt file or pack.pl.
    expect(referenceLanguageSuggestion(["lib/tool.pl"], {})).toBeNull();
    expect(
      referenceLanguageSuggestion(["pack.pl", "prolog/a.pl"], {})?.packs,
    ).toEqual(["@getkibi/lang-prolog"]);
    expect(
      referenceLanguageSuggestion(["cmd/main.go"], {
        declinedPlugins: ["@getkibi/plugin-treesitter"],
      }),
    ).toBeNull();
  });

  it("names the Dart and Scala packs for a project that tracks such files", () => {
    expect(
      referenceLanguageSuggestion(
        ["lib/main.dart", "src/Main.scala", "build.sc"],
        {},
      )?.packs,
    ).toEqual(["@getkibi/lang-dart", "@getkibi/lang-scala"]);
  });

  it("names the Kotlin and Swift packs for a project that tracks such files", () => {
    expect(
      referenceLanguageSuggestion(
        ["src/Main.kt", "build.gradle.kts", "Sources/App.swift"],
        {},
      )?.packs,
    ).toEqual(["@getkibi/lang-kotlin", "@getkibi/lang-swift"]);
  });

  it("maps every pack-hosted catalog extension to its pack", () => {
    const catalog = JSON.parse(
      readFileSync(
        join(import.meta.dir, "../../../plugin-treesitter/catalog.json"),
        "utf8",
      ),
    ) as {
      languages: { id: string; extensions: string[]; pack?: string }[];
    };
    const packed = catalog.languages.filter((language) => language.pack);
    expect(new Set(packed.map((language) => language.pack))).toEqual(
      new Set(PLUGIN_LANGUAGE_PACKS.map((entry) => entry.pack)),
    );
    for (const language of packed)
      for (const extension of language.extensions)
        expect(
          PLUGIN_LANGUAGE_PACKS.find((entry) =>
            entry.pattern.test(`src/file${extension}`),
          )?.pack as string | undefined,
        ).toBe(language.pack);
  });
});
