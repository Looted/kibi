# @getkibi/plugin-sql

Optional `kibi.schema-objects.v1` provider. It runs a project's Postgres or SQLite
migrations in order in a throwaway in-memory database
([PGlite](https://github.com/electric-sql/pglite), PostgreSQL 17.5; SQLite entries run in SQLite) and reads
back the objects they leave behind, so that requirements can be linked to a
policy, constraint, trigger or function rather than to one migration file.
A source proof of `format: sql` is decided on the tables, columns and foreign
keys it reports; nothing else in Kibi reads the result yet.

It opens no network connection, needs no secrets and never touches your
database.

## Configuration

```json
{
  "kibi": {
    "schemas": [
      {
        "files": ["supabase/migrations/*.sql"],
        "dialect": "postgresql",
        "extensions": ["vector"],
        "exclude": ["**/*.down.sql"]
      }
    ],
    "plugins": [
      {
        "package": "@getkibi/plugin-sql",
        "capabilities": { "kibi.schema-objects.v1": { "mode": "augment" } }
      }
    ]
  }
}
```

- `files`: globs of the migrations, run in the order given (see below).
- `dialect`: `postgresql` or `sqlite`.
- `extensions`: extensions the migrations create, from `vector` and the
  PostgreSQL contrib modules PGlite bundles.
- `exclude`: files to leave out, such as down migrations kept beside the up ones.

## What runs, and in which order

Kibi runs files in the order of the entry's `files` patterns, each pattern's
matches in path order (the plain string order of their paths). A file listed by
its own path runs exactly where it stands. The names of two files decide their
order where the paths first differ in a number, or where one name or version
starts the other (the `.sql` ending left out): `2_` before `10_`, `1.0` before
`1.0.1`, `v1` before `v1-hotfix`, `1_a` before `1.1_fix`. An order that runs
them otherwise is refused unless `files` names both by their own paths.
Elsewhere the names say nothing: the order of the patterns states it, and the
matches of one pattern run in path order. A path passed twice to the plugin is
refused. Where the files show their tool, an order it would not follow is
refused (for Flyway, path order as well):

- goose and sql-migrate files, golang-migrate `.up.sql` files and postgrator
  `.do.` files, whose numbers run in another order within one directory, such
  as `10_` before `2_`. goose and golang-migrate also reject one number used
  twice.
- dbmate files of one directory given in another order than their names'.
- A `.down.sql` file beside its `.up.sql` file, and postgrator's `.undo.` file
  beside its `.do.` file. Leave them out with `exclude`. Up and down, or do and
  undo, files in separate folders are not paired: leave the down or undo folder
  out with `exclude`.
- Flyway names (`V<version>__` and `R__`) in another order than Flyway's, such
  as `V10__` beside `V2__`, one version or repeatable name used twice, undo
  (`U<version>__`) files, versions a baseline (`B<version>__`) makes Flyway
  skip, a callback file such as `afterMigrate.sql`, and a `${...}` placeholder
  outside a comment.

A file with goose, dbmate or sql-migrate section markers runs its Up sections
only, read by that tool's own rules, and in a transaction unless the file says
otherwise (`NO TRANSACTION`, `notransaction`, `transaction:false`). A file the
tool would reject or read another way is refused: a marker inside a string or
comment, statements above the first goose or dbmate marker, an indented or
unknown goose annotation, `+goose ENVSUB ON`, a byte order mark before a goose
or sql-migrate marker, markers of two tools, and for goose and sql-migrate an
unterminated statement (in a Down section too for sql-migrate), an unmatched
`StatementBegin` or a body whose line ends in `;` outside `StatementBegin`.

A comment that only reads like a marker is refused too, so that sections are
never run as one. In a file with a tool's markers that means a comment naming
that tool's own, such as `-- +goose Up migration` or `-- goose down`; others,
such as `-- Down Migration`, are comments to the tool. A file without markers
runs whole, unless a comment names goose or migrate with up or down (`--
migrate down`) or says that what follows goes down between two statements: `--
Down Migration`, `-- down`, `-- undo`, Play's `!Downs`, or down or undo after
one other word, as rambler and micrate write it (`-- rambler down`).

Text after Drizzle's `--> statement-breakpoint` on the same line is refused:
Drizzle runs it, and the database reads it as a comment.

Each file starts from a new session: settings, role and temporary tables do not
reach the next one. Migration tools differ in this, so a file that is not the
last is refused when it leaves another role behind, or a `search_path` that
reaches other schemas than the default does, unless the files have Flyway names,
as Flyway resets the session itself. An empty `search_path`, as `pg_dump` writes
it, is only reset.

Each file must close the transactions it opens: what a rollback undid is left
out, and a file that ends inside a transaction is refused.

`COPY ... FROM STDIN` and `COPY ... FROM PROGRAM` are refused: the read has no
client to send data and runs no programs. psql meta commands such as
`\restrict` are not SQL and fail. A read that outlives its budget is stopped and
reports the file it was running.

A file that holds the words `session authorization`, in any case, spaced or
joined by an underscore, as whole words, is refused, also when only a function body, a string or
a quoted name holds them; comments are not read. The embedded database cannot
switch the session user back, so what followed would show the wrong owner. Use
`SET ROLE` instead. Every file, the last one too, also has to end with the
session user it started with, which catches words that a file puts together
while it runs, unless the same file then sets the user back to `postgres`:
words built with `EXECUTE` or written as an escaped name are not seen there.

Migrations written in code are not run. The read then fails at a later file that
needs what they did, or the schema silently lacks it. A SQL file of your own,
named to sort where the code migration runs, can stand in for its schema
changes.

## SQLite

An entry with `"dialect": "sqlite"` runs in SQLite (WebAssembly), with the order
and Up section rules above. A column is required where SQLite enforces it: a
primary key may hold null unless it is the row id, is declared `NOT NULL`, or
belongs to a `STRICT` or `WITHOUT ROWID` table. Tables, columns, foreign keys,
unique indexes, views and triggers are read.

A name in double quotes that names nothing is a string, as SQLite is commonly
built. Each file starts with the connection settings of a new connection.

These are refused: `ATTACH`, `VACUUM INTO`, setting `writable_schema`, writing
`sqlite_dbpage`, renaming a table that a foreign key references while
`legacy_alter_table` is on (whether the key follows the new name depends on how
the tool starts), a file
that ends inside a transaction or leaves `legacy_alter_table` on for the next,
`extensions`, a virtual table other than `fts5`, a foreign key SQLite
cannot check, and a migration that calls a function your application registers.
A plain `VACUUM` runs.

Keep one statement between Drizzle's markers: its `bun:sqlite` migrator runs
only the first statement of a chunk.

## Object names

`table documents`, `column documents.tenant_id`,
`constraint documents.documents_pkey`, `unique index documents_slug`,
`policy documents.tenant_isolation`, `trigger documents.touch`,
`function share(doc uuid, who text, VARIADIC roles integer[])` (argument modes,
names and types, as Postgres identifies a function), `aggregate total(integer)`,
`enum status`, `composite type address`, `sequence documents_id_seq`,
`view open_documents`. A schema other than `public` prefixes the name:
`table auth.users`. A partition is a table of its own.

Tables, columns and foreign keys also come with `shape`, their facts as data:
the table's schema and name; a column's name, `nullable` (false for `NOT NULL`
on the column or its domain type) and `hasDefault` (a default, identity or
generated value, or a domain default); and a foreign key's columns, target
table and target columns.

## What a definition holds

A definition changes when what the object enforces changes.

- Table: kind, persistence, row level security, grants and column grants, privileges
  taken from the owner, owner, a foreign table's server name and options,
  partition key and bounds, inheritance, disabled constraint triggers and rules.
- Column: type, collation when it is not the database's, the constraints and
  default of its domain, `NOT NULL`, identity, default or generation
  expression. A collation the project declares is written with its provider,
  locale and rules.
- Constraint and unique index: what Postgres writes for them, the collation of
  their columns and disabled triggers.
- View and materialized view: query, options, grants, owner, column defaults and
  rules.
- Function and aggregate: the whole definition, grants and owner.
- Policy, trigger, enum, composite type and sequence: what they declare, and the
  owner of a type or sequence.

An owner is written only when it is not the user that runs the migrations.

A collation that only an expression names, as in `check (e <> 'a' collate
ci)`, shows by name: changing how it compares does not change the definition.

Not read: role attributes and membership (such as `BYPASSRLS`), default
privileges, schema ownership, `USAGE` and `CREATE`, `USAGE` on types, event
triggers, indexes that are not unique, domains no column or composite type uses, range types themselves,
domain ownership, replica identity, casts, operators and operator classes, foreign servers and user mappings,
publications, database and role settings, extended statistics, text search
configuration, comments, rows of data, and what an extension owns.

## Platforms that provide their own schema

The database starts empty. If the migrations use roles or schemas the platform
creates, such as Supabase's `auth` schema and `authenticated` role, list a
prelude file of your own in `files`, named so that it sorts first, that creates
stubs of them.

A migration that does not run fails the whole read, naming the file and the
database message.
