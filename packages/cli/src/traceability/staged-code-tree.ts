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

import { execFileSync } from "node:child_process";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CodeTrace } from "../operations/proof/code-trace.js";
import { linkIgnoredEntries } from "../operations/proof/replay-base-worktree.js";
import {
  SYMLINK_MODE,
  type TreeEntry,
  type TreeIndex,
  linkTarget,
  resolveStagedLoads,
} from "./staged-code-resolver.js";

/** The staged code a domain is read from: its files, and a scratch copy of them. */
export type StagedCodeTree = Readonly<{
  /**
   * `entry`, the staged files it loads (imports, aliases, workspace
   * packages, symlinked directories, Python and Prolog loads) and the paths
   * a load that does not resolve would have named: a commit that stages any
   * of them can change the members `entry` defines.
   */
  closure(entry: string): readonly string[];
  /**
   * Whether some load of `entry` could not be resolved to tracked files, so
   * any staged file may be one it loads and the whole tree is read.
   */
  unbounded(entry: string): boolean;
  /** The scratch directory holding `entry` and what it loads from the staged tree. */
  materialize(entry: string): string;
  /**
   * The scratch directory once it holds every file of the staged tree, for a
   * read that found the copy of `entry`'s loads incomplete; null when it
   * already did.
   */
  widen(entry: string): string | null;
  /**
   * Whether the scratch directory `root` differs from the staged tree where
   * a read looked: a probed path the copy lacks that the tree has, or a
   * listed directory holding fewer entries than the tree's.
   */
  differs(trace: CodeTrace, root: string): boolean;
  /** Remove the scratch directory. */
  dispose(): void;
}>;

const CONFIG_FILE = /^(?:package\.json|tsconfig[^/]*\.json)$/;

/** Git's environment for a child that must not see the hook's repository variables. */
function plainGitEnv(
  extra: Readonly<Record<string, string>>,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(process.env))
    if (!name.startsWith("GIT_")) env[name] = value;
  return { ...env, ...extra };
}

/**
 * Check the whole of a tree out into `directory`. The tree is read into an
 * index file of its own, so neither the repository's index nor its working
 * tree is touched, and files stream to disk rather than through a buffer.
 */
