---
title: kb_upsert derives the inventory fields and an update's stored title and status, reports derivedFields and still refuses coherence failures
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - mutation
  - modeling
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-upsert-fills-derived-fields
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T08:14:57.589Z'
id: TEST-upsert-fills-derived-fields
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a2c1ee4172cab51084ab3f07
    test_id: TEST-upsert-fills-derived-fields
    scope: end_to_end
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: f934ae829c72e14b228cfcfc340ef3d8a501cc3c6d43229a144aea4d99730dc3
    binding_hash: c2cc9ff155e821b74620f02e57465528e2a05703c307f36dc27a7a8f2ff14645
    fingerprint: 367524c50aa253cbc2e282ce9b423143a4d985ee6041798a09d5b4a4794241ab
    fingerprint_components:
      contract: f934ae829c72e14b228cfcfc340ef3d8a501cc3c6d43229a144aea4d99730dc3
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-upsert-fills-derived-fields
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-upsert-fills-derived-fields: a requirement write has its semantic inventory version, source field, source hash and logic claims derived from the statement and a stale or malformed value replaced; an update that omits title or status takes the stored ones; kb_upsert and its dry run list each filled, replaced or ignored value in derivedFields and nothing the write sent right; a modeled claim without a grounding link, an edit of a firm decision, a misspelled implementedBy symbol and an unreviewed related pair are still refused. A false pass would be a write that accepts a value it derives wrongly, a result that hides a replaced value, or a derivation that lets a coherence failure through.