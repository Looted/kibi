---
title: The registry retry answers the earliest listed issue that yields one
status: open
semantic_text: The retry that kb_upsert takes from its retry registry must be the one for the earliest listed issue of the refusal that yields one.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 501f741ad4fbe185c0c8772b4b8a58decbaae2c2e927eda42ed4326bf66397af
semantic_inventory:
  - claim_key: CLAIM-3F1146EF8DD65003
    claim_text: The retry that kb_upsert takes from its retry registry must be the one for the earliest listed issue of the refusal that yields one
    role: normative
    status: modeled
    span:
      start: 0
      end: 131
    subjects:
      - kibi.operation_result
logic_claims:
  - CLAIM-3F1146EF8DD65003
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve all six rules" for the statement: "The retry that kb_upsert takes from its retry registry must be the one for the earliest listed issue of the refusal that yields one."'
  approved_by: maintainer
  recorded_at: '2026-12-29T14:59:01.811Z'
id: REQ-refusal-retry-issue-order
type: req
required_evidence: tested
---
The retry that kb_upsert takes from its retry registry must be the one for the earliest listed issue of the refusal that yields one.

## Context

Recorded from buildUpsertRetryForIssues in packages/cli/src/operations/mutation/upsert-retries.ts. An issue with no retry handler, or whose handler builds nothing, is passed over, and one retry is offered. Reason not stated.