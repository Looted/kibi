// executable_for TEST-kibi-tree-sitter-language-packs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

interface Entry {
  readonly id: string;
  readonly package: string;
  readonly version: string;
  readonly npmTarball?: string;
  readonly npmIntegrity?: string;
  readonly crateUrl?: string;
  readonly crateSha256?: string;
  readonly assetSource?: string;
}

const read = (path: string) =>
  readFileSync(
    new URL(`../../packages/plugin-treesitter/${path}`, import.meta.url),
    "utf8",
  );
const catalog = JSON.parse(read("catalog.json")) as {
  readonly languages: readonly Entry[];
};
const sbom = JSON.parse(read("SBOM.spdx.json")) as {
  readonly relationships: readonly Record<string, string>[];
  readonly packages: readonly {
    readonly SPDXID: string;
    readonly name: string;
    readonly versionInfo: string;
    readonly externalRefs?: readonly { readonly referenceLocator: string }[];
  }[];
};

describe("where each grammar's source comes from", () => {
  it("pins every grammar to an npm tarball or to a crate, never both", () => {
    for (const entry of catalog.languages) {
      const npm =
        entry.npmTarball !== undefined && entry.npmIntegrity !== undefined;
      const crate =
        entry.crateUrl !== undefined && entry.crateSha256 !== undefined;
      assert.notEqual(npm, crate, entry.id);
    }
  });

  it("lists every crate-sourced grammar in the SBOM by its cargo purl", () => {
    const purls = sbom.packages.map(
      (item) => item.externalRefs?.[0]?.referenceLocator,
    );
    const crates = catalog.languages.filter((entry) => entry.crateUrl);
    assert.deepEqual(
      crates.map((entry) => entry.id),
      ["swift", "dart", "scala"],
    );
    for (const entry of crates)
      assert.ok(
        purls.includes(`pkg:cargo/${entry.package}@${entry.version}`),
        entry.id,
      );
  });

  it("lists every grammar of the catalog in the SBOM and says it is contained", () => {
    const { packages, relationships } = sbom;
    const contained = relationships
      .filter((entry) => entry.relationshipType === "CONTAINS")
      .map((entry) => entry.relatedSpdxElement as string);
    const described = packages
      .filter((entry) => contained.includes(entry.SPDXID))
      .map((entry) => `${entry.name}@${entry.versionInfo}`);
    const listed = catalog.languages.map(
      (entry) => `${entry.package}@${entry.version}`,
    );
    assert.deepEqual(new Set(described), new Set(listed));
    assert.equal(described.length, contained.length);
  });

  it("ships and names the patch the Swift parser is built with", () => {
    const patch = "tree-sitter-swift-0.7.4-wasm-scanner.patch";
    const swift = catalog.languages.find((entry) => entry.id === "swift");
    assert.ok(swift?.assetSource?.includes(patch));
    assert.ok(read("THIRD_PARTY_NOTICES.md").includes(patch));
    assert.ok(read("../lang-swift/README.md").includes(patch));
    assert.match(read(`../lang-swift/${patch}`), /\+ {8}__builtin_trap\(\);/);
    const manifest = JSON.parse(read("../lang-swift/package.json")) as {
      readonly files: readonly string[];
    };
    assert.ok(manifest.files.includes(patch));
  });

  it("ships and names the patch that lets a grammar read more valid code", () => {
    for (const [id, patch] of [
      ["kotlin", "tree-sitter-kotlin-1.1.0-valid-code.patch"],
      ["swift", "tree-sitter-swift-0.7.4-valid-code.patch"],
      ["zig", "tree-sitter-zig-1.1.2-valid-code.patch"],
      ["powershell", "tree-sitter-powershell-0.26.6-valid-code.patch"],
      ["gdscript", "tree-sitter-gdscript-6.1.0-godot4.patch"],
      ["bash", "tree-sitter-bash-0.25.1-valid-code.patch"],
      ["ruby", "tree-sitter-ruby-0.23.1-valid-code.patch"],
      ["php", "tree-sitter-php-0.24.2-valid-code.patch"],
      ["prolog", "tree-sitter-swi-prolog-0.1.3-valid-code.patch"],
    ] as const) {
      const entry = catalog.languages.find((item) => item.id === id);
      assert.ok(entry?.assetSource?.includes(patch), id);
      assert.ok(read("THIRD_PARTY_NOTICES.md").includes(patch), id);
      assert.ok(read(`../lang-${id}/README.md`).includes(patch), id);
      assert.match(read(`../lang-${id}/${patch}`), /^\+\+\+ b\//m);
      const manifest = JSON.parse(read(`../lang-${id}/package.json`)) as {
        readonly files: readonly string[];
      };
      assert.ok(manifest.files.includes(patch), id);
    }
  });

  // A build input that git ignores is missing from a fresh checkout.
  it("tracks every input the Objective-C++ grammar is built from", () => {
    const pack = fileURLToPath(
      new URL("../../packages/lang-objcpp/", import.meta.url),
    );
    const run = (command: string, ...args: string[]) =>
      execFileSync(command, args, { cwd: pack, encoding: "utf8" });
    const tracked = run("git", "ls-files", "-s").split("\n");
    const paths = tracked.map((line) => line.split("\t")[1]);
    const inputs = readdirSync(`${pack}grammar`, { recursive: true })
      .map((name) => `grammar/${String(name).replaceAll("\\", "/")}`)
      .filter((path) => path !== "grammar/samples");
    for (const path of inputs) assert.ok(paths.includes(path), path);
    assert.ok(inputs.includes("grammar/package-lock.json"));
    assert.ok(
      tracked.some((line) =>
        /^100644 .*\ttree-sitter-objcpp\.wasm$/.test(line),
      ),
    );
    // Published: the grammar source and its pinned versions, and no script.
    const [{ files }] = JSON.parse(
      run("npm", "pack", "--dry-run", "--json", "--ignore-scripts"),
    ) as [{ files: { path: string }[] }];
    assert.deepEqual(
      files
        .map((file) => file.path)
        .filter((path) => path.startsWith("grammar/"))
        .sort(),
      [
        "grammar/extra.json",
        "grammar/grammar.js",
        "grammar/package-lock.json",
        "grammar/package.json",
      ],
    );
  });
});
