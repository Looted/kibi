---
"@getkibi/core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

Kibi's Git hooks and the install step that sets them up now work in repositories where the CLI is installed in a workspace member or under Yarn Plug'n'Play, instead of stopping every commit or silently installing no hooks. The hooks look in the repository root, in every tracked package that depends on Kibi and in the Yarn Plug'n'Play runtime, and `kibi doctor` fails the pre-commit check when the hook cannot find the CLI. The step that installs the hooks finds `@getkibi/cli` or `kibi-cli` from any tracked `package.json`, and under Yarn 2 or newer, which never runs `prepare`, `kibi init` puts it in `postinstall`.

The core, CLI and runtime packages set `preferUnplugged`, so Yarn Plug'n'Play unpacks their binaries and native files.
