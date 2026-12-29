---
title: The Vibe hook warns the agent about a level change or a lowered floor after it is made and asks nobody
status: open
priority: must
required_evidence: tested
semantic_text: After an edit or Kibi write that changes the Kibi level or lowers a requirement's required_evidence, the Vibe hook must warn the agent. The warning of the Vibe hook must say the change is the person's decision and the commit is blocked until they approve it at signoff unless an open assumption records that exact change. The Vibe hook must not ask the person, deny the call or stop it.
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
semantic_source_hash: 474d06054db30c477edfb65975878f8021ee590c2b63ba19eedfc1e78e9c3e5f
semantic_inventory:
  - claim_key: CLAIM-23F3199C60B207BA
    claim_text: After an edit or Kibi write that changes the Kibi level or lowers a requirement's required_evidence, the Vibe hook must warn the agent
    role: normative
    status: modeled
    span:
      start: 0
      end: 134
  - claim_key: CLAIM-5D92D563A43D1892
    claim_text: The warning of the Vibe hook must say the change is the person's decision and the commit is blocked until they approve it at signoff unless an open assumption records that exact change
    role: exception
    status: modeled
    span:
      start: 136
      end: 320
  - claim_key: CLAIM-BC28145BA21D98A7
    claim_text: The Vibe hook must not ask the person, deny the call or stop it
    role: normative
    status: modeled
    span:
      start: 322
      end: 385
logic_claims:
  - CLAIM-23F3199C60B207BA
  - CLAIM-5D92D563A43D1892
  - CLAIM-BC28145BA21D98A7
id: REQ-vibe-guarded-change-warns-agent-v2
type: req
---
After an edit or Kibi write that changes the Kibi level or lowers a requirement's required_evidence, the Vibe hook must warn the agent. The warning of the Vibe hook must say the change is the person's decision and the commit is blocked until they approve it at signoff unless an open assumption records that exact change. The Vibe hook must not ask the person, deny the call or stop it.

## Context

Piotr, 2026-12-25: "a big goal for me is for kibi not to introduce friction. I want to be able to leave the agent overnight and not stop mid-way due to kibi's block." "agent can do some assumptions ... and leaves the final decision to the user at the end." "proceed with assumption, but leave the final decision to me at the end (with possible rollback of work already done). Since in most cases I agree with reccomended action ... it's generally less friction." "I would rather make the decision before making the PR." "I'd rather have a hard gate, just at the end of work, not middle." The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.

## Why this changed

Piotr approved section B on 2026-12-25 ("Approve as worded"): decision_unapproved and firm_edit_breaks_rule warn at commit when an open assumption covers them, so work carries on and the person decides before the pull request. The statement that the commit is blocked without that exception became false; nothing else changes.
