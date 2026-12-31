import { afterEach, describe, expect, mock, test } from "bun:test";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  DefaultThemeIcon,
  type VscodeMockOverrides,
  getVscodeMockModule,
  resetVscodeMock as resetState,
} from "./shared/vscode-mock";

function resetVscodeMock(overrides: VscodeMockOverrides = {}): void {
  resetState(overrides);
  mock.module("vscode", () => getVscodeMockModule());
}

resetVscodeMock();

const { KibiTreeDataProvider } = await import("../src/treeProvider");

type Item = {
  label: string;
  description?: string;
  iconPath?: string;
  contextValue?: string;
  collapsibleState: number;
  children?: Item[];
  tooltip?: string;
  localPath?: string;
  sourceLine?: number;
  targetId?: string;
};

type Internals = {
  entities: unknown[];
  relationships: unknown[];
};

const roots: string[] = [];
const realCwd = process.cwd();

afterEach(() => {
  process.chdir(realCwd);
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
  resetVscodeMock();
});

function tempRoot(): string {
  const root = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "kibi-vsc-tree-mut-")),
  );
  roots.push(root);
  return root;
}

function write(root: string, rel: string, content = ""): string {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

function outputChannel() {
  const lines: string[] = [];
  return { lines, appendLine: (line: string) => lines.push(line) };
}

async function rootItems(root: string, output?: unknown): Promise<Item[]> {
  const provider = new KibiTreeDataProvider(root, output as never);
  return (await provider.getChildren()) as Item[];
}

function category(items: Item[], label: string): Item {
  const found = items.find((item) => item.label.startsWith(label));
  if (!found) throw new Error(`no ${label} category`);
  return found;
}

function only(item: Item): Item {
  expect(item.children).toHaveLength(1);
  return item.children?.[0] as Item;
}

describe("root items", () => {
  test("every category has its name, icon, context and count", async () => {
    const root = tempRoot();
    write(root, ".kb/requirements/REQ-1.md", "---\ntitle: R\n---\n");
    write(root, ".kb/scenarios/SCEN-1.md");
    write(root, ".kb/tests/TEST-1.md");
    write(root, ".kb/adr/ADR-1.md");
    write(root, ".kb/flags/FLAG-1.md");
    write(root, ".kb/events/EVT-1.md");
    write(root, ".kb/facts/FACT-1.md");
    const items = await rootItems(root);
    expect(
      items.map((item) => [
        item.label,
        item.iconPath,
        item.contextValue,
        item.collapsibleState,
        item.children?.length,
      ]),
    ).toEqual([
      ["Requirements (1)", "list-ordered", "kibi-req", 1, 1],
      ["Scenarios (1)", "file-text", "kibi-scenario", 1, 1],
      ["Tests (1)", "check", "kibi-test", 1, 1],
      ["ADRs (1)", "book", "kibi-adr", 1, 1],
      ["Flags (1)", "flag", "kibi-flag", 1, 1],
      ["Events (1)", "calendar", "kibi-event", 1, 1],
      ["Facts (1)", "database", "kibi-fact", 1, 1],
      ["Symbols (0)", "symbol-class", "kibi-symbol", 0, 0],
    ]);
  });
});

describe("documentation entities", () => {
  test("frontmatter fields, defaults and the tooltip", async () => {
    const root = tempRoot();
    const full = write(
      root,
      ".kb/requirements/REQ-1.md",
      "---\nid: REQ-1\ntitle: First\nstatus: draft\ntags: [a, b]\nsource: https://example.test/r\n---\nbody\n",
    );
    const bare = write(root, ".kb/requirements/REQ-2.md", "no frontmatter\n");
    write(root, ".kb/requirements/REQ-3.md", "---\n\n---\n");
    write(root, ".kb/requirements/REQ-4.md", "---\n: : :\n---\n");
    write(root, ".kb/requirements/REQ-5.md", "x\n---\nid: REQ-LATE\n---\n");
    write(root, ".kb/requirements/REQ-6.md", "---\ntags: '[x]y'\n---\n");
    write(root, ".kb/requirements/notes.txt", "---\nid: REQ-TXT\n---\n");
    fs.mkdirSync(path.join(root, ".kb", "requirements", "dir.md"));
    const reqs = category(await rootItems(root), "Requirements");
    expect(reqs.children?.map((item) => item.label).sort()).toEqual([
      "REQ-1: First",
      "REQ-2: REQ-2",
      "REQ-3: REQ-3",
      "REQ-4: REQ-4",
      "REQ-5: REQ-5",
      "REQ-6: REQ-6",
    ]);
    const first = reqs.children?.find((item) => item.label === "REQ-1: First");
    expect(first).toStrictEqual({
      label: "REQ-1: First",
      description: undefined,
      iconPath: "list-ordered",
      contextValue: "kibi-entity-req",
      collapsibleState: 0,
      tooltip:
        "ID: REQ-1\nSource: https://example.test/r\nStatus: draft\nTags: a, b",
      localPath: full,
      sourceLine: undefined,
      children: [],
    });
    expect(
      reqs.children?.find((item) => item.label === "REQ-2: REQ-2")?.tooltip,
    ).toBe("ID: REQ-2\nSource: .kb/requirements/REQ-2.md\nStatus: active");
    expect(
      reqs.children?.find((item) => item.label === "REQ-2: REQ-2")?.localPath,
    ).toBe(bare);
    expect(
      reqs.children?.find((item) => item.label === "REQ-6: REQ-6")?.tooltip,
    ).toBe(
      "ID: REQ-6\nSource: .kb/requirements/REQ-6.md\nStatus: active\nTags: x]y",
    );
  });

  test("tags lose only their outer brackets", async () => {
    const root = tempRoot();
    write(root, ".kb/adr/ADR-1.md", "---\ntags: 'a[b'\n---\n");
    write(root, ".kb/adr/ADR-2.md", "---\ntags: 'a]b'\n---\n");
    const adrs = category(await rootItems(root), "ADRs");
    expect(
      adrs.children?.map((item) => item.tooltip?.split("\n").at(-1)),
    ).toEqual(expect.arrayContaining(["Tags: a[b", "Tags: a]b"]));
  });

  test("backslashes in relative paths become slashes", async () => {
    const root = tempRoot();
    write(root, ".kb/tests/TEST-a\\b.md");
    const tests = category(await rootItems(root), "Tests");
    expect(only(tests).tooltip).toBe(
      "ID: TEST-a\\b\nSource: .kb/tests/TEST-a/b.md\nStatus: active",
    );
  });
});

describe("relationship children", () => {
  test("outgoing and incoming links read with their labels", async () => {
    const root = tempRoot();
    const types = [
      "depends_on",
      "specified_by",
      "verified_by",
      "covered_by",
      "executable_for",
      "constrained_by",
      "guards",
    ];
    write(
      root,
      ".kb/requirements/REQ-1.md",
      `---\ntitle: One\nlinks:\n${types
        .map((type, i) => `  - type: ${type}\n    target: TEST-${i}`)
        .join(
          "\n",
        )}\n  - SCEN-1\n  - null\n  - 5\n  - target: ""\n  - to: ADR-1\n---\n`,
    );
    const test0 = write(root, ".kb/tests/TEST-0.md", "---\ntitle: Zero\n---\n");
    write(root, ".kb/scenarios/SCEN-2.md", "---\nlinks: [REQ-9]\n---\n");
    const items = await rootItems(root);
    const one = only(category(items, "Requirements"));
    expect(one.collapsibleState).toBe(1);
    expect(one.children?.map((child) => child.label)).toEqual([
      "→ depends on: TEST-0: Zero",
      "→ specified by: TEST-1",
      "→ verified by: TEST-2",
      "→ covered by: TEST-3",
      "→ executable for: TEST-4",
      "→ constrained by: TEST-5",
      "→ guards: TEST-6",
      "→ relates to: SCEN-1",
      "→ relates to: ADR-1",
    ]);
    expect(one.children?.[0]).toStrictEqual({
      label: "→ depends on: TEST-0: Zero",
      iconPath: "arrow-right",
      contextValue: "kibi-relationship",
      collapsibleState: 0,
      tooltip: "REQ-1 -[depends_on]-> TEST-0",
      localPath: test0,
      sourceLine: undefined,
      targetId: "TEST-0",
    });
    const zero = category(items, "Tests").children?.find(
      (item) => item.label === "TEST-0: Zero",
    );
    expect(
      zero?.children?.map((child) => [child.label, child.targetId]),
    ).toEqual([["← depends on: REQ-1: One", "REQ-1"]]);
  });
});

describe("symbols", () => {
  test("symbol entities show their code location", async () => {
    const root = tempRoot();
    write(root, "src/a.ts", "export const a = 1;\n");
    write(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-1",
        "    title: alpha",
        "    sourceFile: src/a.ts",
        "    sourceLine: 3",
        "    links:",
        "      - REQ-1",
        "  - id: SYM-2",
        "    title: beta",
        "    sourceFile: src/a.ts",
        "  - id: SYM-3",
        "    title: gone",
        "    sourceFile: src/missing.ts",
        "",
      ].join("\n"),
    );
    const symbols = category(await rootItems(root), "Symbols");
    const [one, two, three] = symbols.children as Item[];
    expect(one).toStrictEqual({
      label: "SYM-1: alpha",
      description: "src/a.ts:3",
      iconPath: "symbol-class",
      contextValue: "kibi-symbol",
      collapsibleState: 1,
      tooltip: [
        "ID: SYM-1",
        "Source: src/a.ts",
        "Status: active",
        "Code: src/a.ts:3",
        "Click to open source code. Expand to browse linked entities.",
      ].join("\n"),
      localPath: path.join(root, "src", "a.ts"),
      sourceLine: 3,
      children: [
        {
          label: "→ relates to: REQ-1",
          iconPath: "arrow-right",
          contextValue: "kibi-relationship",
          collapsibleState: 0,
          tooltip: "SYM-1 -[relates_to]-> REQ-1",
          localPath: undefined,
          sourceLine: undefined,
          targetId: "REQ-1",
        },
      ],
    });
    expect(two?.description).toBe("src/a.ts");
    expect(three?.description).toBeUndefined();
    expect(three?.tooltip).toBe(
      [
        "ID: SYM-3",
        "Source: .kb/symbols.yaml",
        "Status: active",
        "(Source is a URL — cannot open directly)",
      ].join("\n"),
    );
  });

  test("the fallback entity for a symbol", () => {
    const root = tempRoot();
    const existing = write(root, "src/a.ts");
    const provider = new KibiTreeDataProvider(root);
    expect(
      provider.getFallbackSymbolEntity({
        id: "SYM-1",
        title: "alpha",
        sourceFile: existing,
        sourceLine: 2,
      }),
    ).toStrictEqual({
      id: "SYM-1",
      type: "symbol",
      title: "alpha",
      status: "active",
      tags: "",
      source: "src/a.ts",
      localPath: existing,
      sourceLine: 2,
    });
    expect(
      provider.getFallbackSymbolEntity({
        id: "SYM-2",
        title: "beta",
        sourceFile: path.join(root, "src", "b.ts"),
      }),
    ).toStrictEqual({
      id: "SYM-2",
      type: "symbol",
      title: "beta",
      status: "active",
      tags: "",
      source: "src/b.ts",
      localPath: undefined,
      sourceLine: undefined,
    });
    expect(
      provider.getFallbackSymbolEntity({ id: "SYM-3", title: "gamma" }).source,
    ).toBe(".kb/symbols.yaml");
  });
});

