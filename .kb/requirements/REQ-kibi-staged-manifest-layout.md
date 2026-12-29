---
title: The staged check refuses a symbols manifest CI would refuse for its layout
status: open
priority: should
tags:
  - check
  - staged
  - symbols
semantic_text: kibi check --staged must refuse a commit that stages .kb/symbols.yaml out of the canonical layout. kibi upsert and kibi merge-driver must write a canonical symbols manifest back in the canonical layout.
semantic_clauses:
  - kibi check --staged must refuse a commit that stages .kb/symbols.yaml out of the canonical layout.
  - kibi upsert and kibi merge-driver must write a canonical symbols manifest back in the canonical layout.
rationale: kibi check --staged passed a symbols manifest that CI's kibi check-generated refused, so the drift was found only after the push.
origin:
  kind: agent
  ref: 'Defect reproduced on 2026-12-29: kibi check --staged exited 0 on a staged .kb/symbols.yaml that kibi check-generated --staged rejected. Proposed with the fix. Approved by the owner on 2026-12-29: "Approve both rules".'
  recorded_at: '2026-12-29T04:58:59.541Z'
  approved_by: 'Looted (2026-12-29 chat: Approve both rules)'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f014016f2c7f5c4724315e4cbd8e5238212132bad815249683dfb4ba08ad0fc4
semantic_inventory:
  - claim_key: CLAIM-E7278A73D0BD3318
    claim_text: kibi check --staged must refuse a commit that stages .kb/symbols.yaml out of the canonical layout
    role: normative
    status: modeled
    span:
      start: 0
      end: 97
    subjects:
      - kibi.staged_check.symbols_manifest_layout
  - claim_key: CLAIM-9DA899DE48FF20E4
    claim_text: kibi upsert and kibi merge-driver must write a canonical symbols manifest back in the canonical layout
    role: normative
    status: modeled
    span:
      start: 99
      end: 201
    subjects:
      - kibi.symbols_manifest.written_layout
logic_claims:
  - CLAIM-E7278A73D0BD3318
  - CLAIM-9DA899DE48FF20E4
id: REQ-kibi-staged-manifest-layout
type: req
required_evidence: tested
---
kibi check --staged must refuse a commit that stages .kb/symbols.yaml out of the canonical layout. kibi upsert and kibi merge-driver must write a canonical symbols manifest back in the canonical layout.

## Why

kibi check --staged passed a symbols manifest that CI's kibi check-generated refused, so the drift was found only after the push. Whatever can be enforced at commit is enforced there.

## Source

> Defect reproduced on 2026-12-29: kibi check --staged exited 0 on a staged .kb/symbols.yaml that kibi check-generated --staged rejected. Proposed with the fix. Approved by the owner on 2026-12-29: "Approve both rules".
