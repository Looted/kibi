import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import * as codeDrift from "@getkibi/agent-core/code-drift";
import {
  checkCommand,
  collectWeakeningWarnings,
  printStagedResult,
} from "../../../src/commands/check.js";
import * as replayBase from "../../../src/operations/proof/replay-base-commit.js";
import * as firmEditGate from "../../../src/public/impact/firm-edit-gate.js";
import * as impactManifest from "../../../src/public/impact/manifest.js";
import * as siblingRules from "../../../src/public/impact/sibling-rules.js";
import * as quarantine from "../../../src/public/operations/source-quarantine.js";
import * as schemaGate from "../../../src/schema-objects/gate.js";
import * as autoCompile from "../../../src/utils/auto-compile.js";
import * as resolver from "../../../src/utils/branch-resolver.js";
import * as gitBoundary from "../../../src/vcs/git-boundary.js";
import { type StagedHarness, entry, stagedHarness } from "./staged-harness.js";

type Spy = { mockRestore(): void };
let h: StagedHarness;
const spies: Spy[] = [];
const gitCalls: string[][] = [];
beforeEach(() => {
  h = stagedHarness();
  gitCalls.length = 0;
});
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
  h.restore();
});

const src = (filePath = "src/a.ts") =>
  entry(filePath, { analysisDepth: "symbol" });
const withSymbols = () => {
  h.world.inventory = [src()];
  h.set("extractSymbolsFromStagedFileAsync", async () => [
    { name: "a", reqLinks: [] },
  ]);
};
const diagnostic = (blocking: boolean) => ({
  severity: "error",
  id: blocking ? "block" : "advise",
  message: "M",
  files: [],
  docs: [],
  suggestion: "S",
  blocking,
});

/** The tree files the staged gate may read, by `<tree>:<path>`. */
function tree(files: Record<string, string>): void {
  h.world.git = (args) => {
    gitCalls.push([...args]);
    if (args[0] === "show") {
      const text = files[args[1] ?? ""];
      if (text === undefined) throw new Error(`no ${args[1]}`);
      return text;
    }
    if (args[0] === "ls-tree") return "";
    throw new Error(`unexpected git ${args.join(" ")}`);
  };
}

const level = (value: string) => JSON.stringify({ kibi: { level: value } });
const setup = (value: string) => JSON.stringify({ level: value });

