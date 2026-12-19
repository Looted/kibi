---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**The commit gate and `kibi check --changed` reuse the projected knowledge base in the consistency check too.** After a `.kb` edit, a changed-files check on Kibi's own repository takes about 10 s instead of 15.5 s once an earlier run has cached the projection (3 runs each), because the consistency step no longer rebuilds its temporary copy of the knowledge base on every call.

Technical summary: the consistency check projects the non-symbol knowledge of the staged tree, and of the base tree when the staged tree has violations, into a scratch store. Each now loads a snapshot saved by an earlier run and projects only the entities that differ, as the symbol check already does, from its own `consistency-head` and `consistency-base` directories under the per-user projection cache, so neither rewrites the other's cache or the symbol check's. With an explicit `--kb-path` store or the read-only snapshot of a detached checkout there is no cache and the projection is the full one. A differential test checks that the violations of a cold cache, a warm cache and a cache after a delta equal those of a fresh projection.
