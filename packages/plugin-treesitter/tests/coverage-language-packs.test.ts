// executable_for TEST-kibi-tree-sitter-language-packs
import assert from "node:assert/strict";
import fs from "node:fs";
import Module, { syncBuiltinESMExports } from "node:module";
import { describe, it, mock } from "node:test";
import { Worker } from "node:worker_threads";
import type { TreeSitterLanguage } from "../dist/catalog.js";

// These tests change what the installed packs look like to this process (or
// to one parser worker) without touching the packs on disk: Node's live
// builtin bindings let a stubbed fs reach the plugin's own `import`s. Packs
// resolve through workspace symlinks, so paths end in `lang-<id>/...`.
const nodeOnly =
  process.versions.bun !== undefined && "needs Node live builtin bindings";

interface CatalogEntry {
  readonly id: string;
  readonly asset: string;
  readonly assetBytes: number;
  readonly assetSha256: string;
  readonly pack: string;
  readonly packVersion: string;
}

interface CatalogJson {
  readonly pluginVersion: string;
  readonly languages: readonly CatalogEntry[];
}

interface FsOverrides {
  readonly existsSync?: (path: string, real: () => boolean) => boolean;
  readonly readFileSync?: (
    path: string,
    real: () => string | Buffer,
  ) => string | Buffer;
}

type ResolveFilename = (
  this: unknown,
  request: string,
  ...rest: unknown[]
) => string;

const internalModule = Module as unknown as {
  _resolveFilename: ResolveFilename;
};

const packs = await import("../dist/language-packs.js");
const catalog = JSON.parse(
  fs.readFileSync(new URL("../catalog.json", import.meta.url), "utf8"),
) as CatalogJson;
const entry = (id: string): CatalogEntry => {
  const found = catalog.languages.find((item) => item.id === id);
  assert(found);
  return found;
};

/** Run `body` with fs functions answering differently for matching paths. */
async function withFs<T>(
  overrides: FsOverrides,
  body: () => T | Promise<T>,
): Promise<T> {
  if (overrides.existsSync !== undefined) {
    const replace = overrides.existsSync;
    const original = fs.existsSync;
    mock.method(fs, "existsSync", ((path: fs.PathLike) =>
      replace(String(path), () =>
        original.call(fs, path),
      )) as typeof fs.existsSync);
  }
  if (overrides.readFileSync !== undefined) {
    const replace = overrides.readFileSync;
    const original = fs.readFileSync;
    mock.method(fs, "readFileSync", ((
      path: fs.PathOrFileDescriptor,
      ...rest: unknown[]
    ) =>
      replace(
        String(path),
        () => Reflect.apply(original, fs, [path, ...rest]) as string | Buffer,
      )) as typeof fs.readFileSync);
  }
  syncBuiltinESMExports();
  try {
    return await body();
  } finally {
    mock.restoreAll();
    syncBuiltinESMExports();
  }
}

