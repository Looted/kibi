---
title: A refused mismatched fact key is retried with the derived key
status: open
semantic_text: The retry input of a kb_upsert refused for a mismatched claim_key or canonical_key must carry the key derived from the sent claim_text or from the sent predicate_name and predicate_args.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0f761a3834372048f65c90d750690a45f136be21a6d2398e3bcab7890b685076
semantic_inventory:
  - claim_key: CLAIM-F79F6DBCA8134029
    claim_text: The retry input of a kb_upsert refused for a mismatched claim_key or canonical_key must carry the key derived from the sent claim_text or from the sent predicate_name and predicate_args
    role: normative
    status: modeled
    span:
      start: 0
      end: 185
    subjects:
      - kibi.operation_result
logic_claims:
  - CLAIM-F79F6DBCA8134029
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-29, choosing "Approve all six rules" for the statement: "The retry input of a kb_upsert refused for a mismatched claim_key or canonical_key must carry the key derived from the sent claim_text or from the sent predicate_name and predicate_args."'
  approved_by: maintainer
  recorded_at: '2026-12-29T12:45:17.497Z'
id: REQ-refusal-retry-mismatched-key
type: req
required_evidence: tested
---
The retry input of a kb_upsert refused for a mismatched claim_key or canonical_key must carry the key derived from the sent claim_text or from the sent predicate_name and predicate_args.

## Context

Recorded from the claim_key_mismatch and canonical_key_mismatch entries of UPSERT_RETRY_HANDLERS in packages/cli/src/operations/mutation/upsert-retries.ts. The sent key stays refused; only the retry holds the derived one. Reason not stated.