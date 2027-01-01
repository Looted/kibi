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
import type { ProjectSchemaConfig } from "@getkibi/plugin-sdk";
import { takesPath } from "../plugins/schema-sources.js";

export type TreeReader = Readonly<{
  readGit: (args: readonly string[]) => Buffer;
  readBlobs: (oids: readonly string[]) => ReadonlyMap<string, Buffer>;
}>;

type Listed = { mode: string; oid: string; size: number; file: string };

/** Where a link that leads out of the tree points in the copy: at nothing. */
const NOWHERE = ".kibi-outside-the-repository";
const SYMLINK = "120000";
/** A folder another repository fills, of which the tree holds only a commit. */
const SUBMODULE = "160000";
/** The largest file copied: one read of git's output has to hold it. */
const LARGEST = 64_000_000;

const inside = (root: string, file: string): boolean =>
  file === root || file.startsWith(`${root}${path.sep}`);

function listTree(git: TreeReader, tree: string): Listed[] {
  return git
    .readGit(["ls-tree", "-r", "-l", "-z", "--full-tree", tree])
    .toString("utf8")
    .split("\0")
    .flatMap((line) => {
      // rationale: equivalent, a line holds one such head before its tab.
      // Stryker disable next-line Regex: the tests cover a name with spaces.
      const row = /^(\d+) (?:blob|commit) ([0-9a-f]+) +(\d+|-)\t([\s\S]+)$/;
      const match = row.exec(line);
      if (match === null) return [];
      const [, mode, oid, size, file] = match as unknown as string[];
      return [{ mode, oid, size: Number(size), file } as Listed];
    });
}

/**
 * Where `file` is once every link among its folders, and the file itself, is
 * followed, with each place passed on the way.
 */
function followed(
  file: string,
  targets: ReadonlyMap<string, string>,
): string[] {
  const passed = [file];
  let at = file;
  // As many steps as Linux follows before it gives the link up.
  // rationale: equivalent, what lies past the fortieth link cannot be read.
  // Stryker disable next-line EqualityOperator
  for (let step = 0; step < 40; step += 1) {
    const parts = at.split("/");
    const end = parts.findIndex((_, index) =>
      targets.has(parts.slice(0, index + 1).join("/")),
    );
    if (end === -1) break;
    const link = parts.slice(0, end + 1).join("/");
    at = path.posix.join(
      path.posix.dirname(link),
      targets.get(link) as string,
      ...parts.slice(end + 1),
    );
    passed.push(at);
  }
  return passed;
}

/**
 * Write under `root` what a read of `tree` may open: package.json, every file
 * an entry of `schemas` takes, and every link with the files the links lead
 * to. Any other .sql file is only named, by an empty file: a read refuses one
 * no entry takes, and opens none. A link never reaches out of the copy. The
 * submodules of the tree, whose files it does not hold, are returned.
 */
function writeTree(
  git: TreeReader,
  tree: string,
  root: string,
  schemas: readonly ProjectSchemaConfig[],
): string[] {
  const all = listTree(git, tree);
  const listed = all.filter((entry) => entry.mode !== SUBMODULE);
  const links = listed.filter((entry) => entry.mode === SYMLINK);
  const blobs = git.readBlobs(links.map((entry) => entry.oid));
  const targets = new Map(
    links.map((entry) => [
      entry.file,
      (blobs.get(entry.oid) as Buffer).toString("utf8"),
    ]),
  );
  const led = new Set(
    // rationale: equivalent, a link itself is no file and holds none.
    // Stryker disable next-line MethodExpression
    [...targets.keys()].flatMap((file) => followed(file, targets).slice(1)),
  );
  const wanted = listed.filter(
    (entry) =>
      entry.mode !== SYMLINK &&
      (entry.file === "package.json" ||
        led.has(entry.file) ||
        schemas.some((schema) => takesPath(schema, entry.file))),
  );
  const large = wanted.find((entry) => entry.size > LARGEST);
  if (large !== undefined)
    throw new Error(
      `${large.file} is ${large.size} bytes, and a schema is read from a Git tree only when each of its files is at most ${LARGEST} bytes`,
    );
  const contents = git.readBlobs(wanted.map((entry) => entry.oid));
  const at = (file: string) => path.join(root, file);
  const folder = (file: string) =>
    mkdirSync(path.dirname(at(file)), { recursive: true });
  for (const entry of wanted) {
    folder(entry.file);
    writeFileSync(at(entry.file), contents.get(entry.oid) as Buffer);
  }
  const full = new Set(wanted.map((entry) => entry.file));
  for (const entry of listed)
    if (
      entry.mode !== SYMLINK &&
      !full.has(entry.file) &&
      /\.sql$/i.test(entry.file)
    ) {
      folder(entry.file);
      writeFileSync(at(entry.file), "");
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
  return all
    .filter((entry) => entry.mode === SUBMODULE)
    .map((entry) => entry.file);
}

const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

/**
 * Run `use` over a copy of `tree` in a new folder outside the workspace, which
 * is removed however the run ends.
 */
export async function withTreeCopy<T>(
  input: {
    git: TreeReader;
    tree: string;
    workspaceRoot: string;
    schemas: readonly ProjectSchemaConfig[];
  },
  use: (root: string, submodules: readonly string[]) => Promise<T>,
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
    const holes = writeTree(input.git, input.tree, root, input.schemas);
    return await use(root, holes);
  } finally {
    process.off("exit", remove);
    for (const signal of SIGNALS) process.off(signal, signalled);
    remove();
  }
}
