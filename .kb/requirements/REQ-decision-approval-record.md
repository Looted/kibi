---
title: kibi signoff --approve records an approval with the person's name and words and refuses one without
status: open
priority: must
firmness: firm
required_evidence: tested
tags:
  - levels
  - signoff
semantic_text: The approval route (kibi signoff --approve) must record an approval as a file under .kb/decision-approvals/ and must refuse an approval that has no person's name or no words.
rationale: The maintainer chose to warn the agent during work and gate the commit at signoff. The gate only means something if the approval it waits for comes from the person, so the record names them and quotes their words and an approval without either is refused.
origin:
  kind: human
  ref: 'Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."'
  approved_by: maintainer
  recorded_at: '2026-12-18T20:41:04.605Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 5411933477b35ea1df29a8c5faacd37932d727ffd530d6967f7735fa05d1304b
semantic_inventory:
  - claim_key: CLAIM-0E2C48A1EFADB86D
    claim_text: The approval route (kibi signoff --approve) must record an approval as a file under .kb/decision-approvals/ and must refuse an approval that has no person's name or no words
    role: normative
    status: modeled
    span:
      start: 0
      end: 173
logic_claims:
  - CLAIM-0E2C48A1EFADB86D
id: REQ-decision-approval-record
type: req
---
The approval route (kibi signoff --approve) must record an approval as a file under .kb/decision-approvals/ and must refuse an approval that has no person's name or no words.

## Context

The commit gate (REQ-decision-approval-commit-gate) waits for an approval record of a level change or a lowered required_evidence. An approval that names nobody or quotes nothing would let the agent approve its own change, so the route that writes the record refuses it.

## Source

> Maintainer decision 2026-12-18, card "Move level and evidence-floor approvals to the end of the session?", chose "Warn now, gate blocks until signoff": "Hooks only warn the agent; signoff lists the change at the end, and kibi check --staged blocks the commit until you approve it there."