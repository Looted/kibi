---
"kibi-vscode": patch
---

<!-- release: fix -->

**The VS Code extension no longer lets an id run shell commands.** A symbol or entity id containing shell characters is passed to the CLI as one argument instead of being executed. <!-- test: packages/vscode/tests/no-shell.test.ts::the relationship and entity queries behind a hover --> Hovers now also use `kibi` from `PATH`, so their details no longer need a Kibi source checkout. <!-- test: packages/vscode/tests/no-shell.test.ts::a hover outside a source checkout uses kibi from PATH -->

Commands run through `execFileSync` with an argument array. On Windows the npm `kibi.cmd` shim needs a shell, so it is used only when every argument is a plain identifier. <!-- test: packages/vscode/tests/kibi-cli.test.ts::on Windows the id %p never reaches a shell -->
