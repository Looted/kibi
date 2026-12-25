---
title: Pi sessions are warned about guarded edits and reminded once before a run ends
status: open
priority: must
firmness: default
required_evidence: tested
semantic_text: The Pi extension must warn the agent about guarded edits and must remind it once before a run ends about changes it did not record.
rationale: Decisions that belong to the person, and changes nobody recorded, are lost when the agent is not told about them in the session.
origin:
  kind: agent
  ref: Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?".
  recorded_at: '2026-12-25T02:35:32.344Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 1d4c756b47ece63ef0d34abccff83ad2a6fc8958997e64d759b434825d2b7495
semantic_inventory:
  - claim_key: CLAIM-370FC5E32CB57F88
    claim_text: The Pi extension must warn the agent about guarded edits and must remind it once before a run ends about changes it did not record
    role: normative
    status: modeled
    span:
      start: 0
      end: 130
    subjects:
      - kibi.pi.reminders
logic_claims:
  - CLAIM-370FC5E32CB57F88
id: REQ-pi-decision-reminders
type: req
---
The Pi extension must warn the agent about guarded edits and must remind it once before a run ends about changes it did not record.

## Context

Decisions that belong to the person, and changes nobody recorded, are lost when the agent is not told about them in the session. Pi support was asked for by the maintainer.

## Source

> Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?".