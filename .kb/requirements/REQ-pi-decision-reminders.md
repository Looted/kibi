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
  ref: Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
  approved_by: maintainer
  recorded_at: '2026-12-25T04:45:53.175Z'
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
approved_by: maintainer
---
The Pi extension must warn the agent about guarded edits and must remind it once before a run ends about changes it did not record.

## Context

Decisions that belong to the person, and changes nobody recorded, are lost when the agent is not told about them in the session. Pi support was asked for by the maintainer.

## Source

> Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". Maintainer decision, 2026-12-25, choosing "Approve all as worded" on the question "Approve the 15 new requirement statements for the new harness support?".
