---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

<!-- release: fix -->

**A doubt on a read row no longer crowds out the row's reason.** A firm requirement whose code changed after the change it records is still shown as in doubt on the rows of the read and search hooks, but in a short form that names the newest commit and up to three names its changed lines mention: `[firm, in doubt: 947338e9 changed assertWithinRefundQuota, countRefundsSent]`, at most 70 characters. Before, the full note (the commit subject, two changed lines, the instruction to check the code) could fill the event and push the reason off the row. A requirement the code contradicts reads `[firm, contradicted]`. The full note stays on `kb_query`, `kb_search`, `kb_check` and the firm-edit review.

Technical summary: `describeCodeChangeShort` in `code-drift.ts` builds the short form; `describeEntity` takes a `shortDoubt` flag that the read rows set, and called rows use the same short form.
