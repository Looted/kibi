---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kb_check` with `changed: true` reports a refusal as a refusal.** Outside a Git repository, or with a path that is outside the workspace or neither in the working tree nor tracked, the result carried `OPERATION_FAILED` with `retryable: true`, so an agent ran the same call again. It now carries `GIT_REQUIRED` or `VALIDATION_FAILED` with `retryable: false`, and `kibi check --changed` prints `Error [VALIDATION_FAILED]: ...` for a path it cannot judge, as it already did `Error [GIT_REQUIRED]: ...` outside Git.

Technical summary: the changed-check runner turns the child's `Error [CODE]` line into a `GitRequired` or `InputError`, `executeCheck` lets those two through for `changed: true` instead of wrapping them in "Check execution failed", and `runChangedCheck` prints the code of an `InputError` from `withChangedIndex`.
