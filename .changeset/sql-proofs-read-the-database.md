---
"@getkibi/cli": minor
"@getkibi/core": patch
"@getkibi/plugin-sdk": patch
---

<!-- release: behaviour -->

**A SQL source proof reads the database your migrations build.** <!-- test: packages/cli/tests/proofs/sql-schema-reader.test.ts::names tables outside public with their schema and quotes odd names --> Kibi no longer reads SQL itself: `@getkibi/plugin-sql` runs the migrations of a `package.json#kibi.schemas` entry, and `format: sql` is decided on the tables, columns and foreign keys that result.

- Without the plugin the read is refused, and the refusal names the command and the configuration to add. <!-- test: packages/cli/tests/consumer/sql-source-proofs.test.ts::kibi prove refuses format sql without the plugin and says what to add -->
- The whole entry is run, and one entry has to list every file of the claim. <!-- test: packages/cli/tests/proofs/sql-schema-reader.test.ts::no single entry runs the files -->
- Tables outside `public` are named with their schema. <!-- test: packages/core/tests/model_check.plt::required_fields_of_dotted_table_names -->
- Migrations that do not run or leave no table prove nothing, and MySQL is refused. <!-- test: packages/cli/tests/consumer/sql-source-proofs.test.ts::kibi prove decides the claim on the built database, or says why not -->
- A receipt goes stale when a migration or the entry changes; for a Git-ignored file only once something else in the workspace has changed, and the next proof reads it either way. <!-- test: packages/cli/tests/consumer/sql-source-proofs.test.ts::kibi prove reads the whole entry for a claim naming one migration, and the receipt goes stale with it -->
- A changed plugin is refused at the next read, and coverage notices it once something else in the workspace changes. <!-- test: packages/cli/tests/consumer/sql-source-proofs.test.ts::kibi prove refuses a changed plugin, and the coverage notices it with the next change -->
- A SQL proof is refused while a `.sql` file of the workspace is neither run by an entry nor named in an entry's `exclude`, so queries, seeds and test data have to be named too. <!-- test: packages/cli/tests/consumer/sql-source-proofs.test.ts::kibi prove ages a receipt when a .sql file appears that no entry runs or excludes --> A receipt goes stale when such a file appears; a Git-ignored one only once something else has changed, and the next proof reads it either way. <!-- test: packages/cli/tests/consumer/sql-source-proofs.test.ts::kibi prove ages a receipt when a .sql file appears that no entry runs or excludes -->
- The refusal lists those files as patterns for `files` or `exclude`. <!-- test: packages/cli/tests/consumer/sql-source-proofs.test.ts::kibi prove does not believe an entry of one folder per migration -->
- Files run in the order of the entry's `files` patterns. Where two paths first differ in a number, or one name there starts the other, the files have to run in the names' order unless both are listed by their own paths; elsewhere the patterns' order, or one glob's path order, stands. <!-- test: packages/cli/tests/consumer/sql-source-proofs.test.ts::kibi prove decides the claim on the built database, or says why not -->

**Migration note.** Members are now what the database reports, so update facts written for the old reader and prove again:

- A foreign key without an action has no suffix: `posts.user_id->users.id`, not `posts.user_id->users.id on delete no action`, which is what drizzle-kit migrations gave. A `SET NULL` column list is written after the action.
- A name holding a space, dot, comma, parenthesis, quote or `->` is quoted: `users."full name"`.
- A table outside `public` carries its schema: `auth.users`.
- A partition is a table of its own, a bare `REFERENCES t` names the columns it points to, and unquoted names fold to lower case.
