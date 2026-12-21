---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kb_supersede` refuses a `why` under 12 words with `dropsReason` too.** <!-- test: packages/cli/tests/consumer/reason-section-and-policy.test.ts::with dropsReason no old reason is carried to make up the length --> The reason is the new requirement's "Why this changed" section, which `kibi check` blocks below 12 words; the short reason is now refused before anything is written. <!-- test: packages/cli/tests/consumer/reason-section-and-policy.test.ts::with dropsReason no old reason is carried to make up the length -->
