/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.

/*
 * The commit gate for linked schema objects over real Git trees, with the stub
 * of ./stub.ts in the SQL plugin's place.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { FIRM_EDIT_REMOVED_CODE_HASH } from "@getkibi/agent-core/firm-edit-review";
import type { ExtractionResult } from "../../src/extractors/markdown.js";
import {
  NO_SCHEMA_GATE,
  definitionChange,
  judgeStagedSchemas,
} from "../../src/schema-objects/gate.js";
import {
  ENTRY,
  OTHER,
  commit,
  configure,
  git,
  installed,
  reader,
  reads,
  removeRepo,
  root,
  rows,
  setUpRepo,
  sha,
  write,
} from "./stub.js";

beforeEach(setUpRepo);
afterEach(removeRepo);

const record = (
  id: string,
  name: string,
  file = "db/001.sql",
  requirements = ["REQ-1"],
): ExtractionResult =>
  ({
    entity: { type: "symbol", id, title: name, status: "active" },
    relationships: requirements.map((to) => ({
      type: "implements",
      from: id,
      to,
    })),
    sourceFile: file,
  }) as unknown as ExtractionResult;

const requirement = (
  id: string,
  extra: Record<string, unknown> = {},
  supersedes?: string,
): ExtractionResult =>
  ({
    entity: { type: "req", id, title: id, status: "open", ...extra },
    relationships: supersedes
      ? [{ type: "supersedes", from: id, to: supersedes }]
      : [],
    sourceFile: `.kb/requirements/${id}.md`,
  }) as unknown as ExtractionResult;

const TABLE = record("SYM-t", "table a");

const inventoryOf = (listed: [string, ...string[]][]) =>
  listed.map(([status, ...paths]) => ({
    status: status.slice(0, 1) as "A",
    path: paths.at(-1) as string,
    ...(paths.length > 1 ? { oldPath: paths[0] as string } : {}),
    hunkRanges: [],
  })) as never[];

/** Judge what is staged against HEAD. */
async function judge(
  knowledge: ExtractionResult[] = [requirement("REQ-1"), TABLE],
  base: ExtractionResult[] = knowledge,
  readBothSides = false,
) {
  git("add", "-A");
  const listed = git("diff", "--cached", "--name-status", "-M")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t") as [string, ...string[]]);
  return judgeStagedSchemas({
    workspaceRoot: root,
    snapshot: {
      ...reader,
      baseTree: git("rev-parse", "HEAD^{tree}").trim(),
      headTree: git("write-tree").trim(),
      inventory: inventoryOf(listed),
    },
    knowledge,
    readBaseKnowledge: () => base,
    readBothSides,
  });
}

type Gate = Awaited<ReturnType<typeof judge>>;

const ids = (gate: Gate) => gate.diagnostics().map((each) => each.id);

const only = (gate: Gate) => {
  const [first, ...rest] = gate.diagnostics();
  expect(rest).toEqual([]);
  return first;
};

describe("what makes the gate read a schema", () => {
  test("nothing is read where no current requirement links an object", async () => {
    write("db/002.sql", "fail");
    for (const knowledge of [
      [requirement("REQ-1")],
      [requirement("REQ-1"), record("SYM-f", "expire", "src/a.ts")],
      [requirement("REQ-1"), record("SYM-f", "seed", "db/001.sql")],
      [requirement("REQ-1", { status: "deprecated" }), TABLE],
      [requirement("REQ-1"), requirement("REQ-2", {}, "REQ-1"), TABLE],
      [requirement("REQ-1"), record("SYM-t", "table a", "db/001.sql", [])],
      [requirement("REQ-1"), record("SYM-t", "table a", "loose/1.sql")],
    ])
      expect(await judge(knowledge)).toBe(NO_SCHEMA_GATE);
    expect(reads()).toEqual([]);
  });

  test("a change that cannot alter a linked schema loads nothing", async () => {
    rmSync(installed());
    write("src/a.ts", "export const a = 1;\n");
    write("README.md", "text\n");
    write(
      "package.json",
      readFileSync(path.join(root, "package.json"), "utf8"),
    );
    const gate = await judge();
    expect([gate.changed, gate.diagnostics()]).toEqual([[], []]);
    expect(gate.edited(TABLE)).toBe(false);
  });

  test("another database's migration alters no linked schema", async () => {
    configure([ENTRY, OTHER]);
    write("lite/001.sql", rows(["table z", "z"]));
    commit();
    write("lite/002.sql", rows(["table y", "y"]));
    write("db/notes.txt", "x\n");
    await judge();
    expect(reads()).toEqual([]);
  });

  test("a migration added where an exclude leaves it out reads nothing", async () => {
    configure([{ ...ENTRY, exclude: ["db/*.down.sql"] }]);
    commit();
    write("db/001.down.sql", "fail");
    await judge();
    expect(reads()).toEqual([]);
  });

  test("an added migration no entry runs is refused", async () => {
    write("other/1.sql", rows());
    const found = only(await judge());
    expect(found?.id).toBe("schema_snapshot_failed");
    expect(found?.message).toContain("other");
  });
});

