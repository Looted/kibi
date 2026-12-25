// executable_for TEST-kibi-tree-sitter-language-packs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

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
  readonly packages: readonly {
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
      ["dart", "scala"],
    );
    for (const entry of crates)
      assert.ok(
        purls.includes(`pkg:cargo/${entry.package}@${entry.version}`),
        entry.id,
      );
  });
});
