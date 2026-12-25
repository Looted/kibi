---
"@getkibi/cli": patch
"@getkibi/plugin-treesitter": patch
---

<!-- release: behaviour -->

**Staged `.gd` changes need the GDScript pack.** In a project that already uses `@getkibi/plugin-treesitter` and tracks `.gd` files, `kibi check --staged` now refuses a staged change to a hand-written `.gd` file until you install `@getkibi/lang-gdscript`. <!-- test: packages/cli/tests/commands/check-staged-gdscript.test.ts::refuses a staged GDScript change until the grammar pack is installed --> To go on without it, list `@getkibi/lang-gdscript` in `package.json` `kibi.declinedLanguagePacks` and commit that before the script. <!-- test: packages/cli/tests/commands/check-staged-gdscript.test.ts::counts a declined GDScript pack from the commit after the decline -->

Technical summary: a decline staged together with the script it would cover does not count, and the commit is refused. <!-- test: packages/cli/tests/commands/check-staged-gdscript.test.ts::counts a declined GDScript pack from the commit after the decline --> Declining only covers a pack that is not installed: while the pack is installed, `.gd` files are still read, and a new declaration that no requirement owns is refused. <!-- test: packages/cli/tests/commands/check-staged-gdscript.test.ts::keeps reading GDScript while a declined pack is still installed --> Uninstall the pack as well as declining it to stop the analysis.
