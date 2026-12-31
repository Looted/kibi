---
"@getkibi/core": patch
---

<!-- release: fix -->

**Test plans and claim cases no longer expect what a requirement refuses.** <!-- test: packages/cli/tests/consumer/test-plan-outcomes.test.ts::are no success for a value another current requirement refuses --> A rule's negated `unless` condition now counts when another rule is judged, comparisons that cannot hold together are no longer asked for together, and a claim's case now expects the outcome all current claims give its value. <!-- test: packages/cli/tests/consumer/test-plan-outcomes.test.ts::are never both success and refusal under the same facts --> <!-- test: packages/cli/tests/consumer/test-plan-outcomes.test.ts::are no success for a value another current requirement refuses -->