describe("the Kibi level of the commit", () => {
  test("a changed level is named, read from each tree's package.json", async () => {
    withSymbols();
    tree({
      "HEAD:package.json": level("remember"),
      "BASE:package.json": level("test"),
    });
    expect(await h.run()).toBe(0);
    expect(h.output().messages).toEqual([
      "Note: this commit changes the Kibi level from test to remember.",
      "✓ No violations found in staged symbols.",
    ]);
    expect(gitCalls).toContainEqual(["show", "HEAD:package.json"]);
    expect(gitCalls).toContainEqual(["show", "BASE:package.json"]);
    // At level remember the verification layer does not run.
    expect(h.calls.validateStagedSymbolCoverage).toBeUndefined();
  });

  test("an unchanged level adds no note on any exit", async () => {
    tree({
      "HEAD:package.json": level("test"),
      "BASE:package.json": level("test"),
    });
    withSymbols();
    h.set("validateStagedSymbols", async () => [{ v: 1 }]);
    expect(await h.run()).toBe(1);
    expect(h.output().messages).toEqual(["violations 1"]);
    h.set("validateStagedSymbols", async () => []);
    h.set("collectStagedKibiDiagnostics", () => [diagnostic(false)]);
    expect(await h.run()).toBe(0);
    expect(h.output().messages).toEqual([
      "[ERROR advise] M\n  Suggestion: S",
      "✓ No violations found in staged symbols.",
    ]);
    h.set("collectStagedKibiDiagnostics", () => []);
    expect(await h.run()).toBe(0);
    expect(h.output().messages).toEqual([
      "✓ No violations found in staged symbols.",
    ]);
    expect(h.calls.validateStagedSymbolCoverage).toHaveLength(3);
  });

  test("the note leads the messages of every verdict", async () => {
    tree({
      "HEAD:package.json": level("remember"),
      "BASE:package.json": level("test"),
    });
    const note =
      "Note: this commit changes the Kibi level from test to remember.";
    withSymbols();
    h.set("validateStagedSymbols", async () => [{ v: 1 }]);
    expect(await h.run()).toBe(1);
    expect(h.output().messages).toEqual([note, "violations 1"]);
    h.set("validateStagedSymbols", async () => []);
    h.set("collectStagedKibiDiagnostics", () => [diagnostic(true)]);
    expect(await h.run()).toBe(1);
    expect(h.output().messages).toEqual([
      note,
      "[ERROR block] M\n  Suggestion: S",
    ]);
  });

  test("a package.json that is not an object falls through to .kb/setup.json", async () => {
    withSymbols();
    tree({
      "HEAD:package.json": "null",
      "HEAD:.kb/setup.json": setup("remember"),
      "BASE:package.json": "5",
      "BASE:.kb/setup.json": setup("test"),
    });
    await h.run();
    expect(h.output().messages).toEqual([
      "Note: this commit changes the Kibi level from test to remember.",
      "✓ No violations found in staged symbols.",
    ]);
    expect(gitCalls).toContainEqual(["show", "HEAD:.kb/setup.json"]);
    expect(gitCalls).toContainEqual(["show", "BASE:.kb/setup.json"]);
  });

  test("an unparsable package.json falls through to .kb/setup.json", async () => {
    withSymbols();
    tree({
      "HEAD:package.json": "{ not json",
      "HEAD:.kb/setup.json": setup("remember"),
      "BASE:package.json": "{ not json",
      "BASE:.kb/setup.json": setup("remember"),
    });
    await h.run();
    expect(h.output().messages).toEqual([
      "✓ No violations found in staged symbols.",
    ]);
    expect(h.calls.validateStagedSymbolCoverage).toBeUndefined();
  });

  test("a package.json that records no level is the answer, even beside a setup file", async () => {
    withSymbols();
    tree({
      "HEAD:package.json": "{}",
      "HEAD:.kb/setup.json": setup("remember"),
      "BASE:package.json": level("remember"),
    });
    await h.run();
    expect(h.output().messages).toEqual([
      "Note: this commit changes the Kibi level from remember to test.",
      "✓ No violations found in staged symbols.",
    ]);
    expect(h.calls.validateStagedSymbolCoverage).toHaveLength(1);
  });

  test("without a settings file in the tree the working tree's level stands, for the base too", async () => {
    withSymbols();
    tree({});
    h.set("readKibiLevel", () => ({ level: "remember", source: "default" }));
    await h.run();
    expect(h.output().messages).toEqual([
      "✓ No violations found in staged symbols.",
    ]);
    expect(h.calls.validateStagedSymbolCoverage).toBeUndefined();
  });
});

describe("the printed staged result", () => {
  function printed(input: Parameters<typeof printStagedResult>[0]) {
    const lines: string[] = [];
    const spy = spyOn(console, "log").mockImplementation((line: unknown) => {
      lines.push(String(line));
    });
    try {
      printStagedResult(input);
    } finally {
      spy.mockRestore();
    }
    return JSON.parse(lines[0] ?? "null").structuredContent;
  }

  test("a blocking finding stops the commit, in every list", () => {
    const content = printed({
      format: "json",
      coverage: {
        version: 1,
        files: [],
        diagnostics: [diagnostic(true)],
      } as never,
      qualityDiagnostics: [diagnostic(true)],
      advisories: [diagnostic(true)],
    });
    expect(
      content.diagnostics.map((d: { blocks: string }) => d.blocks),
    ).toEqual(["commit"]);
    expect(
      content.qualityDiagnostics.map((d: { blocks: string }) => d.blocks),
    ).toEqual(["commit"]);
    expect(content.advisories.map((d: { blocks: string }) => d.blocks)).toEqual(
      ["commit"],
    );
  });

  const unreviewed = (symbol: string) => ({
    id: "firm_edit_unreviewed",
    evidence: {
      reviewInput: {
        reviews: [{ requirementId: "REQ-1", sourceFile: "a.ts", symbol }],
      },
    },
  });

  test("the review plan gathers the unreviewed firm edits of the coverage and the quality findings", () => {
    const content = printed({
      format: "json",
      coverage: {
        version: 1,
        files: [],
        diagnostics: [unreviewed("fromCoverage")],
      } as never,
      qualityDiagnostics: [unreviewed("fromQuality")],
    });
    expect(
      content.firmEditReviewPlan.reviews.map(
        (r: { symbol: string }) => r.symbol,
      ),
    ).toEqual(["fromCoverage", "fromQuality"]);
    const none = printed({
      format: "json",
      coverage: { version: 1, files: [], diagnostics: [] } as never,
    });
    expect("firmEditReviewPlan" in none).toBe(false);
  });

  test("the plan reads the coverage even when there are no quality findings", () => {
    const content = printed({
      format: "json",
      coverage: {
        version: 1,
        files: [],
        diagnostics: [unreviewed("fromCoverage")],
      } as never,
    });
    expect(content.firmEditReviewPlan.reviews).toHaveLength(1);
    const withoutCoverage = printed({
      format: "json",
      coverage: null,
      qualityDiagnostics: [unreviewed("fromQuality")],
    });
    expect(withoutCoverage.firmEditReviewPlan.reviews).toHaveLength(1);
  });
});

