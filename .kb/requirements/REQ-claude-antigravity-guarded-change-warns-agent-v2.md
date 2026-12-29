---
title: The Claude Code and Antigravity hooks warn the agent about a level change or a lowered floor and ask nobody
status: open
priority: must
required_evidence: tested
semantic_text: The Claude Code and Antigravity hooks must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence. The warning of the Claude Code and Antigravity hooks must say the change is the person's decision and the commit is blocked until they approve it at signoff unless an open assumption records that exact change. The Claude Code and Antigravity hooks must not ask the person, deny the call or stop it.
rationale: 'Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi''s block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it''s generally less friction." "I would rather make the decision before making the PR." "I''d rather have a hard gate, just at the end of work, not middle." The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person''s decisions, and agents lowered a requirement''s floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.'
firmness: firm
origin:
  kind: human
  approved_by: Piotr
  ref: 'Piotr approved the wording of section 6 of the audit document "as worded": decision card "Approve the firm-rule wording in section 6 of the audit doc?", answer "Approve as worded", 2026-12-25T12:01:22Z.'
  recorded_at: '2026-12-25T12:01:22Z'
tags:
  - levels
rests_on:
  - The maintainer chose to warn the agent during work and gate the commit at signoff, because a permission prompt or a stopped call halts a session nobody is watching and sessions must run unattended overnight.
  - 'The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching.'
  - The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 9f03a652a7211b863f5f3445d8d20df700fbbf3f245ea5c0535f601a67d472dd
semantic_inventory:
  - claim_key: CLAIM-D9630BBA9F02AE60
    claim_text: The Claude Code and Antigravity hooks must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence
    role: normative
    status: modeled
    span:
      start: 0
      end: 141
  - claim_key: CLAIM-D616DEC319E0BCD0
    claim_text: The warning of the Claude Code and Antigravity hooks must say the change is the person's decision and the commit is blocked until they approve it at signoff unless an open assumption records that exact change
    role: exception
    status: modeled
    span:
      start: 143
      end: 351
  - claim_key: CLAIM-23CCB320B5D4838D
    claim_text: The Claude Code and Antigravity hooks must not ask the person, deny the call or stop it
    role: normative
    status: modeled
    span:
      start: 353
      end: 440
logic_claims:
  - CLAIM-D9630BBA9F02AE60
  - CLAIM-D616DEC319E0BCD0
  - CLAIM-23CCB320B5D4838D
id: REQ-claude-antigravity-guarded-change-warns-agent-v2
type: req
---
The Claude Code and Antigravity hooks must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence. The warning of the Claude Code and Antigravity hooks must say the change is the person's decision and the commit is blocked until they approve it at signoff unless an open assumption records that exact change. The Claude Code and Antigravity hooks must not ask the person, deny the call or stop it.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle." The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.

## Why this changed

Piotr approved section B on 2026-12-25 ("Approve as worded"): decision_unapproved and firm_edit_breaks_rule warn at commit when an open assumption covers them, so work carries on and the person decides before the pull request. The statement that the commit is blocked without that exception became false; nothing else changes.
