---
title: A refused write's retry keeps or names every value sent
status: open
priority: must
origin:
  kind: human
  ref: 'Owner''s approval on 2026-12-22 of the statement as worded ("Approve both as written"): "The retry input of a refused write must keep every value the caller sent, or the refusal must name each value it leaves out."'
  approved_by: maintainer
  recorded_at: '2026-12-22T23:05:00.000Z'
firmness: firm
rationale: A retry that drops a value without saying so loses what the caller meant to record.
semantic_text: The retry input of a refused write must keep every value the caller sent, or the refusal must name each value it leaves out.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ed0ccb107810320ce0129b7ae70c73873cab918c86e1d35cdb986cfee207655a
semantic_inventory:
  - claim_key: CLAIM-B1B6DC8370623506
    claim_text: The retry input of a refused write must keep every value the caller sent, or the refusal must name each value it leaves out
    role: normative
    status: modeled
    span:
      start: 0
      end: 123
logic_claims:
  - CLAIM-B1B6DC8370623506
id: REQ-retry-keeps-or-names-values
type: req
required_evidence: tested
---
The retry input of a refused write must keep every value the caller sent, or the refusal must name each value it leaves out.

## Context

A retry that drops a value without saying so loses what the caller meant to record.
