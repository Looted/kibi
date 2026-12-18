---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**A missing impact policy is a refusal, not a retry.** `kb_prepare_impact_review` and `kb_author_impact_review` without `.kibi/impact-policy.json` in the base tree now fail with `IMPACT_POLICY_MISSING`, report `retryable: false`, and name the file to commit.
