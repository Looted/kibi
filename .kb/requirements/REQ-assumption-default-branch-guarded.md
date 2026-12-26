---
title: Git hooks refuse a merge commit or a push on the default branch while an assumption is open
status: open
priority: must
firmness: firm
required_evidence: tested
semantic_text: Kibi's git hooks must refuse a merge commit made on the default branch, or a push to it, while an assumption is open.
tags:
  - firmness
origin:
  kind: human
  approved_by: Piotr
  ref: Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.
  recorded_at: '2026-12-26T04:53:02.193Z'
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle."'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f6ff08799f17b65b57adf0e7ca3befa811f66d1a13c91e6a57f6dcf2425bb1be
semantic_inventory:
  - claim_key: CLAIM-D8D334B9EEF09765
    claim_text: Kibi's git hooks must refuse a merge commit made on the default branch, or a push to it, while an assumption is open
    role: normative
    status: modeled
    span:
      start: 0
      end: 116
logic_claims:
  - CLAIM-D8D334B9EEF09765
id: REQ-assumption-default-branch-guarded
type: req
---
Kibi's git hooks must refuse a merge commit made on the default branch, or a push to it, while an assumption is open.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle."

## Why this changed

The approved statement covers several behaviors that different code decides; this part holds one of them, word for word, so that code is linked to the rule it decides.

## Source

> Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.
