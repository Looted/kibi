---
"kibi-vscode": patch
---

<!-- release: fix -->

**The VS Code extension runs `kibi` without a shell.** A symbol or entity id containing shell characters is passed to the CLI as one argument instead of being executed. <!-- test: packages/vscode/tests/no-shell.test.ts::the relationship and entity queries behind a hover --> On Windows, the Code Lens no longer runs a `kibi.cmd` shim from `PATH`: it uses `kibi.exe` or the source-checkout CLI, and with neither it shows only the links recorded in `.kb/symbols.yaml`.

CodeLens and hover queries and the `kibi-mcp` lookup call `execFileSync` with an argument array instead of `execSync` with a command string.
