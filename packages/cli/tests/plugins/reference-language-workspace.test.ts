import { afterEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pluginOffers } from "../../src/operations/bootstrap/plugin-offers.js";
import {
  PLUGIN_LANGUAGE_PACKS,
  PLUGIN_REFERENCE_LANGUAGES,
  pluginReferenceLanguage,
} from "../../src/operations/proof/code-languages.js";
import {
  describeReferenceLanguageSuggestion,
  modifiedPacks,
  pinnedPackVersions,
  referenceLanguageSuggestion,
  workspaceInstalledVersion,
  workspaceReferenceLanguageNote,
} from "../../src/plugins/reference-language-suggestion.js";
import { nodeFilesystem } from "../../src/public/operations/node-ports.js";
import type { OperationContext } from "../../src/public/operations/runtime-types.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    fs.rmSync(root, { recursive: true, force: true });
});

function workspace(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(tmpdir(), "kibi-reference-lang-"));
  roots.push(root);
  for (const [relative, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
    fs.writeFileSync(path.join(root, relative), content);
  }
  return root;
}

function gitTrack(root: string): void {
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, stdio: "ignore" });
  git("init", "-q");
  git("add", "-A");
}

const manifest = (kibi?: unknown) =>
  JSON.stringify({ name: "sample", version: "1.0.0", private: true, kibi });

const TREESITTER = "@getkibi/plugin-treesitter";
const declineHint = (pack: string) =>
  ` To skip a pack the project does not need, list it in package.json kibi.declinedLanguagePacks (for example "declinedLanguagePacks": ["${pack}"]); staged changes to files in that language then get a whole-file review instead of blocking.`;
const REFS = "kibi.reference-extractor.v1";
const SYMBOLS = "kibi.symbol-extractor.v2";

const symbolsOnly = {
  plugins: [
    {
      package: TREESITTER,
      capabilities: { [SYMBOLS]: { mode: "augment" as const } },
    },
  ],
};
const fullyActive = {
  plugins: [
    {
      package: TREESITTER,
      capabilities: {
        [SYMBOLS]: { mode: "augment" as const },
        [REFS]: { mode: "augment" as const },
      },
    },
  ],
};

/** A fake installed @getkibi/plugin-treesitter whose catalog pins pack versions. */
function fakeTreesitter(catalog: unknown): Record<string, string> {
  return {
    [`node_modules/${TREESITTER}/package.json`]: JSON.stringify({
      name: TREESITTER,
      version: "2.1.0",
    }),
    [`node_modules/${TREESITTER}/catalog.json`]:
      typeof catalog === "string" ? catalog : JSON.stringify(catalog),
  };
}

const fakePack = (name: string, manifestBody: unknown) => ({
  [`node_modules/${name}/package.json`]: JSON.stringify(manifestBody),
});

// executable_for TEST-kibi-tree-sitter-references
describe("plugin reference languages", () => {
  it("names the language of each file the plugin reads references of, and nothing else", () => {
    expect(PLUGIN_REFERENCE_LANGUAGES.map((language) => language.name)).toEqual(
      ["Go", "Java", "C#", "Rust", "PHP", "C", "Bash", "Terraform/HCL"],
    );
    expect(
      [
        "a.go",
        "B.JAVA",
        "c.cs",
        "d.rs",
        "x.php",
        "y.c",
        "y.h",
        "z.sh",
        "z.bash",
        "main.tf",
        "t.hcl",
        "e.ts",
        "f.py",
        "g.rb",
        "h.cpp",
      ].map(pluginReferenceLanguage),
    ).toEqual([
      "Go",
      "Java",
      "C#",
      "Rust",
      "PHP",
      "C",
      "C",
      "Bash",
      "Bash",
      "Terraform/HCL",
      "Terraform/HCL",
      null,
      null,
      null,
      null,
    ]);
  });

  it("maps every pack-hosted extension to exactly one pack", () => {
    const packFor = (file: string) =>
      PLUGIN_LANGUAGE_PACKS.filter((entry) => entry.pattern.test(file)).map(
        (entry) => entry.pack,
      );
    expect(packFor("x.hpp")).toEqual(["@getkibi/lang-cpp"]);
    expect(packFor("x.c")).toEqual(["@getkibi/lang-c"]);
    expect(packFor("main.tf")).toEqual(["@getkibi/lang-hcl"]);
    expect(packFor("stubs.pyi")).toEqual(["@getkibi/lang-python"]);
    expect(packFor("rules.pl")).toEqual(["@getkibi/lang-prolog"]);
    expect(packFor("run.sh")).toEqual(["@getkibi/lang-bash"]);
    expect(packFor("notes.md")).toEqual([]);
  });
});

