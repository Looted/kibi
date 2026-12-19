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

import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { IMPORT_SPECIFIER } from "../operations/proof/code-certificates.js";
import { codeLanguage } from "../operations/proof/code-languages.js";
import { linkIgnoredEntries } from "../operations/proof/replay-base-worktree.js";

type TreeEntry = Readonly<{ mode: string; oid: string }>;

/** The staged code a domain is read from: its files, and a scratch copy of them. */
export type StagedCodeTree = Readonly<{
  /**
   * `entry`, the staged files it imports (through symlinks too) and the
   * paths an import that does not resolve would have named: a commit that
   * stages any of them can change the members `entry` defines.
   */
  closure(entry: string): readonly string[];
  /** The scratch directory holding `entry` and its closure from the staged tree. */
  materialize(entry: string): string;
  /** Remove the scratch directory. */
  dispose(): void;
}>;

const SCRIPT_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
];
const SYMLINK_MODE = "120000";
const CONFIG_FILE = /^(?:package\.json|tsconfig[^/]*\.json)$/;

/** The paths a relative import specifier may name, most specific first. */
function importCandidates(joined: string): string[] {
  const extension = path.posix.extname(joined);
  const stem = extension === "" ? joined : joined.slice(0, -extension.length);
  return [
    joined,
    // TypeScript names the compiled file in an import.
    ...(/^\.[cm]?js$/.test(extension)
      ? [".ts", ".tsx", ".mts", ".cts"].map((ending) => stem + ending)
      : []),
    ...SCRIPT_EXTENSIONS.map((ending) => joined + ending),
    ...SCRIPT_EXTENSIONS.map((ending) => `${joined}/index${ending}`),
  ];
}

/**
 * Opens the staged tree for reading domains: only the file a domain is read
 * from and what it imports are copied out of the index, never the whole
 * tree, so the cost does not grow with the repository and attributes such as
 * export-ignore cannot hide a file. The workspace's installed dependencies
 * are linked in, so the code being committed loads as it will in the
 * working tree.
 */
export function openStagedCodeTree(
  workspaceRoot: string,
  tree: string,
  readGit: (args: readonly string[]) => Buffer,
): StagedCodeTree {
  let listing: Map<string, TreeEntry> | undefined;
  const entries = (): Map<string, TreeEntry> => {
    if (listing !== undefined) return listing;
    listing = new Map();
    for (const row of readGit(["ls-tree", "-r", "-z", tree])
      .toString("utf8")
      .split("\0")) {
      const tab = row.indexOf("\t");
      const [mode, type, oid] = row.slice(0, tab).split(" ");
      // A submodule holds no file of this repository.
      if (tab > 0 && type === "blob")
        listing.set(row.slice(tab + 1), { mode: mode ?? "", oid: oid ?? "" });
    }
    return listing;
  };
  let configFiles: Map<string, string[]> | undefined;
  const configs = (): Map<string, string[]> => {
    if (configFiles !== undefined) return configFiles;
    configFiles = new Map();
    for (const name of entries().keys()) {
      if (!CONFIG_FILE.test(path.posix.basename(name))) continue;
      const folder = path.posix.dirname(name);
      configFiles.set(folder, [...(configFiles.get(folder) ?? []), name]);
    }
    return configFiles;
  };
  const read = (file: string): Buffer =>
    readGit(["cat-file", "blob", (entries().get(file) as TreeEntry).oid]);
  /** Where a symlink points, inside the tree; null when it leaves it. */
  const linkTarget = (link: string): string | null => {
    const text = read(link).toString("utf8");
    if (path.posix.isAbsolute(text)) return null;
    const target = path.posix.normalize(
      path.posix.join(path.posix.dirname(link), text),
    );
    return target.startsWith("..") ? null : target;
  };

  const closures = new Map<string, readonly string[]>();
  const closure = (entry: string): readonly string[] => {
    const known = closures.get(entry);
    if (known !== undefined) return known;
    const found = new Set<string>();
    const queue = [entry];
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
      if (found.has(next)) continue;
      found.add(next);
      const staged = entries().get(next);
      if (staged === undefined) continue;
      if (staged.mode === SYMLINK_MODE) {
        const target = linkTarget(next);
        if (target !== null) queue.push(target);
        continue;
      }
      if (codeLanguage(next) !== "js") {
        // Python and Prolog load their neighbours by name: take the files
        // beside the domain's.
        if (next === entry)
          for (const [file, other] of entries())
            if (
              other.mode !== SYMLINK_MODE &&
              path.posix.dirname(file) === path.posix.dirname(entry) &&
              codeLanguage(file) === codeLanguage(entry)
            )
              queue.push(file);
        continue;
      }
      for (const match of read(next)
        .toString("utf8")
        .matchAll(IMPORT_SPECIFIER)) {
        const specifier = match[1] as string;
        if (!specifier.startsWith(".")) continue;
        const joined = path.posix.normalize(
          path.posix.join(path.posix.dirname(next), specifier),
        );
        if (joined.startsWith("..")) continue;
        const candidates = importCandidates(joined);
        const resolved = candidates.find((file) => entries().has(file));
        // An import that resolves to nothing names every path it could have
        // meant: staging one of them (or deleting the file it was) matters.
        if (resolved === undefined)
          for (const file of candidates) found.add(file);
        else queue.push(resolved);
      }
    }
    const files = [...found];
    closures.set(entry, files);
    return files;
  };

  let directory: string | undefined;
  const written = new Set<string>();
  const write = (root: string, file: string): void => {
    if (written.has(file)) return;
    written.add(file);
    const staged = entries().get(file);
    if (staged === undefined) return;
    const absolute = path.join(root, file);
    mkdirSync(path.dirname(absolute), { recursive: true });
    if (staged.mode === SYMLINK_MODE) {
      // A link that leaves the tree is not recreated: it names no staged code.
      if (linkTarget(file) !== null)
        symlinkSync(read(file).toString("utf8"), absolute);
    } else writeFileSync(absolute, read(file));
  };
  return {
    closure,
    materialize(entry) {
      const files = closure(entry);
      if (directory === undefined) {
        directory = mkdtempSync(path.join(tmpdir(), "kibi-staged-code-"));
        try {
          linkIgnoredEntries(workspaceRoot, directory);
        } catch (error) {
          rmSync(directory, { recursive: true, force: true });
          directory = undefined;
          throw error;
        }
      }
      for (const file of files) write(directory, file);
      // The package and compiler settings that decide how the files load.
      for (const file of files)
        for (
          let folder = path.posix.dirname(file);
          ;
          folder = path.posix.dirname(folder)
        ) {
          for (const name of configs().get(folder) ?? [])
            write(directory, name);
          if (folder === ".") break;
        }
      return directory;
    },
    dispose() {
      if (directory !== undefined)
        rmSync(directory, { recursive: true, force: true });
      directory = undefined;
    },
  };
}
