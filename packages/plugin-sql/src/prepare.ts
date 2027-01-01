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

import type { SchemaFileV1, SchemaSnapshotResultV1 } from "@getkibi/plugin-sdk";
import { flywayConflict } from "./flyway.js";
import { type ToolFile, orderConflict } from "./order.js";
import type { SqlStatement } from "./split.js";
import { type Migration, upSection } from "./up-section.js";

/** How the dialect splits a file into statements. */
export type Split = (
  sql: string,
  spans?: Array<readonly [number, number]>,
  comments?: Array<readonly [number, number]>,
) => SqlStatement[];

export function failure(
  code: string,
  error: unknown,
  file: string,
): SchemaSnapshotResultV1 {
  const message = error instanceof Error ? error.message : String(error);
  return {
    contractVersion: "kibi.schema-objects.v1",
    status: "failed",
    code,
    message:
      message === 'syntax error at or near "\\"'
        ? `${message}; psql meta commands such as \\restrict are not SQL`
        : message,
    file,
  };
}

type Prepared = Readonly<{
  files: readonly (ToolFile & Readonly<{ migration: Migration }>)[];
  paths: ReadonlySet<string>;
}>;

/**
 * What a migration tool would run of `input`, in its order: the Up section of
 * each file. A list the tool would not run as given is refused, for either
 * dialect.
 */
export function prepare(
  input: readonly SchemaFileV1[],
  split: Split,
): Prepared | SchemaSnapshotResultV1 {
  const paths = new Set<string>();
  for (const { path } of input) {
    if (paths.has(path))
      return failure("input", "the file is passed twice", path);
    paths.add(path);
  }
  // Path order binds Flyway's names, however the caller ordered the input, and
  // the input itself must not run against them either.
  const byPath = <T extends { path: string }>(files: readonly T[]) =>
    [...files].sort((left, right) =>
      // rationale: equivalent, a path passed twice was refused above, so no two compare equal.
      // Stryker disable next-line EqualityOperator
      left.path < right.path ? -1 : 1,
    );
  const flyway =
    flywayConflict(byPath(input), split) ?? flywayConflict(input, split);
  if (flyway) return failure("order", flyway.message, flyway.path);
  const files: (ToolFile & Readonly<{ migration: Migration }>)[] = [];
  for (const file of input) {
    if (/--> statement-breakpoint[^\S\n]*\S/.test(file.content))
      return failure(
        "migration",
        'text follows "--> statement-breakpoint" on its line, which Drizzle runs as the next statement and the database reads as a comment; start the next statement on a new line',
        file.path,
      );
    try {
      const migration = upSection(file.content, split);
      files.push({ ...file, tool: migration.tool, migration });
    } catch (error) {
      return failure("migration", error, file.path);
    }
  }
  const order = orderConflict(files);
  if (order) return failure("order", order.message, order.path);
  return { files, paths };
}
