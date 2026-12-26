---
title: The Vibe hook warns the agent about a level change or a lowered floor after it is made and asks nobody
status: closed
priority: must
firmness: firm
required_evidence: tested
tags:
  - historical-status:superseded
  - levels
semantic_text: After an edit or Kibi write that changes the Kibi level or lowers a requirement's required_evidence, the Vibe hook must warn the agent. The warning of the Vibe hook must say the change is the person's decision and the commit is blocked until they approve it at signoff. The Vibe hook must not ask the person, deny the call or stop it.
rationale: 'The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person''s decisions, and agents lowered a requirement''s floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.'
origin:
  kind: human
  ref: 'Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
  approved_by: maintainer
  recorded_at: '2026-12-18T20:58:53.103Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: fe4334b34ee7eeb039955629ef9312aa1f2350a2bc57826e5bc5a6ee16696340
semantic_inventory:
  - claim_key: CLAIM-23F3199C60B207BA
    claim_text: After an edit or Kibi write that changes the Kibi level or lowers a requirement's required_evidence, the Vibe hook must warn the agent
    role: normative
    status: modeled
    span:
      start: 0
      end: 134
  - claim_key: CLAIM-A6435A8FB0436751
    claim_text: The warning of the Vibe hook must say the change is the person's decision and the commit is blocked until they approve it at signoff
    role: normative
    status: modeled
    span:
      start: 136
      end: 268
  - claim_key: CLAIM-BC28145BA21D98A7
    claim_text: The Vibe hook must not ask the person, deny the call or stop it
    role: normative
    status: modeled
    span:
      start: 270
      end: 333
logic_claims:
  - CLAIM-23F3199C60B207BA
  - CLAIM-A6435A8FB0436751
  - CLAIM-BC28145BA21D98A7
id: REQ-vibe-guarded-change-warns-agent
type: req
approval_ref: 'Maintainer decision 2026-12-18: "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
approved_by: maintainer
rests_on:
  - The maintainer chose to warn the agent during work and gate the commit at signoff, because a permission prompt or a stopped call halts a session nobody is watching and sessions must run unattended overnight.
---
After an edit or Kibi write that changes the Kibi level or lowers a requirement's required_evidence, the Vibe hook must warn the agent. The warning of the Vibe hook must say the change is the person's decision and the commit is blocked until they approve it at signoff. The Vibe hook must not ask the person, deny the call or stop it.

## Why this changed

The Vibe hook used to tell the agent to ask the person after the change. It now only warns the agent, because asking halts a session nobody is watching, and the commit gate blocks until the person approves at signoff.

## Context

The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person's decisions, and agents lowered a requirement's floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.

## Source

> Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."