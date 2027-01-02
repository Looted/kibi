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
import { mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import path from "node:path";
import { FIRM_EDIT_REMOVED_CODE_HASH } from "@getkibi/agent-core/firm-edit-review";
import type { ExtractionResult } from "../../src/extractors/markdown.js";
import { createFirmEditGateDiagnostics } from "../../src/public/impact/firm-edit-gate.js";
import { stagedFirmEditGateOptions } from "../../src/public/impact/firm-edit-staged.js";
import {
  createSiblingRuleDiagnostics,
  siblingCodeReader,
  siblingReviewPath,
} from "../../src/public/impact/sibling-rules.js";
import {
  NO_SCHEMA_GATE,
  definitionChange,
  judgeStagedSchemas,
  mergesSchemas,
  withSchemaChanges,
} from "../../src/schema-objects/gate.js";
import { captureStagedSnapshot } from "../../src/traceability/git-change-snapshot.js";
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

const REQ = requirement("REQ-1");
/** Two schemas that both run common/. */
const SHARED = ["db", "lite"].map((own) => ({
  files: ["common/*.sql", `${own}/*.sql`],
  dialect: "postgresql" as const,
}));
const TABLE = record("SYM-t", "table a");

const inventoryOf = (listed: [string, ...string[]][]) =>
  listed.map(([status, ...paths]) => ({
    status: status.slice(0, 1) as "A",
    path: paths.at(-1) as string,
    ...(paths.length > 1 ? { oldPath: paths[0] as string } : {}),
    hunkRanges: [],
  })) as never[];

/** Judge a listed change of the index against HEAD. */
const listedGate = (
  inventory: [string, ...string[]][],
  knowledge: ExtractionResult[] = [REQ, TABLE],
  base: ExtractionResult[] = knowledge,
  snapshot: Partial<Parameters<typeof judgeStagedSchemas>[0]["snapshot"]> = {},
  readBothSides = false,
) =>
  judgeStagedSchemas({
    workspaceRoot: root,
    snapshot: {
      ...reader,
      baseTree: git("rev-parse", "HEAD^{tree}").trim(),
      headTree: git("write-tree").trim(),
      inventory: inventoryOf(inventory),
      ...snapshot,
    },
    knowledge,
    readBaseKnowledge: () => base,
    readBothSides,
  });

/** Judge what is staged against HEAD. */
async function judge(
  knowledge?: ExtractionResult[],
  base?: ExtractionResult[],
  readBothSides?: boolean,
) {
  git("add", "-A");
  const listed = git("diff", "--cached", "--name-status", "-M")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t") as [string, ...string[]]);
  return listedGate(listed, knowledge, base, {}, readBothSides);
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
      [REQ],
      [REQ, record("SYM-f", "expire", "src/a.ts")],
      [REQ, record("SYM-f", "seed", "db/001.sql")],
      [requirement("REQ-1", { status: "deprecated" }), TABLE],
      [REQ, requirement("REQ-2", {}, "REQ-1"), TABLE],
      [REQ, record("SYM-t", "table a", "db/001.sql", [])],
      [REQ, record("SYM-t", "table a", "loose/1.sql")],
    ])
      expect(await judge(knowledge)).toBe(NO_SCHEMA_GATE);
    expect(reads()).toEqual([]);
    const unasked = (knowledge: ExtractionResult[]) =>
      judgeStagedSchemas({
        workspaceRoot: root,
        snapshot: {} as never,
        knowledge,
        readBaseKnowledge: () => expect.unreachable(),
      });
    expect(await unasked([REQ])).toBe(NO_SCHEMA_GATE);
    process.env.KIBI_KB_DEPENDENCY = "dependency";
    expect(await unasked([TABLE, REQ])).toBe(NO_SCHEMA_GATE);
    process.env.KIBI_KB_DEPENDENCY = "";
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
    const gate = await judge([REQ, view], [REQ]);
    expect(gate.changed[0]?.change).toBe("made by db/002.sql");
  });

  test("a relink after a squash that keeps the object passes", async () => {
    write("db/100.sql", readFileSync(path.join(root, "db/001.sql"), "utf8"));
    rmSync(path.join(root, "db/001.sql"));
    const moved = record("SYM-t", "table a", "db/100.sql");
    const gate = await judge([REQ, moved], [REQ, TABLE]);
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
    const gate = await judge([REQ, moved], [REQ, TABLE]);
    expect(gate.changed[0]?.codeHash).toBe(sha("a(lite)"));
  });

  test("a file two entries run has the object judged in each", async () => {
    configure(SHARED);
    write("common/1.sql", rows(["table c", "c"]));
    write("lite/001.sql", rows());
    commit();
    const shared = record("SYM-c", "table c", "common/1.sql");
    const knowledge = [REQ, shared];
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
    configure([{ ...SHARED[0], exclude: ["lite/**"] }]);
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
    const gate = await listedGate([["A", "db/002.sql"]]);
    expect(gate.changed[0]?.codeHash).toBe(sha("a(staged)"));
    expect([...gate.unstaged]).toEqual(["db/001.sql"]);
    expect(ids(gate)).toEqual(["symbol_semantic_review_needed"]);
  });
});

