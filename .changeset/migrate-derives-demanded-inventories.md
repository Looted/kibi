---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi migrate` derives the inventories `kibi sync` demands, and no longer leaves a second receipt behind a legacy storage move.** A requirement an older Kibi wrote without a proposition inventory failed `kibi sync` with `INVENTORY_INGESTION_FAILED` once the store had compiled, and the error said `kibi migrate` could not derive it. Migrate now reads the branch store's sync cache with the rule sync applies and derives exactly the inventories sync would refuse, the way `kb_upsert` does (a claim a grounding link names is modeled, every other assertive claim is recorded as missing); content sync already accepts is left as written. The legacy storage move also renamed a pending-source receipt only inside the file, so a later write to the untracked document left a stale receipt that `kibi sync` refused as `PENDING_SOURCE_HASH_DRIFT`. The move now files each receipt under its new path, and `kibi migrate` folds the strays an earlier move left.
