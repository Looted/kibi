---
"@getkibi/plugin-sql": minor
"@getkibi/plugin-sdk": patch
"@getkibi/cli": patch
---

<!-- release: new -->

**SQL source proofs read SQLite migrations too.** <!-- test: packages/cli/tests/consumer/sql-source-proofs.test.ts::kibi prove decides the claim on a SQLite database --> Give the `kibi.schemas` entry `"dialect": "sqlite"`, and the plugin runs the files in SQLite (WebAssembly) with the same order and Up section rules.

- A text primary key without `NOT NULL` is reported as nullable, because SQLite lets it hold null. <!-- test: packages/cli/tests/consumer/sql-source-proofs.test.ts::kibi prove decides the claim on a SQLite database -->
- The plugin's README lists what a SQLite schema read turns down.
