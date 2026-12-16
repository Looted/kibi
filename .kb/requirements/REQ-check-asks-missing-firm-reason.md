---
title: kb_check asks for the reason a firm requirement lacks
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - reason
  - firm-edit
semantic_text: When kb_check covers code linked to a firm requirement that has no recorded reason, it must warn and ask for the person's reason in their words, or a note that they gave none. The warning does not block the commit.
origin:
  kind: agent
  ref: 'Statement approved by the maintainer on 2026-12-16: "When kb_check covers code linked to a firm requirement that has no recorded reason, it must warn and ask for the person''s reason in their words, or a note that they gave none. The warning does not block the commit." Approval recorded by the session that relayed it; approved_by is set when it is recorded.'
  recorded_at: '2026-12-16T14:35:03.843Z'
rationale: The hooks and the firm-edit review each ask the agent to record the person's reason for a firm requirement, yet an agent that never records it still gets a kb_check with no findings and commits, so the reason is lost. kb_check is the one step every agent and every harness runs before a commit, so it carries the ask too, as a warning that never blocks.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d80ea2b8928ae55bee130ed8ae230c0b0c1be8e837558574d2180e831d38f5c3
semantic_inventory:
  - claim_key: CLAIM-822A16D051C54A4A
    claim_text: When kb_check covers code linked to a firm requirement that has no recorded reason, it must warn and ask for the person's reason in their words, or a note that they gave none
    role: condition
    status: modeled
    span:
      start: 0
      end: 174
  - claim_key: CLAIM-6FE658A6F2FB6EC6
    claim_text: The warning does not block the commit
    role: descriptive
    status: modeled
    span:
      start: 176
      end: 213
logic_claims:
  - CLAIM-822A16D051C54A4A
  - CLAIM-6FE658A6F2FB6EC6
id: REQ-check-asks-missing-firm-reason
type: req
---
When kb_check covers code linked to a firm requirement that has no recorded reason, it must warn and ask for the person's reason in their words, or a note that they gave none. The warning does not block the commit.

## Context

The hooks and the firm-edit review each ask the agent to record the person's reason for a firm requirement, yet an agent that never records it still gets a kb_check with no findings and commits, so the reason is lost. kb_check is the one step every agent and every harness runs before a commit, so it carries the ask too, as a warning that never blocks.

## Source

> Statement approved by the maintainer on 2026-12-16: "When kb_check covers code linked to a firm requirement that has no recorded reason, it must warn and ask for the person's reason in their words, or a note that they gave none. The warning does not block the commit."
