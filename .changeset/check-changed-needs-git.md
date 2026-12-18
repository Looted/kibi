---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kibi check --changed` outside Git, or with Git missing, ends in a clean refusal from every caller.** Building the index of the working tree's changes in a directory that is not a Git repository now raises `GIT_REQUIRED` (not retryable, naming `kibi check` as the Git-free alternative), and in a repository whose Git cannot run it raises `GIT_NOT_AVAILABLE` ("Install Git (or put it on PATH), then retry."), instead of an uncoded "Could not build the index of the working tree's changes" error. The `kibi check --changed` command prints either as `Error [CODE]: message` and exits 1, and `kb_check` with `changed: true` answers `GIT_NOT_AVAILABLE` like `GIT_REQUIRED`. Every other Git failure keeps its message and its cause.
