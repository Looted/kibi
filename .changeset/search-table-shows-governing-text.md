---
"@getkibi/cli": patch
---

<!-- release: fix -->

**The default `kibi search` table shows what the governing requirement says and why.** Below the `Governing:` line it printed only the requirement ids, so a person reading the table saw no statement and no reason; both were only in `--json`. Each governing requirement now follows the line with its statement and its recorded reason, with the same markers that say a text was cut and which `kb_query` shows it whole, and a note when no reason is recorded.

Technical summary: `renderSearchTable` in `cli/src/commands/discovery-table.ts` prints `answer.governing[].statement`, `statementCut`, `why.text` and `why.cut`.
