import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { execSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { getVscodeMockModule, resetVscodeMock } from "./shared/vscode-mock";

resetVscodeMock();
mock.module("vscode", () => getVscodeMockModule());

const { KibiTreeDataProvider } = await import("../src/treeProvider.js");

type ProviderInternals = {
  loadEntities: () => Promise<void>;
  parseFrontmatter: (content: string) => Record<string, unknown>;
  parseDocumentationEntity: (
    filePath: string,
    type: string,
  ) => Promise<unknown>;
  mergeEntities: (
    ...collections: Array<Array<Record<string, unknown>>>
  ) => Array<Record<string, unknown>>;
  mergeRelationships: (
    ...collections: Array<
      Array<{ relType: string; fromId: string; toId: string }>
    >
  ) => Array<{ relType: string; fromId: string; toId: string }>;
  entityToTreeItem: (
    entity: Record<string, unknown>,
    index: Map<string, Record<string, unknown>>,
  ) => { tooltip?: string; description?: string; iconPath?: string };
  formatLocationDescription: (filePath: string, line?: number) => string;
  getFallbackSymbolEntity: (symbol: {
    id: string;
    title: string;
    sourceFile?: string;
    sourceLine?: number;
  }) => { source: string; localPath?: string };
  getDocumentationPathForEntity: (
    id: string,
    type?: string,
  ) => string | undefined;
  inferEntityTypeFromId: (id: string) => string | undefined;
  normalizeTags: (tags: unknown) => string;
  parseFrontmatterLinks: (
    fromId: string,
    links: unknown,
  ) => Array<{ relType: string; fromId: string; toId: string }>;
  buildRelationshipChildren: (
    entityId: string,
    entityIndex: Map<string, Record<string, unknown>>,
  ) => Array<{ label: string; targetId?: string }>;
  getNavigationTargetForEntity: (
    id: string,
  ) => { localPath: string; line?: number } | undefined;
  getEntityCount: (type: string) => number;
  entities: Array<Record<string, unknown>>;
  relationships: Array<{ relType: string; fromId: string; toId: string }>;
  symbolIndex: {
    byId: Map<
      string,
      { id: string; title: string; sourceFile?: string; sourceLine?: number }
    >;
  } | null;
};

function writeFile(filePath: string, content = ""): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

function initGitRepo(root: string, branch: string): void {
  execSync(`git init -b ${branch}`, { cwd: root, stdio: "ignore" });
  execSync("git config user.email test@example.com", {
    cwd: root,
    stdio: "ignore",
  });
  execSync("git config user.name test", { cwd: root, stdio: "ignore" });
}

let tmpDir: string;

afterEach(() => {
  if (tmpDir && fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

describe("treeProvider remaining runtime branches", () => {
  test("merges documents with manifest symbols and builds typed roots", async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-tree-cov-"));
    initGitRepo(tmpDir, "feature-tree");
    const sourceFile = path.join(tmpDir, "src", "alpha.ts");
    writeFile(sourceFile, "export function alpha() {}\n");
    writeFile(
      path.join(tmpDir, ".kb", "symbols.yaml"),
      [
        "symbols:",
        "  - id: SYM-ALPHA",
        "    title: alpha",
        `    sourceFile: ${sourceFile}`,
        "    sourceLine: 1",
        "    links:",
        "      - REQ-DOC",
      ].join("\n"),
    );
    writeFile(
      path.join(tmpDir, ".kb", "requirements", "REQ-DOC.md"),
      [
        "---",
        "id: REQ-DOC",
        "title: Documented",
        "status: open",
        "tags:",
        "  - tree",
        "links:",
        "  - SCEN-DOC",
        "---",
        "body",
      ].join("\n"),
    );
    writeFile(
      path.join(tmpDir, ".kb", "scenarios", "SCEN-DOC.md"),
      "---\nid: SCEN-DOC\ntitle: Scenario\n---\n",
    );
    writeFile(
      path.join(tmpDir, ".kb", "tests", "TEST-DOC.md"),
      "---\nid: TEST-DOC\n---\n",
    );
    writeFile(
      path.join(tmpDir, ".kb", "adr", "ADR-DOC.md"),
      "no-frontmatter\n",
    );
    writeFile(
      path.join(tmpDir, ".kb", "flags", "FLAG-DOC.md"),
      "---\nid: FLAG-DOC\ntitle: Flag\n---\n",
    );
    writeFile(
      path.join(tmpDir, ".kb", "events", "EVT-DOC.md"),
      "---\nid: EVT-DOC\ntitle: Event\n---\n",
    );
    writeFile(
      path.join(tmpDir, ".kb", "facts", "FACT-DOC.md"),
      "---\nid: FACT-DOC\ntitle: Fact\n---\n",
    );
    const provider = new KibiTreeDataProvider(tmpDir);
    const roots = await provider.getChildren();
    expect(roots.some((item) => item.label.startsWith("Requirements"))).toBe(
      true,
    );
    const reqRoot = roots.find((item) => item.contextValue === "kibi-req");
    expect(reqRoot?.children?.length).toBeGreaterThan(0);
    const symbolRoot = roots.find(
      (item) => item.contextValue === "kibi-symbol",
    );
    expect(symbolRoot?.children?.[0]?.description).toContain("src/alpha.ts");

    const internals = provider as unknown as ProviderInternals;

    const emptyParent = await provider.getChildren({
      label: "empty",
      collapsibleState: 0,
    });
    expect(emptyParent).toEqual([]);

    const urlItem = internals.entityToTreeItem(
      {
        id: "REQ-URL",
        type: "req",
        title: "Remote",
        status: "",
        tags: "",
        source: "https://example.com/REQ-URL",
      },
      new Map(),
    );
    expect(urlItem.tooltip).toContain("cannot open directly");

    const unknownType = internals.entityToTreeItem(
      {
        id: "ZZZ-1",
        type: "unknown",
        title: "Other",
        status: "open",
        tags: "[alpha]",
        source: "",
      },
      new Map(),
    );
    expect(unknownType.iconPath).toBe("circle-outline");
  });

  test("unreadable docs and frontmatter edge cases stay resilient", async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-tree-rdf-fail-"));
    writeFile(
      path.join(tmpDir, ".kb", "requirements", "BAD.md"),
      "---\nid: REQ-BAD\n---\n",
    );
    writeFile(
      path.join(tmpDir, ".kb", "requirements", "SCALAR.md"),
      "---\n42\n---\n",
    );
    writeFile(
      path.join(tmpDir, ".kb", "requirements", "BROKEN.md"),
      "---\n: : :\n---\n",
    );

    const originalRead = fs.promises.readFile.bind(fs.promises);
    const readSpy = spyOn(fs.promises, "readFile").mockImplementation(((
      filePath: fs.PathLike | fs.promises.FileHandle,
      options?: unknown,
    ) => {
      if (String(filePath).endsWith("BAD.md")) {
        return Promise.reject(new Error("unreadable"));
      }
      return originalRead(filePath, options as never);
    }) as typeof fs.promises.readFile);

    const provider = new KibiTreeDataProvider(tmpDir);
    await provider.getChildren();
    readSpy.mockRestore();

    expect(provider.getEntityById("REQ-BAD")).toBeUndefined();
    expect(provider.getEntityById("SCALAR")?.title).toBe("SCALAR");

    const internals = provider as unknown as ProviderInternals;
    expect(internals.parseFrontmatter("---\nnull\n---\n")).toEqual({});
    expect(internals.parseFrontmatter("not yaml")).toEqual({});
    expect(
      await internals.parseDocumentationEntity(
        path.join(tmpDir, "missing.md"),
        "req",
      ),
    ).toBeNull();
  });

  test("merge helpers, prefixes, fallbacks, and location formatting cover remaining lanes", () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-tree-merge-"));
    writeFile(path.join(tmpDir, ".kb", "symbols.yaml"), "symbols: []\n");
    const provider = new KibiTreeDataProvider(tmpDir);
    const internals = provider as unknown as ProviderInternals;

    expect(
      internals.mergeEntities(
        [
          {
            id: "REQ-1",
            type: "",
            title: "",
            status: "",
            tags: "",
            source: "",
            localPath: undefined,
            sourceLine: undefined,
          },
        ],
        [
          {
            id: "REQ-1",
            type: "req",
            title: "Title",
            status: "open",
            tags: "a",
            source: "src",
            localPath: "/tmp/a.md",
            sourceLine: 4,
          },
        ],
      ),
    ).toEqual([
      {
        id: "REQ-1",
        type: "req",
        title: "Title",
        status: "open",
        tags: "a",
        source: "src",
        localPath: "/tmp/a.md",
        sourceLine: 4,
      },
    ]);
    expect(
      internals.mergeRelationships(
        [{ relType: "relates_to", fromId: "A", toId: "B" }],
        [{ relType: "relates_to", fromId: "A", toId: "B" }],
        [{ relType: "custom", fromId: "A", toId: "C" }],
      ),
    ).toHaveLength(2);

    expect(internals.inferEntityTypeFromId("REQ-1")).toBe("req");
    expect(internals.inferEntityTypeFromId("SCEN-1")).toBe("scenario");
    expect(internals.inferEntityTypeFromId("TEST-1")).toBe("test");
    expect(internals.inferEntityTypeFromId("ADR-1")).toBe("adr");
    expect(internals.inferEntityTypeFromId("FLAG-1")).toBe("flag");
    expect(internals.inferEntityTypeFromId("EVT-1")).toBe("event");
    expect(internals.inferEntityTypeFromId("FACT-1")).toBe("fact");
    expect(
      internals.getDocumentationPathForEntity("SYM-1", "symbol"),
    ).toBeUndefined();
    expect(internals.getDocumentationPathForEntity("NOPE")).toBeUndefined();

    expect(
      internals.getFallbackSymbolEntity({
        id: "SYM-NONE",
        title: "none",
      }).source,
    ).toBe(".kb/symbols.yaml");
    expect(internals.formatLocationDescription(path.join(tmpDir, "a.ts"))).toBe(
      "a.ts",
    );
    expect(
      internals.formatLocationDescription(path.join(tmpDir, "a.ts"), 9),
    ).toBe("a.ts:9");

    internals.relationships = [
      { relType: "custom_rel", fromId: "REQ-1", toId: "MISSING" },
    ];
    const relItem = internals.entityToTreeItem(
      {
        id: "REQ-1",
        type: "req",
        title: "Req",
        status: "open",
        tags: "",
        source: ".kb/requirements/REQ-1.md",
      },
      new Map(),
    );
    expect(relItem.tooltip).toContain("REQ-1");
  });

  test("refresh, tree items, inbound relationships, and navigation cover leftover APIs", async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-tree-nav-"));
    initGitRepo(tmpDir, "develop");
    const sourceFile = path.join(tmpDir, "src", "owned.ts");
    writeFile(sourceFile, "export const owned = 1;\n");
    writeFile(
      path.join(tmpDir, ".kb", "requirements", "REQ-OWNED.md"),
      [
        "---",
        "id: REQ-OWNED",
        "title: Owned",
        "tags: owned-tag",
        "links:",
        "  - type: specified_by",
        "    target: SCEN-OWNED",
        "  - to: TEST-OWNED",
        "  - 12",
        "---",
        "body",
      ].join("\n"),
    );

    const logs: string[] = [];
    const provider = new KibiTreeDataProvider(tmpDir, {
      appendLine(message: string) {
        logs.push(message);
      },
    } as never);
    await provider.getChildren();
    const internals = provider as unknown as ProviderInternals;

    expect(internals.normalizeTags("owned-tag")).toBe("owned-tag");
    expect(internals.normalizeTags(["a", "b"])).toBe("[a, b]");
    expect(internals.normalizeTags(12)).toBe("");
    expect(internals.parseFrontmatterLinks("REQ-OWNED", "nope")).toEqual([]);
    expect(
      internals.parseFrontmatterLinks("REQ-OWNED", [
        { type: "specified_by", target: "SCEN-OWNED" },
        { to: "TEST-OWNED" },
        { type: "broken" },
        9,
      ]),
    ).toEqual([
      { relType: "specified_by", fromId: "REQ-OWNED", toId: "SCEN-OWNED" },
      { relType: "relates_to", fromId: "REQ-OWNED", toId: "TEST-OWNED" },
    ]);

    internals.relationships = [
      { relType: "specified_by", fromId: "REQ-OWNED", toId: "SCEN-OWNED" },
      { relType: "validates", fromId: "TEST-OWNED", toId: "REQ-OWNED" },
    ];
    const inbound = internals.buildRelationshipChildren(
      "REQ-OWNED",
      new Map([
        ["SCEN-OWNED", { id: "SCEN-OWNED", title: "Scene", type: "scenario" }],
        ["TEST-OWNED", { id: "TEST-OWNED", title: "Test", type: "test" }],
      ]),
    );
    expect(inbound.some((item) => item.label.startsWith("→"))).toBe(true);
    expect(inbound.some((item) => item.label.startsWith("←"))).toBe(true);

    const fileItem = provider.getTreeItem({
      label: "Owned",
      description: "src/owned.ts",
      iconPath: "file",
      contextValue: "kibi-req",
      tooltip: "open me",
      localPath: sourceFile,
      sourceLine: 1,
      collapsibleState: 0,
    } as never);
    expect(fileItem.command?.command).toBe("kibi.openEntity");
    expect(fileItem.description).toBe("src/owned.ts");

    const relItem = provider.getTreeItem({
      label: "→ specified_by",
      targetId: "SCEN-OWNED",
      collapsibleState: 0,
    } as never);
    expect(relItem.command?.command).toBe("kibi.openEntityById");

    internals.entities = [
      {
        id: "REQ-STALE",
        type: "req",
        title: "Stale",
        localPath: path.join(tmpDir, "missing.md"),
      },
      { id: "REQ-OWNED", type: "req", title: "Owned", localPath: sourceFile },
    ];
    internals.symbolIndex = {
      byId: new Map([
        [
          "SYM-OWNED",
          { id: "SYM-OWNED", title: "owned", sourceFile, sourceLine: 1 },
        ],
      ]),
    };
    expect(internals.getNavigationTargetForEntity("REQ-STALE")).toBeUndefined();
    expect(logs.some((line) => line.includes("REQ-STALE"))).toBe(true);
    expect(internals.getNavigationTargetForEntity("REQ-OWNED")?.localPath).toBe(
      sourceFile,
    );
    expect(internals.getNavigationTargetForEntity("SYM-OWNED")?.localPath).toBe(
      sourceFile,
    );
    expect(internals.getEntityCount("req")).toBe(2);

    provider.refresh();
    expect(internals.entities).toEqual([]);
    expect(internals.getEntityCount("req")).toBe(0);

    const empty = new KibiTreeDataProvider("");
    expect(await empty.getChildren()).toEqual([]);
  });
});
