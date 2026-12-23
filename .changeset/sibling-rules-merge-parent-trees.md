---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Sibling-rule checks on merge commits.** Staged `kibi check --staged` reads base knowledge from the real merge parent trees (`HEAD` and `MERGE_HEAD`), avoiding false-positive `sibling_rule_unreviewed` errors when `.kb/symbols.yaml` is merged while a relationship shard comes straight from the merged branch.

`captureStagedSnapshot` records `mergeParentTrees` from `mergeResolutionBase`, and `readBaseKnowledgeForSnapshot` unions the compiled knowledge of each parent tree when checking sibling rules on a staged merge commit.
