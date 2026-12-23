// executable_for TEST-kibi-tree-sitter-language-packs
import assert from "node:assert/strict";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import type {
  ReferenceExtractorV1,
  SymbolExtractorV2,
} from "@getkibi/plugin-sdk";

// The plugin is copied outside the workspace so only the packs placed next
// to it can resolve: a missing pack, another version, changed bytes, and a
// pack removed after a successful read.
const pluginRoot = fileURLToPath(new URL("..", import.meta.url));
const workspaceGo = dirname(
  createRequire(join(pluginRoot, "package.json")).resolve(
    "@getkibi/lang-go/package.json",
  ),
);
const webTreeSitter = join(pluginRoot, "node_modules", "web-tree-sitter");
const scratch = mkdtempSync(join(tmpdir(), "kibi-lang-packs-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

interface CatalogJson {
  readonly languages: ReadonlyArray<{
    readonly pack?: string;
    readonly packVersion?: string;
  }>;
}

const catalog = JSON.parse(
  readFileSync(join(pluginRoot, "catalog.json"), "utf8"),
) as CatalogJson;
const pinnedPackVersion = (pack: string): string => {
  const version = catalog.languages.find(
    (language) => language.pack === pack,
  )?.packVersion;
  assert(version);
  return version;
};

let copies = 0;
async function pluginWith(
  goPack: ((goRoot: string) => void) | undefined,
): Promise<{
  goRoot: string;
  extractor: ReferenceExtractorV1;
  symbols: SymbolExtractorV2;
}> {
  const root = join(scratch, `plugin-${copies++}`);
  for (const entry of ["dist", "assets", "catalog.json", "package.json"])
    cpSync(join(pluginRoot, entry), join(root, entry), { recursive: true });
  mkdirSync(join(root, "node_modules"));
  symlinkSync(
    webTreeSitter,
    join(root, "node_modules", "web-tree-sitter"),
    "dir",
  );
  const goRoot = join(root, "node_modules", "@getkibi", "lang-go");
  if (goPack !== undefined) {
    mkdirSync(dirname(goRoot), { recursive: true });
    cpSync(workspaceGo, goRoot, { recursive: true, dereference: true });
    goPack(goRoot);
  }
  const module = (await import(
    pathToFileURL(join(root, "dist", "index.js")).href
  )) as typeof import("../dist/index.js");
  return {
    goRoot,
    extractor: module.createTreeSitterReferenceExtractor(),
    symbols: module.createTreeSitterSymbolExtractor(),
  };
}

const source = 'package a\nimport "os"\nfunc f() { _ = os.Getenv("PORT") }\n';
const read = (extractor: ReferenceExtractorV1) =>
  extractor.extract({ path: "a.go", content: source, extract: "env" });

describe("Tree-sitter language packs", () => {
  it("refuses Go without kibi-lang-go and names the install line", async () => {
    const { extractor } = await pluginWith(undefined);
    const result = await read(extractor);
    assert.equal(result.status, "unsupported");
    const goVersion = pinnedPackVersion("@getkibi/lang-go");
    assert.ok(
      result.message.includes(
        `@getkibi/lang-go ${goVersion}, which is not installed`,
      ),
      result.message,
    );
    // The command is the one of the project's package manager.
    assert.ok(
      result.message.includes(`@getkibi/lang-go@${goVersion}`) &&
        /Run: (npm install --save-dev|pnpm add -D|yarn add -D|bun add -d) @getkibi\/lang-go@/.test(
          result.message,
        ),
      result.message,
    );
  });

  it("refuses another pack version even inside the peer range", async () => {
    const { extractor } = await pluginWith((goRoot) => {
      const manifest = JSON.parse(
        readFileSync(join(goRoot, "package.json"), "utf8"),
      );
      writeFileSync(
        join(goRoot, "package.json"),
        JSON.stringify({ ...manifest, version: "1.0.1" }),
      );
    });
    const result = await read(extractor);
    assert.equal(result.status, "unsupported");
    assert.match(result.message, /but 1\.0\.1 is installed/);
  });

  it("fails a pack whose grammar bytes changed", async () => {
    const { extractor } = await pluginWith((goRoot) => {
      const wasm = join(goRoot, "tree-sitter-go.wasm");
      const bytes = readFileSync(wasm);
      const last = bytes.length - 1;
      bytes[last] = (bytes[last] ?? 0) ^ 1;
      writeFileSync(wasm, bytes);
    });
    const result = await read(extractor);
    assert.equal(result.status, "failed");
    assert.match(
      result.message,
      /TREESITTER_LANGUAGE_PACK_MISMATCH|is not the Go grammar/,
    );
  });

  it("reads Go with the pinned pack, and refuses again once it is removed", async () => {
    const { extractor, goRoot } = await pluginWith(() => {});
    const result = await read(extractor);
    assert.equal(result.status, "ok", JSON.stringify(result));
    assert.deepEqual(result.members, ["PORT"]);
    rmSync(goRoot, { recursive: true, force: true });
    const again = await read(extractor);
    assert.equal(again.status, "unsupported");
    assert.match(again.message, /not installed/);
  });

  it("treats Python and SWI-Prolog like every other language", async () => {
    const { symbols } = await pluginWith(undefined);
    const cases: ReadonlyArray<readonly [string, string, string]> = [
      ["a.py", "def f():\n    return 1\n", "@getkibi/lang-python"],
      ["a.plt", "f(1).\n", "@getkibi/lang-prolog"],
    ];
    for (const [path, content, pack] of cases) {
      const result = await symbols.analyze({ path, content });
      assert.equal(result.status, "unsupported", path);
      assert.ok(
        JSON.stringify(result).includes(`${pack}@${pinnedPackVersion(pack)}`),
        path,
      );
    }
  });
});
