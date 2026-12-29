---
title: A write refuses a fact key that is empty or holds a blank, a control character or an equals sign
status: open
priority: must
semantic_text: A write must refuse a fact subject_key or property_key that is empty or holds whitespace, a control character or an equals sign.
rationale: A key names what a fact is about. Text or an assignment in that field was accepted and then quoted back in write warnings, a pasted password included.
origin:
  kind: agent
  ref: 'Proposed from a defect report on engine input handling: a subject_key holding name=password was accepted and quoted back in warnings. Not yet approved by the owner.'
  recorded_at: '2026-12-29T02:20:34.934Z'
tags:
  - kb
  - upsert
  - security
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f9f7ec6f9a63c8e360a7a37cc537fa203290ce7e958d1950fa618a1c7a3dd691
semantic_inventory:
  - claim_key: CLAIM-8B79D32DBD2517FF
    claim_text: A write must refuse a fact subject_key or property_key that is empty or holds whitespace, a control character or an equals sign
    role: normative
    status: modeled
    span:
      start: 0
      end: 127
logic_claims:
  - CLAIM-8B79D32DBD2517FF
id: REQ-kibi-write-refuse-malformed-fact-key
type: req
---
A write must refuse a fact subject_key or property_key that is empty or holds whitespace, a control character or an equals sign.

## Context

A key names what a fact is about. Text or an assignment in that field was accepted and then quoted back in write warnings, a pasted password included. A key sent as a stored fact already holds it is left to the write that changes it, so a knowledge base written before the check can still be updated.
