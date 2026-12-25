---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**SQL migrations are read as the database runs them, or refused.** <!-- test: packages/cli/tests/consumer/sql-migration-replay.test.ts::refuse a migration Kibi cannot read, naming the file and statement --> A source proof over `format: sql` no longer skips words it does not know: a migration it used to misread now reads correctly or fails with a reason, so re-run `kibi prove` and rewrite any statement it names.

- A column named `key`, `trigger` or `begin`, a `CHECK` with `IS NOT NULL`, a `DO` block that adds a foreign key, `serial` and identity columns, a `REFERENCES` without a column list, a temporary table, `CREATE TABLE IF NOT EXISTS` on an existing table, MySQL's `MODIFY` and `CHANGE`, a `#` comment in a MySQL file, mariadb-dump's `DISABLE KEYS` and `ENABLE KEYS`, `FULLTEXT` and `SPATIAL` indexes, a `GO` line and `ALTER TABLE IF EXISTS` on a table that was never created now read correctly. <!-- test: packages/cli/tests/consumer/sql-migration-replay.test.ts::prove a claim on the schema the migrations end with -->
- Only the Up part of a goose, dbmate or sql-migrate migration is read; the Down part no longer changes the schema. <!-- test: packages/cli/tests/consumer/sql-migration-replay.test.ts::replay only the up part of a migration that holds its down part -->
- A read now refuses what it cannot apply and does not know to be harmless: a `DO` block with control flow around table DDL, `LIKE`, `INHERITS`, a missing semicolon, a `ROLLBACK` of table changes, a temporary table that shares a permanent table's name, a call to a function that builds the SQL it executes, `AddGeometryColumn`, a psql `\gexec`, a cascading `DROP INDEX`, a foreign key on a MyISAM table, two tables of one name in different schemas, names that differ only in case where `IF EXISTS` would decide, a backslash or `#` that MySQL and other databases read differently, and file names whose version numbers put them in another order than their paths. <!-- test: packages/cli/tests/consumer/sql-migration-replay.test.ts::refuse a migration Kibi cannot read, naming the file and statement -->

Technical summary: `packages/cli/src/public/sql-schema.ts`, split from `proof-sources.ts`, tokenises each migration and checks every token of an applied statement against a grammar, instead of matching regular expressions over collapsed text.
