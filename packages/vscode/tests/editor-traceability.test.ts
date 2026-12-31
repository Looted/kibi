import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { load as loadYaml } from "js-yaml";
import { branchStorePath } from "../../cli/src/utils/branch-store-locator";
import type { TREE_SITTER_LANGUAGES } from "../../plugin-treesitter/src/catalog";
import {
  type DefaultFileSystemWatcher,
  getVscodeMockModule,
  resetVscodeMock,
} from "./shared/vscode-mock";

/** A new mock host, seen by the modules already imported. */
function freshHost() {
  resetVscodeMock();
  mock.module("vscode", () => getVscodeMockModule());
  return getVscodeMockModule();
}

freshHost();

const { KibiCodeActionProvider, browseLinkedEntities } = await import(
  "../src/codeActionProvider"
);
const { KibiCodeLensProvider } = await import("../src/codeLensProvider");
const { RelationshipCache } = await import("../src/relationshipCache");
const { registerTraceability } = await import("../src/activation/traceability");
const { registerTreeView } = await import("../src/activation/treeView");
const {
  registerMcpServerProvider,
  resolveKibiMcpServerCommand,
  validateMcpServerPath,
} = await import("../src/activation/mcp");
const { buildIndex, symbolRelationships } = await import("../src/symbolIndex");

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function workspace(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-editor-"));
  roots.push(root);
  for (const [relative, content] of Object.entries(files)) {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return root;
}

// The manifest as `kibi upsert` writes it.
const MANIFEST = `symbols:
  - id: SYM-alpha
    title: alpha
    sourceFile: src/alpha.ts
    relationships:
      - type: implements
        target: REQ-one
      - type: covered_by
        target: 'TEST-one'
    status: active
    origin:
      kind: agent
  - id: SYM-mixed
    title: mixed
    sourceFile: src/mixed.ts
    relationships:
    - target: REQ-two
    - type: implements
    - target: REQ-three
      type: implements
    links:
      - REQ-two
      - ADR-one
  - id: SYM-none
    title: none
    sourceFile: src/none.ts
    relationships: []
`;

function index(root: string) {
  return buildIndex(path.join(root, ".kb", "symbols.yaml"), root);
}

describe("manifest relationships", () => {
  test("typed links are read, then legacy links not already named", () => {
    const { byId } = index(workspace({ ".kb/symbols.yaml": MANIFEST }));
    const links = (id: string) => {
      const symbol = byId.get(id);
      if (!symbol) throw new Error(`no ${id}`);
      return symbolRelationships(symbol).map((rel) => [rel.type, rel.to]);
    };
    expect(links("SYM-alpha")).toEqual([
      ["implements", "REQ-one"],
      ["covered_by", "TEST-one"],
    ]);
    expect(links("SYM-mixed")).toEqual([
      ["relates_to", "REQ-two"],
      ["implements", "REQ-three"],
      ["relates_to", "ADR-one"],
    ]);
    expect(links("SYM-none")).toEqual([]);
    expect(symbolRelationships({ id: "SYM-bare", title: "bare" })).toEqual([]);
  });

  test("only type and target of a list item are read, and the keys after it", () => {
    const { byId } = index(
      workspace({
        ".kb/symbols.yaml": `symbols:
  - id: SYM-keys
    relationships:
      - type: implements
        subtype: narrower
        retarget: REQ-other
        target: REQ-one
      -  target:  REQ-two
    title: a title long enough to be indented like a key of a list item
    sourceFile: src/a/rather/long/path/to/keys.ts
  - id: SYM-map
    relationships:
      note: not a list
      type: implements
    title: map
`,
      }),
    );
    expect(byId.get("SYM-keys")?.relationships).toEqual([
      { type: "implements", target: "REQ-one" },
      { type: "relates_to", target: "REQ-two" },
    ]);
    expect(byId.get("SYM-keys")?.title).toBe(
      "a title long enough to be indented like a key of a list item",
    );
    expect(byId.get("SYM-keys")?.sourceFile).toEndWith(
      "src/a/rather/long/path/to/keys.ts",
    );
    expect(byId.get("SYM-map")?.relationships).toEqual([]);
    expect(byId.get("SYM-map")?.title).toBe("map");
  });

  test("every relationship in this repository's manifest is read", () => {
    const repo = path.resolve(import.meta.dir, "../../..");
    const manifest = path.join(repo, ".kb", "symbols.yaml");
    const authored = loadYaml(fs.readFileSync(manifest, "utf8")) as {
      symbols: Array<{
        id: string;
        relationships?: Array<{ type: string; target: string }>;
      }>;
    };
    const { byId } = buildIndex(manifest, repo);
    const read = authored.symbols.map((s) => byId.get(s.id)?.relationships);
    expect(read).toEqual(authored.symbols.map((s) => s.relationships ?? []));
  });

  test("Browse linked entities lists a symbol's related entities", async () => {
    const root = workspace({ ".kb/symbols.yaml": MANIFEST });
    const provider = new KibiCodeActionProvider(root);
    const [action] = provider.provideCodeActions(
      {
        uri: { fsPath: path.join(root, "src", "alpha.ts") },
        getWordRangeAtPosition: () => undefined,
      } as never,
      { start: {} } as never,
    );
    const [symbolId, relationships] = action?.command?.arguments as [
      string,
      Array<{ type: string; from: string; to: string }>,
    ];
    const showQuickPick = mock(async (..._args: unknown[]) => undefined);
    getVscodeMockModule().window.showQuickPick = showQuickPick;
    await browseLinkedEntities(symbolId, relationships, root, () => undefined);
    const [items] = showQuickPick.mock.calls[0] as [Array<{ label: string }>];
    expect(items.map((item) => item.label)).toEqual(["REQ-one", "TEST-one"]);
  });

  test("the Code Lens counts the linked requirements and tests", async () => {
    const root = workspace({ ".kb/symbols.yaml": MANIFEST });
    const cache = new RelationshipCache();
    const provider = new KibiCodeLensProvider(root, cache);
    const token = { isCancellationRequested: false } as never;
    const [lens] =
      provider.provideCodeLenses(
        { uri: { fsPath: path.join(root, "src", "alpha.ts") } } as never,
        token,
      ) ?? [];
    if (!lens) throw new Error("no lens");
    // What the CLI reports adds nothing here.
    cache.set("codelens:rel:SYM-alpha", { data: [], timestamp: Date.now() });
    const resolved = await provider.resolveCodeLens(lens, token);
    expect(resolved?.command?.title).toBe("📋 1 req • ✓ 1 test");
  });
});

describe("traceability languages", () => {
  // VS Code language ids of each language Kibi extracts symbols from.
  const EDITOR_IDS: Record<keyof typeof TREE_SITTER_LANGUAGES, string[]> = {
    python: ["python"],
    go: ["go"],
    rust: ["rust"],
    java: ["java"],
    csharp: ["csharp"],
    php: ["php"],
    c: ["c"],
    cpp: ["cpp"],
    bash: ["shellscript"],
    ruby: ["ruby"],
    gdscript: ["gdscript"],
    kotlin: ["kotlin"],
    swift: ["swift"],
    dart: ["dart"],
    lua: ["lua"],
    scala: ["scala"],
    elixir: ["elixir"],
    powershell: ["powershell"],
    zig: ["zig"],
    objc: ["objective-c"],
    objcpp: ["objective-cpp"],
    terraform: ["terraform"],
    hcl: ["hcl"],
    prolog: ["prolog"],
  };

  test("the providers serve every language Kibi extracts symbols from", () => {
    const api = freshHost();
    registerTraceability(
      { subscriptions: [] } as never,
      { appendLine: () => {} } as never,
      workspace({}),
      { getLocalPathForEntity: () => undefined },
    );
    const expected = [
      "typescript",
      "typescriptreact",
      "javascript",
      "javascriptreact",
      ...Object.values(EDITOR_IDS).flat(),
    ].sort();
    for (const register of [
      api.languages.registerCodeActionsProvider,
      api.languages.registerCodeLensProvider,
      api.languages.registerHoverProvider,
    ]) {
      const [selector] = (register as ReturnType<typeof mock>).mock
        .calls[0] as [Array<{ language: string }>];
      expect(selector.map((entry) => entry.language).sort()).toEqual(expected);
    }
  });
});

describe("tree view refresh", () => {
  function register(root: string) {
    freshHost();
    const subscriptions: Array<{ dispose: () => void }> = [];
    const result = registerTreeView(
      { subscriptions } as never,
      { appendLine: () => {} } as never,
      root,
      { fsPath: root } as never,
    );
    const watcher = result.watcher as unknown as DefaultFileSystemWatcher;
    const { pattern } = watcher.pattern as { pattern: string };
    return { ...result, watcher, subscriptions, glob: new Bun.Glob(pattern) };
  }

  const pastDebounce = () => new Promise((resolve) => setTimeout(resolve, 600));

  function countRefreshes(
    provider: ReturnType<typeof register>["treeDataProvider"],
  ) {
    const count = { value: 0 };
    provider.onDidChangeTreeData(() => {
      count.value++;
    });
    return count;
  }

  test("a burst of file events refreshes the tree once", async () => {
    const { treeDataProvider, watcher } = register(workspace({}));
    const refreshes = countRefreshes(treeDataProvider);
    for (let i = 0; i < 50; i++) {
      watcher.emitCreate();
      watcher.emitChange();
      watcher.emitDelete();
    }
    expect(refreshes.value).toBe(0);
    await pastDebounce();
    expect(refreshes.value).toBe(1);
  });

  test("disposing the extension drops a pending refresh", async () => {
    const { treeDataProvider, watcher, subscriptions } = register(
      workspace({}),
    );
    const refreshes = countRefreshes(treeDataProvider);
    watcher.emitChange();
    for (const subscription of subscriptions) subscription.dispose();
    await pastDebounce();
    expect(refreshes.value).toBe(0);
  });

  const requirementsLabel = async (
    provider: ReturnType<typeof register>["treeDataProvider"],
  ) => (await provider.getChildren())[0]?.label;

  test("calls during a load share it and see all of it", async () => {
    const root = workspace({
      ".kb/requirements/REQ-1.md": "---\ntitle: One\n---\n",
    });
    const { treeDataProvider } = register(root);
    const readdir = spyOn(fs.promises, "readdir");
    try {
      expect(
        await Promise.all([
          requirementsLabel(treeDataProvider),
          requirementsLabel(treeDataProvider),
        ]),
      ).toEqual(["Requirements (1)", "Requirements (1)"]);
      expect(readdir).toHaveBeenCalledTimes(1);
    } finally {
      readdir.mockRestore();
    }
  });

  test("a refresh during a load shows the newest data", async () => {
    const root = workspace({
      ".kb/requirements/REQ-1.md": "---\ntitle: One\n---\n",
    });
    const { treeDataProvider } = register(root);
    // Hold the first load after it has listed the directory.
    const listed = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const list = fs.promises.readdir.bind(fs.promises);
    const readdir = spyOn(fs.promises, "readdir").mockImplementationOnce(
      (async (...args: Parameters<typeof list>) => {
        const entries = await list(...args);
        listed.resolve();
        await release.promise;
        return entries;
      }) as never,
    );
    try {
      const first = requirementsLabel(treeDataProvider);
      await listed.promise;
      fs.writeFileSync(
        path.join(root, ".kb", "requirements", "REQ-2.md"),
        "---\ntitle: Two\n---\n",
      );
      treeDataProvider.refresh();
      const second = requirementsLabel(treeDataProvider);
      release.resolve();
      expect(await Promise.all([first, second])).toEqual([
        "Requirements (2)",
        "Requirements (2)",
      ]);
    } finally {
      readdir.mockRestore();
    }
  });

  test("a stale load that ends first leaves the newer one shared", async () => {
    const root = workspace({
      ".kb/requirements/REQ-1.md": "---\ntitle: One\n---\n",
    });
    const { treeDataProvider } = register(root);
    // Each listing waits until it is released, in the order it was asked.
    const releases: Array<() => void> = [];
    const list = fs.promises.readdir.bind(fs.promises);
    const readdir = spyOn(fs.promises, "readdir").mockImplementation((async (
      ...args: Parameters<typeof list>
    ) => {
      await new Promise<void>((release) => releases.push(release));
      return list(...args);
    }) as never);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
    try {
      const first = treeDataProvider.getChildren();
      treeDataProvider.refresh();
      const second = treeDataProvider.getChildren();
      releases[0]?.();
      await settle();
      const third = treeDataProvider.getChildren();
      for (const release of releases) release();
      await Promise.all([first, second, third]);
      expect(readdir).toHaveBeenCalledTimes(2);
    } finally {
      readdir.mockRestore();
    }
  });

  test("one render reads the loaded relationships once, not per entity", async () => {
    const { treeDataProvider } = register(
      workspace({ ".kb/symbols.yaml": MANIFEST }),
    );
    await treeDataProvider.getChildren();
    const loaded = treeDataProvider as unknown as { relationships: unknown[] };
    let reads = 0;
    loaded.relationships = new Proxy(loaded.relationships, {
      get(target, key, receiver) {
        if (key === Symbol.iterator) reads++;
        return Reflect.get(target, key, receiver);
      },
    });
    await treeDataProvider.getChildren();
    await treeDataProvider.getChildren();
    expect(reads).toBe(1);
  });

  test("a load that failed is tried again", async () => {
    const root = workspace({
      ".kb/requirements/REQ-1.md": "---\ntitle: One\n---\n",
    });
    const { treeDataProvider } = register(root);
    const readdir = spyOn(fs.promises, "readdir").mockRejectedValueOnce(
      new Error("busy"),
    );
    try {
      await expect(treeDataProvider.getChildren()).rejects.toThrow("busy");
      expect(await requirementsLabel(treeDataProvider)).toBe(
        "Requirements (1)",
      );
    } finally {
      readdir.mockRestore();
    }
  });

  test("an entity lists its links from both ends, in the order recorded", async () => {
    const root = workspace({
      ".kb/requirements/REQ-1.md": "---\nlinks:\n  - SCEN-1\n  - REQ-1\n---\n",
      ".kb/scenarios/SCEN-1.md": "---\nlinks:\n  - REQ-1\n---\n",
    });
    const { treeDataProvider } = register(root);
    const [requirements] = await treeDataProvider.getChildren();
    expect(
      requirements?.children?.[0]?.children?.map((child) => child.label),
    ).toEqual([
      "→ relates to: SCEN-1: SCEN-1",
      "→ relates to: REQ-1: REQ-1",
      "← relates to: SCEN-1: SCEN-1",
    ]);
  });

  test("watches the files the tree reads and the branch head pointer", () => {
    const root = workspace({});
    const { glob } = register(root);
    const head = path.relative(
      root,
      path.join(branchStorePath(root, "feature/x"), "CURRENT"),
    );
    for (const file of [
      head,
      ".kb/symbols.yaml",
      ".kb/symbol-coordinates.yaml",
      ".kb/requirements/REQ-1.md",
      ".kb/scenarios/SCEN-1.md",
      ".kb/tests/TEST-1.md",
      ".kb/adr/ADR-1.md",
      ".kb/flags/FLAG-1.md",
      ".kb/events/EVT-1.md",
      ".kb/facts/FACT-1.md",
    ]) {
      expect([file, glob.match(file)]).toEqual([file, true]);
    }
    expect(glob.match(".kb/manifest.json")).toBe(false);
  });

  test("an edited requirement document shows after its change event", async () => {
    const root = workspace({
      ".kb/requirements/REQ-1.md": "---\ntitle: Before\n---\n",
    });
    const { treeDataProvider, watcher } = register(root);
    await treeDataProvider.getChildren();
    fs.writeFileSync(
      path.join(root, ".kb", "requirements", "REQ-1.md"),
      "---\ntitle: After\n---\n",
    );
    watcher.emitChange();
    await pastDebounce();
    await treeDataProvider.getChildren();
    expect(treeDataProvider.getEntityById("REQ-1")?.title).toBe("After");
  });

  test("a symbol node expands to its typed links", async () => {
    const { treeDataProvider } = register(
      workspace({ ".kb/symbols.yaml": MANIFEST }),
    );
    const groups = await treeDataProvider.getChildren();
    const symbols = groups.find((g) => g.contextValue === "kibi-symbol");
    expect(symbols?.children?.[0]?.children?.map((c) => c.label)).toEqual([
      "→ implements: REQ-one",
      "→ covered by: TEST-one",
    ]);
  });
});

describe("source checkout MCP server", () => {
  const bin = "packages/mcp/bin/kibi-mcp";
  // Only files of the workspace exist; nothing is on PATH.
  const deps = (root: string) => ({
    existsSync: ((file: string) =>
      file.startsWith(root) && fs.existsSync(file)) as typeof fs.existsSync,
    execFileSync: (() => {
      throw new Error("not on PATH");
    }) as never,
  });

  test("path validation finds the server the provider will run", () => {
    freshHost();
    const kibi = workspace({ [bin]: "", ".kb/manifest.json": "{}" });
    const lines: string[] = [];
    validateMcpServerPath(
      { appendLine: (line: string) => lines.push(line) } as never,
      kibi,
      deps(kibi),
    );
    expect(lines).toEqual([
      `Kibi MCP server path validated: ${path.join(kibi, bin)}`,
    ]);
    expect(
      getVscodeMockModule().window.showWarningMessage,
    ).not.toHaveBeenCalled();
  });

  test("runs only for a workspace with a KB manifest", () => {
    freshHost();
    const plain = workspace({ [bin]: "" });
    expect(resolveKibiMcpServerCommand(plain, deps(plain))).toBeUndefined();
    const unmarked = workspace({ [bin]: "", ".kb/config.json": "{}" });
    expect(
      resolveKibiMcpServerCommand(unmarked, deps(unmarked)),
    ).toBeUndefined();
    const kibi = workspace({ [bin]: "", ".kb/manifest.json": "{}" });
    expect(resolveKibiMcpServerCommand(kibi, deps(kibi))).toEqual({
      command: "node",
      args: [path.join(kibi, bin)],
    });
  });
});

describe("MCP provider registration", () => {
  test("a host without configuration events still gets the provider", () => {
    freshHost();
    getVscodeMockModule().workspace.onDidChangeConfiguration = undefined;
    const dispose = mock(() => {});
    const registration = registerMcpServerProvider(
      { appendLine: () => {} } as never,
      workspace({}),
      {
        vscodeApi: {
          lm: { registerMcpServerDefinitionProvider: () => ({ dispose }) },
        },
      },
    );
    registration?.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
  });
});

describe("extension activation", () => {
  test("a workspace without a KB manifest does not activate on startup", () => {
    const { activationEvents } = JSON.parse(
      fs.readFileSync(path.join(import.meta.dir, "..", "package.json"), "utf8"),
    ) as { activationEvents: string[] };
    expect(activationEvents).toContain("workspaceContains:.kb/manifest.json");
    expect(activationEvents).not.toContain("onStartupFinished");
    expect(activationEvents).not.toContain("*");
  });
});
