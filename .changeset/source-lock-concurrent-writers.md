---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Concurrent writes wait instead of asking for operator recovery.** Kibi writes running at the same time on one workspace could fail with `SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED` while the other writer was healthy; they now wait for the source lock and, if it stays busy, fail with the retryable `SOURCE_MUTATION_LOCK_TIMEOUT`. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::a holder owned by another user is waited for, not recovered -->

### Technical summary

- The lock's owner record is written aside and renamed into place, so no writer reads it half written; an empty owner file is reread like a missing one. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::a half-written owner record is waited for -->
- A missing owner record is waited for until the acquisition deadline, so a writer on a slow filesystem has time to publish it. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::an owner record published seconds late is waited for -->
- A lock that stays ownerless for that whole window still fails with `SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED`. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::a lock that stays ownerless is refused at the deadline -->
- Separate brief gaps between successive writers are waited through. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::separate brief missing-owner windows are waited for -->
- After a holder's pid proves dead, its owner record is read again: a writer that released and exited is not reclaimed, and the next writer's lock stays in place. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::a holder that released during the pid probe is not reclaimed -->
- Only the writer holding the `.reclaim` claim directory reclaims a dead holder's lock; another waits and, if the claim stays, fails with the retryable `SOURCE_MUTATION_LOCK_TIMEOUT`. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::a dead lock under another writer's claim is not moved -->
- A claim older than 30 seconds was abandoned and no longer blocks the reclaim. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::an abandoned claim does not block the reclaim -->
- `kibi engine janitor --apply` removes an abandoned claim <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::the janitor removes an abandoned claim and its dead lock --> and sweeps nothing of a lock under a younger one. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::the janitor keeps a lock whose reclaim is in progress -->
- A holder process owned by another user counts as running. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::a holder owned by another user is waited for, not recovered -->