describe("how a linked object is compared", () => {
  test("a changed definition is edited code of its requirements", async () => {
    write("db/002.sql", rows(["table a", "a(x, y)"]));
    const gate = await judge();
    expect(gate.changed).toEqual([
      {
        sourceFile: "db/001.sql",
        symbol: "table a",
        requirementIds: ["REQ-1"],
        codeHash: sha("a(x, y)"),
        change: 'changed by db/002.sql: before "a(x)", after "a(x, y)"',
      },
    ]);
    expect(gate.edited(TABLE)).toBe(true);
    expect(only(gate)).toEqual({
      id: "symbol_semantic_review_needed",
      severity: "warning",
      blocking: false,
      category: "symbol",
      files: ["db/001.sql"],
      docs: ["docs/plugin-development.md"],
      message:
        'The definition of table a changed, so review it against REQ-1: changed by db/002.sql: before "a(x)", after "a(x, y)"',
      suggestion:
        "Read the new definition against each requirement it implements.",
      evidence: { symbol: "table a" },
    });
    expect(await gate.hashOf("db/001.sql", "table a")).toBe(sha("a(x, y)"));
    expect(await gate.hashOf("src/a.ts", "a")).toBeUndefined();
    expect(await gate.hashOf("db/001.sql", "table b")).toBeUndefined();
    // Each tree is read once, however often the object is asked for.
    expect(reads()).toEqual([["db/001.sql", "db/002.sql"], ["db/001.sql"]]);
  });

  test("an object that keeps its definition passes, whatever else changed", async () => {
    write("db/002.sql", rows(["table b", "b(y)"]));
    const gate = await judge();
    expect([gate.changed, gate.diagnostics()]).toEqual([[], []]);
    // Appended migrations did not touch it: the base's are not run.
    expect(reads()).toEqual([["db/001.sql", "db/002.sql"]]);
  });

  test("a dropped object is removed code", async () => {
    write("db/002.sql", rows(["table a", null]));
    const gate = await judge();
    expect(gate.changed[0]).not.toHaveProperty("codeHash");
    expect(gate.changed[0]?.change).toBe(
      "no staged migration leaves it in the schema",
    );
    expect(await gate.hashOf("db/001.sql", "table a")).toBe(
      FIRM_EDIT_REMOVED_CODE_HASH,
    );
  });

  test("an object the base did not have is new code", async () => {
    write("db/002.sql", rows(["view v", "v"]));
    const view = record("SYM-v", "view v", "db/002.sql");
    const gate = await judge(
      [requirement("REQ-1"), view],
      [requirement("REQ-1")],
    );
    expect(gate.changed[0]?.change).toBe("made by db/002.sql");
  });

  test("a relink after a squash that keeps the object passes", async () => {
    write("db/100.sql", readFileSync(path.join(root, "db/001.sql"), "utf8"));
    rmSync(path.join(root, "db/001.sql"));
    const moved = record("SYM-t", "table a", "db/100.sql");
    const gate = await judge(
      [requirement("REQ-1"), moved],
      [requirement("REQ-1"), TABLE],
    );
    expect([gate.changed, gate.diagnostics()]).toEqual([[], []]);
    expect(reads()).toHaveLength(2);
  });

  test("a squash before the record is relinked is still judged", async () => {
    write("db/100.sql", rows(["table a", "a(z)"]));
    rmSync(path.join(root, "db/001.sql"));
    const gate = await judge();
    expect(gate.changed[0]?.codeHash).toBe(sha("a(z)"));
  });

  test("a record moved to another database's object is judged across both", async () => {
    configure([ENTRY, OTHER]);
    write("lite/001.sql", rows(["table a", "a(lite)"]));
    commit();
    const moved = record("SYM-t", "table a", "lite/001.sql");
    const gate = await judge(
      [requirement("REQ-1"), moved],
      [requirement("REQ-1"), TABLE],
    );
    expect(gate.changed[0]?.codeHash).toBe(sha("a(lite)"));
  });

  test("a file two entries run has the object judged in each", async () => {
    const both = [
      { files: ["common/*.sql", "db/*.sql"], dialect: "postgresql" },
      { files: ["common/*.sql", "lite/*.sql"], dialect: "postgresql" },
    ];
    configure(both);
    write("common/1.sql", rows(["table c", "c"]));
    write("lite/001.sql", rows());
    commit();
    const shared = record("SYM-c", "table c", "common/1.sql");
    const knowledge = [requirement("REQ-1"), shared];
    write("lite/002.sql", rows(["table c", "c2"]));
    const gate = await judge(knowledge);
    expect(gate.changed[0]?.codeHash).toBe(sha(JSON.stringify(["c", "c2"])));
    expect(gate.changed[0]?.change).toBe(
      'changed by lite/002.sql: before "c", after "c2"',
    );
    write("lite/002.sql", rows(["table c", null]));
    const dropped = (await judge(knowledge)).changed[0];
    expect(dropped?.codeHash).toBe(sha(JSON.stringify(["c", null])));
    expect(dropped?.change).toBe(
      "one entry's migrations no longer leave it in the schema",
    );
    rmSync(`${root}/lite/002.sql`);
    configure([{ ...both[0], exclude: ["lite/**"] }]);
    expect((await judge(knowledge)).changed[0]?.change).toBe(
      "other kibi.schemas entries run it now",
    );
  });

  test("a changed package.json that keeps every object passes", async () => {
    configure([{ ...ENTRY, exclude: ["db/*.down.sql"] }]);
    const gate = await judge();
    expect([gate.changed, gate.diagnostics()]).toEqual([[], []]);
    expect(reads()).toHaveLength(2);
  });

  test("the working tree and its package.json are not read", async () => {
    write("db/002.sql", rows(["table a", "a(staged)"]));
    git("add", "-A");
    write("db/002.sql", "fail");
    configure([]);
    const listed = judgeStagedSchemas({
      workspaceRoot: root,
      snapshot: {
        ...reader,
        baseTree: git("rev-parse", "HEAD^{tree}").trim(),
        headTree: git("write-tree").trim(),
        inventory: inventoryOf([["A", "db/002.sql"]]),
      },
      knowledge: [requirement("REQ-1"), TABLE],
      readBaseKnowledge: () => [TABLE],
    });
    const gate = await listed;
    expect(gate.changed[0]?.codeHash).toBe(sha("a(staged)"));
    expect([...gate.unstaged]).toEqual(["db/001.sql"]);
    expect(ids(gate)).toEqual(["symbol_semantic_review_needed"]);
  });
});