// executable_for TEST-kibi-tree-sitter-language-packs
describe("installed and pinned pack versions", () => {
  it("reads the installed version of a package from the workspace", () => {
    const root = workspace({
      "package.json": manifest(),
      ...fakePack("@getkibi/lang-go", {
        name: "@getkibi/lang-go",
        version: "1.2.3",
      }),
      ...fakePack("@getkibi/lang-rust", {
        name: "@getkibi/lang-rust",
        version: 7,
      }),
      "node_modules/@getkibi/lang-java/package.json": "{ not json",
    });
    const installed = workspaceInstalledVersion(root);
    expect(installed("@getkibi/lang-go")).toBe("1.2.3");
    // A version that is not a string, an unreadable manifest, or no package at all.
    expect(installed("@getkibi/lang-rust")).toBeNull();
    expect(installed("@getkibi/lang-java")).toBeNull();
    expect(installed("@getkibi/lang-php")).toBeNull();
  });

  it("reads the version of a package whose exports hide package.json", () => {
    const root = workspace({
      "package.json": manifest(),
      [`node_modules/${TREESITTER}/package.json`]: JSON.stringify({
        name: TREESITTER,
        version: "3.0.0",
        exports: { ".": "./index.js" },
      }),
      [`node_modules/${TREESITTER}/index.js`]: "export {};\n",
    });
    expect(workspaceInstalledVersion(root)(TREESITTER)).toBe("3.0.0");
    // Bun resolves package.json past an exports map; Node, which runs the
    // CLI, does not.
    const built = path.resolve(
      import.meta.dir,
      "../../dist/plugins/reference-language-suggestion.js",
    );
    const script = `const { workspaceInstalledVersion } = await import(${JSON.stringify(built)}); console.log(workspaceInstalledVersion(${JSON.stringify(root)})(${JSON.stringify(TREESITTER)}));`;
    expect(
      execFileSync("node", ["--input-type=module", "-e", script], {
        encoding: "utf8",
      }).trim(),
    ).toBe("3.0.0");
  });

  it("reads the pack versions the installed plugin's catalog pins", () => {
    expect(pinnedPackVersions(undefined)).toEqual(new Map());
    // No plugin installed.
    expect(
      pinnedPackVersions(workspace({ "package.json": manifest() })),
    ).toEqual(new Map());
    const root = workspace({
      "package.json": manifest(),
      ...fakeTreesitter({
        languages: [
          { id: "go", pack: "@getkibi/lang-go", packVersion: "1.0.0" },
          { id: "rust", pack: "@getkibi/lang-rust", packVersion: "1.1.0" },
          { id: "typescript" },
          { id: "java", pack: "@getkibi/lang-java" },
          { id: "php", pack: 3, packVersion: "1.0.0" },
        ],
      }),
    });
    expect(pinnedPackVersions(root)).toEqual(
      new Map([
        ["@getkibi/lang-go", "1.0.0"],
        ["@getkibi/lang-rust", "1.1.0"],
      ]),
    );
    expect(
      pinnedPackVersions(
        workspace({ "package.json": manifest(), ...fakeTreesitter({}) }),
      ),
    ).toEqual(new Map());
    expect(
      pinnedPackVersions(
        workspace({
          "package.json": manifest(),
          ...fakeTreesitter("{ broken"),
        }),
      ),
    ).toEqual(new Map());
  });
});

