---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Sibling-rule checks on merge commits.** Staged `kibi check --staged` now reads base knowledge from the real merge parent trees (`HEAD` and `MERGE_HEAD`) instead of the synthetic merge-resolution tree, avoiding false-positive `sibling_rule_unreviewed` errors when `.kb/symbols.yaml` is merged while a relationship shard is inherited unchanged.

`captureStagedSnapshot` records `mergeParentTrees` from `mergeResolutionBase`, and `readBaseKnowledgeForSnapshot` unions the compiled knowledge of each parent tree when checking sibling rules on a staged merge commit. <!-- test: packages/cli/tests/public/impact/sibling-rules-range.test.ts::readBaseKnowledgeForSnapshot reads real merge parent trees when synthetic mergeResolutionBase has missing relationship endpoints -->
