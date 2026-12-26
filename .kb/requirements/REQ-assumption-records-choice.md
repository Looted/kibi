---
title: A contested firm requirement lets the agent go ahead and record its choice
status: open
priority: must
firmness: firm
required_evidence: tested
semantic_text: 'When the code a firm requirement governs got its current behaviour in a commit older than the record, or the code was recorded as contradicting it, and the person has not answered, the agent may go ahead with the action it recommends: keep the code, or make the requested change. It must record that choice with kb_review_firm_edit as an assumption that names the requirement, the symbol, the commit behind the code, the side it took, the question for the person, and the commits that carry its work, so the work can be rolled back.'
tags:
  - firmness
origin:
  kind: human
  approved_by: Piotr
  ref: Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.
  recorded_at: '2026-12-26T04:52:46.450Z'
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle."'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 27ab0c2b7fece8fca922bc69b35b1a61ee8191e8e4d7fed7493952fb859db8be
semantic_inventory:
  - claim_key: CLAIM-56C5FE77F454DF4F
    claim_text: 'When the code a firm requirement governs got its current behaviour in a commit older than the record, or the code was recorded as contradicting it, and the person has not answered, the agent may go ahead with the action it recommends: keep the code, or make the requested change'
    role: condition
    status: modeled
    span:
      start: 0
      end: 278
  - claim_key: CLAIM-A6B6616FCF5E41F2
    claim_text: It must record that choice with kb_review_firm_edit as an assumption that names the requirement, the symbol, the commit behind the code, the side it took, the question for the person, and the commits that carry its work, so the work can be rolled back
    role: normative
    status: modeled
    span:
      start: 280
      end: 531
logic_claims:
  - CLAIM-56C5FE77F454DF4F
  - CLAIM-A6B6616FCF5E41F2
id: REQ-assumption-records-choice
type: req
---
When the code a firm requirement governs got its current behaviour in a commit older than the record, or the code was recorded as contradicting it, and the person has not answered, the agent may go ahead with the action it recommends: keep the code, or make the requested change. It must record that choice with kb_review_firm_edit as an assumption that names the requirement, the symbol, the commit behind the code, the side it took, the question for the person, and the commits that carry its work, so the work can be rolled back.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle."

## Why this changed

The approved statement covers several behaviors that different code decides; this part holds one of them, word for word, so that code is linked to the rule it decides.

## Source

> Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.
