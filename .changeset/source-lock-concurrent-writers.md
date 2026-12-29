---
"@getkibi/cli": patch
---

<!-- release: fix -->

**Concurrent writes wait instead of asking for operator recovery.** Kibi writes running at the same time on one workspace could fail with `SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED` while the other writer was healthy; they now wait for the source lock and, if it stays busy, fail with the retryable `SOURCE_MUTATION_LOCK_TIMEOUT`. <!-- test: packages/cli/tests/commands/concurrent-source-lock.test.ts::a holder owned by another user is waited for, not recovered -->

### Technical summary

- The lock's owner record is written aside and renamed into place, so no writer reads it half written; an empty owner file is reread like a missing one. <!-- test: packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts::waits while the owner file is still empty -->
- The reread limit for a missing owner record counts one sustained gap, not every brief gap of successive writers. <!-- test: packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts::never adds up the brief missing windows of successive holders -->
- A holder process owned by another user counts as running. <!-- test: packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts::counts another user's holder process as live -->
