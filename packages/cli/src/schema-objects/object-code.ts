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
 * The code of a linked schema object as a review reads it: the definition the
 * migrations of a Git tree leave, hashed.
 */
import { execFileSync } from "node:child_process";
import { objectNameParts } from "../operations/mutation/schema-links.js";
import { servesKbDependency } from "../plugins/project-config.js";
import { prepareChangedIndex } from "../traceability/changed-index.js";
import { readBlobsInBatches } from "../traceability/git-change-snapshot.js";
import {
  definitionHash,
  definitionsOf,
  pluginsOf,
  running,
  treeConfig,
  treeReader,
} from "./read.js";
import type { TreeReader } from "./tree.js";

/** Whether a record can name a schema object: a title that starts with a kind. */
function namesSchemaObject(title: string): boolean {
  return objectNameParts(title).kind !== "";
}

function git(
  workspaceRoot: string,
  args: readonly string[],
  env: Readonly<Record<string, string>> = {},
): Buffer {
  return execFileSync("git", [...args], {
    cwd: workspaceRoot,
    env: { ...process.env, ...env },
    maxBuffer: Number.POSITIVE_INFINITY,
  });
}

const text = (output: Buffer): string => output.toString("utf8").trim();

/**
 * The tree of the index, or of what staging every change would make it. Git
 * writes files as it stores them, so line endings hash as at the commit, and
 * the real index is left as it is.
 */
function writtenTree(workspaceRoot: string, staged: boolean): string {
  if (staged) return text(git(workspaceRoot, ["write-tree"]));
  const changed = prepareChangedIndex(workspaceRoot);
  try {
    return text(
      git(workspaceRoot, ["write-tree"], {
        ...changed.env,
        GIT_INDEX_FILE: changed.indexFile,
      }),
    );
  } finally {
    changed.dispose();
  }
}

/**
 * The definition hash of the object a record names, for `kibi
 * review-firm-edit`: of the index when `staged`, else of the working tree as
 * staging it would store it. Undefined for other code; a string says why the
 * object cannot be read.
 */
export async function schemaObjectCode(
  workspaceRoot: string,
  file: string,
  name: string,
  staged: boolean,
): Promise<Readonly<{ hash: string | undefined }> | string | undefined> {
  if (!namesSchemaObject(name) || servesKbDependency()) return undefined;
  const reader: TreeReader = {
    readGit: (args) => git(workspaceRoot, args),
    readBlobs: (oids) => readBlobsInBatches(workspaceRoot, oids),
  };
  let tree: string;
  try {
    tree = writtenTree(workspaceRoot, staged);
  } catch (error) {
    return `Git cannot tell what a commit would hold: ${(error as Error).message}`;
  }
  const config = treeConfig(reader, tree);
  if (config.problem !== undefined) return config.problem;
  // A repository with no commit yet has nothing an entry could have run.
  let committed = "";
  try {
    committed = text(
      git(workspaceRoot, ["rev-parse", "-q", "--verify", "HEAD"]),
    );
  } catch {
    // No HEAD.
  }
  const head = committed === "" ? { kibi: {} } : treeConfig(reader, committed);
  const entries = running(config, file);
  if (entries.length === 0) {
    if (head.problem !== undefined)
      return `${head.problem} at HEAD, so Kibi cannot tell whether an entry ran ${file} before this change.`;
    return running(head, file).length === 0
      ? undefined
      : `no kibi.schemas entry runs ${file} any longer. Restore the entry, link the object to a migration an entry runs, or remove the link.`;
  }
  const found = await treeReader({
    git: reader,
    side: { tree, config },
    workspaceRoot,
    plugins: pluginsOf(head, config),
  })(entries);
  return Array.isArray(found)
    ? { hash: definitionHash(definitionsOf(found, name)) }
    : found.reason;
}
