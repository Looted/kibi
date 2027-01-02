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

/* The schema a Git tree builds, read through a stub in the plugin's place. */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import {
  entryMigrations,
  reachesInto,
  readEntrySchema,
} from "../../src/plugins/schema-sources.js";
import { matchWorkspaceFiles } from "../../src/public/proof-sources.js";
import {
  type Side,
  type Snapshot,
  definitionHash,
  definitionsOf,
  pluginsOf,
  running,
  treeConfig,
  treeReader,
} from "../../src/schema-objects/read.js";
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
  store,
  write,
} from "./stub.js";

beforeEach(setUpRepo);
afterEach(removeRepo);

const sideOf = (tree: string): Side => ({
  tree,
  config: treeConfig(reader, tree),
});

/** A reader of one side, through the stub unless `git` says otherwise. */
const readerOf = (side: Side, git = reader) =>
  treeReader({ git, side, workspaceRoot: root, plugins: side.config.kibi });
/** A reader of what HEAD holds once the working tree is committed. */
const committed = () => readerOf(sideOf(commit()));

describe("what a tree configures", () => {
  test("is its package.json, whatever the working tree holds", () => {
    const tree = commit();
    write("package.json", "{");
    expect(treeConfig(reader, tree).problem).toBeUndefined();
    expect(treeConfig(reader, tree).kibi.schemas).toEqual([ENTRY]);
  });

  test("is nothing without one, and a problem where it cannot be read", () => {
    write("package.json", "{");
    expect(treeConfig(reader, commit())).toEqual({
      kibi: {},
      problem: expect.stringContaining("package.json cannot be read: "),
    });
    rmSync(`${root}/package.json`);
    expect(treeConfig(reader, commit())).toEqual({ kibi: {} });
  });

  test("names the base's plugins, or the change's where the base has none", () => {
    const listed = sideOf(commit()).config;
    configure([ENTRY], []);
    const none = sideOf(commit()).config;
    expect(pluginsOf(listed, none)).toBe(listed.kibi);
    expect(pluginsOf(none, listed)).toBe(listed.kibi);
    expect(pluginsOf({ kibi: {} }, listed)).toBe(listed.kibi);
  });

  test("does not take the reader a change lists over the base's", () => {
    const listed = sideOf(commit()).config;
    configure([ENTRY], [{ package: "another-reader", capabilities: {} }]);
    const change = sideOf(commit()).config;
    expect(change.kibi.plugins?.[0]?.package).toBe("another-reader");
    expect(pluginsOf(listed, change)).toBe(listed.kibi);
  });

  test("runs a file in each entry that takes it, in one order", () => {
    const all = { files: ["**/*.sql"], dialect: "postgresql" as const };
    const config = (schemas: unknown[]) => {
      configure(schemas);
      return sideOf(commit()).config;
    };
    const one = running(config([ENTRY, OTHER, all]), "db/001.sql");
    expect(one).toEqual(running(config([all, ENTRY]), "db/001.sql"));
    expect(one).toHaveLength(2);
    expect(running({ kibi: {} }, "db/001.sql")).toEqual([]);
  });
});

