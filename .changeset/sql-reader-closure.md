---
"@getkibi/plugin-sql": patch
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**The SQL reader's approval covers what it runs.**

- A table named like `session_authorizations` now runs, and a `--` comment ends at a lone carriage return too. <!-- test: packages/plugin-sql/tests/session.test.ts::a longer word is not session authorization -->
- A `node_modules` folder beside an approved plugin's files fails its verification, for `@getkibi/plugin-treesitter` too. <!-- test: packages/cli/tests/plugins/approved-source-analyzers.test.ts::refuses packages beside the approved files -->
- The plugin runs no code of the plugin SDK, whose files its approval does not pin. <!-- test: packages/plugin-sql/tests/package.test.ts::runs nothing of the plugin SDK -->
