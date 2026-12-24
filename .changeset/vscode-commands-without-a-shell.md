---
"kibi-vscode": patch
---

<!-- release: fix -->

**The VS Code extension no longer lets repository text run commands.** A symbol or entity id containing shell characters reaches the CLI as one argument, and hovers show titles and tags as plain text, with only their own browse command enabled.

Hovers also use `kibi` from `PATH`. CLI queries run asynchronously with an argument array; a hover stops them when it is cancelled and spends at most about ten seconds on them. On Windows the npm `kibi.cmd` shim needs a shell, so it is used only when every argument is a plain identifier.
