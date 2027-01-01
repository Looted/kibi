---
"@getkibi/cli": minor
---

<!-- release: new -->

**A change of a linked database object is judged at the commit.** <!-- test: packages/cli/tests/consumer/sql-schema-object-gate.test.ts::a changed policy blocks until the rule is reviewed --> `kibi check --staged` runs the staged migrations and treats a linked object that differs from the commit's base, or is gone, as edited code of its requirements.

- Superseding the rule lets a dropped object be committed. <!-- test: packages/cli/tests/consumer/sql-schema-object-gate.test.ts::superseding the rule lets the dropped policy be committed -->
- A change of a migration that keeps the object passes. <!-- test: packages/cli/tests/consumer/sql-schema-object-gate.test.ts::a change of the same migration that keeps the object passes -->
- Migrations that do not run block the commit, and a repair of them can be committed. <!-- test: packages/cli/tests/consumer/sql-schema-object-gate.test.ts::a migration that does not run blocks, naming ignored files, and a repair commits -->
- A missing SQL plugin blocks a change that needs it. <!-- test: packages/cli/tests/consumer/sql-schema-object-gate.test.ts::without the plugin the commit is blocked, saying what to do in CI too -->
- A comment edited inside a linked function's body asks for a review. <!-- test: packages/cli/tests/consumer/sql-schema-object-gate.test.ts::a comment edited inside a linked function's body asks for a review -->
- A comment edited elsewhere in a migration asks for nothing. <!-- test: packages/cli/tests/consumer/sql-schema-object-gate.test.ts::a comment edited elsewhere in a migration asks for nothing -->
