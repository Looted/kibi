---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**SQL migrations are read as the database runs them, or refused.** <!-- test: packages/cli/tests/consumer/sql-migration-replay.test.ts::refuse a migration Kibi cannot read, naming the file and statement --> A source proof over `format: sql` no longer guesses: a migration it used to misread now reads correctly or fails with the file and the statement, so re-run `kibi prove` and rewrite any statement it names.

- A column named `key`, a `CHECK` with `IS NOT NULL`, a `DO` block that adds a foreign key, `serial` and identity columns, a `REFERENCES` without a column list, a temporary table and `CREATE TABLE IF NOT EXISTS` on an existing table now read correctly. <!-- test: packages/cli/tests/consumer/sql-migration-replay.test.ts::prove a claim on the schema the migrations end with -->
- Only the Up part of a goose, dbmate or sql-migrate migration is read; the Down part no longer changes the schema. <!-- test: packages/cli/tests/consumer/sql-migration-replay.test.ts::replay only the up part of a migration that holds its down part -->
- A read now refuses a statement it cannot apply and does not know to be harmless, such as a `DO` block with control flow around table DDL, `LIKE` or `INHERITS`, a `ROLLBACK` of table changes, a temporary table that shares a permanent table's name, a call to a function that builds the SQL it executes, or two tables of one name in different schemas. <!-- test: packages/cli/tests/consumer/sql-migration-replay.test.ts::refuse a migration Kibi cannot read, naming the file and statement -->

Technical summary: `packages/cli/src/public/sql-schema.ts`, split from `proof-sources.ts`, tokenises each migration once (comments, strings, quoted names, `$$` bodies) and replays statements from tokens instead of matching regular expressions over collapsed text.
