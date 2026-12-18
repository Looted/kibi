---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**A missing impact policy is a refusal, not a retry.** `kb_prepare_impact_review` and `kb_author_impact_review` without `.kibi/impact-policy.json` in the base tree now fail with an error that reports `retryable: false` and names the file to commit. <!-- test: packages/cli/tests/consumer/reason-section-and-policy.test.ts::a missing base policy is a refusal, not a retry -->
