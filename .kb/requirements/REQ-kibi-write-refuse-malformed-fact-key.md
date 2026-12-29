---
title: A write refuses a fact key that is empty or holds a blank, a control or format character, or an equals sign
status: open
priority: must
semantic_text: A write must refuse a fact subject_key or property_key that is empty or holds whitespace, a control or format character, or an equals sign.
rationale: A key names what a fact is about. Text or an assignment in that field was accepted and then quoted back in write warnings, a pasted password included.
origin:
  kind: agent
  ref: 'Proposed from a defect report on engine input handling: a subject_key holding name=password was accepted and quoted back in warnings. Approved by the owner on 2026-12-29: "Approve the rule".'
  approved_by: maintainer
  recorded_at: '2026-12-29T02:20:34.934Z'
tags:
  - kb
  - upsert
  - security
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 71f44e199313f33a5452d1d3808b38d790ceb71a7bf3c685ef2c4511e41d67a4
semantic_inventory:
  - claim_key: CLAIM-C895EDF0E49659F7
    claim_text: A write must refuse a fact subject_key or property_key that is empty or holds whitespace, a control or format character, or an equals sign
    role: normative
    status: modeled
    span:
      start: 0
      end: 138
logic_claims:
  - CLAIM-C895EDF0E49659F7
id: REQ-kibi-write-refuse-malformed-fact-key
type: req
required_evidence: tested
---
A write must refuse a fact subject_key or property_key that is empty or holds whitespace, a control or format character, or an equals sign.

## Context

A key names what a fact is about. Text or an assignment in that field was accepted and then quoted back in write warnings, a pasted password included. A key sent as a stored fact already holds it is left to the write that changes it, so a knowledge base written before the check can still be updated.

## Source

> Proposed from a defect report on engine input handling: a subject_key holding name=password was accepted and quoted back in warnings. Approved by the owner on 2026-12-29: "Approve the rule".