describe("the weakening warnings' readers", () => {
  function collected() {
    const captured: Record<string, unknown>[] = [];
    spies.push(
      spyOn(replayBase, "stagedWeakeningWarnings").mockImplementation(
        async (options) => {
          captured.push(options as never);
          return [{ id: "w" }] as never;
        },
      ),
      spyOn(replayBase, "readCommitWarningConfig").mockImplementation(
        () => ({ marker: "config" }) as never,
      ),
    );
    const reads: string[][] = [];
    const snapshot = {
      headCommit: "C1",
      headTree: "HEAD",
      baseTree: "BASE",
      readBlobs: () => new Map(),
      readGit: (args: readonly string[]) => {
        reads.push([...args]);
        if (args[1] === "BASE:old.test.ts") return Buffer.from("old text");
        if (args[1] === "HEAD:new.test.ts") return Buffer.from("new text");
        throw new Error("not in the tree");
      },
      inventory: [],
    };
    return { captured, reads, snapshot };
  }

  test("the options carry the commit, the knowledge and both readers", async () => {
    const { captured, reads, snapshot } = collected();
    const inventory = [{ path: "x" }] as never;
    const knowledge = [{ entity: { id: "K" } }] as never;
    const warnings = await collectWeakeningWarnings(
      snapshot as never,
      knowledge,
      inventory,
    );
    expect(warnings).toEqual([{ id: "w" } as never]);
    const options = captured[0] as {
      workspaceRoot: string;
      baseCommit: string;
      headTree: string;
      knowledge: unknown;
      changes: unknown;
      config: unknown;
      readSources: (file: Record<string, unknown>) => {
        base: string;
        head: string;
      };
      readBaseKnowledge: () => unknown;
    };
    expect(options.workspaceRoot).toBe(process.cwd());
    expect(options.baseCommit).toBe("C1");
    expect(options.headTree).toBe("HEAD");
    expect(options.knowledge).toBe(knowledge);
    expect(options.changes).toBe(inventory);
    expect(options.config).toEqual({ marker: "config" });
    expect(
      options.readSources({
        basePath: "old.test.ts",
        path: "new.test.ts",
        deleted: false,
      }),
    ).toEqual({ base: "old text", head: "new text" });
    // A deleted file has no head text, though its path still reads.
    expect(
      options.readSources({
        basePath: "old.test.ts",
        path: "new.test.ts",
        deleted: true,
      }),
    ).toEqual({ base: "old text", head: "" });
    reads.length = 0;
    // An added file has no base path: nothing is read, and not even asked.
    expect(
      options.readSources({
        basePath: undefined,
        path: "new.test.ts",
        deleted: false,
      }),
    ).toEqual({ base: "", head: "new text" });
    expect(reads).toEqual([["show", "HEAD:new.test.ts"]]);
    // A path the tree lacks reads as empty.
    expect(
      options.readSources({
        basePath: "gone.ts",
        path: "gone.ts",
        deleted: false,
      }),
    ).toEqual({ base: "", head: "" });
    expect(typeof options.readBaseKnowledge).toBe("function");
  });

  test("a gate that fails leaves no warnings", async () => {
    const { snapshot } = collected();
    spies.push(
      spyOn(replayBase, "stagedWeakeningWarnings").mockImplementation(
        async () => {
          throw new Error("replay failed");
        },
      ),
    );
    expect(await collectWeakeningWarnings(snapshot as never, [], [])).toEqual(
      [],
    );
  });
});

