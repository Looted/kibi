/*
 A schema read from a Git tree against the same read of the working tree, both
 through the real SQL plugin.
*/
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ProjectSchemaConfig } from "@getkibi/plugin-sdk";
import { readEntrySchema } from "../../src/plugins/schema-sources.js";
import { matchWorkspaceFiles } from "../../src/public/proof-sources.js";
import { treeConfig, treeReader } from "../../src/schema-objects/read.js";
import type { TreeReader } from "../../src/schema-objects/tree.js";
import { readBlobsInBatches } from "../../src/traceability/git-change-snapshot.js";

const PACKAGE = "@getkibi/plugin-sql";
const TABLE = "create table documents (id int primary key, owner int);\n";
const POLICY =
  "alter table documents enable row level security;\ncreate policy p on documents using (owner = 1);\n";

let root: string;

const git = (...args: string[]) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" });

const reader: TreeReader = {
  readGit: (args) => execFileSync("git", [...args], { cwd: root }),
  readBlobs: (oids) => readBlobsInBatches(root, oids),
};

function write(file: string, content: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

function configure(files: string[], exclude?: string[]): ProjectSchemaConfig {
  const entry: ProjectSchemaConfig = {
    files,
    ...(exclude === undefined ? {} : { exclude }),
    dialect: "postgresql",
  };
  write(
    "package.json",
    JSON.stringify({
      devDependencies: { [PACKAGE]: "*" },
      kibi: {
        schemas: [entry],
        plugins: [
          {
            package: PACKAGE,
            capabilities: { "kibi.schema-objects.v1": { mode: "augment" } },
          },
        ],
      },
    }),
  );
  return entry;
}

/** What the working tree and the committed tree each read for `entry`. */
async function both(entry: ProjectSchemaConfig) {
  git("add", "-A");
  git("commit", "-qm", "c", "--allow-empty");
  const tree = git("rev-parse", "HEAD^{tree}").trim();
  const config = treeConfig(reader, tree);
  const disk = await readEntrySchema({
    root,
    pluginRoot: root,
    plugins: config.kibi,
    schemas: [entry],
    entry,
    match: (patterns, exclude) => matchWorkspaceFiles(root, patterns, exclude),
  });
  const read = await treeReader({
    git: reader,
    side: { tree, config },
    workspaceRoot: root,
    plugins: config.kibi,
  })([entry]);
  return {
    disk: disk.ok ? disk.objects : disk,
    tree: Array.isArray(read) ? read[0] : read,
  };
}

const names = (objects: unknown) =>
  (objects as { name: string }[]).map((object) => object.name);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-tree-plugin-"));
  git("init", "-q");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write(".gitignore", "node_modules\n");
  mkdirSync(path.join(root, "node_modules/@getkibi"), { recursive: true });
  symlinkSync(
    path.resolve(import.meta.dir, "../../../plugin-sql"),
    path.join(root, "node_modules", PACKAGE),
  );
  write("db/1.sql", TABLE);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("a schema read from a Git tree", () => {
  test.each([[["db/*"]], [["db/*.{sql,ddl}"]]])(
    "runs every file an entry of %p takes, as the disk read does",
    async (files) => {
      const entry = configure(files);
      write("db/2.ddl", POLICY);
      const first = await both(entry);
      expect(first.tree).toEqual(first.disk);
      expect(names(first.tree)).toContain("policy documents.p");

      write("db/3.ddl", "drop policy p on documents;\n");
      const dropped = await both(entry);
      expect(dropped.tree).toEqual(dropped.disk);
      expect(names(dropped.tree)).not.toContain("policy documents.p");
    },
    300_000,
  );

  test("is refused, as on disk, where an entry takes a file that does not run", async () => {
    const entry = configure(["db/*"]);
    write("db/README.md", "# Migrations\n");
    const { disk, tree } = await both(entry);
    expect(disk).toMatchObject({ ok: false });
    expect(tree).toEqual(disk);
  }, 300_000);

  test("follows a link through a linked folder, as the disk read does", async () => {
    const entry = configure(["db/*"]);
    write("shared/real/policy.txt", POLICY);
    symlinkSync("real", path.join(root, "shared/current"));
    symlinkSync("../shared/current/policy.txt", path.join(root, "db/2.sql"));
    const { disk, tree } = await both(entry);
    expect(names(disk)).toContain("policy documents.p");
    expect(tree).toEqual(disk);
  }, 300_000);

  test("follows a `..` after a link from where the link leads, as the disk read does", async () => {
    const entry = configure(["db/*.sql"], ["shared/**"]);
    write("shared/x.sql", POLICY);
    write("shared/v1/keep", "");
    mkdirSync(path.join(root, "links"));
    symlinkSync("../shared/v1", path.join(root, "links/cur"));
    symlinkSync("../links/cur/../x.sql", path.join(root, "db/4.sql"));
    const { disk, tree } = await both(entry);
    expect(names(disk)).toContain("policy documents.p");
    expect(tree).toEqual(disk);
  }, 300_000);

  test("is refused where an entry can run files of a submodule, and read where it cannot", async () => {
    git("add", "-A");
    git("commit", "-qm", "base");
    const commit = git("rev-parse", "HEAD").trim();
    git("update-index", "--add", "--cacheinfo", `160000,${commit},db/vendor`);
    mkdirSync(path.join(root, "db/vendor"));
    const read = async (files: string[], exclude?: string[]) =>
      (await both(configure(files, exclude))).tree;
    for (const files of [["db/**/*.sql"], ["db/vendor/9.sql", "db/*.sql"]])
      expect(await read(files)).toMatchObject({
        ok: false,
        reason: expect.stringContaining("db/vendor is a submodule"),
      });
    for (const [files, exclude] of [
      [["db/*.sql"]],
      [["db/**/*.sql"], ["db/vendor/**"]],
    ] as [string[], string[]?][])
      expect(names(await read(files, exclude))).toContain("table documents");
  }, 300_000);
});
