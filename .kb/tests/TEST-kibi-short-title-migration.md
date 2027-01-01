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
    receipt_id: PR-49e33f3768783ab1d68d1b99
    test_id: TEST-kibi-short-title-migration
    scope: end_to_end
    outcome: failed
    code_snapshot: 7ce0aba62d91d91671e13c37dde650c49c77b878cb77e4066b7f4bfe998b89ed
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T00:48:08.576Z'
    finished_at: '2027-01-01T00:48:08.680Z'
    artifact_digest: 38c925f3f0dd138b57929469e9e86ca9513227de95005f4929c0a42a282bcea1
    contract_hash: 4022407297658e543ca8f721cb57fafeab4adeb266c3f79f544dbc2692a06319
    binding_hash: e84ea7b3cc634816a3be1f08db50978cf3ea0988c54f70b2b66b7f165f889ca3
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
    run_outcome: failed
    proof_results:
      - symbol_id: SYM-test-short-titles-migration
        target: default
        outcome: failed
        binding: aggregate_run
        attempts:
          status: unavailable
    gaps:
      - symbol_id: SYM-test-short-titles-migration
        target: default
        reason: "run did not pass (outcome: failed); this obligation's own result outcome is 'failed'"
    kind: e2e
    evidence_level: tested
---
Consumer tests that run kibi migrate and kibi check --staged on a temporary project: cut requirement titles and key-shaped fact titles are derived again, and only Kibi's own retitle of a firm rule passes the commit gate.