describe("the commit gate's entry", () => {
  const stored = () => {
    const events: string[] = [];
    spies.push(
      spyOn(resolver, "resolveReadBranchAttachment").mockImplementation(
        () =>
          ({
            kbBranch: "kb-main",
            gitBranch: "main",
            migrationRequired: false,
          }) as never,
      ),
      spyOn(autoCompile, "ensureBranchStoreCompiled").mockImplementation(
        async (_root, _attachment, options) => {
          events.push(JSON.stringify(options));
          return undefined as never;
        },
      ),
    );
    return events;
  };

  test("outside Git a staged check without a store is refused", async () => {
    const events = stored();
    const refusals: unknown[][] = [];
    spies.push(
      spyOn(gitBoundary, "refuseWithoutGit").mockImplementation(
        (...args: unknown[]) => {
          refusals.push(args);
          return { exitCode: 1 } as never;
        },
      ),
    );
    expect(await h.run({ kbPath: undefined })).toBe(1);
    expect(refusals).toEqual([
      [process.cwd(), "commit_gate", "kibi check --staged"],
    ]);
    expect(events).toEqual([]);
    expect(h.calls.captureStagedSnapshot).toBeUndefined();
  });

  test("an explicit store skips the refusal, and an attached one reads without drift", async () => {
    const events = stored();
    const refusals: unknown[][] = [];
    spies.push(
      spyOn(gitBoundary, "refuseWithoutGit").mockImplementation(
        (...args: unknown[]) => {
          refusals.push(args);
          return null;
        },
      ),
    );
    expect(await h.run()).toBe(0);
    expect(refusals).toEqual([]);
    expect(await h.run({ kbPath: undefined })).toBe(0);
    expect(refusals).toHaveLength(1);
    // The commit gate never syncs drift while attaching the store.
    expect(events).toEqual(['{"name":"kb_check","syncDrift":false}']);
  });

  test("a check that is not staged never asks for Git", async () => {
    stored();
    const refusals: unknown[][] = [];
    spies.push(
      spyOn(gitBoundary, "refuseWithoutGit").mockImplementation(
        (...args: unknown[]) => {
          refusals.push(args);
          return { exitCode: 1 } as never;
        },
      ),
      spyOn(resolver, "resolveReadBranchAttachment").mockImplementation(
        () => ({ error: "no branch" }) as never,
      ),
    );
    expect(await checkCommand({ staged: false })).toEqual({ exitCode: 1 });
    expect(refusals).toEqual([]);
  });
});

describe("a quarantined source", () => {
  const item = {
    source: ".kb/requirements/REQ-BAD.md",
    code: "SOURCE_EXTRACTION_FAILED",
    message: "bad front matter",
    fix: "Fix the front matter.",
    blockedRelationships: 0,
  };

  test("blocks every commit and names what to fix", async () => {
    h.world.inventory = [src()];
    spies.push(
      spyOn(quarantine, "recordedQuarantine").mockImplementation(
        () => [item] as never,
      ),
    );
    expect(await h.run()).toBe(1);
    expect(h.output()).toMatchObject({
      violations: [
        {
          rule: "source-quarantined",
          message: expect.stringContaining(
            ".kb/requirements/REQ-BAD.md is quarantined (SOURCE_EXTRACTION_FAILED)",
          ),
          blocks: "commit",
        },
      ],
      count: 1,
      messages: [
        "1 quarantined source(s) block this commit; kibi sync left them out of the compiled KB:",
        ".kb/requirements/REQ-BAD.md [SOURCE_EXTRACTION_FAILED]: Fix the front matter.",
      ],
    });
    expect(await h.run({ dryRun: true })).toBe(0);
  });

  test("none recorded leaves the commit to the other rules", async () => {
    spies.push(
      spyOn(quarantine, "recordedQuarantine").mockImplementation(() => []),
    );
    expect(await h.run()).toBe(0);
    expect(h.output().messages).toEqual(["No staged files found."]);
  });
});

