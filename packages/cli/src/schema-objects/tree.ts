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

/*
 * The files of a Git tree a schema is read from, written to a folder of their
 * own, so a commit is judged by what it holds and never by the working tree.
 */
import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

export type TreeReader = Readonly<{
  readGit: (args: readonly string[]) => Buffer;
  readBlobs: (oids: readonly string[]) => ReadonlyMap<string, Buffer>;
}>;

type Listed = { mode: string; oid: string; file: string };

/** Where a link that leads out of the tree points in the copy: at nothing. */
const NOWHERE = ".kibi-outside-the-repository";
const SYMLINK = "120000";

const inside = (root: string, file: string): boolean =>
  file === root || file.startsWith(`${root}${path.sep}`);

function listTree(git: TreeReader, tree: string): Listed[] {
  return git
    .readGit(["ls-tree", "-r", "-z", "--full-tree", tree])
    .toString("utf8")
    .split("\0")
    .flatMap((line) => {
      // rationale: equivalent, a line holds one mode and hash before its tab.
      // Stryker disable next-line Regex: the tests cover a name with spaces.
      const match = /^(\d+) blob ([0-9a-f]+)\t([\s\S]+)$/.exec(line);
      if (match === null) return [];
      const [, mode, oid, file] = match as unknown as string[];
      return [{ mode, oid, file } as Listed];
    });
}

/**
 * Write package.json, every .sql file and every link of `tree` under `root`,
 * with the files the links lead to. A link never reaches out of the copy.
 */
function writeTree(git: TreeReader, tree: string, root: string): void {
  const listed = listTree(git, tree);
  const links = listed.filter((entry) => entry.mode === SYMLINK);
  const blobs = git.readBlobs(links.map((entry) => entry.oid));
  const targets = new Map(
    links.map((entry) => [
      entry.file,
      (blobs.get(entry.oid) as Buffer).toString("utf8"),
    ]),
  );
  const led = new Set(
    [...targets].map(([file, target]) =>
      path.posix.join(path.posix.dirname(file), target),
    ),
  );
  const wanted = listed.filter(
    (entry) =>
      entry.mode !== SYMLINK &&
      (entry.file === "package.json" ||
        /\.sql$/i.test(entry.file) ||
        led.has(entry.file)),
  );
  const contents = git.readBlobs(wanted.map((entry) => entry.oid));
  const at = (file: string) => path.join(root, file);
  const folder = (file: string) =>
    mkdirSync(path.dirname(at(file)), { recursive: true });
  for (const entry of wanted) {
    folder(entry.file);
    writeFileSync(at(entry.file), contents.get(entry.oid) as Buffer);
  }
  // A folder a link leads to is there even when nothing in it is copied.
  for (const target of led)
    if (listed.some((entry) => entry.file.startsWith(`${target}/`)))
      mkdirSync(at(target), { recursive: true });
  const nowhere = (file: string) =>
    symlinkSync(path.join(root, NOWHERE), at(file));
  for (const [file, target] of targets) {
    folder(file);
    if (
      !path.isAbsolute(target) &&
      inside(root, path.resolve(path.dirname(at(file)), target))
    )
      symlinkSync(target, at(file));
    else nowhere(file);
  }
  // A chain of links can leave the copy although each step stays in it.
  for (const file of targets.keys()) {
    let real: string | undefined;
    try {
      real = realpathSync(at(file));
    } catch {
      // It leads nowhere already.
    }
    if (real !== undefined && !inside(root, real)) {
      unlinkSync(at(file));
      nowhere(file);
    }
  }
}

const SIGNALS = ["SIGINT", "SIGTERM"] as const;

/**
 * Run `use` over a copy of `tree` in a new folder outside the workspace, which
 * is removed however the run ends.
 */
export async function withTreeCopy<T>(
  input: { git: TreeReader; tree: string; workspaceRoot: string },
  use: (root: string) => Promise<T>,
): Promise<T> {
  const temporary = realpathSync(os.tmpdir());
  if (inside(realpathSync(input.workspaceRoot), temporary))
    throw new Error(
      `the temporary folder ${temporary} is inside the repository, which the check never writes to: set TMPDIR to a folder outside it`,
    );
  const root = mkdtempSync(path.join(temporary, "kibi-schema-"));
  const remove = () => rmSync(root, { recursive: true, force: true });
  // With a handler a signal no longer ends the process, so it is sent again.
  const signalled = (signal: NodeJS.Signals) => {
    remove();
    process.kill(process.pid, signal);
  };
  process.once("exit", remove);
  for (const signal of SIGNALS) process.once(signal, signalled);
  try {
    writeTree(input.git, input.tree, root);
    return await use(root);
  } finally {
    process.off("exit", remove);
    for (const signal of SIGNALS) process.off(signal, signalled);
    remove();
  }
}
