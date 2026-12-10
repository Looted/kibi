---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: fix -->

**Renaming code no longer puts a firm requirement in doubt.** A commit that only renames identifiers in the code that implements a firm requirement, such as a function, a constant or a helper it calls, is no longer shown as a reason to doubt the requirement. Earlier or later commits that do change the code still count.

A rename counts as only a rename when the commit's changed lines in the implementing code are identical once each old name is written as its new name. A commit that renames and also changes anything else still puts the requirement in doubt.

Technical summary: `codeChangedAfterRecord` in `code-drift.ts` reads the files the commit touched before and after it and pairs old and new names with `detectNameRenames`, which moved from the CLI's `traceability` folder to `@getkibi/agent-core/declaration-names` so the hooks and the symbol-link rename detection share it. Renames of declarations in other files the commit touches are paired too, so a call to a renamed helper is covered; `renameWords` writes all renames at once.

A function that calls helpers renamed in the same commit is paired with its own new name as well, so renaming an outer function and the helpers it calls together is still only a rename.