describe("language pack resolution in the host", { skip: nodeOnly }, () => {
  it("lists every pack once with the languages it carries", () => {
    const listed = packs.languagePacks();
    const hcl = listed.find((pack) => pack.package === entry("hcl").pack);
    assert.deepEqual(hcl, {
      package: "@getkibi/lang-hcl",
      version: entry("hcl").packVersion,
      languages: ["terraform", "hcl"],
    });
    assert.equal(
      listed.length,
      new Set(catalog.languages.map((item) => item.pack)).size,
    );
  });

  it("names the install command of the project's package manager", () => {
    const os = Module.createRequire(import.meta.url)("node:os");
    const path = Module.createRequire(import.meta.url)("node:path");
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-pm-"));
    try {
      const member = path.join(root, "packages", "app");
      fs.mkdirSync(member, { recursive: true });
      assert.equal(
        packs.devInstallLine(member, "x@1"),
        "npm install --save-dev x@1",
      );
      const lockfiles: ReadonlyArray<readonly [string, string]> = [
        ["package-lock.json", "npm install --save-dev x@1"],
        ["bun.lockb", "bun add -d x@1"],
        ["bun.lock", "bun add -d x@1"],
        ["yarn.lock", "yarn add -D x@1"],
        ["pnpm-lock.yaml", "pnpm add -D x@1"],
      ];
      for (const [lockfile, command] of lockfiles) {
        fs.writeFileSync(path.join(root, lockfile), "");
        assert.equal(packs.devInstallLine(member, "x@1"), command);
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("refuses a language the catalog does not know", () => {
    assert.throws(() => packs.languagePackOf("cobol" as TreeSitterLanguage), {
      message: "catalog.json has no entry for cobol",
    });
  });

  it("reports a pack whose manifest disappeared after it was first found", async () => {
    assert.equal(packs.languagePackProblem("go"), undefined);
    const problem = await withFs(
      {
        existsSync: (path, real) =>
          path.endsWith("lang-go/package.json") ? false : real(),
      },
      () => packs.languagePackProblem("go"),
    );
    assert.deepEqual(problem, {
      code: packs.LANGUAGE_PACK_MISSING,
      message: `Go files need @getkibi/lang-go ${entry("go").packVersion}, which is not installed. Run: ${packs.devInstallLine(process.cwd(), `@getkibi/lang-go@${entry("go").packVersion}`)}`,
    });
    // Once the manifest is back, the pack is usable again.
    assert.equal(packs.languagePackProblem("go"), undefined);
  });

  it("reports a pack Node cannot resolve", async () => {
    const original = internalModule._resolveFilename;
    internalModule._resolveFilename = function (
      request: string,
      ...rest: unknown[]
    ) {
      if (request === "@getkibi/lang-ruby/package.json") {
        const error: NodeJS.ErrnoException = new Error(
          `Cannot find module '${request}'`,
        );
        error.code = "MODULE_NOT_FOUND";
        throw error;
      }
      return original.call(this, request, ...rest);
    };
    try {
      const problem = packs.languagePackProblem("ruby");
      assert(problem);
      assert.equal(problem.code, packs.LANGUAGE_PACK_MISSING);
      assert.ok(
        problem.message.startsWith(
          `Ruby files need @getkibi/lang-ruby ${entry("ruby").packVersion}`,
        ),
      );
    } finally {
      internalModule._resolveFilename = original;
    }
  });

  it("reports another installed version and lets other manifest errors through", async () => {
    const manifest = (text: string): FsOverrides => ({
      readFileSync: (path, real) =>
        path.endsWith("lang-java/package.json") ? text : real(),
    });
    const other = await withFs(
      manifest(
        JSON.stringify({ name: "@getkibi/lang-java", version: "99.0.0" }),
      ),
      () => packs.languagePackProblem("java"),
    );
    assert(other);
    assert.equal(other.code, packs.LANGUAGE_PACK_VERSION);
    assert.match(other.message, /but 99\.0\.0 is installed/);
    await withFs(manifest("{ not json"), () =>
      assert.throws(() => packs.languagePackProblem("java"), SyntaxError),
    );
  });

  it("names the unscoped pack a scoped one was published as before", () => {
    assert.equal(packs.legacyPackName("@getkibi/lang-go"), "kibi-lang-go");
    assert.equal(packs.legacyPackName("kibi-lang-go"), undefined);
  });

  /**
   * Run `body` while only the unscoped name of `id`'s pack resolves, to the
   * real pack directory, with its manifest renamed to the unscoped name.
   */
  async function withLegacyPack<T>(
    id: TreeSitterLanguage,
    flipGrammar: boolean | "missing",
    body: () => T | Promise<T>,
  ): Promise<T> {
    const scoped = entry(id).pack;
    const legacy = packs.legacyPackName(scoped);
    const realManifest = Module.createRequire(import.meta.url).resolve(
      `${scoped}/package.json`,
    );
    const original = internalModule._resolveFilename;
    internalModule._resolveFilename = function (
      request: string,
      ...rest: unknown[]
    ) {
      if (request === `${scoped}/package.json`) {
        const error: NodeJS.ErrnoException = new Error(
          `Cannot find module '${request}'`,
        );
        error.code = "MODULE_NOT_FOUND";
        throw error;
      }
      if (request === `${legacy}/package.json`) return realManifest;
      return original.call(this, request, ...rest);
    };
    try {
      return await withFs(
        {
          existsSync: (path, real) =>
            flipGrammar === "missing" && path.endsWith(entry(id).asset)
              ? false
              : real(),
          readFileSync: (path, real) => {
            if (path === realManifest)
              return JSON.stringify({ name: legacy, version: "1.0.0" });
            const value = real();
            if (flipGrammar !== true || !path.endsWith(entry(id).asset))
              return value;
            const copy = Buffer.from(value);
            copy[0] = (copy[0] ?? 0) ^ 1;
            return copy;
          },
        },
        body,
      );
    } finally {
      internalModule._resolveFilename = original;
    }
  }

  it("uses an unscoped pack of any version when it carries the pinned grammar", async () => {
    await withLegacyPack("php", false, () => {
      assert.equal(packs.languagePackProblem("php"), undefined);
      assert.ok(packs.grammarSource("php") instanceof Uint8Array);
    });
  });

  it("refuses an unscoped pack whose grammar is not the pinned one", async () => {
    const problem = await withLegacyPack("csharp", true, () =>
      packs.languagePackProblem("csharp"),
    );
    assert(problem);
    assert.equal(problem.code, packs.LANGUAGE_PACK_VERSION);
    assert.ok(
      problem.message.includes(
        `the installed kibi-lang-csharp 1.0.0 does not carry that grammar. Run: ${packs.devInstallLine(process.cwd(), `@getkibi/lang-csharp@${entry("csharp").packVersion}`)}`,
      ),
      problem.message,
    );
    const missing = await withLegacyPack("c", "missing", () =>
      packs.languagePackProblem("c"),
    );
    assert.equal(missing?.code, packs.LANGUAGE_PACK_VERSION);
  });

  it("serves a pack's grammar bytes only while they match the pinned digest", async () => {
    const bytes = packs.grammarSource("rust");
    assert.ok(bytes instanceof Uint8Array);
    assert.equal(bytes.byteLength, entry("rust").assetBytes);
    const flipped: NonNullable<FsOverrides["readFileSync"]> = (path, real) => {
      const value = real();
      if (!path.endsWith("tree-sitter-rust.wasm")) return value;
      const copy = Buffer.from(value);
      copy[0] = (copy[0] ?? 0) ^ 1;
      return copy;
    };
    await withFs({ readFileSync: flipped }, () =>
      assert.throws(
        () => packs.grammarSource("rust"),
        (error: unknown) => {
          assert.ok(error instanceof packs.LanguagePackError);
          assert.equal(error.name, "LanguagePackError");
          assert.equal(error.code, packs.LANGUAGE_PACK_MISMATCH);
          assert.match(
            error.message,
            /@getkibi\/lang-rust\/tree-sitter-rust\.wasm is not the Rust grammar/,
          );
          return true;
        },
      ),
    );
  });
});

describe(
  "extractors refuse a missing pack before parsing",
  { skip: nodeOnly },
  () => {
    it("returns the install line from both capabilities", async () => {
      const {
        createTreeSitterReferenceExtractor,
        createTreeSitterSymbolExtractor,
      } = await import("../dist/index.js");
      const gone: FsOverrides = {
        existsSync: (path, real) =>
          /lang-(?:python|go)\/package\.json$/.test(path) ? false : real(),
      };
      const [symbols, references] = await withFs(gone, () =>
        Promise.all([
          createTreeSitterSymbolExtractor().analyze({
            path: "a.py",
            content: "x = 1\n",
          }),
          createTreeSitterReferenceExtractor().extract({
            path: "a.go",
            content: "package a\n",
            extract: "imports",
          }),
        ]),
      );
      assert.equal(symbols.status, "unsupported");
      assert.equal(symbols.diagnostics[0]?.code, packs.LANGUAGE_PACK_MISSING);
      assert(symbols.module.fallbackReason);
      assert.ok(
        symbols.module.fallbackReason.includes(
          packs.devInstallLine(
            process.cwd(),
            `@getkibi/lang-python@${entry("python").packVersion}`,
          ),
        ),
      );
      assert.equal(references.status, "unsupported");
      assert.equal(references.code, packs.LANGUAGE_PACK_MISSING);
      assert.equal(references.language, "go");
      assert.ok(
        references.message.includes(
          `@getkibi/lang-go@${entry("go").packVersion}`,
        ),
      );
    });
  },
);

interface WorkerFailureReply {
  readonly ok: false;
  readonly code: string;
  readonly message: string;
}

interface WorkerSuccessReply {
  readonly ok: true;
}

type FaultyWorkerResult = WorkerFailureReply | WorkerSuccessReply;

interface FaultyWorkerMessage {
  readonly id?: number;
  readonly ready?: boolean;
  readonly probe?: string;
  readonly result?: FaultyWorkerResult;
}

/**
 * Start the real parser worker with its grammar reads failing in one way,
 * and ask it for one symbol analysis and one reference read.
 */
async function faultyWorker(fault: "bytes" | "error" | "value"): Promise<{
  analysis: FaultyWorkerResult;
  references: FaultyWorkerResult;
  fetched: string | undefined;
}> {
  const worker = new Worker(
    `
    const fs = require("node:fs");
    const { syncBuiltinESMExports } = require("node:module");
    const { parentPort, workerData } = require("node:worker_threads");
    const original = fs.readFileSync;
    fs.readFileSync = function (path, ...rest) {
      if (String(path).endsWith("tree-sitter-go.wasm")) {
        if (workerData.fault === "bytes") {
          const bytes = Buffer.from(original.call(fs, path, ...rest));
          bytes[0] ^= 1;
          return bytes;
        }
        if (workerData.fault === "error") throw new Error("disk read failed");
        throw "disk read failed";
      }
      return original.call(fs, path, ...rest);
    };
    syncBuiltinESMExports();
    import(workerData.url).then(() => {
      parentPort.on("message", (message) => {
        if (message.probe !== "fetch") return;
        globalThis.fetch("https://example.invalid/").then(
          () => parentPort.postMessage({ probe: "fetched" }),
          (error) => parentPort.postMessage({ probe: error.message }),
        );
      });
      parentPort.postMessage({ ready: true });
    });
    `,
    {
      eval: true,
      execArgv: [],
      workerData: {
        fault,
        url: new URL("../dist/analysis-worker.js", import.meta.url).href,
      },
    },
  );
  type ReplyKey = number | "ready" | "probe";
  const replies = new Map<ReplyKey, FaultyWorkerMessage>();
  const waiting = new Map<ReplyKey, (message: FaultyWorkerMessage) => void>();
  worker.on("message", (message: FaultyWorkerMessage) => {
    let key: ReplyKey | undefined;
    if (message.ready) key = "ready";
    else if (message.probe !== undefined) key = "probe";
    else key = message.id;
    if (key === undefined) return;
    replies.set(key, message);
    waiting.get(key)?.(message);
  });
  const reply = (key: ReplyKey): Promise<FaultyWorkerMessage> => {
    const existing = replies.get(key);
    if (existing !== undefined) return Promise.resolve(existing);
    return new Promise((resolve) => {
      waiting.set(key, resolve);
    });
  };
  await reply("ready");
  worker.postMessage({ id: 1, language: "go", content: "package a\n" });
  worker.postMessage({
    id: 2,
    language: "go",
    content: "package a\n",
    references: { extract: "calls" },
  });
  worker.postMessage({ probe: "fetch" });
  const [analysis, references, fetched] = await Promise.all([
    reply(1),
    reply(2),
    reply("probe"),
  ]);
  await worker.terminate();
  assert(analysis.result);
  assert(references.result);
  return {
    analysis: analysis.result,
    references: references.result,
    fetched: fetched.probe,
  };
}

describe(
  "language pack faults inside the parser worker",
  { skip: nodeOnly },
  () => {
    it("fails both reads when the grammar bytes changed after the host check", async () => {
      const { analysis, references } = await faultyWorker("bytes");
      for (const result of [analysis, references]) {
        assert.equal(result.ok, false);
        assert.equal(result.code, packs.LANGUAGE_PACK_MISMATCH);
        assert.match(result.message, /is not the Go grammar/);
      }
    });

    it("reports a grammar read error as a runtime error", async () => {
      const { analysis, references } = await faultyWorker("error");
      const expected = {
        ok: false,
        code: "TREESITTER_RUNTIME_ERROR",
        message: "disk read failed",
      };
      assert.deepEqual(analysis, expected);
      assert.deepEqual(references, expected);
    });

    it("reports a thrown non-error as an unknown runtime error and never fetches", async () => {
      const { analysis, references, fetched } = await faultyWorker("value");
      const expected = {
        ok: false,
        code: "TREESITTER_RUNTIME_ERROR",
        message: "Unknown parser runtime error.",
      };
      assert.deepEqual(analysis, expected);
      assert.deepEqual(references, expected);
      assert.equal(
        fetched,
        "Network access is disabled in Tree-sitter analysis workers.",
      );
    });
  },
);

describe("parser worker entry point", () => {
  it("refuses to start outside a worker thread", async () => {
    await assert.rejects(import("../dist/analysis-worker.js"), {
      message: "Tree-sitter worker requires a parent port.",
    });
  });
});
