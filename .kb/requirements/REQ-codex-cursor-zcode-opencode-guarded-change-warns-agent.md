---
title: The Codex, Cursor, ZCode and OpenCode hooks warn the agent about a level change or a lowered floor and ask nobody
status: closed
priority: must
firmness: firm
required_evidence: tested
tags:
  - historical-status:superseded
  - levels
semantic_text: The Codex, Cursor, ZCode and OpenCode hooks must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence. The warning of the Codex, Cursor, ZCode and OpenCode hooks must say the change is the person's decision and the commit is blocked until they approve it at signoff. The Codex, Cursor, ZCode and OpenCode hooks must not ask the person, deny the call or stop it.
rationale: 'The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person''s decisions, and agents lowered a requirement''s floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.'
origin:
  kind: human
  ref: 'Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
  approved_by: maintainer
  recorded_at: '2026-12-18T20:58:50.202Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4f43fb7fbb98cd17a2412547ca747406a7b8014723472413fc10aa5e66d78a6a
semantic_inventory:
  - claim_key: CLAIM-A299F0013020978C
    claim_text: The Codex, Cursor, ZCode and OpenCode hooks must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence
    role: normative
    status: modeled
    span:
      start: 0
      end: 147
  - claim_key: CLAIM-DC09A504D98E249E
    claim_text: The warning of the Codex, Cursor, ZCode and OpenCode hooks must say the change is the person's decision and the commit is blocked until they approve it at signoff
    role: normative
    status: modeled
    span:
      start: 149
      end: 311
  - claim_key: CLAIM-DEE248B78447C046
    claim_text: The Codex, Cursor, ZCode and OpenCode hooks must not ask the person, deny the call or stop it
    role: normative
    status: modeled
    span:
      start: 313
      end: 406
logic_claims:
  - CLAIM-A299F0013020978C
  - CLAIM-DC09A504D98E249E
  - CLAIM-DEE248B78447C046
id: REQ-codex-cursor-zcode-opencode-guarded-change-warns-agent
type: req
approval_ref: 'Maintainer decision 2026-12-18: "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
approved_by: maintainer
rests_on:
  - The maintainer chose to warn the agent during work and gate the commit at signoff, because a permission prompt or a stopped call halts a session nobody is watching and sessions must run unattended overnight.
---
The Codex, Cursor, ZCode and OpenCode hooks must warn the agent when a tool call changes the Kibi level or lowers a requirement's required_evidence. The warning of the Codex, Cursor, ZCode and OpenCode hooks must say the change is the person's decision and the commit is blocked until they approve it at signoff. The Codex, Cursor, ZCode and OpenCode hooks must not ask the person, deny the call or stop it.

## Why this changed

The Codex, Cursor and ZCode hooks used to tell the agent to ask the person first and the OpenCode hook used to stop the first try. They now only warn the agent, because asking or stopping halts a session nobody is watching, and the commit gate blocks until the person approves at signoff.

## Context

The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.

## Source

> Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."