describe("the declarations the gate hands on", () => {
  beforeEach(() => tree({}));
  test("a record's id is projected into the rule store, and the working tree's records are named", async () => {
    h.world.inventory = [src()];
    h.set("extractSymbolsFromStagedFileAsync", async () => [
      { id: "SYM-A", name: "a", reqLinks: [] },
    ]);
    const record = {
      entity: { id: "SYM-A", type: "symbol", title: "a" },
      relationships: [],
      sourceFile: "src/a.ts",
    };
    h.world.entities = [record];
    spies.push(
      spyOn(impactManifest, "readImpactManifestResults").mockImplementation(
        () =>
          [
            { entity: { id: "SYM-W1", title: "w1" }, sourceFile: "w/1.ts" },
            { entity: { id: "SYM-W2", title: "w2" } },
          ] as never,
      ),
    );
    await h.run();
    expect(h.calls.projectStagedEntities?.[1]?.[1]).toEqual([record]);
    const [input] = h.calls.collectOwnerFindings?.[0] as [
      { takenIds: string[]; writtenRecords: unknown },
    ];
    expect(input.writtenRecords).toStrictEqual([
      { id: "SYM-W1", file: "w/1.ts", name: "w1" },
      { id: "SYM-W2", file: "", name: "w2" },
    ]);
    expect(input.takenIds).toEqual(["SYM-A", "SYM-W1", "SYM-W2"]);
  });

  test("records the working tree cannot read are none", async () => {
    h.world.inventory = [src()];
    h.set("extractSymbolsFromStagedFileAsync", async () => [
      { name: "a", reqLinks: [] },
    ]);
    spies.push(
      spyOn(impactManifest, "readImpactManifestResults").mockImplementation(
        () => {
          throw new Error("unreadable");
        },
      ),
    );
    await h.run();
    const [input] = h.calls.collectOwnerFindings?.[0] as [
      { writtenRecords: unknown },
    ];
    expect(input.writtenRecords).toStrictEqual([]);
  });

  test("an owner finding for a declaration with colliding records is dropped", async () => {
    withSymbols();
    const twin = (id: string) => ({
      entity: { id, type: "symbol", title: "rows", source: "src/a.ts" },
      relationships: [],
      sourceFile: "src/a.ts",
    });
    h.world.entities = [twin("SYM-1"), twin("SYM-2")];
    const colliding = { blocks: "commit", file: "src/a.ts", symbol: "rows" };
    const other = { blocks: "commit", file: "src/a.ts", symbol: "other" };
    const elsewhere = { blocks: "commit", file: "src/b.ts", symbol: "rows" };
    h.set("collectOwnerFindings", () => [colliding, other, elsewhere]);
    h.set("collectStagedKibiDiagnostics", () => [diagnostic(true)]);
    await h.run();
    expect(h.output().ownerFindings).toEqual([other, elsewhere]);
  });
});

describe("the firm-edit gate's readers", () => {
  beforeEach(() => tree({}));
  async function gateInput() {
    let input: Record<string, (...args: never[]) => unknown> = {};
    h.set("stagedFirmEditGateOptions", async (options) => {
      input = options;
      return options;
    });
    await h.run();
    return input;
  }

  test("only a renamed entry carries its old path", async () => {
    h.world.inventory = [
      src(),
      entry("src/new.ts", { oldPath: "src/old.ts", status: "R" }),
    ];
    const input = await gateInput();
    const unread = input.unreadFiles as unknown as Record<string, unknown>[];
    expect(unread).toStrictEqual([
      { path: "src/a.ts", status: "M", hunkRanges: [] },
      {
        path: "src/new.ts",
        oldPath: "src/old.ts",
        status: "R",
        hunkRanges: [],
      },
    ]);
    expect("oldPath" in (unread[0] ?? {})).toBe(false);
  });

  test("a base file the tree lacks has no declarations to extract", async () => {
    h.world.inventory = [src()];
    const extracted: string[] = [];
    h.set("extractSymbolsFromStagedFileAsync", async (file) => {
      extracted.push(file.path);
      return [{ name: "x", reqLinks: [] }];
    });
    const input = await gateInput();
    extracted.length = 0;
    h.world.git = () => {
      throw new Error("not in the tree");
    };
    const fromBase = input.extractBase as (file: unknown) => Promise<unknown>;
    expect(await fromBase({ path: "src/a.ts", status: "M" })).toEqual([]);
    expect(extracted).toEqual([]);
    h.world.git = (args) => `blob ${args[1]}`;
    expect(await fromBase({ path: "src/a.ts", status: "M" })).toEqual([
      { name: "x", reqLinks: [] },
    ]);
    expect(extracted).toEqual(["src/a.ts"]);
  });

  test("whitespace from git is no unstaged change", async () => {
    h.world.inventory = [src()];
    const input = await gateInput();
    const dirty = input.hasUnstagedChanges as (file: string) => boolean;
    h.world.git = () => "\n";
    expect(dirty("src/a.ts")).toBe(false);
    h.world.git = () => " src/a.ts\n";
    expect(dirty("src/a.ts")).toBe(true);
  });

  test("the assumptions come from the head tree", async () => {
    h.world.inventory = [src()];
    const read: unknown[][] = [];
    spies.push(
      spyOn(firmEditGate, "treeAssumptions").mockImplementation(
        (...args: unknown[]) => {
          read.push(args);
          return [{ marker: "assumption" }] as never;
        },
      ),
    );
    const input = await gateInput();
    h.world.git = (args) => `git ${args.join(" ")}`;
    const assumptions = (input.readAssumptions as () => unknown)();
    expect(assumptions).toEqual([{ marker: "assumption" }]);
    expect(read[0]?.[1]).toBe("HEAD");
    expect(
      (read[0]?.[0] as (args: string[]) => Buffer)(["show", "x"]).toString(),
    ).toBe("git show x");
  });

  test("the contradictions come from the head tree", async () => {
    h.world.inventory = [src()];
    const read: unknown[][] = [];
    spies.push(
      spyOn(firmEditGate, "treeCodeContradictions").mockImplementation(
        (...args: unknown[]) => {
          read.push(args);
          return [{ marker: "contradiction" }] as never;
        },
      ),
    );
    const input = await gateInput();
    h.world.git = (args) => `git ${args.join(" ")}`;
    const contradictions = (input.readContradictions as () => unknown)();
    expect(contradictions).toEqual([{ marker: "contradiction" }]);
    expect(read).toHaveLength(1);
    expect(read[0]?.[1]).toBe("HEAD");
    expect(
      (read[0]?.[0] as (args: string[]) => Buffer)(["show", "x"]).toString(),
    ).toBe("git show x");
  });

  test("a contradiction's commit is read in the workspace", async () => {
    h.world.inventory = [src()];
    const note = spyOn(codeDrift, "contradictedCodeNote").mockReturnValue(
      " (current behaviour from abc1234)",
    );
    spies.push(note);
    const input = await gateInput();
    const record = { requirementId: "REQ-1" };
    expect(
      (input.contradictedCodeNote as (value: unknown) => string)(record),
    ).toBe(" (current behaviour from abc1234)");
    expect(note.mock.calls).toEqual([[process.cwd(), record as never]]);
  });
});

