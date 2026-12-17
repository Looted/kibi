---
title: The schema 22 upgrade rewrites nothing and warns that older releases quarantine a test with case_witnesses
status: open
priority: should
firmness: default
tags:
  - migration
required_evidence: tested
semantic_text: The schema 22 upgrade must rewrite no file, and its notes must say that Kibi releases before schema 22 quarantine a test whose receipt carries case_witnesses.
semantic_clauses:
  - The schema 22 upgrade must rewrite no file, and its notes must say that Kibi releases before schema 22 quarantine a test whose receipt carries case_witnesses.
rationale: A Kibi release that predates schema 22 rejects a receipt that carries case_witnesses and quarantines its test, and only kibi migrate says the schema is newer, so the upgrade note must tell a mixed-version team to upgrade together.
origin:
  kind: agent
  ref: 'Maintainer decision relayed in the session task, 2026-12-17, approving schema 22, which lets a proof receipt record the inputs its test observed: keep case_witnesses on the receipt and bump the KB schema as a hard rollout, so an older Kibi that meets a schema 22 knowledge base is asked to upgrade, and a newer Kibi migrates a schema 21 one.'
  recorded_at: '2026-12-17T18:38:06.847Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 16fface141f8043af4a39a9325095a5f10e854dfbcd9888bc8abfc67e1589305
semantic_inventory:
  - claim_key: CLAIM-A1024887E565C930
    claim_text: The schema 22 upgrade must rewrite no file, and its notes must say that Kibi releases before schema 22 quarantine a test whose receipt carries case_witnesses
    role: normative
    status: modeled
    span:
      start: 0
      end: 157
    subjects:
      - kibi.proof_receipt.case_witnesses
logic_claims:
  - CLAIM-A1024887E565C930
id: REQ-kibi-schema-22-case-witnesses
type: req
---
The schema 22 upgrade must rewrite no file, and its notes must say that Kibi releases before schema 22 quarantine a test whose receipt carries case_witnesses.

## Context

Released Kibi validates a proof receipt with additionalProperties false, so a test whose receipt carries case_witnesses is left out of its compiled KB and kibi check blocks on it. Raising the KB schema to 22 lets kibi migrate record the new generation once, and says in its note that everyone on the project needs this release or later. The field is optional, so the upgrade has nothing to rewrite.

## Source

> Maintainer decision relayed in the session task, 2026-12-17, approving schema 22, which lets a proof receipt record the inputs its test observed: keep case_witnesses on the receipt and bump the KB schema as a hard rollout, so an older Kibi that meets a schema 22 knowledge base is asked to upgrade, and a newer Kibi migrates a schema 21 one.
