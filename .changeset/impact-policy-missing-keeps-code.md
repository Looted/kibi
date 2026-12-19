---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**A missing impact policy answers with its own code.** `kb_prepare_impact_review` and `kb_author_impact_review` without `.kibi/impact-policy.json` in the base tree fail with `IMPACT_POLICY_MISSING` on the CLI JSON route and over MCP, where they answered with the generic failure code. <!-- test: packages/cli/tests/parity/impact-policy-missing.test.ts::prepare-impact-review answers IMPACT_POLICY_MISSING on the CLI JSON route and MCP --> <!-- test: packages/cli/tests/parity/impact-policy-missing.test.ts::author-impact-review answers IMPACT_POLICY_MISSING on the CLI JSON route and MCP -->

Technical summary: `publicRejectionCode` keeps the code of a rejection listed in `PUBLIC_REJECTION_CODES` (today only `IMPACT_POLICY_MISSING`); every other rejection still reports `OPERATION_FAILED`. The error stays `retryable: false`.