describe("the short way, for migrations appended to a run", () => {
  const view = record("SYM-b", "table b");
  const knowledge = [REQ, TABLE, view];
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
    const gate = await judge([REQ, requirement("REQ-2"), TABLE, two]);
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
    expect(only(gate)?.message).toBe(found?.message as string);
  });

  test("migrations that do not run, naming those Git ignores", async () => {
    write("db/000.sql", rows(["view v", "v"]));
    commit();
    write("db/local_8.sql", "");
    write("db/local_9.sql", "");
    write("local_seed.sql", "");
    write("db/002.sql", "fail here");
    const view = record("SYM-v", "view v", "db/000.sql");
    const found = only(await judge([REQ, TABLE, view]));
    expect(found?.files).toEqual(["db/000.sql", "db/001.sql"]);
    expect(found?.id).toBe("schema_snapshot_failed");
    expect(found?.message).toContain(
      "The staged migrations cannot be read or run: ",
    );
    expect(found?.message).toContain("fail here");
    expect(found?.message).toContain(
      " db/local_8.sql is ignored by Git, so a commit can't be judged with it. db/local_9.sql is ignored",
    );
    expect(found?.message).not.toContain("local_seed.sql");
    expect(found?.suggestion).toBe(
      "Fix the migration or the kibi.schemas entry the message names, stage it, then run the check again.",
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

  for (const [name, committed, staged] of [
    ["takes out still judges what the base had it judge", undefined, []],
    ["brings in judges it", [], undefined],
  ] as const)
    test(`a plugin the change ${name}`, async () => {
      if (committed) {
        configure([ENTRY], [...committed]);
        commit();
        configure();
      } else configure([ENTRY], [...staged]);
      write("db/002.sql", rows(["table a", "a(y)"]));
      expect((await judge()).changed).toHaveLength(1);
    });

  const broken = () => write("package.json", "{");
  const put =
    (file: string, content = rows()) =>
    () =>
      write(file, content);
  const drop = () => rmSync(path.join(root, "package.json"));
  const sqlx = [broken, put("db/001.sqlx", "x\n")];
  const ddl = [broken, put("db/002.ddl")];
  const moved = put("db/002.ddl", rows(["table a", "a(y)"]));
  const no: ReturnType<typeof ids> = ["schema_snapshot_failed"];
  type Changes = (() => void)[];
  const unread: [string, Changes, Changes, typeof no][] = [
    ["an unreadable package.json", [], [broken], no],
    ["a removed package.json", [], [drop], ["schema_entry_missing"]],
    ["a new migration, unread twice", [broken], [put("db/002.sql")], no],
    ["an edited one, unread twice", [broken], [put("db/001.sql")], no],
    ["other files", [broken], [put("src/a.ts", "a\n")], []],
    ["a name like a migration's", sqlx, [put("db/001.sqlx", "y\n")], []],
    ["any but .sql, with nothing to ask", ddl, [moved], []],
  ];
  for (const [name, committed, staged, found] of unread)
    test(`judges ${name}`, async () => {
      for (const change of committed) change();
      commit();
      for (const change of staged) change();
      const gate = await judge();
      expect(ids(gate)).toEqual(found);
      if (found[0] === "schema_snapshot_failed")
        expect(gate.diagnostics()[0]?.message).toContain(
          "package.json cannot be read: ",
        );
      if (found.length === 0) expect(reads()).toEqual([]);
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
      REQ,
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
    write("other/1.sql", rows());
    write("loose/2.sql", rows());
    git("add", "-A");
    const found = async (status: string, from: string, to: string) =>
      ids(await listedGate([[status, from, to]]));
    const refused: ReturnType<typeof ids> = ["schema_snapshot_failed"];
    expect(await found("C100", "db/001.sql", "other/1.sql")).toEqual(refused);
    expect(await found("C100", "loose/1.sql", "loose/2.sql")).toEqual(refused);
    expect(await found("R100", "loose/1.sql", "loose/2.sql")).toEqual(refused);
    expect(await found("M", "loose/1.sql", "loose/2.sql")).toEqual([]);
  });

  test("a file left out of one of two entries leaves the record unstaged", async () => {
    configure(SHARED);
    write("common/1.sql", rows(["table c", "c"]));
    write("lite/001.sql", rows());
    commit();
    write("lite/001.sql", rows(["table z", "z"]));
    const shared = record("SYM-c", "table c", "common/1.sql");
    const gate = await listedGate([], [REQ, shared]);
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

  test("two objects of one entry take no more reads of Git than one", async () => {
    write("db/002.sql", rows());
    git("add", "-A");
    const count = async (knowledge: ExtractionResult[]) => {
      let asked = 0;
      await listedGate([["A", "db/002.sql"]], [REQ, ...knowledge], knowledge, {
        readGit: (args) => {
          asked += 1;
          return reader.readGit(args);
        },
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
    const knowledge = [REQ, loose];
    write("package.json", "{");
    write("db/001.sql", rows(["table a", "a(y)"]));
    expect(ids(await judge(knowledge))).toEqual(["schema_snapshot_failed"]);
    commit();
    configure();
    write("db/001.sql", rows(["table a", "a(z)"]));
    expect(ids(await judge(knowledge))).toEqual(["schema_entry_missing"]);
  });

  test("a warning names every requirement of the object", async () => {
    write("db/002.sql", rows(["table a", "a(y)"]));
    const gate = await judge([
      REQ,
      requirement("REQ-2"),
      record("SYM-t", "table a", "db/001.sql", ["REQ-1", "REQ-2"]),
    ]);
    expect(only(gate)?.message).toContain("against REQ-1, REQ-2: ");
  });

  test("the change is told by the entry that has the object", async () => {
    configure(SHARED);
    write("common/1.sql", rows());
    write("lite/001.sql", rows(["table c", "c"]));
    commit();
    const shared = record("SYM-c", "table c", "common/1.sql");
    write("lite/002.sql", rows(["table c", "c2"]));
    const gate = await judge([REQ, shared]);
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
    const knowledge = [REQ, TABLE, other];
    write("db/002.sql", rows(["table b", "b(y)"]));
    git("add", "-A");
    write("README.md", "y\n");
    write("db/001.sql", "fail");
    const gate = await listedGate([["A", "db/002.sql"]], knowledge);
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

describe("a migration reached through links", () => {
  const made = (definition: string) => rows(["table a", definition]);
  const L = "db/5.sql";
  const x = "shared/x.sql";
  const txt = "shared/x.txt";
  const read = sha("a(z)");
  const repoint = () => {
    rmSync(path.join(root, "m/mid"));
    symlinkSync("../shared/z.sql", path.join(root, "m/mid"));
  };
  type Links = Record<string, string>;
  const cases: [string, string, Links, string | undefined, string?][] = [
    ["a file", "db/*.sql", { [L]: `../${x}` }, x],
    ["any name", "db/**", { [L]: `../${txt}` }, txt],
    ["a folder", "db/*.sql", { [L]: "../m/x.sql", m: "shared" }, x],
    [
      "a new way",
      "db/*.sql",
      { [L]: "../m/mid", "m/mid": `../${x}` },
      undefined,
    ],
    ["refusal", "db/**", { "db/m": "../shared" }, x, "schema_snapshot_failed"],
  ];

  for (const [name, files, links, edited, found = read] of cases)
    test(`is read for ${name}`, async () => {
      const entry = { ...ENTRY, files: ["db/001.sql", files] };
      configure([{ ...entry, exclude: ["shared/**"] }]);
      for (const file of [x, txt]) write(file, made("a(y)"));
      write("shared/z.sql", made("a(z)"));
      for (const [link, to] of Object.entries(links)) {
        mkdirSync(path.dirname(path.join(root, link)), { recursive: true });
        symlinkSync(to, path.join(root, link));
      }
      commit();
      write("a.md", "x\n");
      expect([(await judge()).changed, reads()]).toEqual([[], []]);
      if (edited === undefined) repoint();
      else write(edited, made("a(z)"));
      const gate = await judge();
      expect(gate.changed[0]?.codeHash ?? ids(gate)[0]).toBe(found);
      for (const file of [x, txt, "shared/z.sql"])
        write(file, made("left out"));
      expect([...(await listedGate([])).unstaged]).toEqual(["db/001.sql"]);
    });
});

describe("a merge", () => {
  /** Merge what `theirs` writes into what `ours` writes, without committing. */
  function merge(ours: () => void, theirs: () => void): void {
    git("checkout", "-qb", "theirs");
    theirs();
    commit();
    git("checkout", "-q", "-");
    ours();
    commit();
    git("merge", "-q", "--no-commit", "--no-ff", "theirs");
  }
  const merged = async (): Promise<unknown[]> => {
    const snapshot = captureStagedSnapshot(root);
    const gate = await judgeStagedSchemas({
      workspaceRoot: root,
      snapshot,
      knowledge: [REQ, TABLE],
      readBaseKnowledge: () => [TABLE],
    });
    return [
      mergesSchemas(snapshot),
      gate.changed.map((each) => each.codeHash),
      ids(gate),
      gate.notes.length,
    ];
  };
  const add = (file: string, name: string, definition: string | null) => () =>
    write(file, rows([name, definition]));
  const review = "symbol_semantic_review_needed";
  const readme = () => write("README.md", "x\n");
  const a = (file: string, d: string) => add(`db/${file}.sql`, "table a", d);
  const b = (file: string, d: string | null) =>
    add(`db/${file}.sql`, "table b", d);
  // The record's file is run by a second entry, which no side changes.
  const two = [ENTRY, { ...ENTRY, files: ["db/001.sql"] }];
  const each = (first: string) => sha(JSON.stringify([first, "a(x)"]));
  const made = each("a(x)+ours+theirs");
  const ddl = [{ ...ENTRY, files: ["db/*.sql", "db/*.ddl"] }, ...two.slice(1)];
  const cases: [string, () => void, () => void, unknown[]][] = [
    ["of one schema change", readme, a("003", "y"), [false, [], [], 0]],
    ["as a parent has it", b("002", "y"), a("003", "y"), [true, [], [], 0]],
    [
      "that makes what no parent has",
      a("002", "+ours"),
      a("003", "+theirs"),
      [true, [made], [review], 0],
    ],
    [
      "whose schema does not run",
      b("002", null),
      b("003", "+theirs"),
      [true, [], ["schema_snapshot_failed"], 0],
    ],
    [
      "by the entries alone on one side",
      () => configure(ddl),
      a("003", "+theirs"),
      [true, [each("a(x)+theirs+late")], [review], 0],
    ],
  ];

  for (const [name, ours, theirs, found] of cases)
    test(`is judged ${name}`, async () => {
      configure(two);
      write("db/9.ddl", rows(["table a", "+late"]));
      commit();
      merge(ours, theirs);
      expect(await merged()).toEqual(found);
    });

  for (const [name, definition, found] of [
    ["passes where it repairs one parent", "a(x)", [true, [], [], 0]],
    ["is reviewed past a parent that does not run", "+2", null],
  ] as [string, string, unknown[] | null][])
    test(name, async () => {
      merge(
        () => write("db/002.sql", "fail"),
        add("db/003.sql", "table a", definition),
      );
      rmSync(path.join(root, "db/002.sql"));
      write("db/004.sql", rows(["table a", found ? definition : "+3"]));
      git("add", "-A");
      expect(await merged()).toEqual(
        found ?? [true, [sha("a(x)+2+3")], [review], 1],
      );
    });

  test("of unrelated histories has every file of both", () => {
    const headTree = git("write-tree").trim();
    const incoming = [{ commit: "", tree: headTree }];
    const mergeSides = { headTree, incoming };
    expect(mergesSchemas({ ...reader, headTree, mergeSides })).toBe(true);
    expect(mergesSchemas({ ...reader, headTree })).toBe(false);
    write("package.json", "{}");
    git("add", "-A");
    const bare = { ...reader, headTree: git("write-tree").trim(), mergeSides };
    expect(mergesSchemas(bare)).toBe(false);
  });
});

describe("what the other gates are handed", () => {
  test("a gate that reads nothing claims no record", async () => {
    expect(await NO_SCHEMA_GATE.hashOf("a.sql", "table a")).toBeUndefined();
    expect(NO_SCHEMA_GATE.edited(TABLE)).toBeUndefined();
    expect(NO_SCHEMA_GATE.diagnostics()).toEqual([]);
    expect(NO_SCHEMA_GATE.notes).toEqual([]);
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

const STATEMENT = "Every write route records who asked.";

const entity = (id: string, type: string, extra: object = {}) => ({
  id,
  type,
  title: id,
  status: "active",
  created_at: "",
  updated_at: "",
  source: `.kb/${type}/${id}.md`,
  ...extra,
});

const linking = (links: string[]): ExtractionResult => ({
  entity: { ...entity("SYM-a", "symbol"), title: "table a" },
  sourceFile: "db/001.sql",
  relationships: links.map((to) => ({
    type: to.startsWith("REQ-") ? "implements" : "covered_by",
    from: "SYM-a",
    to,
  })),
});

describe("what the file-level gates leave to the schema gate", () => {
  const base = linking(["REQ-firm"]);

  const change = {
    sourceFile: "db/001.sql",
    symbol: "table a",
    requirementIds: ["REQ-firm"],
  };

  /** The gate's options of a change that holds no declaration at all. */
  const options = (changed: (typeof change)[], unstaged: string[] = []) =>
    stagedFirmEditGateOptions({
      sourceFiles: [],
      unreadFiles: [{ path: "db/001.sql", status: "D", hunkRanges: [] }],
      extractAll: async () => [],
      extractBase: async () => [],
      changedPaths: new Set(["db/001.sql"]),
      knowledge: [base],
      readBaseKnowledge: () => [base],
      readChanged: () => undefined,
      readBase: () => undefined,
      readContent: () => undefined,
      readReceipt: () => undefined,
      hasUnstagedChanges: (file) => file === "src/a.ts",
    }).then((read) =>
      withSchemaChanges(
        { ...NO_SCHEMA_GATE, changed, unstaged: new Set(unstaged) },
        read,
      ),
    );

  test("changed objects are edited code, and unread migrations unstaged", async () => {
    const judged = await options([change], ["db/001.sql"]);
    expect(judged.removedSymbols).toEqual([change]);
    expect(
      ["src/a.ts", "db/001.sql", "x"].map((file) =>
        judged.hasUnstagedChanges?.(file),
      ),
    ).toEqual([true, true, false]);
    // Options that say nothing of either take the gate's.
    const bare = withSchemaChanges(NO_SCHEMA_GATE, {} as never);
    expect(bare.removedSymbols).toEqual([]);
    expect(bare.hasUnstagedChanges?.("x")).toBe(false);
  });

  test("a finding says what changed in a schema object", async () => {
    const firm = {
      entity: entity("REQ-firm", "req", {
        status: "open",
        firmness: "firm",
        semantic_text: STATEMENT,
      }),
      relationships: [],
    } as ExtractionResult;
    const found = async (changed: string | undefined) => {
      const gate = await options([
        { ...change, ...(changed ? { change: changed } : {}) },
      ]);
      return createFirmEditGateDiagnostics({
        ...gate,
        readRequirement: () => firm.entity,
        readRequirementText: () => STATEMENT,
        requirementChanged: () => false,
      })[0]?.message;
    };
    expect(await found("made by db/002.sql")).toContain(
      "), made by db/002.sql.",
    );
    expect(await found(undefined)).not.toContain("made by");
  });

  test("a sibling verdict binds to the object's hash, else the file's", async () => {
    const hash = siblingCodeReader({
      readFile: () => undefined,
      declarationsOf: async () => [],
      schema: {
        hashOf: async (file) => (file === "a.sql" ? "object" : undefined),
      },
    });
    expect(await hash("a.sql", "table a")).toBe("object");
    expect(await hash("a.ts", "f")).toBe(FIRM_EDIT_REMOVED_CODE_HASH);
  });

  test("a sibling verdict goes stale with the object, not with its file", async () => {
    const reviewed = JSON.stringify({
      version: 1,
      requirementId: "REQ-other",
      sourceFile: "db/001.sql",
      symbol: "table a",
      verdict: "not_applicable",
      note: "n",
      statementHash: "s",
      codeHash: "old",
      recordedAt: "",
    });
    const knowledge = [
      base,
      ...["REQ-firm", "REQ-other"].map((id) => ({
        entity: entity(id, "req", {
          semantic_inventory: [{ subjects: ["s"] }],
        }),
        relationships: [],
      })),
    ];
    const found = (edited: boolean | undefined, changedPaths: string[]) =>
      createSiblingRuleDiagnostics({
        knowledge,
        readBaseKnowledge: () => knowledge,
        changedPaths: new Set(changedPaths),
        edited: () => edited,
        codeHash: async () => "new",
        readRequirementText: () => STATEMENT,
        readReview: (file) =>
          file === siblingReviewPath("REQ-other", "db/001.sql", "table a")
            ? reviewed
            : undefined,
      });
    expect(await found(undefined, [])).toEqual([]);
    expect(await found(false, ["db/001.sql"])).toEqual([]);
    expect(await found(true, [])).toHaveLength(1);
    expect(await found(undefined, ["db/001.sql"])).toHaveLength(1);
  });
});
