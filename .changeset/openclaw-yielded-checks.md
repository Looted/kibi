---
"@getkibi/openclaw": patch
---

<!-- release: fix -->

**The OpenClaw plugin counts a Kibi check that `exec` left running.** When a `kibi check` outlives the `exec` wait and later exits with 0, the files it covers are no longer reported as unchecked.
