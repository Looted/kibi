---
title: A missing impact policy is refused with its code
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T15:57:06.217Z'
id: SCEN-impact-review-policy-missing-code
type: scenario
---
Given a repository whose base tree has no .kibi/impact-policy.json and a staged change, when kb_prepare_impact_review or kb_author_impact_review runs on the CLI JSON route or over MCP, the error code is IMPACT_POLICY_MISSING, retryable is false and the message names the file to commit.

packages/cli/tests/parity/impact-policy-missing.test.ts runs both operations on both routes; packages/cli/tests/consumer/reason-section-and-policy.test.ts runs them through the CLI.
