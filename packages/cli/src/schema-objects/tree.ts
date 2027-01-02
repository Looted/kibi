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
import { NOWHERE, takesPath } from "../plugins/schema-sources.js";

export type TreeReader = Readonly<{
  readGit: (args: readonly string[]) => Buffer;
  readBlobs: (oids: readonly string[]) => ReadonlyMap<string, Buffer>;
}>;

type Listed = { mode: string; oid: string; size: number; file: string };

const SYMLINK = "120000";
/** A folder another repository fills, of which the tree holds only a commit. */
const SUBMODULE = "160000";
/** The largest file copied: one read of git's output has to hold it. */
const LARGEST = 64_000_000;
/**
 * What stands for a file that is only named: a byte that is not UTF-8, so a
 * read that opens it after all is refused, and never runs it as a migration
 * with nothing in it.
 */
const UNREAD = Buffer.from([0xff]);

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
 * Where `file` leads once every link on its way is followed, and each link and
 * each folder a `..` leaves on that way. A `..` after a link leaves where the
 * link leads, not the folder the link is in.
 */
function followed(
  file: string,
  targets: ReadonlyMap<string, string>,
): string[] {
  // rationale: equivalent, no file has the name a mutant adds.
  // Stryker disable next-line ArrayDeclaration
  const passed: string[] = [];
  const done: string[] = [];
  let rest = file.split("/");
  // As many links as Linux follows before it gives the path up.
  let links = 40;
  while (rest.length > 0) {
    const part = rest.shift() as string;
    if (part === "..") {
      passed.push(done.join("/"));
      done.pop();
    } else if (part !== "." && part !== "") {
      done.push(part);
      const target = targets.get(done.join("/"));
      if (target === undefined) continue;
      if (links === 0) break;
      links -= 1;
      passed.push(done.join("/"));
      done.pop();
      rest = [...target.split("/"), ...rest];
    }
  }
  return [...passed, done.join("/")];
}

/** The links of a tree listing, by path, and where each points. */
function linkTargets(git: TreeReader, listed: Listed[]): Map<string, string> {
  const links = listed.filter((entry) => entry.mode === SYMLINK);
  const blobs = git.readBlobs(links.map((entry) => entry.oid));
  return new Map(
    links.map((entry) => [
      entry.file,
      (blobs.get(entry.oid) as Buffer).toString("utf8"),
    ]),
  );
}

/**
 * Every name the links of `tree` give a file of it: its own, and each one that
 * leads through a link to it.
 */
export function linkedNames(
  git: TreeReader,
  tree: string,
): (file: string) => string[] {
  const targets = linkTargets(git, listTree(git, tree));
  const links = [...targets.keys()].map(
    (link) => [link, followed(link, targets)] as const,
  );
  // Each link names a file once on a way, so links that loop come to an end.
  const named = (file: string, used: ReadonlySet<string>): string[] => [
    file,
    ...links
      .filter(([link]) => !used.has(link))
      .flatMap(([link, passed]) =>
        passed
          .filter((at) => file === at || file.startsWith(`${at}/`))
          .flatMap((at) =>
            named(link + file.slice(at.length), new Set([...used, link])),
          ),
      ),
  ];
  return (file) => named(file, new Set());
}

/**
 * Write under `root` what a read of `tree` may open: package.json, every file
 * an entry of `schemas` takes, and every link with the files the links lead
 * to. Any other .sql file, and one too large that no entry takes by itself or by
 * a link, is only named: a read refuses a .sql file no entry takes. A link
 * never reaches out of the copy. The submodules of the tree, whose files it
 * does not hold, are returned.
 */
function writeTree(
  git: TreeReader,
  tree: string,
  root: string,
  schemas: readonly ProjectSchemaConfig[],
): string[] {
  const all = listTree(git, tree);
  const listed = all.filter((entry) => entry.mode !== SUBMODULE);
  const targets = linkTargets(git, listed);
  const taken = (file: string) =>
    schemas.some((schema) => takesPath(schema, file));
  const leadsTo = (from: readonly string[]) =>
    new Set(from.flatMap((file) => followed(file, targets)));
  const led = leadsTo([...targets.keys()]);
  const ledFromTaken = leadsTo([...targets.keys()].filter(taken));
  const wanted = listed.filter(
    (entry) =>
      entry.mode !== SYMLINK &&
      (entry.file === "package.json" ||
        led.has(entry.file) ||
        taken(entry.file)),
  );
  const large = wanted.filter((entry) => entry.size > LARGEST);
  const needed = large.find(
    (entry) => taken(entry.file) || ledFromTaken.has(entry.file),
  );
  if (needed !== undefined)
    throw new Error(
      `${needed.file} is ${needed.size} bytes, and a schema is read from a Git tree only when each of its files is at most ${LARGEST} bytes`,
    );
  const copied = wanted.filter((entry) => entry.size <= LARGEST);
  const contents = git.readBlobs(copied.map((entry) => entry.oid));
  const at = (file: string) => path.join(root, file);
  const folder = (file: string) =>
    mkdirSync(path.dirname(at(file)), { recursive: true });
  for (const entry of copied) {
    folder(entry.file);
    writeFileSync(at(entry.file), contents.get(entry.oid) as Buffer);
  }
  const unwanted = listed.filter(
    (entry) =>
      entry.mode !== SYMLINK &&
      !wanted.includes(entry) &&
      /\.sql$/i.test(entry.file),
  );
  for (const entry of [...large, ...unwanted]) {
    folder(entry.file);
    writeFileSync(at(entry.file), UNREAD);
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
