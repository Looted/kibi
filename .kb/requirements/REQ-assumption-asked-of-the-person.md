---
title: Open assumptions are put to the person at the stop, at signoff and in blocking findings
status: open
priority: must
firmness: firm
required_evidence: tested
semantic_text: Every host's stop hook must not ask for a signoff view or offer a one-line approval while an assumption is open, and kibi signoff must list every open assumption before anything else, with a way to confirm or reverse it. Every finding that blocks on an open assumption must list each one with its question in plain words, and in CI it must also write them to the job summary and as error annotations.
tags:
  - firmness
origin:
  kind: human
  approved_by: Piotr
  ref: Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.
  recorded_at: '2026-12-26T04:53:06.176Z'
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle."'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9697dc228166cc1c8ac526da5b30bb70b2497ada6608c14c1d8f8e9648b00288
semantic_inventory:
  - claim_key: CLAIM-6936141D13BA2ABB
    claim_text: Every host's stop hook must not ask for a signoff view or offer a one-line approval while an assumption is open
    role: normative
    status: modeled
    span:
      start: 0
      end: 111
  - claim_key: CLAIM-F1598972425BF356
    claim_text: kibi signoff must list every open assumption before anything else, with a way to confirm or reverse it
    role: normative
    status: modeled
    span:
      start: 117
      end: 219
  - claim_key: CLAIM-053FF8708DF4944A
    claim_text: Every finding that blocks on an open assumption must list each one with its question in plain words
    role: normative
    status: modeled
    span:
      start: 221
      end: 320
  - claim_key: CLAIM-399A2317E71F922B
    claim_text: in CI it must also write them to the job summary and as error annotations
    role: normative
    status: modeled
    span:
      start: 326
      end: 399
logic_claims:
  - CLAIM-6936141D13BA2ABB
  - CLAIM-F1598972425BF356
  - CLAIM-053FF8708DF4944A
  - CLAIM-399A2317E71F922B
id: REQ-assumption-asked-of-the-person
type: req
---
Every host's stop hook must not ask for a signoff view or offer a one-line approval while an assumption is open, and kibi signoff must list every open assumption before anything else, with a way to confirm or reverse it. Every finding that blocks on an open assumption must list each one with its question in plain words, and in CI it must also write them to the job summary and as error annotations.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle."

## Why this changed

The approved statement covers several behaviors that different code decides; this part holds one of them, word for word, so that code is linked to the rule it decides.

## Source

> Verbatim part of the statement Piotr approved as worded on the decision card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?", option "Approve both as worded", 2026-12-25T11:59:17Z, recorded whole as REQ-assumption-on-contested-firm-requirement.
