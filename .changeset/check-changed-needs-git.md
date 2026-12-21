---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kibi check --changed` outside Git, with Git missing or unreadable, ends in a clean refusal from every caller.** <!-- test: packages/cli/tests/consumer/validation-refusals.test.ts::is refused with GIT_REQUIRED, GIT_NOT_AVAILABLE or GIT_REPOSITORY_UNREADABLE, never a failed build --> <!-- test: packages/mcp/tests/server/check-changed-diagnostics.test.ts::answers GIT_REQUIRED, GIT_NOT_AVAILABLE and GIT_REPOSITORY_UNREADABLE for a changed check without a usable Git, not retryable --> Building the index of the working tree's changes in a directory that is not a Git repository now raises `GIT_REQUIRED` (not retryable, naming `kibi check` as the Git-free alternative), and in a repository whose Git cannot run it raises `GIT_NOT_AVAILABLE` ("Install Git (or put it on PATH), then retry."), and in a repository Git refuses to read (an empty `.git`, a `gitdir` that points nowhere) it raises `GIT_REPOSITORY_UNREADABLE`, instead of an uncoded "Could not build the index of the working tree's changes" error. <!-- test: packages/cli/tests/consumer/validation-refusals.test.ts::is refused with GIT_REQUIRED, GIT_NOT_AVAILABLE or GIT_REPOSITORY_UNREADABLE, never a failed build --> The `kibi check --changed` command prints each as `Error [CODE]: message` and exits 1, and `kb_check` with `changed: true` answers `GIT_NOT_AVAILABLE` and `GIT_REPOSITORY_UNREADABLE` like `GIT_REQUIRED` (not retryable), also when `KIBI_BRANCH` is set. Every other Git failure keeps its message and its cause.
