---
"@getkibi/plugin-sdk": patch
---

<!-- release: fix -->

**Class-based capability plugins keep `this`.** A plugin that exports a capability as a class instance now works: its methods run with that instance as `this` after validation. <!-- test: packages/plugin-sdk/tests/capability-binding.test.ts::preserves `this` across every method-bearing capability class instance -->

Technical summary: the capability validators in `validate.ts` and `validate-search-hints.ts` bind each method to the exported object, and `validateKibiPlugin` dispatches through one exhaustive map of validators.