describe("the short way, for migrations appended to a run", () => {
  const view = record("SYM-b", "table b");
  const knowledge = [requirement("REQ-1"), TABLE, view];
  /** What is judged, and how many migration runs it took. */
  const judged = async (both: boolean) => {
    (globalThis as { gateReads?: unknown }).gateReads = [];
    const gate = await judge(knowledge, knowledge, both);
    return {
      found: [gate.changed, gate.diagnostics(), gate.notes],
      runs: reads().length,
    };
  };
  const cases: [string, () => void, number][] = [
    ["nothing linked touched", () => write("db/002.sql", rows()), 1],
    [
      "made again as it was",
      () => write("db/002.sql", rows(["table a", null], ["table a", "a(x)"])),
      2,
    ],
    ["changed", () => write("db/002.sql", rows(["table a", "a(y)"])), 2],
    ["dropped", () => write("db/002.sql", rows(["table b", null])), 2],
    [
      "appended before a base file",
      () => write("db/000.sql", rows(["table a", "a(w)"])),
      2,
    ],
    [
      "a base file edited",
      () => write("db/001.sql", rows(["table a", "a(x)"], ["table b", "b"])),
      2,
    ],
  ];

  for (const [name, change, runs] of cases)
    test(`agrees with the full way: ${name}`, async () => {
      change();
      const short = await judged(false);
      const full = await judged(true);
      expect(short.found).toEqual(full.found);
      expect([short.runs, full.runs]).toEqual([runs, 2]);
    });

  test("is not taken where the base's entry cannot be read", async () => {
    write("db/002.sql", rows());
    configure([{ files: ["db/001.sql", "db/002.sql"], dialect: "postgresql" }]);
    commit();
    git("rm", "-q", "db/002.sql");
    commit();
    write("db/002.sql", rows());
    const short = await judged(false);
    expect(short.found).toEqual((await judged(true)).found);
    expect(short.found[2]).toHaveLength(1);
  });

  test("is not taken where the base's entry reached into a submodule", async () => {
    configure([{ files: ["db/**"], dialect: "postgresql" }]);
    commit();
    const held = git("rev-parse", "HEAD").trim();
    git("update-index", "--add", "--cacheinfo", `160000,${held},db/vendor`);
    git("commit", "-qm", "a submodule");
    write("db/002.sql", rows());
    const short = await judged(false);
    expect(short.found).toEqual((await judged(true)).found);
    expect(short.found[2]).toEqual([expect.stringContaining("db/vendor")]);
  });
});

