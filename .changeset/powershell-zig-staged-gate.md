---
"@getkibi/cli": patch
"@getkibi/plugin-treesitter": patch
---

<!-- release: behaviour -->

**Staged PowerShell and Zig changes need their packs.** In a project that already uses `@getkibi/plugin-treesitter` and tracks such files, `kibi check --staged` now refuses a staged change to a hand-written `.ps1`, `.psm1` or `.zig` file until you install that language's `@getkibi/lang-*` pack. <!-- test: packages/cli/tests/commands/check-staged-language-packs.test.ts::refuses a staged change in each language until its grammar pack is installed --> To go on without one, list the pack in `package.json` `kibi.declinedLanguagePacks` and commit that before the source file. <!-- test: packages/cli/tests/commands/check-staged-language-packs.test.ts::counts declined packs from the commit after the decline -->

Technical summary: a decline staged together with the file it would cover does not count, and the commit is refused. <!-- test: packages/cli/tests/commands/check-staged-language-packs.test.ts::counts declined packs from the commit after the decline --> Declining only covers a pack that is not installed: while the pack is installed, its files are still read, and a new declaration that no requirement owns is refused. <!-- test: packages/cli/tests/commands/check-staged-language-packs.test.ts::keeps reading a language while its declined pack is still installed --> Uninstall the pack as well as declining it to stop the analysis.
