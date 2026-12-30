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

import path from "node:path";

/**
 * A file path a caller typed, as the workspace records it: slashes for
 * backslashes, no leading `./`, and an absolute path under the workspace root
 * made relative to it. `null` when the path is absolute and lies outside the
 * workspace, so the caller can refuse it.
 */
export function workspaceRelativePath(
  workspaceRoot: string,
  typed: string,
): string | null {
  const slashed = typed.replaceAll("\\", "/");
  const absolute = slashed.startsWith("/") || /^[A-Za-z]:\//.test(slashed);
  if (!absolute) return slashed.replace(/^(?:\.\/)+/, "");
  const root = path.resolve(workspaceRoot).replaceAll("\\", "/");
  const rooted = root.endsWith("/") ? root : `${root}/`;
  return slashed.startsWith(rooted) ? slashed.slice(rooted.length) : null;
}

/** A property that names files: `file`, `path`, `sourceFile`, `source_file`. */
const PATH_PROPERTY = /(?:file|path)s?$/i;

/**
 * The input of a call Kibi offers, with every file it names by an absolute
 * path inside the workspace written relative to the workspace, so the call
 * means the same in any checkout. Other values, a path outside the workspace
 * among them, stay as they are. So does a value with a backslash where a
 * backslash can be part of a file name, and everything under a `plan`, which
 * is approved by the hash of its own bytes. An input with nothing to rewrite
 * is returned itself, not a copy.
 */
export function withWorkspaceRelativePaths(
  workspaceRoot: string,
  value: unknown,
  property?: string,
): unknown {
  if (property === "plan") return value;
  if (typeof value === "string") {
    if (!PATH_PROPERTY.test(String(property)) || !path.isAbsolute(value))
      return value;
    // Where `/` separates, rewriting slashes would name another file.
    if (path.sep === "/" && value.includes("\\")) return value;
    return workspaceRelativePath(workspaceRoot, path.resolve(value)) ?? value;
  }
  let rewritten = false;
  // Any other value that holds nothing has no entries, so it is returned as is.
  const entries = Object.entries(Object(value)).map(([key, item]) => {
    // The items of a list are named by the property that holds the list.
    const next = withWorkspaceRelativePaths(
      workspaceRoot,
      item,
      Array.isArray(value) ? property : key,
    );
    rewritten ||= next !== item;
    return [key, next] as const;
  });
  if (!rewritten) return value;
  return Array.isArray(value)
    ? entries.map(([, item]) => item)
    : Object.fromEntries(entries);
}