describe("what the gate refuses", () => {
  test("a missing plugin, with what to do in CI too", async () => {
    rmSync(installed());
    write("db/002.sql", rows(["table a", "a(y)"]));
    const two = record("SYM-b", "table b", "db/001.sql", ["REQ-1", "REQ-2"]);
    const gate = await judge([
      requirement("REQ-1"),
      requirement("REQ-2"),
      TABLE,
      two,
    ]);
    const found = only(gate);
    expect(found).toMatchObject({
      id: "schema_plugin_missing",
      severity: "error",
      blocking: true,
      category: "requirement",
      files: ["db/001.sql"],
      docs: ["docs/plugin-development.md"],
      suggestion:
        "Install and activate the plugin where this check runs (in CI, install the project's dependencies, with the plugin among them, before the check), then run it again.",
    });
    expect(found?.message).toStartWith("Kibi cannot read the schema: ");
    expect(found?.message).toEndWith(
      ". Linked objects: table a (REQ-1); table b (REQ-1, REQ-2).",
    );
    expect(gate.changed).toEqual([]);
    expect(await gate.hashOf("db/001.sql", "table a")).toBe("unread");
    // Asked again, the object is listed once.
    expect(only(gate)?.message).toBe(found?.message as string);
  });

  test("a plugin the change takes out still judges what the base had it judge", async () => {
    configure([ENTRY], []);
    write("db/002.sql", rows(["table a", "a(y)"]));
    expect((await judge()).changed).toHaveLength(1);
  });

  test("a plugin the change brings in judges it", async () => {
    configure([ENTRY], []);
    commit();
    configure();
    write("db/002.sql", rows(["table a", "a(y)"]));
    expect((await judge()).changed).toHaveLength(1);
  });

  test("migrations that do not run, naming those Git ignores", async () => {
    write("db/local_9.sql", "");
    write("local_seed.sql", "");
    write("db/002.sql", "fail here");
    const found = only(await judge());
    expect(found?.id).toBe("schema_snapshot_failed");
    expect(found?.message).toContain(
      "The staged migrations cannot be read or run: ",
    );
    expect(found?.message).toContain("fail here");
    expect(found?.message).toContain(
      " db/local_9.sql is ignored by Git, so a commit can't be judged with it.",
    );
    expect(found?.message).not.toContain("local_seed.sql");
    expect(found?.suggestion).toBe(
      "Fix the migration or the kibi.schemas entry the message names, stage it, then run the check again.",
    );
  });

  test("a package.json that cannot be read", async () => {
    write("package.json", "{");
    const found = only(await judge());
    expect(found?.id).toBe("schema_snapshot_failed");
    expect(found?.message).toContain(
      "The staged migrations cannot be read: package.json cannot be read: ",
    );
  });

  test("an entry that no longer runs the record's migration", async () => {
    configure([{ ...ENTRY, exclude: ["db/001.sql"] }]);
    const found = only(await judge());
    expect(found?.message).toBe(
      "No kibi.schemas entry runs db/001.sql, the migration of table a. Linked objects: table a (REQ-1).",
    );
    expect(found?.id).toBe("schema_entry_missing");
    expect(found?.suggestion).toStartWith("Restore the entry, or ");
  });

  test("a configuration neither side can read never passes a migration", async () => {
    write("package.json", "{");
    commit();
    write("db/002.sql", rows());
    expect(ids(await judge())).toEqual(["schema_snapshot_failed"]);
  });

  test("nor does it hold up other files", async () => {
    write("package.json", "{");
    commit();
    write("src/a.ts", "a\n");
    expect(ids(await judge())).toEqual([]);
    expect(reads()).toEqual([]);
  });

  test("a removed package.json leaves no entry", async () => {
    rmSync(path.join(root, "package.json"));
    expect(ids(await judge())).toEqual(["schema_entry_missing"]);
  });
});

