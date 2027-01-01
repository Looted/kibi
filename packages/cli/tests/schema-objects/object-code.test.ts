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
*/

/* The definition a review of a linked schema object binds to. */
import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { schemaObjectCode } from "../../src/schema-objects/object-code.js";
import {
  ENTRY,
  commit,
  configure,
  git,
  removeRepo,
  root,
  rows,
  setUpRepo,
  sha,
  write,
} from "./stub.js";

beforeEach(setUpRepo);
afterEach(removeRepo);

const code = (staged: boolean, name = "table a") =>
  schemaObjectCode(root, "db/001.sql", name, staged);

describe("the object a review reads", () => {
  test("is the staged one when asked for, else the working tree's", async () => {
    write("db/002.sql", rows(["table a", "a(staged)"]));
    git("add", "-A");
    write("db/002.sql", rows(["table a", "a(written)"]));
    // Another process holds the index, which is left as it is.
    write(".git/index.lock", "");
    const index = readFileSync(`${root}/.git/index`);
    expect(await code(true)).toEqual({ hash: sha("a(staged)") });
    expect(readFileSync(`${root}/.git/index`)).toEqual(index);
    rmSync(`${root}/.git/index.lock`);
    expect(await code(false)).toEqual({ hash: sha("a(written)") });
    write("db/002.sql", rows(["table a", null]));
    expect(await code(false)).toEqual({ hash: undefined });
    write("db/002.sql", "fail now");
    expect(await code(false)).toContain("fail now");
    expect(await code(false)).not.toContain("resolves this");
  });

  test("reads the index GIT_INDEX_FILE names, as a commit hook gets it", async () => {
    write("db/002.sql", rows(["table a", "a(named)"]));
    const named = ".git/next-index";
    copyFileSync(`${root}/.git/index`, `${root}/${named}`);
    process.env.GIT_INDEX_FILE = named;
    try {
      git("add", "-A");
      expect(await code(true)).toEqual({ hash: sha("a(named)") });
    } finally {
      Reflect.deleteProperty(process.env, "GIT_INDEX_FILE");
    }
    expect(await code(true)).toEqual({ hash: sha("a(x)") });
  });

  test("is none for other code", async () => {
    for (const [file, name] of [
      ["src/a.ts", "table a"],
      ["db/001.sql", "seed"],
      ["loose/1.sql", "table a"],
    ] as const)
      expect(await schemaObjectCode(root, file, name, true)).toBeUndefined();
  });

  test("says why it cannot be read", async () => {
    configure([{ ...ENTRY, exclude: ["db/001.sql"] }]);
    expect(await code(false)).toBe(
      "no kibi.schemas entry runs db/001.sql any longer. Restore the entry, link the object to a migration an entry runs, or remove the link.",
    );
    write("package.json", "{");
    expect(await code(false)).toContain("JSON");
    configure();
    rmSync(`${root}/db/001.sql`);
    expect(await code(false)).toContain(
      "matches no file (removing the link, or the entry, resolves this)",
    );
  });

  test("is what staging the working tree would give, line endings and all", async () => {
    write(".gitattributes", "*.sql text eol=lf\n");
    commit();
    write("db/002.sql", "raw one\r\ntwo\r\n");
    // Git's warning about the line endings stays off the terminal.
    const written = spyOn(process.stderr, "write");
    const before = await code(false, "table raw");
    expect(written).not.toHaveBeenCalled();
    written.mockRestore();
    expect(before).toEqual({ hash: sha("raw one\ntwo\n") });
    // Nothing is staged by looking.
    expect(git("diff", "--cached", "--name-only")).toBe("");
    git("add", "-A");
    expect(await code(true, "table raw")).toEqual(before);
  });

  test("reads a read-only .git, whose new objects lie outside it", async () => {
    write("db/002.sql", rows(["table a", "a(new)"]));
    // The mode stops other users, and the immutable flag stops root.
    const chattr = (flag: string) => {
      try {
        execFileSync("chattr", [flag, `${root}/.git`], { stdio: "ignore" });
      } catch {
        // Only root may set it.
      }
    };
    chmodSync(`${root}/.git`, 0o500);
    chattr("+i");
    try {
      expect(await code(false)).toEqual({ hash: sha("a(new)") });
    } finally {
      chattr("-i");
      chmodSync(`${root}/.git`, 0o700);
    }
  });

  test("leaves no scratch index behind", async () => {
    write("db/002.sql", rows(["table a", "a(y)"]));
    const listed = () =>
      [process.env.TMPDIR as string, `${root}/.git`].map((at) =>
        readdirSync(at),
      );
    const before = listed();
    expect(await code(false)).toEqual({ hash: sha("a(y)") });
    expect(listed()).toEqual(before);
  });

  test("takes removed and untracked migrations, and leaves ignored ones", async () => {
    write("db/002.sql", rows(["table a", "a(y)"]));
    commit();
    rmSync(`${root}/db/002.sql`);
    write("db/local_9.sql", "fail");
    write("notes.txt", "x\n");
    expect(await code(false)).toEqual({ hash: sha("a(x)") });
    write("db/003.sql", rows(["table a", "a(z)"]));
    expect(await code(false)).toEqual({ hash: sha("a(z)") });
    // An entry runs a migration of any name.
    configure([{ ...ENTRY, files: ["db/0*"] }]);
    write("db/004.psql", rows(["table a", "a(psql)"]));
    expect(
      await schemaObjectCode(root, "db/004.psql", "table a", false),
    ).toEqual({ hash: sha("a(psql)") });
  });

  test("refuses where package.json at HEAD cannot tell what ran", async () => {
    write("package.json", "{");
    commit();
    configure([{ ...ENTRY, exclude: ["db/001.sql"] }]);
    expect(await code(false)).toContain("at HEAD, so Kibi cannot tell");
    // With an entry that runs the file, the base does not matter.
    configure();
    expect(await code(false)).toEqual({ hash: sha("a(x)") });
  });

  test("refuses where the change takes package.json away", async () => {
    rmSync(`${root}/package.json`);
    const gone = "no kibi.schemas entry runs db/001.sql any longer.";
    expect(await code(false)).toContain(gone);
    git("add", "-A");
    expect(await code(true)).toContain(gone);
    // A file only marked to be added holds nothing yet.
    configure();
    git("add", "-N", "package.json");
    expect(await code(true)).toContain(gone);
  });

  test("reads a repository that has no commit yet", async () => {
    rmSync(`${root}/.git`, { recursive: true });
    execFileSync("git", ["init", "-q"], { cwd: root });
    expect(await code(false)).toEqual({ hash: sha("a(x)") });
    configure([{ ...ENTRY, exclude: ["db/001.sql"] }]);
    expect(await code(false)).toBeUndefined();
  });

  test("says when Git cannot tell", async () => {
    rmSync(`${root}/.git`, { recursive: true });
    mkdirSync(`${root}/.git`);
    expect(await code(false)).toContain(
      "Git cannot tell what a commit would hold: ",
    );
    expect(await code(true)).toContain("package.json cannot be read: ");
    // A file no entry runs is code, which Git is not asked about.
    expect(
      await schemaObjectCode(root, "src/a.ts", "view model", false),
    ).toBeUndefined();
    expect(readFileSync(`${root}/db/001.sql`, "utf8")).toContain("table a");
  });
});
