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
 * The SQL schema a Git tree builds: what its package.json configures, and the
 * objects each entry's migrations leave, read from a copy of the tree.
 */
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  type ProjectKibiConfig,
  type ProjectSchemaConfig,
  type SchemaObjectV1,
  validateProjectKibiConfig,
} from "@getkibi/plugin-sdk";
import {
  type EntryRead,
  reachesInto,
  readEntrySchema,
  takesPath,
} from "../plugins/schema-sources.js";
import { matchWorkspaceFiles } from "../public/proof-sources.js";
import { type TreeReader, withTreeCopy } from "./tree.js";

export type Config = Readonly<{
  /** `package.json` `kibi`, empty where it cannot be read. */
  kibi: ProjectKibiConfig;
  problem?: string;
}>;

/** One side of the change: what it configures, and the tree that holds it. */
export type Side = Readonly<{ tree: string; config: Config }>;

/** The entries whose patterns take in `file`, in one order on every side. */
export function running(config: Config, file: string): ProjectSchemaConfig[] {
  return (config.kibi.schemas ?? [])
    .filter((entry) => takesPath(entry, file))
    .sort((one, other) =>
      JSON.stringify(one).localeCompare(JSON.stringify(other)),
    );
}

export const treeConfig = (git: TreeReader, tree: string): Config =>
  manifestConfig(() => {
    const listed = git
      .readGit(["ls-tree", "--full-tree", tree, "--", "package.json"])
      .toString("utf8");
    return listed === ""
      ? "{}"
      : git.readGit(["show", `${tree}:package.json`]).toString("utf8");
  });

/** What the `package.json` that `read` gives configures. */
export function manifestConfig(read: () => string): Config {
  try {
    const manifest = JSON.parse(read()) as { kibi?: unknown };
    return { kibi: validateProjectKibiConfig(manifest.kibi) };
  } catch (error) {
    return {
      kibi: {},
      problem: `package.json cannot be read: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/** The plugin rows of the base, or of the change where the base lists none. */
export function pluginsOf(base: Config, staged: Config): ProjectKibiConfig {
  return base.kibi.plugins?.length ? base.kibi : staged.kibi;
}

export type Snapshot = Extract<EntryRead, { ok: true }>["objects"];

/** An object's definitions, one for each entry that runs its file. */
export function definitionsOf(
  reads: readonly Snapshot[],
  name: string,
): (SchemaObjectV1 | null)[] {
  return reads.map(
    (objects) => objects.find((object) => object.name === name) ?? null,
  );
}

/** The hash a review binds to; undefined when no entry has the object. */
export function definitionHash(
  found: readonly (SchemaObjectV1 | null)[],
): string | undefined {
  if (found.every((object) => object === null)) return undefined;
  const definitions = found.map((object) => object?.definition ?? null);
  return createHash("sha256")
    .update(
      definitions.length === 1
        ? String(definitions[0])
        : JSON.stringify(definitions),
    )
    .digest("hex");
}

export type Failure = Extract<EntryRead, { ok: false }>;

/** Read each entry of one tree once, all from one copy of it. */
export function treeReader(input: {
  git: TreeReader;
  side: Side;
  workspaceRoot: string;
  plugins: ProjectKibiConfig;
}) {
  const reads = new Map<string, EntryRead>();
  return async (
    entries: readonly ProjectSchemaConfig[],
  ): Promise<Snapshot[] | Failure> => {
    // The copy holds only what the tree's own entries take.
    // rationale: equivalent, nothing asked for is among what a mutant lists.
    // Stryker disable next-line ArrayDeclaration
    const own = input.side.config.kibi.schemas ?? [];
    const foreign = entries.find(
      (entry) => !own.some((listed) => isDeepStrictEqual(listed, entry)),
    );
    if (foreign !== undefined)
      return {
        ok: false,
        reason: `${JSON.stringify(foreign)} is not a kibi.schemas entry of this Git tree's package.json, so the tree cannot be read for it`,
        plugin: false,
      };
    const unread = entries.filter((entry) => !reads.has(JSON.stringify(entry)));
    if (unread.length > 0)
      try {
        await withTreeCopy(
          {
            git: input.git,
            tree: input.side.tree,
            workspaceRoot: input.workspaceRoot,
            schemas: own,
          },
          async (root, submodules) => {
            for (const entry of unread) {
              const hole = submodules.find((folder) =>
                reachesInto(entry, folder),
              );
              if (hole !== undefined) {
                reads.set(JSON.stringify(entry), {
                  ok: false,
                  reason: `${hole} is a submodule, whose files this Git tree does not hold, and a kibi.schemas entry can run files in it: if no migration is there, add ${JSON.stringify(`${hole}/**`)} to the entry's "exclude"`,
                  plugin: false,
                });
                continue;
              }
              reads.set(
                JSON.stringify(entry),
                await readEntrySchema({
                  root,
                  pluginRoot: input.workspaceRoot,
                  plugins: input.plugins,
                  schemas: own,
                  entry,
                  match: (patterns, exclude) =>
                    matchWorkspaceFiles(root, patterns, exclude),
                }),
              );
            }
          },
        );
      } catch (error) {
        return {
          ok: false,
          reason: error instanceof Error ? error.message : String(error),
          plugin: false,
        };
      }
    const found = entries.map(
      (entry) => reads.get(JSON.stringify(entry)) as EntryRead,
    );
    const failed = found.find((read): read is Failure => !read.ok);
    return (
      failed ?? found.map((read) => (read as { objects: Snapshot }).objects)
    );
  };
}
