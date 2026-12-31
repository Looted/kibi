---
"@getkibi/plugin-sql": patch
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**A migration tool's unpadded numbers need no renaming.** golang-migrate, goose, sql-migrate and postgrator files are held to the order the tool runs them in, as `package.json#kibi.schemas` gives it, and no longer to path order as well. <!-- test: packages/plugin-sql/tests/tool-files.test.ts::runs a tool's unpadded numbers in the tool's order -->
