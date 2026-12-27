/**
 * kibi.schema-objects.v1 — the objects a schema's migrations leave behind.
 *
 * A provider runs the files in order and reads back what they made: tables,
 * constraints, policies, triggers, functions and the like, each with a
 * definition that does not depend on how the SQL was laid out. It refuses
 * instead of stopping at a file that does not run.
 *
 * What a definition leaves out is for each provider to name. The PostgreSQL
 * provider, `@getkibi/plugin-sql`, does not read role attributes and membership
 * (such as BYPASSRLS), default privileges, schema ownership, `USAGE` and
 * `CREATE`, `USAGE` on types, event triggers, indexes that are not unique,
 * domains no column or composite type uses, casts, operators, operator
 * classes, foreign servers and user mappings, publications, database and role
 * settings, extended statistics, text search configuration, comments, rows of
 * data, or what an extension owns.
 */

export interface SchemaFileV1 {
  /** Workspace-relative POSIX path. */
  readonly path: string;
  readonly content: string;
}

export interface SchemaSnapshotInput {
  /** The SQL dialect the files are written in, such as "postgresql". */
  readonly dialect: string;
  /** Database extensions the files create. */
  readonly extensions?: readonly string[];
  /** The migrations, in the order they run, each path once. */
  readonly files: readonly SchemaFileV1[];
  /** Host budget in milliseconds; a provider may use less. */
  readonly timeoutMs?: number;
}

/** A table, by the schema it is in and its name, both unquoted. */
export interface SchemaTableRefV1 {
  readonly schema: string;
  readonly name: string;
}

export type SchemaDeleteActionV1 =
  | "no action"
  | "restrict"
  | "cascade"
  | "set null"
  | "set default";

/**
 * The facts of a table, column or foreign key as data, so a host does not parse
 * a name or a definition to get them.
 */
export type SchemaShapeV1 =
  | Readonly<{ kind: "table"; table: SchemaTableRefV1 }>
  | Readonly<{
      kind: "column";
      table: SchemaTableRefV1;
      column: string;
      /** False when the column or its domain type refuses NULL. */
      nullable: boolean;
      /** True when the database supplies a value an insert leaves out. */
      hasDefault: boolean;
    }>
  | Readonly<{
      kind: "foreignKey";
      table: SchemaTableRefV1;
      columns: readonly string[];
      target: SchemaTableRefV1;
      /** The referenced columns, in the order of `columns`. */
      targetColumns: readonly string[];
      /** What deleting a referenced row does. */
      onDelete: SchemaDeleteActionV1;
      /** The columns SET NULL or SET DEFAULT is limited to, when it is. */
      onDeleteColumns?: readonly string[];
    }>;

export interface SchemaObjectV1 {
  /** The name a symbol record uses, such as `policy documents.tenant`. */
  readonly name: string;
  /** Changes when what the object enforces changes. */
  readonly definition: string;
  /** The file whose run last created or changed the object. */
  readonly file: string;
  /** Present for every table, column and foreign key constraint. */
  readonly shape?: SchemaShapeV1;
}

export type SchemaSnapshotResultV1 =
  | Readonly<{
      contractVersion: "kibi.schema-objects.v1";
      status: "ok";
      objects: readonly SchemaObjectV1[];
    }>
  | Readonly<{
      contractVersion: "kibi.schema-objects.v1";
      status: "unsupported" | "failed";
      code: string;
      message: string;
      /** The file that failed to run. */
      file?: string;
    }>;

export interface SchemaObjectsV1 {
  readonly id: string;
  snapshot(input: SchemaSnapshotInput): Promise<SchemaSnapshotResultV1>;
}
