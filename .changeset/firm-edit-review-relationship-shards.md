---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kb_review_firm_edit` hashes coarse symbols linked via relationship shards instead of marking them removed.** When a coarse or file-level symbol implements a firm requirement through a `.kb/relationships/` shard rather than an inline `.kb/symbols.yaml` link, `kibi review-firm-edit` now merges relationship shards with the symbol manifest and hashes the whole file just like `kibi check --staged`, instead of writing `codeHash: "removed"` and immediately failing the gate. <!-- test: packages/cli/tests/consumer/firm-edit-review.test.ts::a coarse symbol linked to a firm requirement through a relationship shard hashes the whole file and clears the staged gate -->

Technical summary: `readImpactManifestResults` in `packages/cli/src/public/impact/manifest.ts` now merges `.kb/relationships/*.yaml` shard records onto matching symbol manifest entries (deduplicated by `type` and `to`), matching `readSnapshotKnowledge`. `REVIEW_FIRM_EDIT_DEPS.indexedSymbols` in `packages/cli/src/public/operations/firm-edit-review.ts` merges those shard-backed `implements` links onto the indexed symbols for the file so `reviewedCode` resolves the coarse symbol directly without falling through to uncached `headKnowledge` lookups or misclassifying it as removed.
