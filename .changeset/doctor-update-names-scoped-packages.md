---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi doctor` names `@getkibi/mcp` in its update advice.** The update remediation told the person to update `kibi-mcp`, the retired unscoped package that npm marks as moved. It now says `@getkibi/mcp` and the other `@getkibi` packages.

Technical summary: the two remediation strings of `checkKibiUpdates` in `cli/src/update-check.ts`.
