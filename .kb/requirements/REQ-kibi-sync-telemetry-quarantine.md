---
title: The kibi sync usage event counts and classifies quarantined sources
status: open
priority: should
required_evidence: tested
tags:
  - sync
  - telemetry
  - quarantine
origin:
  kind: agent
  ref: Requested by the maintainer in the per-source quarantine design; the English statement was written from the approved summary and awaits approval.
  recorded_at: '2026-12-14T11:15:06.566Z'
semantic_text: The kibi sync usage event must carry quarantineCount, a whole number capped at 100, and quarantineCategory, one error code from a closed set or mixed, and no path or message.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c2a5baca9f0f20560556601a2e7e6c09fbb00d063ead18ca10d0cb48ea31197d
semantic_inventory:
  - claim_key: CLAIM-E19E01EC07A390A8
    claim_text: The kibi sync usage event must carry quarantineCount, a whole number capped at 100, and quarantineCategory, one error code from a closed set or mixed, and no path or message
    role: normative
    status: modeled
    span:
      start: 0
      end: 173
logic_claims:
  - CLAIM-E19E01EC07A390A8
rationale: The rate of quarantined sources shows whether the quarantine helps or hides problems, and the event must stay free of paths and messages, which are the user's own content.
id: REQ-kibi-sync-telemetry-quarantine
type: req
---
The kibi sync usage event must carry quarantineCount, a whole number capped at 100, and quarantineCategory, one error code from a closed set or mixed, and no path or message.

## Context

The rate of quarantined sources shows whether the quarantine helps or hides problems, and the event must stay free of paths and messages, which are the user's own content.
