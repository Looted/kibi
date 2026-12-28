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

import type {
  SchemaDeleteActionV1,
  SchemaObjectV1,
  SchemaObjectsV1,
  SchemaShapeV1,
  SchemaSnapshotResultV1,
  SchemaTableRefV1,
} from "./capabilities/schema-objects.js";
import { PluginValidationError } from "./validation-error.js";

const MAX_OBJECTS = 200_000;
// A function's name carries every argument's name and type, up to 100 of them.
const MAX_NAME = 32_000;
const MAX_DEFINITION = 1_000_000;
const DELETE_ACTIONS: readonly string[] = [
  "no action",
  "restrict",
  "cascade",
  "set null",
  "set default",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function failResult(message: string): never {
  throw new PluginValidationError("INVALID_CAPABILITY_RESULT", message);
}

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== "string" || value.length === 0 || value.length > max)
    failResult(
      `${field} must be a non-empty string of at most ${max} characters`,
    );
  return value;
}

function tableRef(value: unknown, field: string): SchemaTableRefV1 {
  if (!isRecord(value)) failResult(`${field} must name a schema and a table`);
  return {
    schema: text(value.schema, `${field} schema`, MAX_NAME),
    name: text(value.name, `${field} name`, MAX_NAME),
  };
}

function columnList(value: unknown, field: string): string[] {
  if (!Array.isArray(value) || value.length === 0)
    failResult(`${field} must be a non-empty array of column names`);
  return value.map((column) => text(column, `${field} entry`, MAX_NAME));
}

function flag(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") failResult(`${field} must be a boolean`);
  return value;
}

function shapeOf(value: unknown, object: string): SchemaShapeV1 {
  const field = `shape of ${object}`;
  if (!isRecord(value)) failResult(`${field} must be an object`);
  const table = tableRef(value.table, `${field}: table`);
  if (value.kind === "table") return { kind: "table", table };
  if (value.kind === "column")
    return {
      kind: "column",
      table,
      column: text(value.column, `${field}: column`, MAX_NAME),
      nullable: flag(value.nullable, `${field}: nullable`),
      hasDefault: flag(value.hasDefault, `${field}: hasDefault`),
    };
  if (value.kind !== "foreignKey")
    failResult(`${field}: kind must be table, column or foreignKey`);
  const columns = columnList(value.columns, `${field}: columns`);
  const targetColumns = columnList(
    value.targetColumns,
    `${field}: targetColumns`,
  );
  if (columns.length !== targetColumns.length)
    failResult(`${field}: columns and targetColumns must pair up`);
  const target = tableRef(value.target, `${field}: target`);
  const onDelete = value.onDelete as string;
  if (!DELETE_ACTIONS.includes(onDelete))
    failResult(
      `${field}: onDelete must be one of ${DELETE_ACTIONS.join(", ")}`,
    );
  return {
    kind: "foreignKey",
    table,
    columns,
    target,
    targetColumns,
    onDelete: onDelete as SchemaDeleteActionV1,
    ...(value.onDeleteColumns === undefined
      ? {}
      : {
          onDeleteColumns: columnList(
            value.onDeleteColumns,
            `${field}: onDeleteColumns`,
          ),
        }),
  };
}

/** A schemaObjects capability exposes an id and snapshot(). */
export function validateSchemaObjects(value: unknown): SchemaObjectsV1 {
  if (!isRecord(value) || typeof value.snapshot !== "function") {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "schemaObjects must expose snapshot()",
    );
  }
  if (typeof value.id !== "string" || value.id.trim().length === 0) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "schemaObjects.id must be a non-empty string",
    );
  }
  const snapshot = value.snapshot as SchemaObjectsV1["snapshot"];
  return {
    id: value.id.trim(),
    snapshot: (input) => snapshot.call(value, input),
  };
}

/**
 * Validate one snapshot. Every object has a name of its own, a definition and
 * one of the files the host passed, and a refusal names a code, a message and,
 * if it names a file, one of those files.
 */
export function validateSchemaSnapshotResult(
  value: unknown,
  files: readonly string[],
): SchemaSnapshotResultV1 {
  if (!isRecord(value)) failResult("a schema snapshot must be an object");
  if (value.contractVersion !== "kibi.schema-objects.v1")
    failResult("contractVersion must be kibi.schema-objects.v1");
  if (value.status === "ok") {
    if (!Array.isArray(value.objects) || value.objects.length > MAX_OBJECTS)
      failResult(`objects must be an array of at most ${MAX_OBJECTS} objects`);
    const known = new Set(files);
    const names = new Set<string>();
    const objects: SchemaObjectV1[] = value.objects.map((row) => {
      if (!isRecord(row)) failResult("objects must be objects");
      const name = text(row.name, "object name", MAX_NAME);
      if (names.has(name)) failResult(`object ${name} is listed twice`);
      names.add(name);
      const definition = text(row.definition, "definition", MAX_DEFINITION);
      const file = row.file as string;
      if (!known.has(file))
        failResult(`object ${name} names a file that was not passed`);
      return {
        name,
        definition,
        file,
        ...(row.shape === undefined ? {} : { shape: shapeOf(row.shape, name) }),
      };
    });
    return {
      contractVersion: "kibi.schema-objects.v1",
      status: "ok",
      objects,
    };
  }
  if (value.status !== "unsupported" && value.status !== "failed")
    failResult("status must be ok, unsupported or failed");
  const code = text(value.code, "code", MAX_NAME);
  const { message, file } = value;
  // A database may raise an error without any words.
  if (typeof message !== "string" || message.length > MAX_DEFINITION)
    failResult(
      `message must be a string of at most ${MAX_DEFINITION} characters`,
    );
  if (file !== undefined && !files.includes(file as string))
    failResult("a refusal names a file that was not passed");
  return {
    contractVersion: "kibi.schema-objects.v1",
    status: value.status,
    code,
    message,
    ...(file === undefined ? {} : { file: file as string }),
  };
}
