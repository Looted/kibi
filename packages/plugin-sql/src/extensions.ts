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

import type { Extensions } from "@electric-sql/pglite";

/** The extensions PGlite ships, by the name `CREATE EXTENSION` uses. */
const CONTRIB = [
  "amcheck",
  "auto_explain",
  "bloom",
  "btree_gin",
  "btree_gist",
  "citext",
  "cube",
  "dict_int",
  "dict_xsyn",
  "earthdistance",
  "file_fdw",
  "fuzzystrmatch",
  "hstore",
  "intarray",
  "isn",
  "lo",
  "ltree",
  "pg_trgm",
  "pgcrypto",
  "seg",
  "tablefunc",
  "tcn",
  "tsm_system_rows",
  "tsm_system_time",
  "unaccent",
  "uuid-ossp",
];

export async function loadExtensions(
  names: readonly string[],
): Promise<{ extensions: Extensions; unknown: string[] }> {
  const extensions: Extensions = {};
  const unknown: string[] = [];
  for (const name of names) {
    if (name === "vector") {
      extensions["vector"] = (
        await import("@electric-sql/pglite/vector")
      ).vector;
    } else if (CONTRIB.includes(name)) {
      // PGlite names its modules with underscores.
      const module = name.replace("-", "_");
      extensions[module] = (
        await import(`@electric-sql/pglite/contrib/${module}`)
      )[module];
    } else unknown.push(name);
  }
  return { extensions, unknown };
}
