---
title: 'Impact review: policy missing code'
status: active
fact_kind: property_value
subject_key: kibi.impact.review
property_key: impact_review_policy_missing_code
operator: eq
value_type: bool
value_bool: true
origin:
  kind: agent
  recorded_at: '2026-12-18T15:56:53.442Z'
claim_key: CLAIM-EF6B80C9C0282B32
claim_text: An impact review whose base tree has no .kibi/impact-policy.json must fail on the CLI JSON route and on MCP with error code IMPACT_POLICY_MISSING and retryable false
text_ref: REQ-impact-review-policy-missing-code
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
id: FACT-impact-review-policy-missing-code
type: fact
---
