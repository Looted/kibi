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
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { objectNameParts } from "../operations/mutation/schema-links.js";
import { servesKbDependency } from "../plugins/project-config.js";
import {
  type ChangedIndex,
  prepareChangedIndex,
} from "../traceability/changed-index.js";
import { readBlobsInBatches } from "../traceability/git-change-snapshot.js";
import {
  definitionHash,
  definitionsOf,
  manifestConfig,
  pluginsOf,
  running,
  treeConfig,
  treeReader,
} from "./read.js";
import type { TreeReader } from "./tree.js";

/** Whether a record can name a schema object: a title that starts with a kind. */
export function namesSchemaObject(title: string): boolean {
  return objectNameParts(title).kind !== "";
}

function git(
  workspaceRoot: string,
  args: readonly string[],
  env?: NodeJS.ProcessEnv,
): Buffer {
  return execFileSync("git", [...args], {
    cwd: workspaceRoot,
    env,
    maxBuffer: Number.POSITIVE_INFINITY,
    // Git's warnings, about line endings say, stay off the terminal.
    stdio: "pipe",
  });
}

const text = (output: Buffer): string => output.toString("utf8").trim();

const reading = (root: string, env?: NodeJS.ProcessEnv): TreeReader => ({
  readGit: (args) => git(root, args, env),
  readBlobs: (oids) => readBlobsInBatches(root, oids, env),
});

/** `package.json` as the index holds it, or as it is on disk. */
function manifest(workspaceRoot: string, staged: boolean): string {
  if (staged)
    return git(workspaceRoot, ["ls-files", "--", "package.json"]).length === 0
      ? "{}"
      : // A file only marked to be added holds nothing yet.
        text(git(workspaceRoot, ["show", ":package.json"])) || "{}";
  const file = path.join(workspaceRoot, "package.json");
  return existsSync(file) ? readFileSync(file).toString() : "{}";
}

/**
 * The definition hash of the object a record names, for `kibi
 * review-firm-edit`: of the index when `staged`, else of the working tree as
 * staging it would store it. The index is the one `GIT_INDEX_FILE` names, if
 * any. Undefined for other code; a string says why the
 * object cannot be read. Git writes the tree through a copy of the index, so
 * the real one is left as it is, and only for a file an entry runs.
 */
export async function schemaObjectCode(
  workspaceRoot: string,
  file: string,
  name: string,
  staged: boolean,
): Promise<Readonly<{ hash: string | undefined }> | string | undefined> {
  if (!namesSchemaObject(name) || servesKbDependency()) return undefined;
  const config = manifestConfig(() => manifest(workspaceRoot, staged));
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
  const head =
    committed === ""
      ? { kibi: {} }
      : treeConfig(reading(workspaceRoot), committed);
  const entries = running(config, file);
  if (entries.length === 0) {
    if (head.problem !== undefined)
      return `${head.problem} at HEAD, so Kibi cannot tell whether an entry ran ${file} before this change.`;
    return running(head, file).length === 0
      ? undefined
      : `no kibi.schemas entry runs ${file} any longer. Restore the entry, link the object to a migration an entry runs, or remove the link.`;
  }
  let index: ChangedIndex | undefined;
  try {
    // The index this process was given, which `git commit -a` and
    // `git commit <file>` name for their hooks. For a staged review the copy
    // is left as that index is.
    index = prepareChangedIndex(
      workspaceRoot,
      undefined,
      (args, options) =>
        staged && args.includes("add")
          ? // rationale: equivalent, what `git add` prints is never read.
            // Stryker disable next-line StringLiteral
            ""
          : git(options.cwd, args, options.env).toString("utf8"),
      process.env.GIT_INDEX_FILE,
    );
    const env = {
      ...process.env,
      ...index.env,
      GIT_INDEX_FILE: index.indexFile,
    };
    const found = await treeReader({
      git: reading(workspaceRoot, env),
      side: {
        tree: text(git(workspaceRoot, ["write-tree"], env)),
        config,
      },
      workspaceRoot,
      plugins: pluginsOf(head, config),
    })(entries);
    if (Array.isArray(found))
      return { hash: definitionHash(definitionsOf(found, name)) };
    return found.reason.includes("matches no file")
      ? `${found.reason} (removing the link, or the entry, resolves this)`
      : found.reason;
  } catch (error) {
    return `Git cannot tell what a commit would hold: ${(error as Error).message}`;
  } finally {
    index?.dispose();
  }
}