// executable_for TEST-kibi-tree-sitter-references
describe("reference language suggestion text", () => {
  it("asks for the plugin, both capabilities and the packs when the plugin is not listed", () => {
    const suggestion = referenceLanguageSuggestion(
      ["svc/Main.java", "svc/App.cs", "svc/AppTests.cs", "vendor/x.go"],
      {},
    );
    expect(suggestion).toEqual({
      package: TREESITTER,
      capabilities: [REFS, SYMBOLS],
      languages: [
        { name: "Java", files: 1, proofs: true },
        { name: "C#", files: 1, proofs: true },
      ],
      evidence: ["svc/Main.java", "svc/App.cs"],
      activeForSymbolsOnly: false,
      pluginInstalled: false,
      packs: ["@getkibi/lang-java", "@getkibi/lang-csharp"],
      modified: [],
    });
  });

  it("asks for the plugin alone when every pack is installed", () => {
    const suggestion = referenceLanguageSuggestion(
      ["cmd/main.go"],
      {},
      (name) => (name === TREESITTER ? null : "1.0.0"),
    );
    if (suggestion === null) throw new Error("expected a suggestion");
    expect(suggestion.packs).toEqual([]);
    expect(describeReferenceLanguageSuggestion(suggestion)).toBe(
      `1 Go source file(s); source proofs and symbols for them need ${TREESITTER}: npm install --save-dev ${TREESITTER}, then add this entry to package.json "kibi": { "plugins": [ {"package":"@getkibi/plugin-treesitter","capabilities":{"kibi.reference-extractor.v1":{"mode":"augment"},"kibi.symbol-extractor.v2":{"mode":"augment"}}} ] }`,
    );
  });

  it("names the install command of the project's own package manager when told the project", () => {
    const suggestion = referenceLanguageSuggestion(
      ["cmd/main.go"],
      {},
      (name) => (name === TREESITTER ? null : "1.0.0"),
    );
    if (suggestion === null) throw new Error("expected a suggestion");
    const root = workspace({ "pnpm-lock.yaml": "" });
    expect(describeReferenceLanguageSuggestion(suggestion, root)).toContain(
      `pnpm add -D ${TREESITTER}, then add this entry`,
    );
  });

  it("asks only for the kibi.plugins entry when the plugin is installed", () => {
    const installed = referenceLanguageSuggestion(
      ["cmd/main.go"],
      {},
      () => "1.0.0",
    );
    if (installed === null) throw new Error("expected a suggestion");
    expect(installed.pluginInstalled).toBe(true);
    // Resolvable from a parent folder but not declared: still an install.
    const undeclared = referenceLanguageSuggestion(
      ["cmd/main.go"],
      {},
      () => "1.0.0",
      new Map(),
      new Set(),
      false,
    );
    expect(undeclared?.pluginInstalled).toBe(false);
    expect(describeReferenceLanguageSuggestion(installed)).toBe(
      `1 Go source file(s); source proofs and symbols for them need ${TREESITTER}, which is installed but not activated: add this entry to package.json "kibi": { "plugins": [ {"package":"@getkibi/plugin-treesitter","capabilities":{"kibi.reference-extractor.v1":{"mode":"augment"},"kibi.symbol-extractor.v2":{"mode":"augment"}}} ] }`,
    );
    const withPack = referenceLanguageSuggestion(
      ["cmd/main.go"],
      {},
      (name) => (name === TREESITTER ? "3.0.0" : null),
      new Map([["@getkibi/lang-go", "1.0.0"]]),
    );
    if (withPack === null) throw new Error("expected a suggestion");
    expect(describeReferenceLanguageSuggestion(withPack)).toBe(
      `1 Go source file(s); source proofs and symbols for them need ${TREESITTER}, which is installed but not activated, and the grammar pack(s) @getkibi/lang-go@1.0.0: npm install --save-dev @getkibi/lang-go@1.0.0, then add this entry to package.json "kibi": { "plugins": [ {"package":"@getkibi/plugin-treesitter","capabilities":{"kibi.reference-extractor.v1":{"mode":"augment"},"kibi.symbol-extractor.v2":{"mode":"augment"}}} ] }`,
    );
  });

  it("asks only for the proof capability when the plugin reads symbols already", () => {
    const withPacks = referenceLanguageSuggestion(
      ["src/lib.rs", "src/main.rs"],
      symbolsOnly,
      () => null,
      new Map([["@getkibi/lang-rust", "1.1.0"]]),
    );
    if (withPacks === null) throw new Error("expected a suggestion");
    expect(withPacks.capabilities).toEqual([REFS]);
    expect(withPacks.activeForSymbolsOnly).toBe(true);
    expect(describeReferenceLanguageSuggestion(withPacks)).toBe(
      `2 Rust source file(s); ${TREESITTER} is active for symbols but not for source proofs: add "${REFS}": { "mode": "augment" } to its package.json kibi.plugins entry, and install the grammar pack(s) @getkibi/lang-rust@1.1.0`,
    );

    const packsInstalled = referenceLanguageSuggestion(
      ["src/lib.rs"],
      symbolsOnly,
      () => "1.1.0",
    );
    if (packsInstalled === null) throw new Error("expected a suggestion");
    expect(describeReferenceLanguageSuggestion(packsInstalled)).toBe(
      `1 Rust source file(s); ${TREESITTER} is active for symbols but not for source proofs: add "${REFS}": { "mode": "augment" } to its package.json kibi.plugins entry`,
    );
  });

  it("says nothing when the plugin is active and every pack is installed", () => {
    expect(
      referenceLanguageSuggestion(["src/lib.rs"], fullyActive, () => "1.0.0"),
    ).toBeNull();
  });
});

