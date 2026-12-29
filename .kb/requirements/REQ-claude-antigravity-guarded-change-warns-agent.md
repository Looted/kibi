---
title: The Claude Code and Antigravity hooks warn the agent about a level change or a lowered floor and ask nobody
status: closed
priority: must
firmness: firm
required_evidence: tested
tags:
  - historical-status:superseded
  - levels
semantic_text: The Claude Code and Antigravity hooks must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence. The warning of the Claude Code and Antigravity hooks must say the change is the person's decision and the commit is blocked until they approve it at signoff. The Claude Code and Antigravity hooks must not ask the person, deny the call or stop it.
rationale: 'The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person''s decisions, and agents lowered a requirement''s floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.'
origin:
  kind: human
  ref: 'Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
  approved_by: maintainer
  recorded_at: '2026-12-18T20:58:47.410Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 979fa01fb69d21c0120a34d82dcfb3794595ed2f8d8380ca4c481d835f5af930
semantic_inventory:
  - claim_key: CLAIM-D9630BBA9F02AE60
    claim_text: The Claude Code and Antigravity hooks must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence
    role: normative
    status: modeled
    span:
      start: 0
      end: 141
  - claim_key: CLAIM-AD01640AD2A1D68D
    claim_text: The warning of the Claude Code and Antigravity hooks must say the change is the person's decision and the commit is blocked until they approve it at signoff
    role: normative
    status: modeled
    span:
      start: 143
      end: 299
  - claim_key: CLAIM-23CCB320B5D4838D
    claim_text: The Claude Code and Antigravity hooks must not ask the person, deny the call or stop it
    role: normative
    status: modeled
    span:
      start: 301
      end: 388
logic_claims:
  - CLAIM-D9630BBA9F02AE60
  - CLAIM-AD01640AD2A1D68D
  - CLAIM-23CCB320B5D4838D
id: REQ-claude-antigravity-guarded-change-warns-agent
type: req
approval_ref: 'Maintainer decision 2026-12-18: "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
approved_by: maintainer
rests_on:
  - The maintainer chose to warn the agent during work and gate the commit at signoff, because a permission prompt or a stopped call halts a session nobody is watching and sessions must run unattended overnight.
---
The Claude Code and Antigravity hooks must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence. The warning of the Claude Code and Antigravity hooks must say the change is the person's decision and the commit is blocked until they approve it at signoff. The Claude Code and Antigravity hooks must not ask the person, deny the call or stop it.

## Why this changed

The Claude Code and Antigravity hooks used to show the person a permission prompt before a level change or a lowered floor. They now only warn the agent, because a prompt halts a session nobody is watching, and the commit gate blocks until the person approves at signoff.

## Context

The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.

## Source

> Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."