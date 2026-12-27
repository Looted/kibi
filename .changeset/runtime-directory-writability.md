---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A runtime directory that stops being writable is left.** The engine kept using a remembered socket directory without asking again whether it could write there; it now chooses one the way it did the first time. <!-- test: packages/cli/tests/engine-mutation.test.ts::leave a remembered directory that is no longer writable -->
