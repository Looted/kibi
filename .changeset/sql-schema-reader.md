---
"@getkibi/plugin-sql": minor
---

<!-- release: new -->

**A new `@getkibi/plugin-sql` package reads the objects Postgres migrations leave behind.** <!-- test: packages/plugin-sql/tests/snapshot.test.ts::names every kind of object, under its schema when it is not public --> It runs the migrations in a throwaway in-memory database and names each table, column, constraint, policy, trigger, function, view, type and sequence with its definition. A `format: sql` source proof is decided on the result.

- A migration that does not run is reported with its file and the database message instead of a partial schema. <!-- test: packages/plugin-sql/tests/snapshot.test.ts::a migration that fails names its file and the database message -->
- Tables, columns and foreign keys are also reported as data: names, nullability, defaults and referenced columns. <!-- test: packages/plugin-sql/tests/shapes.test.ts::tables, columns and foreign keys come as data -->
- A goose, dbmate or sql-migrate migration runs its Up part, read by that tool's marker rules. <!-- test: packages/plugin-sql/tests/tool-files.test.ts::reads only the Up part of a migration -->
- What a migration rolls back is left out of the schema. <!-- test: packages/plugin-sql/tests/snapshot.test.ts::leaves what a rollback undid out, as psql does -->

Technical summary: PGlite 0.4.6 is the package's one runtime dependency; snapshots run in a worker thread so a runaway migration can be stopped.
