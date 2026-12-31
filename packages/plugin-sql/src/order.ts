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

import type { SchemaFileV1 } from "@getkibi/plugin-sdk";

type Refusal = { path: string; message: string };

/** A postgrator file: its version, whether it runs or undoes, and its name. */
const DO_UNDO = /^(\d+)\.(do|undo)(?:\..*)?\.sql$/;

/** The folder of `path` and the version and action its name gives. */
function postgrator(path: string) {
  const at = path.lastIndexOf("/") + 1;
  const found = DO_UNDO.exec(path.slice(at));
  if (!found) return undefined;
  const version = BigInt(found[1] as string);
  return { action: found[2], key: `${path.slice(0, at)}${version}` };
}

/** A file, and the tool whose section markers it holds. */
export type ToolFile = SchemaFileV1 & Readonly<{ tool?: string | undefined }>;

/**
 * Why the files of goose, sql-migrate, dbmate, golang-migrate or postgrator
 * would not run as given: a down migration among them, or an order of the tool
 * that is not the given one.
 */
export function orderConflict(files: readonly ToolFile[]): Refusal | undefined {
  const paths = new Set(files.map((file) => file.path));
  const done = new Set<string>();
  for (const { path } of files) {
    const found = postgrator(path);
    if (found?.action === "do") done.add(found.key);
  }
  const latest = new Map<string, { version: bigint; name: string }>();
  const named = new Map<string, string>();
  for (const { path, tool } of files) {
    const up = path.replace(/\.down\.sql$/, ".up.sql");
    if (up !== path && paths.has(up))
      return {
        path,
        message:
          "this down migration stands beside its up migration; leave it out with kibi.schemas exclude",
      };
    const own = postgrator(path);
    if (own?.action === "undo" && done.has(own.key))
      return {
        path,
        message:
          "this undo migration stands beside its do migration; leave it out with kibi.schemas exclude",
      };
    const kind =
      tool === "goose" || tool === "sql-migrate"
        ? tool
        : path.endsWith(".up.sql")
          ? "golang-migrate"
          : own?.action === "do"
            ? "postgrator"
            : undefined;
    const at = path.lastIndexOf("/") + 1;
    const name = path.slice(at);
    // dbmate runs the files of a folder in the order of their names.
    if (tool === "dbmate") {
      const folder = path.slice(0, at);
      const last = named.get(folder) ?? "";
      // rationale: equivalent, a path is passed once, so no two names match.
      // Stryker disable next-line EqualityOperator
      if (name < last)
        return {
          path,
          message: `dbmate runs ${name} before ${last}, but here it runs after it; pad the numbers to one width`,
        };
      named.set(folder, name);
    }
    const digits = /^\d+/.exec(name)?.[0];
    if (kind === undefined || digits === undefined) continue;
    const version = BigInt(digits);
    // Each directory is a set of migrations of its own.
    const set = `${kind} ${path.slice(0, at)}`;
    const before = latest.get(set);
    // sql-migrate tells files of one number apart by their names.
    if (before && version === before.version && kind !== "sql-migrate")
      return {
        path,
        message: `${kind} rejects two migrations of one version: ${before.name} and ${name}`,
      };
    // Within one number, which only sql-migrate takes twice, names decide.
    if (
      before &&
      (version < before.version ||
        // rationale: equivalent for "<=", a path is passed once, so no two names match.
        // Stryker disable next-line EqualityOperator
        (version === before.version && name < before.name))
    )
      return {
        path,
        message: `${kind} runs ${name} before ${before.name}, but here it runs after it; give them in that order`,
      };
    latest.set(set, { version, name });
  }
  return undefined;
}
