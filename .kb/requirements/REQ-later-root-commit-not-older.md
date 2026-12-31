---
title: A root commit made after a rule was stated does not make code older than it
status: active
priority: should
rationale: A squashed or one-commit history made every linked file look older than every record, although it says nothing about which came first.
semantic_text: Kibi must not report code as older than a requirement when the commit that gave the code its current behaviour has no parent and was authored after the requirement's origin.recorded_at, unless the statement was restated since.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: cc8fb6749cbf4f4798aa104a8cbf41e4e1eb4b057cff709ea70fcfd4a6571031
semantic_inventory:
  - claim_key: CLAIM-91A69CE0F720A82C
    claim_text: Kibi must not report code as older than a requirement when the commit that gave the code its current behaviour has no parent and was authored after the requirement's origin.recorded_at, unless the statement was restated since
    role: exception
    status: modeled
    span:
      start: 0
      end: 225
    subjects:
      - kibi.imported_history
logic_claims:
  - CLAIM-91A69CE0F720A82C
origin:
  kind: agent
  recorded_at: '2026-12-30T07:37:43.048Z'
  approved_by: Piotr
  ref: Approved as worded on the decision card "Approve the three new rules for the rollback fix as worded?", option "Approve as worded", 2026-12-30T20:07:58Z
id: REQ-later-root-commit-not-older
type: req
required_evidence: tested
---
Kibi must not report code as older than a requirement when the commit that gave the code its current behaviour has no parent and was authored after the requirement's origin.recorded_at, unless the statement was restated since.

## Context

A squashed or one-commit history made every linked file look older than every record, although it says nothing about which came first.
