---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Concurrent writes wait instead of asking for operator recovery.** Kibi writes running at the same time on one workspace could fail with `SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED` while the other writer was healthy; they now wait for the source lock and, if it stays busy, fail with the retryable `SOURCE_MUTATION_LOCK_TIMEOUT`. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::a holder owned by another user is waited for, not recovered -->

### Technical summary

- The lock's owner record is written aside and renamed into place, so no writer reads it half written; an empty owner file is reread like a missing one. <!-- test: packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts::waits while the owner file is still empty -->
- A missing owner record is waited for up to 5 seconds, so a writer on a slow filesystem has time to publish it. <!-- test: packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts::waits for an owner record that is published late -->
- An ownerless lock therefore takes those 5 seconds to fail with `SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED`. <!-- test: packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts::fails closed once an owner stays missing for the grace time -->
- The 5 seconds count one sustained gap, not every brief gap of successive writers. <!-- test: packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts::never adds up the brief missing windows of successive holders -->
- After a holder's pid proves dead, its owner record is read again: a writer that released and exited is not reclaimed, and the next writer's lock stays in place. <!-- test: packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts::leaves the next holder's lock when the probed holder had released -->
- A lock that changed owner just as it was moved aside is put back and the acquisition retries. <!-- test: packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts::puts back a lock whose owner changed while it moved and retries --> It asks for operator recovery only when the lock cannot be put back. <!-- test: packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts::fails closed when the moved lock cannot be put back -->
- A holder process owned by another user counts as running. <!-- test: packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts::counts another user's holder process as live -->
