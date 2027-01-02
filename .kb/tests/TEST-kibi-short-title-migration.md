---
title: Title migration and staged firm-title consumer tests
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-short-titles-migration
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T22:21:02.801Z'
id: TEST-kibi-short-title-migration
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b4a690f95fd99b000ee3fc67
    test_id: TEST-kibi-short-title-migration
    scope: end_to_end
    outcome: passed
    code_snapshot: 4f31a0278b79535aea820a84095e57db82aab7c14b540969be728d0a61e86a45
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T02:23:12.133Z'
    finished_at: '2027-01-02T02:24:19.422Z'
    artifact_digest: 2513cdb1ddc56d18932e2b460bd900dffb89235d8abf7cb910a2c517bc1ceb9d
    contract_hash: 4022407297658e543ca8f721cb57fafeab4adeb266c3f79f544dbc2692a06319
    binding_hash: 3e971882d6cff7bd59e2e5952e6e3612dd813d44217f91e419b5fdb075a5e6f7
    fingerprint: 5309a16103e568dc9354dbea60a37edb32e1a0a7f031c533722629a627f08910
    fingerprint_components:
      contract: 4022407297658e543ca8f721cb57fafeab4adeb266c3f79f544dbc2692a06319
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
      - symbol_id: SYM-test-short-titles-migration
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Consumer tests that run kibi migrate and kibi check --staged on a temporary project: cut requirement titles and key-shaped fact titles are derived again, and only Kibi's own retitle of a firm rule passes the commit gate.