---
title: An impact review whose base tree has no .kibi/impact-policy.json must fail on the CLI JSON route and on MCP with error code IMPACT_POLICY_MISSING and retryable false
status: open
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: Maintainer decision, 2026-12-18, approving this statement as worded.
  approved_by: maintainer
  recorded_at: '2026-12-18T16:39:12.516Z'
semantic_text: An impact review whose base tree has no .kibi/impact-policy.json must fail on the CLI JSON route and on MCP with error code IMPACT_POLICY_MISSING and retryable false.
rationale: The caller has to commit the policy file, not resend or reword the call; the generic OPERATION_FAILED code hid that the refusal is specific and permanent until the file exists.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 5ababb0e7d506c71d4fd44ae057141210d17f69b5d3fefb8d92555e37a6a6945
semantic_inventory:
  - claim_key: CLAIM-EF6B80C9C0282B32
    claim_text: An impact review whose base tree has no .kibi/impact-policy.json must fail on the CLI JSON route and on MCP with error code IMPACT_POLICY_MISSING and retryable false
    role: normative
    status: modeled
    span:
      start: 0
      end: 165
    subjects:
      - kibi.impact.review
logic_claims:
  - CLAIM-EF6B80C9C0282B32
id: REQ-impact-review-policy-missing-code
type: req
---
An impact review whose base tree has no .kibi/impact-policy.json must fail on the CLI JSON route and on MCP with error code IMPACT_POLICY_MISSING and retryable false.

## Context

The caller has to commit the policy file, not resend or reword the call; the generic OPERATION_FAILED code hid that the refusal is specific and permanent until the file exists.