describe("linked schema objects", () => {
  test("are judged over the captured trees, and their findings are the gate's", async () => {
    withSymbols();
    tree({});
    h.world.git = () => "";
    const changed = {
      sourceFile: "db/001.sql",
      symbol: "table a",
      requirementIds: ["REQ-1"],
    };
    const edited = () => true;
    const asked: Parameters<typeof schemaGate.judgeStagedSchemas>[0][] = [];
    const firm = spyOn(firmEditGate, "createFirmEditGateDiagnostics");
    const sibling = spyOn(
      siblingRules,
      "createSiblingRuleDiagnostics",
    ).mockImplementation(async () => []);
    const judge = spyOn(schemaGate, "judgeStagedSchemas").mockImplementation(
      async (input) => {
        asked.push(input);
        return {
          ...schemaGate.NO_SCHEMA_GATE,
          changed: [changed],
          notes: ["a schema note"],
          edited,
          hashOf: async () => "object",
          unstaged: new Set(["db/001.sql"]),
          diagnostics: () => [diagnostic(true) as never],
        };
      },
    );
    spies.push(firm, sibling, judge);
    expect(await h.run()).toBe(1);
    expect(h.output().messages as string[]).toContain("a schema note");
    expect(String(h.output().messages)).toContain("[ERROR block] M");
    expect(asked[0]?.workspaceRoot).toBe(process.cwd());
    expect(asked[0]?.snapshot.inventory).toEqual(h.world.inventory as never);
    expect(Array.isArray(asked[0]?.readBaseKnowledge())).toBe(true);
    const gated = firm.mock.calls[0]?.[0];
    expect(gated?.removedSymbols).toContainEqual(changed);
    expect(gated?.hasUnstagedChanges?.("db/001.sql")).toBe(true);
    expect(gated?.hasUnstagedChanges?.("db/002.sql")).toBe(false);
    const options = sibling.mock.calls[0]?.[0];
    expect(options?.edited).toBe(edited);
    // The harness hands siblingCodeReader's input through as the reader.
    const reader = options?.codeHash as unknown as {
      schema: schemaGate.SchemaGate;
    };
    expect(await reader.schema.hashOf("db/001.sql", "table a")).toBe("object");
    expect(options?.hasUnstagedChanges?.("db/001.sql")).toBe(true);
    expect(options?.hasUnstagedChanges?.("db/002.sql")).toBe(false);
  });
});