function checkoutTree(workspaceRoot: string, tree: string, directory: string) {
  const scratch = mkdtempSync(path.join(tmpdir(), "kibi-staged-index-"));
  try {
    const env = plainGitEnv({ GIT_INDEX_FILE: path.join(scratch, "index") });
    const run = (args: string[]) =>
      execFileSync("git", args, { cwd: workspaceRoot, env, stdio: "pipe" });
    run(["read-tree", tree]);
    run(["checkout-index", "-a", "-f", `--prefix=${directory}/`]);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/**
 * Opens the staged tree for reading domains. Only the directories a domain's
 * loads pass through are listed, and only the files it loads are copied out
 * of the index, so the cost does not grow with the repository and attributes
 * such as export-ignore cannot hide a file. A load that cannot be resolved
 * to tracked files reads the whole tree out of a throwaway index, so the
 * gate never reads less than `kibi check`. The workspace's installed
 * dependencies are linked in, so the code being committed loads as it will
 * in the working tree.
 */
export function openStagedCodeTree(
  workspaceRoot: string,
  tree: string,
  readGit: (args: readonly string[]) => Buffer,
): StagedCodeTree {
  const directories = new Map<string, Map<string, TreeEntry>>();
  const list = (directory: string): Map<string, TreeEntry> => {
    const known = directories.get(directory);
    if (known !== undefined) return known;
    const listing = new Map<string, TreeEntry>();
    const rows = readGit(
      directory === ""
        ? ["ls-tree", "-z", tree]
        : ["ls-tree", "-z", tree, "--", `:(literal)${directory}/`],
    )
      .toString("utf8")
      .split("\0");
    for (const row of rows) {
      const tab = row.indexOf("\t");
      const [mode, type, oid] = row.slice(0, tab).split(" ");
      // A submodule holds no file of this repository.
      if (tab > 0 && (type === "blob" || type === "tree"))
        listing.set(path.posix.basename(row.slice(tab + 1)), {
          mode: mode ?? "",
          type,
          oid: oid ?? "",
        });
    }
    directories.set(directory, listing);
    return listing;
  };
  /** Whether the copy lacks anything the tree holds under `directory`. */
  const subtreeDiffers = (root: string, directory: string): boolean => {
    for (const name of index.names(directory)) {
      const child = directory === "" ? name : `${directory}/${name}`;
      try {
        lstatSync(path.join(root, child));
      } catch {
        return true;
      }
      if (index.entry(child)?.type === "tree" && subtreeDiffers(root, child))
        return true;
    }
    return false;
  };
  const contents = new Map<string, Buffer>();
  const index: TreeIndex = {
    entry(file) {
      if (file === "") return { mode: "040000", type: "tree", oid: "" };
      const dir = path.posix.dirname(file);
      return list(dir === "." ? "" : dir).get(path.posix.basename(file));
    },
    read(file) {
      const oid = (index.entry(file) as TreeEntry).oid;
      let content = contents.get(oid);
      if (content === undefined) {
        content = readGit(["cat-file", "blob", oid]);
        contents.set(oid, content);
      }
      return content;
    },
    names: (directory) => [...list(directory).keys()],
  };

  const loads = new Map<string, ReturnType<typeof resolveStagedLoads>>();
  const resolved = (entry: string) => {
    let known = loads.get(entry);
    if (known === undefined) {
      known = resolveStagedLoads(index, workspaceRoot, entry);
      loads.set(entry, known);
    }
    return known;
  };
  const closure = (entry: string): readonly string[] => resolved(entry).files;

  let directory: string | undefined;
  let whole = false;
  const written = new Set<string>();
  const write = (root: string, file: string): void => {
    if (written.has(file)) return;
    written.add(file);
    const staged = index.entry(file);
    if (staged?.type !== "blob") return;
    const absolute = path.join(root, file);
    mkdirSync(path.dirname(absolute), { recursive: true });
    if (staged.mode === SYMLINK_MODE) {
      // A link that leaves the tree is not recreated: it names no staged code.
      if (linkTarget(index, file) !== null)
        symlinkSync(index.read(file).toString("utf8"), absolute);
    } else writeFileSync(absolute, index.read(file));
  };
  /** Configuration files up the directories of `files`: how they load. */
  const configurations = (files: readonly string[]): string[] => {
    const names: string[] = [];
    for (const file of files)
      for (
        let folder = path.posix.dirname(file);
        ;
        folder = path.posix.dirname(folder)
      ) {
        const at = folder === "." ? "" : folder;
        for (const name of index.names(at))
          if (
            CONFIG_FILE.test(name) &&
            index.entry(at === "" ? name : `${at}/${name}`)?.type === "blob"
          )
            names.push(at === "" ? name : `${at}/${name}`);
        if (folder === ".") break;
      }
    return names;
  };
  return {
    closure,
    unbounded: (entry) => resolved(entry).unbounded,
    differs(trace, root) {
      for (const probed of [...trace.files, ...trace.directories]) {
        if (probed === "" || index.entry(probed) === undefined) continue;
        try {
          lstatSync(path.join(root, probed));
        } catch {
          return true;
        }
      }
      for (const listed of trace.directories) {
        if (index.entry(listed)?.type !== "tree") continue;
        const held = new Set(readdirSync(path.join(root, listed)));
        if (index.names(listed).some((name) => !held.has(name))) return true;
      }
      for (const listed of trace.trees ?? [])
        if (subtreeDiffers(root, listed)) return true;
      return false;
    },
    widen(entry) {
      if (whole) return null;
      const copy = materialize(entry);
      // The bounded copy was materialized for a load that resolved.
      checkoutTree(workspaceRoot, tree, copy);
      whole = true;
      return copy;
    },
    materialize,
    dispose() {
      if (directory !== undefined)
        rmSync(directory, { recursive: true, force: true });
      directory = undefined;
      whole = false;
      written.clear();
    },
  };
  function materialize(entry: string): string {
    const { files, unbounded } = resolved(entry);
    if (directory === undefined) {
      directory = mkdtempSync(path.join(tmpdir(), "kibi-staged-code-"));
      try {
        if (unbounded) {
          checkoutTree(workspaceRoot, tree, directory);
          whole = true;
        }
        linkIgnoredEntries(workspaceRoot, directory);
      } catch (error) {
        rmSync(directory, { recursive: true, force: true });
        directory = undefined;
        whole = false;
        throw error;
      }
    } else if (unbounded && !whole) {
      checkoutTree(workspaceRoot, tree, directory);
      whole = true;
    }
    if (!whole) {
      for (const file of files) write(directory, file);
      for (const file of configurations(files)) write(directory, file);
    }
    return directory;
  }
}
