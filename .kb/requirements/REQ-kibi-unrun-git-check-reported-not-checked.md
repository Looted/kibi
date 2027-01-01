---
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c935b9a2994528439b0f2c72d1d542d33569bfc01c61a835923e709a21510bf4
logic_claims:
  - CLAIM-DE5AB10FFFE5C470
title: A check that needs Git and cannot run because no Git executable can be found must be…
status: open
priority: must
required_evidence: tested
tags:
  - vcs
  - cli
  - mcp
  - branching
origin:
  kind: human
  ref: 'Approved on 2027-01-01: "Yes"'
  approved_by: maintainer
  recorded_at: '2027-01-01T13:32:07.056Z'
rationale: A check that did not run must never look like a pass, or the person trusts a clean result nobody computed.
semantic_text: A check that needs Git and cannot run because no Git executable can be found must be reported as not checked, never as passed.
semantic_inventory:
  - claim_key: CLAIM-DE5AB10FFFE5C470
    claim_text: A check that needs Git and cannot run because no Git executable can be found must be reported as not checked, never as passed
    role: normative
    status: modeled
    span:
      start: 0
      end: 125
firmness: firm
id: REQ-kibi-unrun-git-check-reported-not-checked
type: req
---
A check that needs Git and cannot run because no Git executable can be found must be reported as not checked, never as passed.

## Context

A check that did not run must never look like a pass, or the person trusts a clean result nobody computed.

## Source

> Approved on 2027-01-01: "Yes"