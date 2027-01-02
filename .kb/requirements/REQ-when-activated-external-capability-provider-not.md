---
title: When an activated external capability provider is not consulted or fails during kb_model_requirement, kb_semantic_advisor or kb_compile_intent, the result must name the provider and the reason in structured output and in the text summary
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-25T09:22:50.736Z'
  approved_by: Piotr Franczyk
rationale: An activated provider that is silently skipped looks the same as one that answered nothing, so users and agents cannot tell a missing key from a confident built-in answer.
semantic_text: When an activated external capability provider is not consulted or fails during kb_model_requirement, kb_semantic_advisor or kb_compile_intent, the result must name the provider and the reason in structured output and in the text summary. The note about a provider that was not consulted must never show secret values.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 864e2e73b979dc8ce952f872ae4b3174b6083cf389f0b5f270c29a28b34db607
semantic_inventory:
  - claim_key: CLAIM-2BCD12F09194B1B6
    claim_text: When an activated external capability provider is not consulted or fails during kb_model_requirement, kb_semantic_advisor or kb_compile_intent, the result must name the provider and the reason in structured output and in the text summary
    role: condition
    status: modeled
    span:
      start: 0
      end: 237
  - claim_key: CLAIM-C371BAB25D316431
    claim_text: The note about a provider that was not consulted must never show secret values
    role: normative
    status: modeled
    span:
      start: 239
      end: 317
logic_claims:
  - CLAIM-2BCD12F09194B1B6
  - CLAIM-C371BAB25D316431
id: REQ-when-activated-external-capability-provider-not
type: req
approval_ref: Approve the wording
required_evidence: tested
---
When an activated external capability provider is not consulted or fails during kb_model_requirement, kb_semantic_advisor or kb_compile_intent, the result must name the provider and the reason in structured output and in the text summary. The note about a provider that was not consulted must never show secret values.

## Context

An activated provider that is silently skipped looks the same as one that answered nothing, so users and agents cannot tell a missing key from a confident built-in answer.
