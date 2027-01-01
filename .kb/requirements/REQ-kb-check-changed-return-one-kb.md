---
title: kb_check with changed must return one kb_review_firm_edit input for every unreviewed firm edit and none for a firm edit a review recorded as changing the rule, leave its note and statementVersion blank, and never cut it to the size budget
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-16T16:32Z: asked "Approve the 8 new batch and supersede requirements, plus the operation count rising to 28?", answered "Approve all as written"'
  approved_by: Piotr Franczyk
  recorded_at: '2026-12-16T16:33:41.104Z'
rationale: An agent that edits code under several firm requirements had to build one review input per requirement by hand and could overwrite a recorded changes verdict with keeps; the result now carries one ready input that leaves the judgment to the agent.
semantic_text: kb_check with changed must return one kb_review_firm_edit input for every unreviewed firm edit and none for a firm edit a review recorded as changing the rule, leave its note and statementVersion blank, and never cut it to the size budget.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f219d442c125afaeb71f9f9c3dc54ea861c6bcbab7abc3e7feb118271e130aaa
semantic_inventory:
  - claim_key: CLAIM-3C9D5638F92C0636
    claim_text: kb_check with changed must return one kb_review_firm_edit input for every unreviewed firm edit and none for a firm edit a review recorded as changing the rule, leave its note and statementVersion blank, and never cut it to the size budget
    role: normative
    status: modeled
    span:
      start: 0
      end: 238
logic_claims:
  - CLAIM-3C9D5638F92C0636
id: REQ-kb-check-changed-return-one-kb
type: req
required_evidence: tested
---
kb_check with changed must return one kb_review_firm_edit input for every unreviewed firm edit and none for a firm edit a review recorded as changing the rule, leave its note and statementVersion blank, and never cut it to the size budget.

## Context

An agent that edits code under several firm requirements had to build one review input per requirement by hand and could overwrite a recorded changes verdict with keeps; the result now carries one ready input that leaves the judgment to the agent.
