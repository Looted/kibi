---
"@getkibi/cli": patch
---

<!-- release: performance -->

**`kibi sync` no longer reads git history for symbols that cannot have been renamed.** On Kibi's own knowledge base (57,000-line `symbols.yaml`, 4,488 symbols), the rename check at the start of a sync with no changes took 191 s and found nothing; it now takes 1.2 s, and 28 s on the first sync of a checkout that has no `.kb/symbol-coordinates.yaml` yet (measured on a 4-core Linux container, 471 commits of history). Nothing to do: the moves it reports are unchanged.

Technical summary: `moveRenamedSymbolLinks` walked the file's last 25 commits and ran `git diff` plus up to 200 `git show` per revision for every file with a linked record that no declaration in the current file defines. Of the 593 files that did so, almost all held whole-file records (a coarse `granularity_reason`, never a declaration name) or records the stored coordinates already bound to the file's current bytes. The history search now starts only for a linked record that has no coarse `granularity_reason` and is not bound by `.kb/symbol-coordinates.yaml` to this id, title, file and the file's current bytes (identity hash, source hash and file all match, for every such record in the file). The manifest is parsed as plain data, and as a layout-preserving document only when a link actually moves.