describe("the objects a tree's migrations leave", () => {
  test("are read once for each entry, from the tree and not the disk", async () => {
    const read = committed();
    write("db/001.sql", "fail");
    const first = await read([ENTRY]);
    expect(first).toEqual([
      [
        { name: "table a", definition: "a(x)", file: "db/001.sql" },
        { name: "table b", definition: "b(x)", file: "db/001.sql" },
      ],
    ]);
    expect(await read([ENTRY])).toEqual(first);
    expect(reads()).toEqual([["db/001.sql"]]);
  });

  test("need no second copy once an entry is read", async () => {
    const side = sideOf(commit());
    let asked = 0;
    const read = readerOf(side, {
      ...reader,
      readGit: (args) => {
        asked += 1;
        return reader.readGit(args);
      },
    });
    await read([ENTRY]);
    const before = asked;
    await read([ENTRY]);
    expect(asked).toBe(before);
  });

  test("are refused where the tree configures no list of entries", async () => {
    const side = sideOf(commit());
    const read = treeReader({
      git: reader,
      side: { ...side, config: { kibi: {} } },
      workspaceRoot: root,
      plugins: side.config.kibi,
    });
    expect(await read([ENTRY])).toMatchObject({
      reason: expect.stringContaining("is not a kibi.schemas entry"),
    });
  });

  test("keep nothing between reads of a folder, and check the plugin each time", async () => {
    const side = sideOf(commit());
    // A time set twice, so the rewrite below keeps its size and its time.
    const entry = `${store}/dist/index.js`;
    utimesSync(entry, 1000, 1000);
    const once = () =>
      readEntrySchema({
        root,
        pluginRoot: root,
        plugins: side.config.kibi,
        schemas: [ENTRY],
        entry: ENTRY,
        match: (patterns, exclude) =>
          matchWorkspaceFiles(root, patterns, exclude),
      });
    expect(await once()).toMatchObject({ ok: true });
    expect(await once()).toMatchObject({ ok: true });
    expect(reads()).toHaveLength(2);
    writeFileSync(
      entry,
      readFileSync(entry, "utf8").replace("stub.schema", "stub.schemb"),
    );
    utimesSync(entry, 1000, 1000);
    expect(await once()).toMatchObject({ ok: false, plugin: true });
  });

  test("are a refusal where a migration does not run", async () => {
    write("db/002.sql", "fail here");
    expect(await committed()([ENTRY])).toEqual({
      ok: false,
      reason: expect.stringContaining("fail here"),
      plugin: false,
    });
  });

  test("are a refusal that names the plugin where none may read", async () => {
    rmSync(installed());
    expect(await committed()([ENTRY])).toMatchObject({
      ok: false,
      plugin: true,
    });
    configure([ENTRY], []);
    expect(await committed()([ENTRY])).toMatchObject({
      plugin: true,
      reason: expect.stringContaining("the commit check runs the migrations"),
    });
  });

  test("are a refusal for an entry whose files or order cannot be told", async () => {
    write("db/002.sql", rows());
    const gone = { files: ["gone/*.sql"], dialect: "postgresql" as const };
    configure([ENTRY, gone]);
    expect(await committed()([gone])).toMatchObject({
      ok: false,
      plugin: false,
    });
    write("loose.sql", rows());
    configure();
    expect(await committed()([ENTRY])).toMatchObject({
      ok: false,
      reason: expect.stringContaining("loose.sql"),
    });
    rmSync(`${root}/loose.sql`);
    write("db/10.sql", rows());
    write("db/9.sql", rows());
    expect(await committed()([ENTRY])).toMatchObject({
      ok: false,
      reason: expect.stringContaining("db/10.sql"),
      plugin: false,
    });
    expect(reads()).toEqual([]);
  });

  test("are refused for an entry that can run files of a submodule only", async () => {
    const head = git("rev-parse", "HEAD").trim();
    git("update-index", "--add", "--cacheinfo", `160000,${head},db/vendor`);
    mkdirSync(`${root}/db/vendor`);
    const deep = { ...ENTRY, files: ["db/**/*.sql"] };
    configure([ENTRY, deep]);
    const side = sideOf(commit());
    const read = readerOf(side);
    expect(await read([deep])).toEqual({
      ok: false,
      reason:
        'db/vendor is a submodule, whose files this Git tree does not hold, and a kibi.schemas entry can run files in it: if no migration is there, add "db/vendor/**" to the entry\'s "exclude"',
      plugin: false,
    });
    expect(reads()).toEqual([]);
    expect(await read([ENTRY])).toHaveLength(1);
  });

  test("are refused for an entry the tree does not configure", async () => {
    write("db/002.ddl", rows(["table c", "c(x)"]));
    const side = sideOf(commit());
    const read = readerOf(side);
    const wider = { ...ENTRY, files: ["db/*"] };
    expect(await read([ENTRY, wider])).toEqual({
      ok: false,
      reason: `${JSON.stringify(wider)} is not a kibi.schemas entry of this Git tree's package.json, so the tree cannot be read for it`,
      plugin: false,
    });
    expect(reads()).toEqual([]);
  });

  test("are a refusal where the copy cannot be made", async () => {
    const side = sideOf(commit());
    const read = readerOf(side, {
      ...reader,
      readGit: () => {
        throw new Error("no tree");
      },
    });
    expect(await read([ENTRY])).toEqual({
      ok: false,
      reason: "no tree",
      plugin: false,
    });
  });
});

