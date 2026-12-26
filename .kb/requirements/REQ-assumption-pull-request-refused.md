---
title: No pull request is opened or marked ready while an assumption is open
status: open
priority: must
firmness: firm
required_evidence: tested
semantic_text: While an assumption is open, every host's hook that sees a command or tool call that opens a pull request or marks one ready for review must refuse it, listing each open assumption with its question, the agent's recommendation and how to roll it back.
tags:
  - firmness
origin:
  kind: human
  approved_by: Piotr
  ref: Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.
  recorded_at: '2026-12-26T04:52:58.218Z'
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle."'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 299b7ef5615ffbb17ead49ca910decdcb5176c6580a3b0ca38da8f745af5ac5b
semantic_inventory:
  - claim_key: CLAIM-82778D58531D37C7
    claim_text: While an assumption is open, every host's hook that sees a command or tool call that opens a pull request or marks one ready for review must refuse it, listing each open assumption with its question, the agent's recommendation and how to roll it back
    role: normative
    status: modeled
    span:
      start: 0
      end: 250
logic_claims:
  - CLAIM-82778D58531D37C7
id: REQ-assumption-pull-request-refused
type: req
---
While an assumption is open, every host's hook that sees a command or tool call that opens a pull request or marks one ready for review must refuse it, listing each open assumption with its question, the agent's recommendation and how to roll it back.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle."

## Why this changed

The approved statement covers several behaviors that different code decides; this part holds one of them, word for word, so that code is linked to the rule it decides.

## Source

> Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.
