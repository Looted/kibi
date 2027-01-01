---
title: For one release, the engine client on Windows must also wait for the PID file that a daemon of the previous release wrote under its old name
status: open
firmness: default
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T07:54:09.146Z'
rationale: The sidecar files are now named after the pipe, so without this an upgrade would not see a daemon of the previous release that is still saving and would start a second writer beside it.
semantic_text: For one release, the engine client on Windows must also wait for the PID file that a daemon of the previous release wrote under its old name.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4a8ab7e47dc29426ef9e873d28c70c7331d7cba45cb0fec23485887abb376ca5
semantic_inventory:
  - claim_key: CLAIM-34464B9B24E2924F
    claim_text: For one release, the engine client on Windows must also wait for the PID file that a daemon of the previous release wrote under its old name
    role: normative
    status: modeled
    span:
      start: 0
      end: 140
logic_claims:
  - CLAIM-34464B9B24E2924F
id: REQ-one-release-engine-client-windows-also
type: req
pair_reviews: []
required_evidence: tested
approved_by: maintainer
---
For one release, the engine client on Windows must also wait for the PID file that a daemon of the previous release wrote under its old name.

## Context

The sidecar files are now named after the pipe, so without this an upgrade would not see a daemon of the previous release that is still saving and would start a second writer beside it.