describe("entity documents", () => {
  test("frontmatter links become relationships; empty entries are dropped", async () => {
    const root = tempRoot();
    const doc = write(
      root,
      ".kb/requirements/REQ-1.md",
      "---\nlinks:\n  - ~\n  - 5\n  - REQ-2\n---\n",
    );
    const provider = new KibiTreeDataProvider(root);
    await provider.getChildren();
    const internals = provider as unknown as Internals;
    expect(internals.entities).toEqual([
      {
        id: "REQ-1",
        type: "req",
        title: "REQ-1",
        status: "active",
        tags: "",
        source: ".kb/requirements/REQ-1.md",
        localPath: doc,
      },
    ]);
    expect(internals.relationships).toEqual([
      { relType: "relates_to", fromId: "REQ-1", toId: "REQ-2" },
    ]);
  });
});

describe("getTreeItem", () => {
  test("copies the fields and opens files or related entities", () => {
    const provider = new KibiTreeDataProvider(tempRoot());
    const file = provider.getTreeItem({
      label: "L",
      description: "d",
      iconPath: "book",
      contextValue: "c",
      collapsibleState: 1,
      tooltip: "t",
      localPath: "/w/a.md",
      sourceLine: 3,
    });
    expect(file).toMatchObject({
      label: "L",
      collapsibleState: 1,
      description: "d",
      contextValue: "c",
      tooltip: "t",
      command: {
        command: "kibi.openEntity",
        title: "Open Entity File",
        arguments: ["/w/a.md", 3],
      },
      resourceUri: { fsPath: "/w/a.md", path: "/w/a.md", scheme: "file" },
    });
    expect(file.iconPath).toEqual(new DefaultThemeIcon("book"));

    const related = provider.getTreeItem({
      label: "R",
      collapsibleState: 0,
      targetId: "REQ-9",
    });
    expect(related.command).toEqual({
      command: "kibi.openEntityById",
      title: "Open Related Entity",
      arguments: ["REQ-9"],
    });
    expect(related.iconPath).toBeUndefined();
    expect(related.resourceUri).toBeUndefined();

    const plain = provider.getTreeItem({
      label: "P",
      description: "",
      collapsibleState: 0,
    });
    expect(plain.command).toBeUndefined();
    expect(plain.description).toBeUndefined();
  });
});

