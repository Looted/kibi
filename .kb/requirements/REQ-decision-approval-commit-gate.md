---
title: kibi check --staged blocks a level change or a lowered floor until the person's approval is recorded
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - levels
  - signoff
semantic_text: The staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed. The approval route (kibi signoff --approve) must refuse an approval that has no person's name or no words. The signoff view (kibi signoff) must list each such change as approved or as waiting for the person's answer.
rationale: The maintainer chose to warn the agent during work and gate the commit at signoff, so a session nobody is watching can run overnight but cannot lower a requirement's floor or the Kibi level without the person's recorded approval. An approval that names nobody or quotes nothing would let the agent approve its own change.
origin:
  kind: human
  ref: 'Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
  approved_by: maintainer
  recorded_at: '2026-12-18T18:30:02.130Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: bb5b805720e3df382fa9800b970a1e2874092d0054146764e48cd59a290e18c0
semantic_inventory:
  - claim_key: CLAIM-FFBE3C376D2D1E12
    claim_text: The staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed
    role: normative
    status: modeled
    span:
      start: 0
      end: 237
  - claim_key: CLAIM-1B38A6FBFB3C6D59
    claim_text: The approval route (kibi signoff --approve) must refuse an approval that has no person's name or no words
    role: normative
    status: modeled
    span:
      start: 239
      end: 344
  - claim_key: CLAIM-F54725BA42A609D6
    claim_text: The signoff view (kibi signoff) must list each such change as approved or as waiting for the person's answer
    role: normative
    status: modeled
    span:
      start: 346
      end: 454
logic_claims:
  - CLAIM-FFBE3C376D2D1E12
  - CLAIM-1B38A6FBFB3C6D59
  - CLAIM-F54725BA42A609D6
id: REQ-decision-approval-commit-gate
type: req
approval_ref: 'Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
approved_by: maintainer
---
The staged check (kibi check --staged) must block a commit that changes the Kibi level or lowers a requirement's required_evidence until an approval record of that change, naming the person and quoting their words, is staged or committed. The approval route (kibi signoff --approve) must refuse an approval that has no person's name or no words. The signoff view (kibi signoff) must list each such change as approved or as waiting for the person's answer.

## Context

The hooks of every host only warn the agent about a change of the Kibi level or a lowered required_evidence (REQ-agent-hosts-guarded-change-warns-agent), so sessions can run unattended overnight. Without a gate an agent could lower a floor by itself and nobody would notice, which 10 of 42 benchmark sessions did. The change is recorded as an approval file under .kb/decision-approvals/ that carries who approved it and their words, and the commit gate blocks until one matches the change.

## Source

> Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."
