---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/plugin-sdk": patch
"@getkibi/plugin-treesitter": patch
---

Upgrading a project from the unscoped `kibi-cli` packages to `@getkibi/cli` now tells you what to run. The update notice and `kibi doctor` name the command for the way Kibi was installed and, when the old `kibi-cli` is still in the project, remove it first so the old version does not keep the `kibi` command. The notice keeps its own cache file, so it no longer reads the older release's answer, `kibi --version` and the fresh-clone messages name `@getkibi/cli`, and a configured plugin or grammar pack whose installed copy predates the move to the scoped name is reported with the command that replaces it instead of failing as missing.