describe("loading and navigation", () => {
  test("loads once until refreshed, which notifies listeners", async () => {
    const root = tempRoot();
    write(root, ".kb/requirements/REQ-1.md");
    const provider = new KibiTreeDataProvider(root);
    const internals = provider as unknown as Internals;
    expect(internals.entities).toEqual([]);
    expect(internals.relationships).toEqual([]);
    expect(provider.getEntityCount("req")).toBe(0);
    await provider.getChildren();
    write(root, ".kb/requirements/REQ-2.md");
    await provider.getChildren();
    expect(provider.getEntityCount("req")).toBe(1);
    const fired: unknown[] = [];
    provider.onDidChangeTreeData((value: unknown) => fired.push(value));
    provider.refresh();
    expect(fired).toEqual([undefined]);
    expect(internals.entities).toEqual([]);
    await provider.getChildren();
    expect(provider.getEntityCount("req")).toBe(2);
    expect(internals.relationships).toEqual([]);
  });

  test("children of an item are its own children", async () => {
    const provider = new KibiTreeDataProvider(tempRoot());
    const child = { label: "c", collapsibleState: 0 };
    expect(
      await provider.getChildren({
        label: "p",
        collapsibleState: 1,
        children: [child],
      }),
    ).toEqual([child]);
    expect(
      await provider.getChildren({ label: "p", collapsibleState: 0 }),
    ).toEqual([]);
  });

  test("navigation works before loading and without an output channel", async () => {
    const root = tempRoot();
    const fact = write(root, ".kb/facts/FACT-1.md");
    const provider = new KibiTreeDataProvider(root);
    expect(provider.getNavigationTargetForEntity("FACT-1")).toEqual({
      localPath: fact,
    });
    expect(provider.getNavigationTargetForEntity("SYM-1")).toBeUndefined();
    expect(
      provider.getNavigationTargetForEntity("constructor"),
    ).toBeUndefined();

    write(root, ".kb/adr/ADR-1.md");
    // The documentation directories are cached until a refresh.
    expect(provider.getNavigationTargetForEntity("ADR-1")).toBeUndefined();
    provider.refresh();
    expect(provider.getNavigationTargetForEntity("ADR-1")?.localPath).toBe(
      path.join(root, ".kb", "adr", "ADR-1.md"),
    );

    await provider.getChildren();
    fs.rmSync(fact);
    expect(provider.getNavigationTargetForEntity("FACT-1")).toBeUndefined();
  });

  test("a missing entity file is logged", async () => {
    const root = tempRoot();
    const doc = write(root, ".kb/requirements/REQ-1.md");
    const output = outputChannel();
    const provider = new KibiTreeDataProvider(root, output as never);
    await provider.getChildren();
    fs.rmSync(doc);
    expect(provider.getLocalPathForEntity("REQ-1")).toBeUndefined();
    expect(output.lines).toEqual([
      `getNavigationTargetForEntity: Entity REQ-1 has localPath ${doc} but file does not exist.`,
    ]);
  });
});

