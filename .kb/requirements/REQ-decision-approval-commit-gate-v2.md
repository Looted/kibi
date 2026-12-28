---
title: kibi check --staged blocks an unapproved level or floor change that no open assumption names
status: open
priority: must
required_evidence: tested
semantic_text: Unless an open assumption names that exact change, the staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed. Where an open assumption names that exact change, the staged check must warn instead of blocking it.
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle." The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person''s decisions, and agents lowered a requirement''s floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.'
firmness: firm
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.'
  recorded_at: '2026-12-25T12:01:22Z'
rests_on:
  - 'The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching.'
  - The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0fe204d8cf49005addf276961fbb5a0b67f3b2486747bbcd64e3d00b9689ce3d
semantic_inventory:
  - claim_key: CLAIM-A06D81E8C372B14B
    claim_text: Unless an open assumption names that exact change, the staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed
    role: exception
    status: modeled
    span:
      start: 0
      end: 288
  - claim_key: CLAIM-22D8D255BDA8407A
    claim_text: Where an open assumption names that exact change, the staged check must warn instead of blocking it
    role: normative
    status: modeled
    span:
      start: 290
      end: 389
logic_claims:
  - CLAIM-A06D81E8C372B14B
  - CLAIM-22D8D255BDA8407A
id: REQ-decision-approval-commit-gate-v2
type: req
semantic_clauses:
  - Unless an open assumption names that exact change, the staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed
  - Where an open assumption names that exact change, the staged check must warn instead of blocking it
tags:
  - levels
  - signoff
---
Unless an open assumption names that exact change, the staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed. Where an open assumption names that exact change, the staged check must warn instead of blocking it.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle." The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.

## Why this changed

A block at commit stopped unattended work. The person approved a warning under an open assumption for that exact change; the whole-KB check still blocks until the person decides.
