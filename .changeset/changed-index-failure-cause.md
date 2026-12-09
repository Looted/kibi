---
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**A failed index of the working tree's changes keeps Git's error.** When `kibi check --staged` or another command cannot build the index of the working tree's changes, the failure now carries Git's own error as its cause, so crash reports name the real error class and Kibi stack frame instead of the wrapper.
