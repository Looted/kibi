---
title: An assumption rolls back only its own work
status: active
priority: should
rationale: A stored rollback named the security fix the record questioned, and Kibi's own warning then advised reverting it.
semantic_text: kb_review_firm_edit and kibi signoff --assume must refuse an assumption whose rollback names anything but commits of the work itself, so never the commit whose behaviour the record is about or an older one, and how Kibi says to roll an assumption back must name only the work's own commits or the uncommitted change to its file.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 197d8582c3618461992564b58e701afb557c5da07b5cb81ba0169174b77e4396
semantic_inventory:
  - claim_key: CLAIM-DEDCC82F83AC751A
    claim_text: kb_review_firm_edit and kibi signoff --assume must refuse an assumption whose rollback names anything but commits of the work itself, so never the commit whose behaviour the record is about or an older one, and how Kibi says to roll an assumption back must name only the work's own commits or the uncommitted change to its file
    role: normative
    status: modeled
    span:
      start: 0
      end: 327
    subjects:
      - kibi.assumption_rollback
logic_claims:
  - CLAIM-DEDCC82F83AC751A
origin:
  kind: agent
  recorded_at: '2026-12-30T07:37:16.529Z'
  approved_by: Piotr
  ref: Approved as worded on the decision card "Approve the three new rules for the rollback fix as worded?", option "Approve as worded", 2026-12-30T20:07:58Z
id: REQ-assumption-rollback-own-work
type: req
required_evidence: tested
---
kb_review_firm_edit and kibi signoff --assume must refuse an assumption whose rollback names anything but commits of the work itself, so never the commit whose behaviour the record is about or an older one, and how Kibi says to roll an assumption back must name only the work's own commits or the uncommitted change to its file.

## Context

A stored rollback named the security fix the record questioned, and Kibi's own warning then advised reverting it.
