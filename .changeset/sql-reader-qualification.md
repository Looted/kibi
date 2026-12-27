---
"@getkibi/plugin-sdk": minor
"@getkibi/plugin-sql": patch
"@getkibi/cli": patch
---

<!-- release: internal -->

**Schema snapshots say what deleting a referenced row does, and releases pin the SQL reader's bytes.**

- A foreign key's data now carries its delete action, and the columns `SET NULL` or `SET DEFAULT` is limited to. <!-- test: packages/plugin-sql/tests/shapes.test.ts::a foreign key says what deleting does: %s -->
