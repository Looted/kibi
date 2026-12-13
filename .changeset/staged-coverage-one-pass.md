---
"@getkibi/cli": patch
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: performance -->

**`kb_check` with `changed: true` and `kibi check --changed` take about 3 s instead of about 30 s when the working tree stages the whole knowledge base.** On an onboarded 180-requirement KB (about 830 `.kb` files not yet committed, three edited sources, a requirement written just before) the commit gate took 30 s before and 3.0 s now; the output is byte-identical apart from the snapshot tree hash, which covers the written requirement.

The staged file-coverage analysis parsed every relationship shard and every staged requirement document again for each inventory entry, so its cost grew with the number of changed files times the size of the KB. It now indexes the `implements` rows of each shard once and collects the staged requirement documents once per analysis, and returns early for entries without symbols. The findings and their order are unchanged.

Technical summary: `analyzeStagedFileCoverage` (`traceability/staged-file-coverage.ts`) builds a per-content `Map` of `implements` edges (memoized by content), the list of relationship paths and the staged requirement documents before the inventory loop; `edgesOf`, `changedRelationshipEvidence` and `relevantEntityEvidence` read from them.
