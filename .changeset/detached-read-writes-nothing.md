---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A read on a detached HEAD leaves `.kb/symbols.yaml` alone.** Compiling the read-only snapshot rewrote a symbol manifest kept in another YAML layout. <!-- test: packages/cli/tests/consumer/store-freshness.test.ts::leaves a flow-layout symbol manifest as committed -->