describe("an entry reaches into a folder", () => {
  test.each([
    [["db/**/*.sql"], "db/vendor", true],
    [["db/vendor/9.sql"], "db/vendor", true],
    [["db/vendor/*.sql"], "db/vendor", true],
    [["db/vendor/**"], "db/vendor", true],
    [["db/vend*/*.sql"], "db/vendor", true],
    [["db/**/*.sql"], "db/.vendor", true],
    [["db/*/*.sql"], "db/.vendor", true],
    [["db/**/*.sql"], "vendor", false],
    [["a/*/c/*.sql"], "a/b/c", true],
    [["a/*/d/*.sql"], "a/b/c", false],
    [["db/*.sql"], "db/vendor", false],
    [["db/*"], "db/vendor", false],
    [["db/vendor"], "db/vendor", false],
    [["db/vendor2/*.sql"], "db/vendor", false],
    [["other/*.sql"], "db/vendor", false],
    [["**/*.sql"], "node_modules/x", false],
  ] as const)("%p and %p: %p", (files, folder, reached) => {
    expect(
      reachesInto({ files: [...files], dialect: "postgresql" }, folder),
    ).toBe(reached);
  });

  test("not where the entry excludes what is in it", () => {
    const entry = { ...ENTRY, files: ["db/**/*.sql"] };
    expect(
      reachesInto({ ...entry, exclude: ["db/vendor/**"] }, "db/vendor"),
    ).toBe(false);
    expect(reachesInto({ ...entry, exclude: ["db/old/**"] }, "db/vendor")).toBe(
      true,
    );
  });
});

test("a link that leaves the repository is to be made relative inside it", async () => {
  symlinkSync("../../outside.sql", `${root}/db/002.sql`);
  symlinkSync("/outside.sql", `${root}/db/003.sql`);
  expect(await committed()([ENTRY])).toMatchObject({
    reason: expect.stringContaining(
      "these symbolic links leave the repository: db/002.sql, db/003.sql. Make each a relative link inside it.",
    ),
  });
});

describe("the migrations one entry runs", () => {
  const run = () =>
    entryMigrations(root, [ENTRY], ENTRY, (patterns, exclude) =>
      matchWorkspaceFiles(root, patterns, exclude),
    );

  test("are its files in order, each with its text", () => {
    write("db/002.sql", "two");
    expect(run()).toEqual([
      {
        path: "db/001.sql",
        content: rows(["table a", "a(x)"], ["table b", "b(x)"]),
      },
      { path: "db/002.sql", content: "two" },
    ]);
  });

  test("are untold where one cannot be read, or the entry is refused", () => {
    writeFileSync(`${root}/db/002.sql`, Buffer.from([0xff, 0xfe, 0x00]));
    expect(run()).toBeUndefined();
    rmSync(`${root}/db/002.sql`);
    write("loose.sql", "x");
    expect(run()).toBeUndefined();
  });
});

describe("the hash of an object", () => {
  test("leaves out no entry that runs the object's file", async () => {
    const more = { ...ENTRY, files: ["db/001.sql", "later/*.sql"] };
    configure([ENTRY, more]);
    const hashed = async (definition: string) => {
      write("later/9.sql", rows(["table a", definition]));
      const side = sideOf(commit());
      const entries = running(side.config, "db/001.sql");
      expect(entries).toEqual([ENTRY, more]);
      const read = readerOf(side);
      const snapshots = (await read(entries)) as Snapshot[];
      return definitionHash(definitionsOf(snapshots, "table a"));
    };
    const both = await hashed("a(y)");
    expect(both).toBe(sha(JSON.stringify(["a(x)", "a(y)"])));
    expect(both).not.toBe(sha("a(x)"));
    expect(both).not.toBe(sha("a(y)"));
    // Only the second entry's definition changes.
    expect(await hashed("a(z)")).not.toBe(both);
  });

  test("is over its definition in each entry, and none where no entry has it", () => {
    const object = (definition: string) => ({
      name: "table a",
      definition,
      file: "db/001.sql",
    });
    const one = definitionsOf([[object("a")]], "table a");
    expect(definitionHash(one)).toBe(sha("a"));
    const two = definitionsOf([[object("a")], []], "table a");
    expect(definitionHash(two)).toBe(sha(JSON.stringify(["a", null])));
    expect(definitionHash([null, null])).toBeUndefined();
    const second = { ...object("b"), name: "table b" };
    expect(definitionsOf([[object("a"), second]], "table b")).toEqual([second]);
  });
});
