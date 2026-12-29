---
title: kibi check --staged blocks a level change or a lowered floor until the person's approval is recorded
status: closed
priority: must
firmness: firm
required_evidence: tested
tags:
  - levels
  - signoff
semantic_text: The staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed.
rationale: 'The maintainer chose to warn the agent during work and gate the commit at signoff, so sessions can run unattended overnight: a permission prompt or a stopped call halts a session nobody is watching. The Kibi level and how much evidence a requirement needs are the person''s decisions, and agents lowered a requirement''s floor by themselves to clear a floor finding (10 of 42 benchmark sessions with one did this), so kibi check --staged blocks the commit until the person approves the change.'
origin:
  kind: human
  ref: 'Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
  approved_by: maintainer
  recorded_at: '2026-12-18T18:30:02.130Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8f6199ee96ac7f79f22fd30d061b1559dd349c8d0540e816391f0933a0ce6e86
semantic_inventory:
  - claim_key: CLAIM-FFBE3C376D2D1E12
    claim_text: The staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed
    role: normative
    status: modeled
    span:
      start: 0
      end: 237
logic_claims:
  - CLAIM-FFBE3C376D2D1E12
id: REQ-decision-approval-commit-gate
type: req
approval_ref: 'Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "kibi check --staged blocks the commit until you approve it there."'
approved_by: maintainer
---
The staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed.

## Context

The hooks of every host only warn the agent about a change of the Kibi level or a lowered required_evidence (REQ-agent-hosts-guarded-change-warns-agent), so sessions can run unattended overnight. Without a gate an agent could lower a floor by itself and nobody would notice, which 10 of 42 benchmark sessions did. The change is recorded as an approval file under .kb/decision-approvals/ that carries who approved it and their words, and the commit gate blocks until one matches the change.

## Source

> Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."
