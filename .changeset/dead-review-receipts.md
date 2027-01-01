---
"@getkibi/cli": patch
---

<!-- release: new -->

**The staged check names the command that removes a dead review receipt.** When a change removes a symbol that still has a firm-edit receipt or a sibling verdict, `kibi check --staged` and `kb_check` print the `git rm` command for those files. The advice does not block the commit. <!-- test: packages/cli/tests/public/impact/dead-receipts.test.ts::kibi check --staged prints the command without blocking on it -->
