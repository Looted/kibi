---
title: A firm-edit review asks for the reason a firm requirement lacks
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - reason
  - firm-edit
origin:
  kind: human
  ref: 'Statement approved as written on 2026-12-16: "Approve as written". Statement: "When kb_review_firm_edit reviews code of a firm requirement with no recorded reason, its result must first ask the agent to record the person''s reason in their words, or to say none was given."'
  approved_by: maintainer
  recorded_at: '2026-12-16T07:11:07.311Z'
semantic_text: When kb_review_firm_edit reviews code of a firm requirement with no recorded reason, its result must first ask the agent to record the person's reason in their words, or to say none was given.
rationale: A firm rule recorded without its reason loses the reason when the person gave it in the request and the agent, which reviews the edit as the last step, records only a verdict and finishes; the review result is the step every agent reads, so the ask goes first there.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e8329925f20f56e28be55397d057dd0606a9359b7857cf749b87f2a0fc47ab3c
semantic_inventory:
  - claim_key: CLAIM-995E19A146B9A5E9
    claim_text: When kb_review_firm_edit reviews code of a firm requirement with no recorded reason, its result must first ask the agent to record the person's reason in their words, or to say none was given
    role: condition
    status: modeled
    span:
      start: 0
      end: 191
logic_claims:
  - CLAIM-995E19A146B9A5E9
id: REQ-firm-edit-review-asks-missing-reason
type: req
---
When kb_review_firm_edit reviews code of a firm requirement with no recorded reason, its result must first ask the agent to record the person's reason in their words, or to say none was given.

## Context

A firm rule recorded without its reason loses the reason when the person gave it in the request and the agent, which reviews the edit as the last step, records only a verdict and finishes; the review result is the step every agent reads, so the ask goes first there.

## Source

> Statement approved as written on 2026-12-16: "Approve as written". Statement: "When kb_review_firm_edit reviews code of a firm requirement with no recorded reason, its result must first ask the agent to record the person's reason in their words, or to say none was given."
