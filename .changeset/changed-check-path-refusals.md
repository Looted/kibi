---
"@getkibi/cli": patch
---

<!-- release: fix -->

**`kibi check --changed` refuses a path it cannot judge, and outside Git.** A named path that is outside the workspace, or that is neither in the working tree nor tracked, is now refused with `VALIDATION_FAILED` and a message naming the path; run outside a Git repository, the command refuses with `GIT_REQUIRED` and points to `kibi check`. Before, both ended as an unexpected exception wrapping Git's own error.
