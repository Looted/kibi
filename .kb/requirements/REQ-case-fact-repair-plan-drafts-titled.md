---
title: Drafted case facts are titled by their case
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2027-01-01T00:21:01.772Z'
  approved_by: maintainer
  ref: Owner's decision on 2027-01-01 16:23:57Z (decision card "Approve the PR's 10 new Kibi rules as written?", chosen "Approve all 10")
rationale: A title built from a property and its bound reads like data, and the commit gate refuses it.
semantic_text: A case fact that a repair plan drafts must be titled by the case it states.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b1e59c19eac6b3227785b88e85f05c223adec10d839ea29e1769b3adef4324ab
semantic_inventory:
  - claim_key: CLAIM-BBE1C7AB0E2A4DAB
    claim_text: A case fact that a repair plan drafts must be titled by the case it states
    role: normative
    status: modeled
    span:
      start: 0
      end: 74
    subjects:
      - kibi.repair_plan.case_title
logic_claims:
  - CLAIM-BBE1C7AB0E2A4DAB
id: REQ-case-fact-repair-plan-drafts-titled
type: req
required_evidence: tested
---
A case fact that a repair plan drafts must be titled by the case it states.

## Context

A title built from a property and its bound reads like data, and the commit gate refuses it.
