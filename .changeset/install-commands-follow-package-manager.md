---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/plugin-treesitter": patch
---

The install commands Kibi prints now use the package manager your project already uses. `kibi doctor`, `kibi init`, the bootstrap plugin offers, the SWI-Prolog bundle messages, plugin install problems and the tree-sitter grammar pack hints name `pnpm add -D`, `yarn add -D` or `bun add -d` for a project with that lockfile, or its `packageManager` field, instead of npm, so following them no longer leaves a second lockfile. A workspace member uses the lockfile at its workspace root, and a project with none still gets npm.
