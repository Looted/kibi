---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Automatic stale source-lock reclaim and `kibi engine janitor` cleanup.** Kibi write operations (`kb_upsert`, `kb_delete`, `kb_ingest_proof`, `kb_apply_plan`) now automatically reclaim `.kb/recovery/source-authoring.lock` when the holder process is dead and no unfinished recovery journal exists, and `kibi engine janitor --apply` cleans stale or corrupt source locks instead of requiring manual file deletion.

Technical summary:
- Added `findUnfinishedRecoveryJournals`, `reclaimDeadSourceLockPolicy`, and `markWorkspaceMutationLockRecoveryRequired` in `packages/cli/src/operations/mutation/workspace-mutation-lock.ts`.
- Wired `reclaimDeadSourceLockPolicy` into `upsert.ts`, `delete.ts`, `ingest-proof.ts`, and `apply-plan.ts`, while keeping live locks, unfinished recovery journals, and failed-compensation locks fail-closed.
- Extended `packages/cli/src/prolog/janitor.ts` (`sweepSourceMutationLock`) and `kibi engine janitor` to inspect and clean dead, missing-owner, corrupt, and tombstone source locks when no unfinished recovery journal exists.
