---
title: An assumption is no approval, and keeps is refused on code older than its rule
status: open
priority: must
firmness: firm
required_evidence: tested
semantic_text: An assumption is the agent's own, never the person's approval, and never changes or supersedes the firm requirement. kb_review_firm_edit must refuse a keeps verdict while the reviewed code got its current behaviour in a commit older than the record and the edit changes lines that share a term or number with the statement, and must point the agent to recording an assumption instead.
tags:
  - firmness
origin:
  kind: human
  approved_by: Piotr
  ref: Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.
  recorded_at: '2026-12-26T04:52:54.109Z'
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle."'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 91b1b5d018567832bffd1f567194c5e9b6248b8bce807534a0f0d58623edd4e2
semantic_inventory:
  - claim_key: CLAIM-010B894D73483DA9
    claim_text: An assumption is the agent's own, never the person's approval, and never changes or supersedes the firm requirement. kb_review_firm_edit must refuse a keeps verdict while the reviewed code got its current behaviour in a commit older than the record
    role: normative
    status: modeled
    span:
      start: 0
      end: 248
  - claim_key: CLAIM-1248F6242C7F2450
    claim_text: the edit changes lines that share a term or number with the statement, and must point the agent to recording an assumption instead
    role: normative
    status: modeled
    span:
      start: 253
      end: 383
logic_claims:
  - CLAIM-010B894D73483DA9
  - CLAIM-1248F6242C7F2450
id: REQ-assumption-keeps-verdict-refused
type: req
---
An assumption is the agent's own, never the person's approval, and never changes or supersedes the firm requirement. kb_review_firm_edit must refuse a keeps verdict while the reviewed code got its current behaviour in a commit older than the record and the edit changes lines that share a term or number with the statement, and must point the agent to recording an assumption instead.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle."

## Why this changed

The approved statement covers several behaviors that different code decides; this part holds one of them, word for word, so that code is linked to the rule it decides.

## Source

> Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.
