---
title: A derived test plan can be applied and cannot pass unimplemented
status: open
priority: should
semantic_text: A derived test plan must draft writes that kb_upsert accepts unchanged. A derived test template must fail until its tests are implemented. A derived test plan must list every production symbol linked to its requirement or ADR.
rationale: A plan that cannot be applied, a template that passes without checking anything, or a symbol list with gaps would report tests that do not exist or let a test mock the code it is meant to check.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c6f2690b2052a048720ca37b15498a6d9e59355ffb2398c334eab1a0e3180ea8
semantic_inventory:
  - claim_key: CLAIM-047B6C477F89875F
    claim_text: A derived test plan must draft writes that kb_upsert accepts unchanged
    role: normative
    status: modeled
    span:
      start: 0
      end: 70
  - claim_key: CLAIM-FD86B0654A19521C
    claim_text: A derived test template must fail until its tests are implemented
    role: normative
    status: modeled
    span:
      start: 72
      end: 137
  - claim_key: CLAIM-1E08EEF9F2723B14
    claim_text: A derived test plan must list every production symbol linked to its requirement or ADR
    role: normative
    status: modeled
    span:
      start: 139
      end: 225
logic_claims:
  - CLAIM-047B6C477F89875F
  - CLAIM-FD86B0654A19521C
  - CLAIM-1E08EEF9F2723B14
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-23, on the listed rule wordings: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T08:51:45.562Z'
id: REQ-kibi-test-plan-derivation
type: req
approved_by: maintainer
required_evidence: tested
---
A derived test plan must draft writes that kb_upsert accepts unchanged. A derived test template must fail until its tests are implemented. A derived test plan must list every production symbol linked to its requirement or ADR.

## Context

Test plan derivation turns the typed claims of a requirement or ADR into drafted knowledge writes, test templates and a list of symbols a test must not mock. A plan that cannot be applied, a template that passes without checking anything, or a symbol list with gaps would report tests that do not exist or let a test mock the code it is meant to check.