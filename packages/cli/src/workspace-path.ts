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
