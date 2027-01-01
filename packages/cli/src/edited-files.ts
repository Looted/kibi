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

/**
 * The files being edited, as a search's confidence anchor reads them: the
 * working tree's uncommitted changes. Hooks record a session's edits under the
 * host's session id, which the MCP server and the CLI never learn, so Git is
 * the one record every host and a hostless call share. A file only read is not
 * in it.
 */

import { spawnSync } from "node:child_process";

/** Most edited files a search anchors on. */
export const MAX_EDITED_FILES = 200;

/** Staged first, then changed, then new: the order the cap keeps them in. */
const LISTINGS: readonly (readonly string[])[] = [
  ["diff", "--cached", "--name-only", "--no-renames", "--relative", "-z"],
  ["ls-files", "--modified", "-z"],
  ["ls-files", "--others", "--exclude-standard", "-z"],
];

/**
 * Workspace-relative files with uncommitted changes: staged, unstaged and new
 * files Git does not ignore, without the knowledge base's own. Empty outside a
 * Git work tree.
 */
export function editedFiles(workspaceRoot: string): string[] {
  const files = new Set<string>();
  for (const listing of LISTINGS) {
    // Both commands name files from the directory they run in, and `ls-files`
    // lists only those below it.
    const done = spawnSync("git", [...listing], {
      cwd: workspaceRoot,
      encoding: "utf8",
      timeout: 3_000,
      maxBuffer: 16 * 1024 * 1024,
    });
    if (done.status !== 0) continue;
    for (const file of done.stdout.split("\0")) {
      if (file !== "" && !file.startsWith(".kb/")) files.add(file);
      if (files.size === MAX_EDITED_FILES) return [...files];
    }
  }
  return [...files];
}
