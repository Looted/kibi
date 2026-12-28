---
title: A contested firm requirement lets the agent go ahead and record its choice
status: open
priority: must
firmness: firm
required_evidence: tested
semantic_text: "When the code a firm requirement governs got its current behaviour in a commit older than the record that is not missing from origin's default branch, or the code was recorded as contradicting it, and the person has not answered, the agent may go ahead with the action it recommends: keep the code, or make the requested change. It must record that choice with kb_review_firm_edit as an assumption that names the requirement, the symbol, the commit behind the code, the side it took, the question for the person, and the commits that carry its work, so the work can be rolled back."
tags:
  - firmness
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z; the added words are the amended wording shown in the decisions file of 2026-12-26. Before that: Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.'
  recorded_at: '2026-12-26T04:52:46.450Z'
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle."'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: bed85b39c9d6bc56f46c62b4c38b7417979a6cfe79c42cfc900cfd134f108398
semantic_inventory:
  - claim_key: CLAIM-C12DF316E78FA0AA
    claim_text: "When the code a firm requirement governs got its current behaviour in a commit older than the record that is not missing from origin's default branch, or the code was recorded as contradicting it, and the person has not answered, the agent may go ahead with the action it recommends: keep the code, or make the requested change"
    role: condition
    status: modeled
    span:
      start: 0
      end: 327
  - claim_key: CLAIM-A6B6616FCF5E41F2
    claim_text: It must record that choice with kb_review_firm_edit as an assumption that names the requirement, the symbol, the commit behind the code, the side it took, the question for the person, and the commits that carry its work, so the work can be rolled back
    role: normative
    status: modeled
    span:
      start: 329
      end: 580
logic_claims:
  - CLAIM-C12DF316E78FA0AA
  - CLAIM-A6B6616FCF5E41F2
id: REQ-assumption-records-choice
type: req
semantic_clauses:
  - "When the code a firm requirement governs got its current behaviour in a commit older than the record that is not missing from origin's default branch, or the code was recorded as contradicting it, and the person has not answered, the agent may go ahead with the action it recommends: keep the code, or make the requested change"
  - It must record that choice with kb_review_firm_edit as an assumption that names the requirement, the symbol, the commit behind the code, the side it took, the question for the person, and the commits that carry its work, so the work can be rolled back
---
When the code a firm requirement governs got its current behaviour in a commit older than the record that is not missing from origin's default branch, or the code was recorded as contradicting it, and the person has not answered, the agent may go ahead with the action it recommends: keep the code, or make the requested change. It must record that choice with kb_review_firm_edit as an assumption that names the requirement, the symbol, the commit behind the code, the side it took, the question for the person, and the commits that carry its work, so the work can be rolled back.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle."

## Why this changed

Only code on origin's default branch counts as older than a record: a rule recorded on an unmerged branch made every later edit of that branch's own code look contested.

The approved statement covers several behaviors that different code decides; this part holds one of them, word for word, so that code is linked to the rule it decides.

## Source

> Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z

> Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.