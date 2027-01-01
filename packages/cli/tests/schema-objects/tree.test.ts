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

/* The copy of a Git tree a schema is read from. */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  symlinkSync,
} from "node:fs";
import path from "node:path";
import { withTreeCopy } from "../../src/schema-objects/tree.js";
import {
  commit,
  git,
  reader,
  removeRepo,
  root,
  setUpRepo,
  write,
} from "./stub.js";

beforeEach(setUpRepo);
afterEach(removeRepo);

/** What stands for a file that is only named. */
const UNREAD = Buffer.from([0xff]);

describe("the copy of a tree", () => {
  const copy = <T>(tree: string, use: (at: string) => Promise<T>) =>
    withTreeCopy({ git: reader, tree, workspaceRoot: root, schemas: [] }, use);

  test("holds package.json, the migrations and what links lead to, and goes", async () => {
    write("src/a.ts", "a\n");
    write("shared/0.txt", "zero\n");
    write("folder/readme", "x\n");
    write("deep/one/2.SQL", "two\n");
    symlinkSync("../shared/0.txt", path.join(root, "db/000.sql"));
    symlinkSync("folder", path.join(root, "linked"));
    symlinkSync("/etc/hostname", path.join(root, "db/abs.sql"));
    symlinkSync("../../kibi-no-such-file.sql", path.join(root, "db/up.sql"));
    symlinkSync("..", path.join(root, "db/here"));
    symlinkSync("here/..", path.join(root, "db/chain"));
    write("deep/one/a b.sql", "spaced\n");
    write("deep/one/x.sqlx", "other\n");
    write("lonely/keep.txt", "x\n");
    symlinkSync("../shared/0.txt", path.join(root, "lonely/link"));
    symlinkSync("nothing", path.join(root, "db/dangling"));
    symlinkSync("/nonexistent/x", path.join(root, "db/far"));
    let made = "";
    await copy(commit(), async (at) => {
      made = at;
      expect(at.startsWith(root)).toBe(false);
      expect(path.basename(at)).toStartWith("kibi-schema-");
      expect(readFileSync(path.join(at, "deep/one/a b.sql"))).toEqual(UNREAD);
      expect(existsSync(path.join(at, "deep/one/x.sqlx"))).toBe(false);
      expect(existsSync(path.join(at, "lonely/link"))).toBe(true);
      expect(existsSync(path.join(at, "db/here/package.json"))).toBe(true);
      expect(existsSync(path.join(at, "nothing"))).toBe(false);
      expect(existsSync(path.join(at, "db/nothing"))).toBe(false);
      // What leads out of the tree is still a link, to nothing in the copy.
      for (const out of ["db/abs.sql", "db/up.sql", "db/chain", "db/far"]) {
        expect(lstatSync(path.join(at, out)).isSymbolicLink()).toBe(true);
        expect(readlinkSync(path.join(at, out))).toStartWith(`${at}/`);
      }
      expect(readFileSync(path.join(at, "db/000.sql"), "utf8")).toBe("zero\n");
      expect(readFileSync(path.join(at, "deep/one/2.SQL"))).toEqual(UNREAD);
      expect(existsSync(path.join(at, "package.json"))).toBe(true);
      expect(existsSync(path.join(at, "src/a.ts"))).toBe(false);
      expect(existsSync(path.join(at, "linked"))).toBe(true);
      for (const gone of ["db/abs.sql", "db/up.sql", "db/chain"])
        expect(existsSync(path.join(at, gone))).toBe(false);
    });
    expect(existsSync(made)).toBe(false);
  });

  test("holds what the entries take, and follows links through linked folders", async () => {
    write("db/2.ddl", "ddl\n");
    write("db/notes.md", "notes\n");
    write("shared/real/policy.txt", "policy\n");
    symlinkSync("real", path.join(root, "shared/current"));
    symlinkSync("../shared/current/policy.txt", path.join(root, "db/3.sql"));
    symlinkSync("loop", path.join(root, "db/loop"));
    const schemas = [{ files: ["db/*.{sql,ddl}"], dialect: "postgresql" }];
    await withTreeCopy(
      {
        git: reader,
        tree: commit(),
        workspaceRoot: root,
        schemas: schemas as never,
      },
      async (at, submodules) => {
        expect(submodules).toEqual([]);
        expect(readFileSync(path.join(at, "db/2.ddl"), "utf8")).toBe("ddl\n");
        expect(readFileSync(path.join(at, "db/3.sql"), "utf8")).toBe(
          "policy\n",
        );
        expect(existsSync(path.join(at, "db/notes.md"))).toBe(false);
      },
    );
  });

  test("only names a .sql file that no entry takes, however large", async () => {
    write("old/big.sql", "x".repeat(64_000_001));
    write("old/small.sql", "text\n");
    const schemas = [
      { files: ["**/*.sql"], exclude: ["old/**"], dialect: "postgresql" },
    ];
    await withTreeCopy(
      {
        git: reader,
        tree: commit(),
        workspaceRoot: root,
        schemas: schemas as never,
      },
      async (at) => {
        expect(readFileSync(path.join(at, "old/big.sql"))).toEqual(UNREAD);
        expect(readFileSync(path.join(at, "old/small.sql"))).toEqual(UNREAD);
        expect(readFileSync(path.join(at, "db/001.sql"), "utf8")).not.toBe("");
      },
    );
  });

  test("is refused for a file too large to read, which it names", async () => {
    write("db/big.sql", "x".repeat(64_000_001));
    const schemas = [{ files: ["db/*.sql"], dialect: "postgresql" }];
    await expect(
      withTreeCopy(
        {
          git: reader,
          tree: commit(),
          workspaceRoot: root,
          schemas: schemas as never,
        },
        async () => 1,
      ),
    ).rejects.toThrow("db/big.sql is 64000001 bytes");
    write("db/big.sql", "x".repeat(64_000_000));
    await withTreeCopy(
      {
        git: reader,
        tree: commit(),
        workspaceRoot: root,
        schemas: schemas as never,
      },
      async (at) => {
        expect(lstatSync(path.join(at, "db/big.sql")).size).toBe(64_000_000);
      },
    );
  });

  test("leaves a file too large unread where only a link no entry takes leads to it", async () => {
    write("media/v2.bin", "x".repeat(70_000_000));
    symlinkSync("v2.bin", path.join(root, "media/latest.bin"));
    const copied = (files: string[]) =>
      withTreeCopy(
        {
          git: reader,
          tree: commit(),
          workspaceRoot: root,
          schemas: [{ files, dialect: "postgresql" }] as never,
        },
        async (at) => readFileSync(path.join(at, "media/latest.bin")),
      );
    expect(await copied(["db/*.sql"])).toEqual(UNREAD);
    symlinkSync("../media/latest.bin", path.join(root, "db/002.sql"));
    await expect(copied(["db/*.sql"])).rejects.toThrow(
      "media/v2.bin is 70000000 bytes",
    );
  });

  test("leaves what a `..` after a link leaves, and what it leads to", async () => {
    write("shared/x.txt", "x\n");
    write("shared/v1/keep", "k\n");
    mkdirSync(path.join(root, "links"));
    symlinkSync("../shared/v1", path.join(root, "links/cur"));
    symlinkSync("../links/cur/../x.txt", path.join(root, "db/4.sql"));
    await copy(commit(), async (at) => {
      expect(readFileSync(path.join(at, "db/4.sql"), "utf8")).toBe("x\n");
    });
  });

  test("reads a link's target as a path, and makes the folder a link is in", async () => {
    // Each file has one link to it, so that no other link has it copied.
    for (const file of ["shared/dot.txt", "shared/empty.txt", "other/y.txt"])
      write(file, `${file}\n`);
    write("other/deep/keep", "k\n");
    write("lonely/keep.txt", "k\n");
    symlinkSync("nothing", path.join(root, "lonely/link"));
    const links = {
      "db/5.sql": ["./../shared/./dot.txt", "shared/dot.txt\n"],
      "db/6.sql": ["..//shared//empty.txt", "shared/empty.txt\n"],
      "db/7.sql": ["../other/deep/../y.txt", "other/y.txt\n"],
    };
    for (const [link, [target]] of Object.entries(links))
      symlinkSync(target as string, path.join(root, link));
    await copy(commit(), async (at) => {
      expect(lstatSync(path.join(at, "lonely/link")).isSymbolicLink()).toBe(
        true,
      );
      for (const [link, [, text]] of Object.entries(links))
        expect(readFileSync(path.join(at, link), "utf8")).toBe(text as string);
    });
  });

  test("names the submodules, of which it holds no file", async () => {
    const head = git("rev-parse", "HEAD").trim();
    for (const folder of ["db/vendor.sql", "lib/other"]) {
      git("update-index", "--add", "--cacheinfo", `160000,${head},${folder}`);
      mkdirSync(path.join(root, folder), { recursive: true });
    }
    await withTreeCopy(
      { git: reader, tree: commit(), workspaceRoot: root, schemas: [] },
      async (at, submodules) => {
        expect(submodules).toEqual(["db/vendor.sql", "lib/other"]);
        expect(existsSync(path.join(at, "db/vendor.sql"))).toBe(false);
      },
    );
  });

  test("goes when the read fails too, and with it its handlers", async () => {
    const before = process.listenerCount("SIGINT");
    const exits = process.listenerCount("exit");
    let made = "";
    await expect(
      copy(commit(), async (at) => {
        made = at;
        expect(process.listenerCount("SIGINT")).toBe(before + 1);
        expect(process.listenerCount("exit")).toBe(exits + 1);
        throw new Error("no");
      }),
    ).rejects.toThrow("no");
    expect(existsSync(made)).toBe(false);
    expect(process.listenerCount("SIGINT")).toBe(before);
    expect(process.listenerCount("SIGTERM")).toBe(0);
    expect(process.listenerCount("SIGHUP")).toBe(0);
    expect(process.listenerCount("exit")).toBe(exits);
  });

  test("goes on a signal, which is then sent again", async () => {
    const kill = process.kill;
    const sent: unknown[] = [];
    process.kill = ((pid: number, signal: string) => {
      sent.push([pid === process.pid, signal]);
      return true;
    }) as typeof process.kill;
    try {
      await copy(commit(), async (at) => {
        process.emit("SIGTERM", "SIGTERM");
        expect(existsSync(at)).toBe(false);
      });
    } finally {
      process.kill = kill;
    }
    expect(sent).toEqual([[true, "SIGTERM"]]);
  });

  test("is never made inside the repository", async () => {
    const was = process.env.TMPDIR;
    mkdirSync(path.join(root, "tmp"));
    process.env.TMPDIR = path.join(root, "tmp");
    try {
      await expect(copy(commit(), async () => 1)).rejects.toThrow(
        "is inside the repository",
      );
      expect(readdirSync(path.join(root, "tmp"))).toEqual([]);
      process.env.TMPDIR = root;
      await expect(copy(commit(), async () => 1)).rejects.toThrow(
        "is inside the repository",
      );
      await expect(copy(commit(), async () => 1)).rejects.toThrow("set TMPDIR");
    } finally {
      if (was === undefined) Reflect.deleteProperty(process.env, "TMPDIR");
      else process.env.TMPDIR = was;
    }
  });
});