describe("a base that cannot be read", () => {
  test("leaves every linked object to review, so a repair can be committed", async () => {
    write("db/002.sql", "fail at the base");
    commit();
    rmSync(path.join(root, "db/002.sql"));
    const gate = await judge();
    expect(gate.changed[0]?.codeHash).toBe(sha("a(x)"));
    expect(gate.changed[0]?.change).toBe("made by db/001.sql");
    expect(ids(gate)).toEqual(["symbol_semantic_review_needed"]);
    expect(gate.notes).toEqual([
      expect.stringMatching(
        /^The migrations before this change cannot be read \(.*fail at the base.*\), so each linked object of their schema is reviewed as changed\.$/s,
      ),
    ]);
  });

  test("so does a base package.json that cannot be read", async () => {
    write("package.json", "{");
    commit();
    configure();
    const gate = await judge();
    expect(gate.changed).toHaveLength(1);
    expect(gate.notes.join()).toContain("package.json cannot be read");
  });
});

describe("which records and paths count", () => {
  test("only a symbol that implements a current requirement links an object", async () => {
    write("db/002.sql", rows(["table a", "a(y)"]));
    const covered = record("SYM-t", "table a");
    const none = await judge([
      requirement("REQ-1"),
      {
        ...covered,
        entity: { ...covered.entity, type: "test" },
      } as ExtractionResult,
      {
        ...covered,
        relationships: [{ type: "covered_by", from: "SYM-t", to: "REQ-1" }],
      } as unknown as ExtractionResult,
    ]);
    expect(none).toBe(NO_SCHEMA_GATE);
  });

  test("an added or renamed migration no entry runs is refused, an edited one not", async () => {
    write("loose/1.sql", rows(["table z", "z"]));
    commit();
    configure([{ ...ENTRY, exclude: ["db/*.down.sql"] }]);
    commit();
    const refused = async () => ids(await judge());
    write("loose/1.sql", rows(["table z", "zz"]));
    expect(await refused()).toEqual([]);
    write("notes.sqlx", "x\n");
    expect(await refused()).toEqual([]);
    git("mv", "loose/1.sql", "loose/2.sql");
    expect(await refused()).toEqual(["schema_snapshot_failed"]);
    git("reset", "-q", "--hard");
    write("db/002.sql", rows());
    write("other/1.sql", rows());
    expect(await refused()).toEqual(["schema_snapshot_failed"]);
  });

  test("a copied migration counts as added", async () => {
    write("other/1.sql", rows());
    git("add", "-A");
    const gate = await judgeStagedSchemas({
      workspaceRoot: root,
      snapshot: {
        ...reader,
        baseTree: git("rev-parse", "HEAD^{tree}").trim(),
        headTree: git("write-tree").trim(),
        inventory: inventoryOf([["C100", "db/001.sql", "other/1.sql"]]),
      },
      knowledge: [requirement("REQ-1"), TABLE],
      readBaseKnowledge: () => [TABLE],
    });
    expect(ids(gate)).toEqual(["schema_snapshot_failed"]);
  });

  test("the old name of a renamed migration still counts", async () => {
    write("db/002.sql", rows(["table a", "a(y)"]));
    commit();
    git("mv", "db/002.sql", "db/002.txt");
    expect((await judge()).changed[0]?.codeHash).toBe(sha("a(x)"));
  });

  test("a copy or a rename to where no entry runs it counts as added", async () => {
    write("loose/1.sql", rows());
    configure([{ ...ENTRY, exclude: ["loose/1.sql"] }]);
    commit();
    write("loose/2.sql", rows());
    git("add", "-A");
    const found = async (status: string) =>
      ids(
        await judgeStagedSchemas({
          workspaceRoot: root,
          snapshot: {
            ...reader,
            baseTree: git("rev-parse", "HEAD^{tree}").trim(),
            headTree: git("write-tree").trim(),
            inventory: inventoryOf([[status, "loose/1.sql", "loose/2.sql"]]),
          },
          knowledge: [requirement("REQ-1"), TABLE],
          readBaseKnowledge: () => [TABLE],
        }),
      );
    expect(await found("C100")).toEqual(["schema_snapshot_failed"]);
    expect(await found("R100")).toEqual(["schema_snapshot_failed"]);
    expect(await found("M")).toEqual([]);
  });

  test("a file that only starts like a migration is none", async () => {
    write("package.json", "{");
    write("db/001.sqlx", "x\n");
    commit();
    write("db/001.sqlx", "y\n");
    expect(ids(await judge())).toEqual([]);
  });

  test("a file left out of one of two entries leaves the record unstaged", async () => {
    configure([
      { files: ["common/*.sql", "db/*.sql"], dialect: "postgresql" },
      { files: ["common/*.sql", "lite/*.sql"], dialect: "postgresql" },
    ]);
    write("common/1.sql", rows(["table c", "c"]));
    write("lite/001.sql", rows());
    commit();
    write("lite/001.sql", rows(["table z", "z"]));
    const shared = record("SYM-c", "table c", "common/1.sql");
    const gate = await judgeStagedSchemas({
      workspaceRoot: root,
      snapshot: {
        ...reader,
        baseTree: git("rev-parse", "HEAD^{tree}").trim(),
        headTree: git("write-tree").trim(),
        inventory: [],
      },
      knowledge: [requirement("REQ-1"), shared],
      readBaseKnowledge: () => [shared],
    });
    expect([...gate.unstaged]).toEqual(["common/1.sql"]);
  });

  test("a staged file an entry takes counts, whatever its name", async () => {
    configure([{ ...ENTRY, files: ["db/*.sql", "db/*.ddl"] }]);
    write("db/002.ddl", rows());
    commit();
    write("db/002.ddl", rows(["table a", "a(y)"]));
    const gate = await judge();
    expect(gate.diagnostics().length + reads().length).toBeGreaterThan(0);
  });

  test("with no configuration to ask, only a .sql file is a migration", async () => {
    write("package.json", "{");
    write("db/002.ddl", rows());
    commit();
    write("db/002.ddl", rows(["table a", "a(y)"]));
    expect(ids(await judge())).toEqual([]);
  });

  test("two objects of one entry take no more reads of Git than one", async () => {
    write("db/002.sql", rows());
    git("add", "-A");
    const count = async (knowledge: ExtractionResult[]) => {
      let asked = 0;
      await judgeStagedSchemas({
        workspaceRoot: root,
        snapshot: {
          ...reader,
          readGit: (args) => {
            asked += 1;
            return reader.readGit(args);
          },
          baseTree: git("rev-parse", "HEAD^{tree}").trim(),
          headTree: git("write-tree").trim(),
          inventory: inventoryOf([["A", "db/002.sql"]]),
        },
        knowledge: [requirement("REQ-1"), ...knowledge],
        readBaseKnowledge: () => knowledge,
      });
      return asked;
    };
    expect(await count([TABLE, record("SYM-b", "table b")])).toBe(
      await count([TABLE]),
    );
  });

  test("a changed list of plugins reads the schema again", async () => {
    configure([ENTRY], []);
    await judge();
    expect(reads()).not.toEqual([]);
  });

  test("a configuration one side cannot read keeps records no entry runs", async () => {
    const loose = record("SYM-t", "table a", "loose/1.sql");
    const knowledge = [requirement("REQ-1"), loose];
    write("package.json", "{");
    write("db/001.sql", rows(["table a", "a(y)"]));
    expect(ids(await judge(knowledge))).toEqual(["schema_snapshot_failed"]);
    commit();
    configure();
    write("db/001.sql", rows(["table a", "a(z)"]));
    expect(ids(await judge(knowledge))).toEqual(["schema_entry_missing"]);
  });

  test("an edited migration counts where neither configuration reads", async () => {
    write("package.json", "{");
    commit();
    write("db/001.sql", rows());
    expect(ids(await judge())).toEqual(["schema_snapshot_failed"]);
  });

  test("files of refusals are listed in order, and ignored ones one by one", async () => {
    write("db/000.sql", rows(["view v", "v"]));
    commit();
    write("db/local_8.sql", "");
    write("db/local_9.sql", "");
    write("db/002.sql", "fail");
    const view = record("SYM-v", "view v", "db/000.sql");
    const found = only(await judge([requirement("REQ-1"), TABLE, view]));
    expect(found?.files).toEqual(["db/000.sql", "db/001.sql"]);
    expect(found?.message).toContain(
      " db/local_8.sql is ignored by Git, so a commit can't be judged with it. db/local_9.sql is ignored",
    );
  });

  test("a warning names every requirement of the object", async () => {
    write("db/002.sql", rows(["table a", "a(y)"]));
    const gate = await judge([
      requirement("REQ-1"),
      requirement("REQ-2"),
      record("SYM-t", "table a", "db/001.sql", ["REQ-1", "REQ-2"]),
    ]);
    expect(only(gate)?.message).toContain("against REQ-1, REQ-2: ");
  });

  test("the change is told by the entry that has the object", async () => {
    const both = [
      { files: ["common/*.sql", "db/*.sql"], dialect: "postgresql" as const },
      { files: ["common/*.sql", "lite/*.sql"], dialect: "postgresql" as const },
    ];
    configure(both);
    write("common/1.sql", rows());
    write("lite/001.sql", rows(["table c", "c"]));
    commit();
    const shared = record("SYM-c", "table c", "common/1.sql");
    write("lite/002.sql", rows(["table c", "c2"]));
    const gate = await judge([requirement("REQ-1"), shared]);
    expect(gate.changed[0]?.change).toBe(
      'changed by lite/002.sql: before "c", after "c2"',
    );
  });

  test("asks nothing of the empty name that ends a list from Git", async () => {
    // A `**` pattern would walk up and down for it, for half a minute.
    configure([{ ...ENTRY, files: ["db/**"] }]);
    commit();
    const started = Date.now();
    const gate = await judge();
    expect([...gate.unstaged]).toEqual([]);
    expect(Date.now() - started).toBeLessThan(10_000);
  }, 60_000);

  test("only a schema with a migration left out is unstaged", async () => {
    configure([ENTRY, OTHER]);
    write("lite/001.sql", rows(["table z", "z"]));
    write("README.md", "x\n");
    commit();
    const other = record("SYM-z", "table z", "lite/001.sql");
    const knowledge = [requirement("REQ-1"), TABLE, other];
    write("db/002.sql", rows(["table b", "b(y)"]));
    git("add", "-A");
    write("README.md", "y\n");
    write("db/001.sql", "fail");
    const gate = await judgeStagedSchemas({
      workspaceRoot: root,
      snapshot: {
        ...reader,
        baseTree: git("rev-parse", "HEAD^{tree}").trim(),
        headTree: git("write-tree").trim(),
        inventory: inventoryOf([["A", "db/002.sql"]]),
      },
      knowledge,
      readBaseKnowledge: () => knowledge,
    });
    expect([...gate.unstaged]).toEqual(["db/001.sql"]);
    expect(await gate.hashOf("db/001.sql", "table b")).toBeUndefined();
    expect(await gate.hashOf("src/a.ts", "table a")).toBeUndefined();
  });

  test("a definition is flattened and cut only past its length", () => {
    expect(definitionChange("  a  ", "b\n")).toBe('before "a", after "b"');
    const same = "x".repeat(100);
    expect(definitionChange(same, same)).toBe(
      `before "...${"x".repeat(40)}", after "...${"x".repeat(40)}"`,
    );
    const whole = "y".repeat(159);
    expect(definitionChange(`a${whole}`, `b${whole}`)).toBe(
      `before "a${whole}", after "b${whole}"`,
    );
  });
});

describe("what the other gates are handed", () => {
  test("a gate that reads nothing claims no record", async () => {
    expect(await NO_SCHEMA_GATE.hashOf("a.sql", "table a")).toBeUndefined();
    expect(NO_SCHEMA_GATE.edited(TABLE)).toBeUndefined();
    expect(NO_SCHEMA_GATE.diagnostics()).toEqual([]);
  });

  test("a long definition is shown around where it first differs", () => {
    const long = "x".repeat(300);
    const shown = definitionChange(`${long}a`, `${long}b`);
    expect(shown).toBe(
      `before "...${"x".repeat(40)}a", after "...${"x".repeat(40)}b"`,
    );
    expect(definitionChange(`a\n  ${long}`, `b ${long}`)).toBe(
      `before "a ${"x".repeat(158)}...", after "b ${"x".repeat(158)}..."`,
    );
  });
});
