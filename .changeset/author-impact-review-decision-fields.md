---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kb_author_impact_review` advertises the fields each decision needs.** Its input schema now requires `reason` and `rationale` for `no_impact`, `policyReason` and `rationale` for `not_applicable`, and `requirementIds` and `knowledge` for `impact`, so a decision that lacks one is refused naming the field. <!-- test: packages/cli/tests/consumer/reason-section-and-policy.test.ts::every decision kind is refused naming the fields it lacks -->