describe("relationship records", () => {
  async function loaded(root: string, output?: unknown) {
    const provider = new KibiTreeDataProvider(root, output as never);
    const items = (await provider.getChildren()) as Item[];
    const { relationships } = provider as unknown as Internals;
    return { items, relationships };
  }

  test("link entities that name each other in no frontmatter", async () => {
    const root = tempRoot();
    write(root, ".kb/requirements/REQ-1.md", "---\nid: REQ-1\n---\n");
    write(root, ".kb/facts/FACT-1.md", "---\nid: FACT-1\n---\n");
    write(
      root,
      ".kb/relationships/00.yaml",
      [
        "relationships:",
        "  - type: requires_property",
        "    from: REQ-1",
        "    to: FACT-1",
        "  - type: 1",
        "    from: REQ-1",
        "    to: FACT-1",
        "  - type: relates_to",
        "    from: 1",
        "    to: FACT-1",
        "  - type: relates_to",
        "    from: REQ-1",
        "  - ~",
        "",
      ].join("\n"),
    );
    write(root, ".kb/relationships/01.yaml", "relationships: [");
    write(root, ".kb/relationships/02.yaml", "other: true\n");
    write(root, ".kb/relationships/03.yaml", "");
    write(root, ".kb/relationships/notes.txt", "relationships: [");

    const output = outputChannel();
    const { items, relationships } = await loaded(root, output);
    expect(relationships).toEqual([
      { relType: "requires_property", fromId: "REQ-1", toId: "FACT-1" },
    ]);
    const [requirement] = category(items, "Requirements (1)").children ?? [];
    const [fact] = category(items, "Facts (1)").children ?? [];
    expect(requirement?.children?.map((child) => child.targetId)).toEqual([
      "FACT-1",
    ]);
    expect(fact?.children?.map((child) => child.targetId)).toEqual(["REQ-1"]);
    expect(output.lines).toEqual([
      expect.stringMatching(
        /^Kibi: skipped \.kb[/\\]relationships[/\\]01\.yaml: YAMLException/,
      ),
    ]);
  });

  test("skips a file that cannot be parsed without an output channel", async () => {
    const root = tempRoot();
    write(root, ".kb/relationships/00.yaml", "relationships: [");
    expect((await loaded(root)).relationships).toEqual([]);
  });
});
