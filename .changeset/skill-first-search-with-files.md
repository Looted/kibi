---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: behaviour -->

**The first lookup is one search with the files you will edit.** `kibi-usage` step 1 and the read step of `kibi-decisions` now say to make one `kb_search` with the task and `sourceLocations` for every file you will edit, to treat `answer.governing[]` as the answer, to read it whole, and to `kb_query` an id only for a field the card lacks. Before, the file was added only when the answer was weak, and each governing id was read again with `kb_query`.
