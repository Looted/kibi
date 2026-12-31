---
title: A derived test plan expects no outcome a requirement contradicts
status: open
priority: should
required_evidence: tested
origin:
  kind: agent
  recorded_at: '2026-12-30T23:09:48.872Z'
  approved_by: Piotr
  ref: 'Decision card answered by Piotr, 2026-12-31 08:54Z, choosing "Approve the rule" for the statement: "A derived test plan must not expect success of a case that a current requirement refuses, nor expect both success and refusal of the same action under the same assumed facts."'
rationale: A plan that expects a success a current requirement refuses, or two opposite outcomes for the same facts, asks for tests that no implementation can pass.
semantic_text: A derived test plan must not expect success of a case that a current requirement refuses, nor expect both success and refusal of the same action under the same assumed facts.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d338067bfdcab83983701d2c5474fc6e095ef473a20c57e20e72cee3b0f3259c
semantic_inventory:
  - claim_key: CLAIM-840B2EF3E28414FC
    claim_text: A derived test plan must not expect success of a case that a current requirement refuses, nor expect both success and refusal of the same action under the same assumed facts
    role: normative
    status: modeled
    span:
      start: 0
      end: 173
logic_claims:
  - CLAIM-840B2EF3E28414FC
id: REQ-kibi-test-plan-outcomes
type: req
---
A derived test plan must not expect success of a case that a current requirement refuses, nor expect both success and refusal of the same action under the same assumed facts.

## Context

A plan that expects a success a current requirement refuses, or two opposite outcomes for the same facts, asks for tests that no implementation can pass.
