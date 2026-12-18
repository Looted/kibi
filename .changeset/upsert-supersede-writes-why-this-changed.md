---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**A replacement written with `kb_upsert` or `kb_record` passes `kibi check`.** When a requirement supersedes another, the `why` it was sent with is now also written as its "Why this changed" section, so the requirement no longer fails `supersedes-reason-missing`; a `why` under 12 words is refused with the length it needs. <!-- test: packages/cli/tests/consumer/reason-section-and-policy.test.ts::kb_upsert with a supersedes link, with and without dropsReason --> <!-- test: packages/cli/tests/consumer/reason-section-and-policy.test.ts::kb_record with supersedes writes the section and closes the old requirement -->
