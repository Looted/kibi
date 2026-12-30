---
title: A refused ungrounded modeled claim is retried with a placeholder fact
status: open
semantic_text: The retry input of a kb_upsert refused for a modeled claim sent with no grounding link must add a placeholder planned fact with its grounding link and keep the claim modeled.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f69eb0f0698531fa617ac0861be375edfe3e005dc464a5100de87c59e06e1521
semantic_inventory:
  - claim_key: CLAIM-11DA22786CA2DCEA
    claim_text: The retry input of a kb_upsert refused for a modeled claim sent with no grounding link must add a placeholder planned fact with its grounding link and keep the claim modeled
    role: normative
    status: modeled
    span:
      start: 0
      end: 173
    subjects:
      - kibi.operation_result
logic_claims:
  - CLAIM-11DA22786CA2DCEA
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve all six rules" for the statement: "The retry input of a kb_upsert refused for a modeled claim sent with no grounding link must add a placeholder planned fact with its grounding link and keep the claim modeled."'
  approved_by: maintainer
  recorded_at: '2026-12-29T12:45:59.317Z'
id: REQ-refusal-retry-ungrounded-claim
type: req
required_evidence: tested
---
The retry input of a kb_upsert refused for a modeled claim sent with no grounding link must add a placeholder planned fact with its grounding link and keep the claim modeled.

## Context

Recorded from the grounding_count entry of UPSERT_RETRY_HANDLERS in packages/cli/src/operations/mutation/upsert-retries.ts. The retry is ready to send once the caller has replaced the placeholders of the added fact. Reason not stated.