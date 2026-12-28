---
title: An assumption is no approval, and keeps is refused on code older than its rule
status: open
priority: must
firmness: firm
required_evidence: tested
semantic_text: An assumption is the agent's own, never the person's approval, and never changes or supersedes the firm requirement. kb_review_firm_edit must refuse a keeps verdict while the reviewed code got its current behaviour in a commit older than the record that is not missing from origin's default branch and the edit changes lines that share a term or number with the statement, and must point the agent to recording an assumption instead.
tags:
  - firmness
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z; the added words are the amended wording shown in the decisions file of 2026-12-26. Before that: Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.'
  recorded_at: '2026-12-26T04:52:54.109Z'
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle."'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: df3a1a45400fd55fa738d6cbd71175fcfb1096ef5ca1b2604c2c496bc913a278
semantic_inventory:
  - claim_key: CLAIM-8080C3F6EA5AE9A5
    claim_text: An assumption is the agent's own, never the person's approval, and never changes or supersedes the firm requirement. kb_review_firm_edit must refuse a keeps verdict while the reviewed code got its current behaviour in a commit older than the record that is not missing from origin's default branch
    role: normative
    status: modeled
    span:
      start: 0
      end: 297
  - claim_key: CLAIM-1248F6242C7F2450
    claim_text: the edit changes lines that share a term or number with the statement, and must point the agent to recording an assumption instead
    role: normative
    status: modeled
    span:
      start: 302
      end: 432
logic_claims:
  - CLAIM-8080C3F6EA5AE9A5
  - CLAIM-1248F6242C7F2450
id: REQ-assumption-keeps-verdict-refused
type: req
semantic_clauses:
  - An assumption is the agent's own, never the person's approval, and never changes or supersedes the firm requirement. kb_review_firm_edit must refuse a keeps verdict while the reviewed code got its current behaviour in a commit older than the record that is not missing from origin's default branch
  - the edit changes lines that share a term or number with the statement, and must point the agent to recording an assumption instead
---
An assumption is the agent's own, never the person's approval, and never changes or supersedes the firm requirement. kb_review_firm_edit must refuse a keeps verdict while the reviewed code got its current behaviour in a commit older than the record that is not missing from origin's default branch and the edit changes lines that share a term or number with the statement, and must point the agent to recording an assumption instead.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle."

## Why this changed

Only code on origin's default branch counts as older than a record: a rule recorded on an unmerged branch made every later edit of that branch's own code look contested.

The approved statement covers several behaviors that different code decides; this part holds one of them, word for word, so that code is linked to the rule it decides.

## Source

> Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z

> Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.