// executable_for TEST-kibi-tree-sitter-references, TEST-kibi-tree-sitter-language-packs
describe("the workspace note for kibi init and kibi doctor", () => {
  it("is silent outside a git work tree or with an unreadable kibi block", () => {
    expect(
      workspaceReferenceLanguageNote(
        workspace({ "cmd/main.go": "package main\n" }),
      ),
    ).toBeNull();
    const broken = workspace({
      "package.json": manifest("not an object"),
      "cmd/main.go": "package main\n",
    });
    gitTrack(broken);
    expect(workspaceReferenceLanguageNote(broken)).toBeNull();
  });

  it("is silent when nothing is missing", () => {
    const root = workspace({
      "package.json": manifest(),
      "src/index.ts": "export {};\n",
    });
    gitTrack(root);
    expect(workspaceReferenceLanguageNote(root)).toBeNull();
  });

  it("tells a project without package.json to create one for the plugin list", () => {
    const root = workspace({
      "cmd/main.go": "package main\n",
      "cmd/main_test.go": "package main\n",
    });
    gitTrack(root);
    expect(workspaceReferenceLanguageNote(root)).toBe(
      `1 Go source file(s); source proofs and symbols for them need ${TREESITTER} and the grammar pack(s) @getkibi/lang-go: npm install --save-dev ${TREESITTER} @getkibi/lang-go, then add this entry to package.json "kibi": { "plugins": [ {"package":"@getkibi/plugin-treesitter","capabilities":{"kibi.reference-extractor.v1":{"mode":"augment"},"kibi.symbol-extractor.v2":{"mode":"augment"}}} ] }. This project has no package.json: run npm init -y first to create a minimal one (Kibi reads only its devDependencies and kibi.plugins), then run the install and add the kibi.plugins entry above, and add node_modules/ to .gitignore. Without it, references proofs on those files are refused.${declineHint("@getkibi/lang-go")}`,
    );
  });

  it("asks a project that installed the plugin only for its kibi.plugins entry", () => {
    const root = workspace({
      "package.json": JSON.stringify({
        name: "sample",
        version: "1.0.0",
        private: true,
        devDependencies: { [TREESITTER]: "3.0.0", "@getkibi/lang-go": "1.0.0" },
      }),
      [`node_modules/${TREESITTER}/package.json`]: JSON.stringify({
        name: TREESITTER,
        version: "3.0.0",
        exports: { ".": "./index.js", "./catalog.json": "./catalog.json" },
      }),
      [`node_modules/${TREESITTER}/catalog.json`]: JSON.stringify({
        languages: [
          { id: "go", pack: "@getkibi/lang-go", packVersion: "1.0.0" },
        ],
      }),
      ...fakePack("@getkibi/lang-go", {
        name: "@getkibi/lang-go",
        version: "1.0.0",
      }),
      "cmd/main.go": "package main\n",
    });
    gitTrack(root);
    expect(workspaceReferenceLanguageNote(root)).toBe(
      `1 Go source file(s); source proofs and symbols for them need ${TREESITTER}, which is installed but not activated: add this entry to package.json "kibi": { "plugins": [ {"package":"@getkibi/plugin-treesitter","capabilities":{"kibi.reference-extractor.v1":{"mode":"augment"},"kibi.symbol-extractor.v2":{"mode":"augment"}}} ] }. Without it, references proofs on those files are refused.`,
    );
  });

  it("names the pinned packs a project with the plugin active still lacks", () => {
    const root = workspace({
      "package.json": manifest(fullyActive),
      ...fakeTreesitter({
        languages: [
          { id: "go", pack: "@getkibi/lang-go", packVersion: "1.0.0" },
          { id: "php", pack: "@getkibi/lang-php", packVersion: "1.0.0" },
        ],
      }),
      ...fakePack("@getkibi/lang-go", {
        name: "@getkibi/lang-go",
        version: "1.0.0",
      }),
      ...fakePack("@getkibi/lang-php", {
        name: "@getkibi/lang-php",
        version: "0.9.0",
      }),
      "cmd/main.go": "package main\n",
      "web/index.php": "<?php\n",
    });
    gitTrack(root);
    expect(workspaceReferenceLanguageNote(root)).toBe(
      `1 PHP source file(s); ${TREESITTER} reads them only with the grammar pack(s) @getkibi/lang-php@1.0.0 installed: npm install --save-dev @getkibi/lang-php@1.0.0. Until then, symbols in those files are placed by text match and are approximate.${declineHint("@getkibi/lang-php")}`,
    );
  });

  it("names an installed pack whose grammar bytes differ from the pinned hash", () => {
    const sha = (text: string) =>
      createHash("sha256").update(text).digest("hex");
    const root = workspace({
      "package.json": manifest(fullyActive),
      ...fakeTreesitter({
        languages: [
          {
            id: "go",
            pack: "@getkibi/lang-go",
            packVersion: "1.0.0",
            asset: "go.wasm",
            assetSha256: sha("go grammar"),
          },
          {
            id: "rust",
            pack: "@getkibi/lang-rust",
            packVersion: "1.0.0",
            asset: "rust.wasm",
            assetSha256: sha("rust grammar"),
          },
          {
            id: "php",
            pack: "@getkibi/lang-php",
            packVersion: "1.0.0",
            asset: "php.wasm",
            assetSha256: sha("php grammar"),
          },
          { id: "c", pack: "@getkibi/lang-c", packVersion: "1.0.0" },
          {
            id: "java",
            pack: "@getkibi/lang-java",
            packVersion: "1.0.0",
            asset: "java.wasm",
            assetSha256: sha("java grammar"),
          },
          {
            id: "ruby",
            pack: "@getkibi/lang-ruby",
            packVersion: "1.0.0",
            asset: "ruby.wasm",
            assetSha256: sha("ruby grammar"),
          },
          {
            id: "bash",
            pack: "@getkibi/lang-bash",
            packVersion: "1.0.0",
            asset: "bash.wasm",
            assetSha256: sha("bash grammar"),
          },
        ],
      }),
      ...fakePack("@getkibi/lang-go", {
        name: "@getkibi/lang-go",
        version: "1.0.0",
      }),
      "node_modules/@getkibi/lang-go/go.wasm": "go grammar",
      ...fakePack("@getkibi/lang-rust", {
        name: "@getkibi/lang-rust",
        version: "1.0.0",
      }),
      "node_modules/@getkibi/lang-rust/rust.wasm": "rust grammar, changed",
      // Another version is reported as such, not as modified.
      ...fakePack("@getkibi/lang-php", {
        name: "@getkibi/lang-php",
        version: "0.9.0",
      }),
      // An unreadable grammar counts as modified.
      ...fakePack("@getkibi/lang-ruby", {
        name: "@getkibi/lang-ruby",
        version: "1.0.0",
      }),
      "node_modules/@getkibi/lang-bash/package.json": "{ not json",
      "cmd/main.go": "package main\n",
      "src/lib.rs": "pub fn run() {}\n",
    });
    gitTrack(root);
    expect(modifiedPacks(undefined)).toEqual(new Set());
    expect(modifiedPacks(root)).toEqual(
      new Set([
        "@getkibi/lang-rust",
        "@getkibi/lang-ruby",
        "@getkibi/lang-bash",
      ]),
    );
    expect(workspaceReferenceLanguageNote(root)).toBe(
      `1 Rust source file(s); ${TREESITTER} reads them only with the grammar pack(s) @getkibi/lang-rust@1.0.0 installed: npm install --save-dev @getkibi/lang-rust@1.0.0. The installed grammar of @getkibi/lang-rust does not match the SHA-256 ${TREESITTER} pins; reinstall it. Until then, symbols in those files are placed by text match and are approximate.${declineHint("@getkibi/lang-rust")}`,
    );
    // No plugin catalog: nothing to compare against.
    const bare = workspace({ "package.json": manifest() });
    expect(modifiedPacks(bare)).toEqual(new Set());
  });

  it("installs only the packs when the plugin is listed for symbols", () => {
    const root = workspace({ "src/lib.rs": "pub fn run() {}\n" });
    gitTrack(root);
    // A package.json the git index does not track, so the note still sees one.
    fs.writeFileSync(path.join(root, "package.json"), manifest(symbolsOnly));
    expect(workspaceReferenceLanguageNote(root)).toBe(
      `1 Rust source file(s); ${TREESITTER} is active for symbols but not for source proofs: add "${REFS}": { "mode": "augment" } to its package.json kibi.plugins entry, and install the grammar pack(s) @getkibi/lang-rust. Without it, references proofs on those files are refused.${declineHint("@getkibi/lang-rust")}`,
    );
  });
});

