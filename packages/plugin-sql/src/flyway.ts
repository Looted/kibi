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
import type { Split } from "./prepare.js";
import { splitStatements } from "./split.js";

/** Flyway's versioned (V), baseline (B), repeatable (R) and undo (U) names. */
const VERSIONED = /^[BV](\d+(?:[._]\d+)*)__/;
const UNDO = /^U[\d._]+__/;
const REPEATABLE = /^R__(.*?)(?:\.[sS][qQ][lL])?$/;

/**
 * Where Flyway puts a file: versions first, by number, then repeatables by
 * description. Keys compare as strings.
 */
function flywayKey(name: string): string | undefined {
  const repeatable = REPEATABLE.exec(name);
  if (repeatable) return `1${(repeatable[1] as string).replaceAll("_", " ")}`;
  const version = VERSIONED.exec(name)?.[1];
  if (version === undefined) return undefined;
  const parts = version.split(/[._]/).map((part) => part.padStart(40, "0"));
  // 1.0 is 1: trailing zero parts add nothing.
  // rationale: equivalent for /(?:0)+$/: every part has 40 digits, so zeros cut off a part's end never change how two keys compare.
  // Stryker disable next-line Regex
  return `0${parts.join("").replace(/(?:0{40})+$/, "")}`;
}

/** The events of flyway-core's `Event`, which name its SQL callback files. */
const CALLBACK_EVENTS = [
  "beforeClean",
  "afterClean",
  "afterCleanError",
  "beforeMigrate",
  "beforeEachMigrate",
  "beforeEachMigrateStatement",
  "afterEachMigrateStatement",
  "afterEachMigrateStatementError",
  "afterEachMigrate",
  "afterEachMigrateError",
  "beforeRepeatables",
  "afterVersioned",
  "afterMigrateApplied",
  "afterMigrate",
  "afterMigrateError",
  "beforeUndo",
  "beforeEachUndo",
  "beforeEachUndoStatement",
  "afterEachUndoStatement",
  "afterEachUndoStatementError",
  "afterEachUndo",
  "afterEachUndoError",
  "afterUndo",
  "afterUndoError",
  "beforeValidate",
  "afterValidate",
  "afterValidateError",
  "beforeBaseline",
  "afterBaseline",
  "afterBaselineError",
  "beforeRepair",
  "afterRepair",
  "afterRepairError",
  "beforeInfo",
  "afterInfo",
  "afterInfoError",
  "afterMigrateOperationFinish",
  "afterInfoOperationFinish",
  "afterCleanOperationFinish",
  "afterValidateOperationFinish",
  "afterUndoOperationFinish",
  "afterRepairOperationFinish",
  "afterBaselineOperationFinish",
  "afterReportGenerated",
  "createSchema",
  "beforeCreateSchema",
  "beforeConnect",
  "afterConnect",
];
const CALLBACK = new RegExp(
  `^(?:${CALLBACK_EVENTS.join("|")})(?:__.*)?\\.[sS][qQ][lL]$`,
);

const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

/**
 * On a new database Flyway runs its latest baseline migration and then only
 * the versions above it, so running the others too is another history.
 */
function baselineConflict(
  paths: readonly string[],
): { path: string; message: string } | undefined {
  const files = paths.map((path) => {
    const name = baseName(path);
    return { path, name, key: flywayKey(name) };
  });
  let latest: { path: string; name: string; key: string } | undefined;
  for (const { path, name, key } of files)
    if (name.startsWith("B") && key !== undefined)
      if (!latest || key > latest.key) latest = { path, name, key };
  if (latest === undefined) return undefined;
  const { key, name: baseline, path: kept } = latest;
  // A name that is not Flyway's counts as a repeatable's: never skipped.
  const skipped = files.find(
    (file) => file.path !== kept && (file.key ?? "1") <= key,
  );
  return (
    skipped && {
      path: skipped.path,
      message: `Flyway starts a new database at ${baseline} and does not run ${skipped.name}; leave one of them out with exclude`,
    }
  );
}

/** Whether any of `paths` has a name of Flyway's. */
export function namesFlyway(paths: readonly string[]): boolean {
  return paths.some((path) => {
    const name = baseName(path);
    return UNDO.test(name) || flywayKey(name) !== undefined;
  });
}

/** Two files that Flyway takes for one migration. */
function duplicateConflict(
  paths: readonly string[],
): { path: string; message: string } | undefined {
  const seen = new Map<string, string>();
  for (const path of paths) {
    const name = baseName(path);
    const key = flywayKey(name);
    if (key === undefined) continue;
    const id = `${name[0]}${key}`;
    const other = seen.get(id);
    if (other !== undefined)
      return {
        path,
        message: `Flyway finds ${other} and ${name} to be the same migration and runs neither`,
      };
    seen.set(id, name);
  }
  return undefined;
}

/** A `${...}` Flyway would replace before it runs the file. */
function placeholderConflict(
  files: readonly SchemaFileV1[],
  split: Split,
): { path: string; message: string } | undefined {
  for (const { path, content } of files) {
    // rationale: equivalent, an entry that is no span leaves all the code in.
    // Stryker disable next-line ArrayDeclaration
    const comments: Array<readonly [number, number]> = [];
    split(content, undefined, comments);
    // rationale: equivalent, text before the code holds no placeholder.
    // Stryker disable next-line StringLiteral
    let code = "";
    let after = 0;
    for (const [from, to] of comments) {
      code += `${content.slice(after, from)} `;
      after = to;
    }
    const found = /\$\{[^}]*\}/.exec(code + content.slice(after))?.[0];
    if (found !== undefined)
      return {
        path,
        message: `Flyway replaces ${found} before it runs this file, so what it runs is not what is written`,
      };
  }
  return undefined;
}

/**
 * Why running `files` as written and in the order given is not what Flyway
 * would do, or undefined when they are not Flyway's names or it is.
 */
export function flywayConflict(
  files: readonly SchemaFileV1[],
  split: Split = splitStatements,
): { path: string; message: string } | undefined {
  const paths = files.map((file) => file.path);
  if (!namesFlyway(paths)) return undefined;
  const names = paths.map(baseName);
  const callback = names.findIndex((name) => CALLBACK.test(name));
  if (callback >= 0)
    return {
      path: paths[callback] as string,
      message: `Flyway runs ${names[callback]} as a callback, not as a migration in path order; leave it out with kibi.schemas exclude`,
    };
  const refused =
    baselineConflict(paths) ??
    duplicateConflict(paths) ??
    placeholderConflict(files, split);
  if (refused) return refused;
  let previous: { path: string; name: string; key: string } | undefined;
  let conflict: { path: string; message: string } | undefined;
  let undo: string | undefined;
  for (const path of paths) {
    const name = baseName(path);
    if (UNDO.test(name)) undo ??= path;
    const key = flywayKey(name);
    if (key === undefined) continue;
    // rationale: equivalent, files of one key were refused above, as one migration twice or as skipped by a baseline.
    // Stryker disable next-line EqualityOperator
    if (previous && previous.key > key)
      conflict ??= {
        path: previous.path,
        message: `Flyway runs ${name} before ${previous.name}, but here it runs after it. Name the files so that path order is Flyway's, such as versions of equal width and repeatable migrations in a directory that sorts last`,
      };
    previous = { path, name, key };
  }
  if (undo !== undefined && previous)
    return {
      path: undo,
      message:
        "Flyway does not run an undo migration on the way up; leave it out with exclude",
    };
  return conflict;
}
