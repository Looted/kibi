---
"@getkibi/cli": minor
"@getkibi/core": patch
"@getkibi/runtime": patch
---

<!-- release: new -->

**`kb_upsert` writes a batch all or nothing, and can remove relationships in the same call.** `plannedFacts` is no longer a preview only: without `dryRun`, the facts and the requirement that rests on them are checked once together for contradictions and written together, and any refusal leaves no file, no store entry and no pending-source receipt behind. The new `removeRelationships` input (`[{type, from, to}]`) removes relationships in the same atomic write, from the store, the relationship shards and the authored documents, so a removed link does not come back at the next sync.

Technical summary: `batch-upsert.ts` stages the planned facts in order and plans the removals; `executeUpsert` publishes each fact's document, the payload, the shards and the removals as saga steps and commits through `kb_commit_upsert_batch/3`, which retracts the edges in the same RDF transaction as the entities. `checks:what_if_analysis` takes `unrelate/1` entries, so the one joint preview stages the removal. The relationship delete now shares its preflight and file publication (`preflightRelationshipRemovals`, `publishRelationshipRemovalFiles`) with this path. A batch whose payload is not a requirement is now refused for a contradiction it introduces, as its commit would refuse it. A symbol payload cannot be batched.