function context(root: string): OperationContext {
  return {
    workspaceRoot: root,
    signal: new AbortController().signal,
    clock: () => new Date("2026-10-09T00:00:00Z"),
    fs: {
      ...nodeFilesystem,
      readFile: async (filePath) => fs.readFileSync(filePath, "utf8"),
    },
  } as OperationContext;
}

// executable_for TEST-kibi-tree-sitter-references
describe("the bootstrap offer for reference languages", () => {
  it("offers the plugin with both capabilities and the packs to install", async () => {
    const root = workspace({ "package.json": manifest() });
    expect(
      await pluginOffers(context(root), ["svc/Main.java", "svc/Main.cs"]),
    ).toEqual([
      {
        package: TREESITTER,
        capability: REFS,
        mode: "augment",
        alsoActivate: { [SYMBOLS]: "augment" },
        alsoInstall: ["@getkibi/lang-java", "@getkibi/lang-csharp"],
        reason: `1 Java, 1 C# source file(s); source proofs and symbols for them need ${TREESITTER} and the grammar pack(s) @getkibi/lang-java, @getkibi/lang-csharp: npm install --save-dev ${TREESITTER} @getkibi/lang-java @getkibi/lang-csharp, then add this entry to package.json "kibi": { "plugins": [ {"package":"@getkibi/plugin-treesitter","capabilities":{"kibi.reference-extractor.v1":{"mode":"augment"},"kibi.symbol-extractor.v2":{"mode":"augment"}}} ] }`,
        fileCount: 2,
        evidence: ["svc/Main.java", "svc/Main.cs"],
      },
    ]);
  });

  it("offers only the proof capability, at the pinned pack versions, once symbols are active", async () => {
    const root = workspace({
      "package.json": manifest(symbolsOnly),
      ...fakeTreesitter({
        languages: [
          { id: "go", pack: "@getkibi/lang-go", packVersion: "1.0.0" },
        ],
      }),
      ...fakePack("@getkibi/lang-go", {
        name: "@getkibi/lang-go",
        version: "0.9.0",
      }),
    });
    const offers = await pluginOffers(context(root), ["cmd/a.go", "cmd/b.go"]);
    expect(offers).toHaveLength(1);
    const [offer] = offers;
    expect(offer?.capability).toBe(REFS);
    expect(offer?.alsoActivate).toBeUndefined();
    expect(offer?.alsoInstall).toEqual(["@getkibi/lang-go@1.0.0"]);
    expect(offer?.fileCount).toBe(2);
  });

  it("offers the proof capability without packs once they are installed, and nothing once active or declined", async () => {
    const root = workspace({
      "package.json": manifest(symbolsOnly),
      ...fakePack("@getkibi/lang-go", {
        name: "@getkibi/lang-go",
        version: "1.0.0",
      }),
    });
    const offers = await pluginOffers(context(root), ["cmd/a.go"]);
    expect(
      offers.map((offer) => [offer.capability, offer.alsoInstall]),
    ).toEqual([[REFS, undefined]]);
    // Only packs are missing: that is a doctor note, never an activation offer.
    const active = workspace({ "package.json": manifest(fullyActive) });
    expect(await pluginOffers(context(active), ["cmd/a.go"])).toEqual([]);
    const declined = workspace({
      "package.json": manifest({ declinedPlugins: [TREESITTER] }),
    });
    expect(await pluginOffers(context(declined), ["cmd/a.go"])).toEqual([]);
  });

  it("reads the kibi block leniently and offers nothing for sources it does not read", async () => {
    // Entries that are not plugin objects are skipped; one without
    // capabilities is listed but active for nothing yet.
    const lenient = workspace({
      "package.json": manifest({
        plugins: ["junk", { package: 3 }, { package: TREESITTER }],
        declinedPlugins: [5],
      }),
    });
    const [listed] = await pluginOffers(context(lenient), ["cmd/a.go"]);
    expect(listed?.capability).toBe(REFS);
    expect(listed?.alsoActivate).toBeUndefined();
    expect(listed?.reason).toContain("is active for symbols but not for");

    // An unreadable package.json declines nothing, so the full offer stands.
    const unreadable = workspace({ "package.json": "{ not json" });
    const [full] = await pluginOffers(context(unreadable), ["cmd/a.go"]);
    expect(full?.alsoActivate).toEqual({ [SYMBOLS]: "augment" });

    // A malformed kibi block is reported elsewhere; no offer is made into it.
    const malformed = workspace({
      "package.json": manifest(["not", "a", "block"]),
    });
    expect(await pluginOffers(context(malformed), ["cmd/a.go"])).toEqual([]);

    const ui = await pluginOffers(context(lenient), ["src/App.tsx"]);
    expect(ui.map((offer) => offer.package)).toEqual(["@getkibi/plugin-ui"]);
  });
});
