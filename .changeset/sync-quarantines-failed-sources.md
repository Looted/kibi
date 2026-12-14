---
"@getkibi/cli": minor
"@getkibi/agent-core": patch
---

<!-- release: behaviour -->

**`kibi sync` quarantines the source that fails instead of refusing the whole sync.** One requirement without a proposition inventory (`INVENTORY_INGESTION_FAILED`), one untracked file edited outside Kibi or gone (`PENDING_SOURCE_HASH_DRIFT`, `PENDING_SOURCE_MISSING`) or one file with invalid front matter used to stop the sync, so a fresh clone stayed empty and nothing written since was compiled. Sync now compiles and publishes every other source, leaves the bad one out of the store (a source that compiled before keeps the entities it last compiled) and lists it on stderr with its error code and the fix. It exits 0, so a post-checkout hook never fails a checkout. Quarantine never hides the problem: `kibi check`, `kb_check` and the staged gate report each quarantined source as a blocking `source-quarantined` violation, the pre-commit gate blocks every commit while any source is quarantined, `kb_status` reports the KB as stale and `kibi doctor` lists the sources. The next sync lifts a quarantine once the source compiles, and relationships that pointed at its entities are asserted again. The anonymous sync usage event carries the quarantine count and category, never a path. Unresolved Git conflicts, a branch that cannot be resolved, a legacy or newer store and engine or publish failures still stop the whole sync.
