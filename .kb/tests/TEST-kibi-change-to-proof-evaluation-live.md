---
title: Live held-out change-to-proof evaluation on the gold corpus
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-test-change-to-proof-eval-live
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-change-to-proof-evaluation-live
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-57e21a97b747c62e58095186
    test_id: TEST-kibi-change-to-proof-evaluation-live
    scope: end_to_end
    outcome: passed
    code_snapshot: debb6d0c51d08365cc2dacadc8f1461374ddf7fe6fc283fca0e0776490044337
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-12T10:35:46.462Z'
    finished_at: '2026-12-12T10:47:32.716Z'
    artifact_digest: e9e7fe27f34738256556f3ead0c843a1c191d17870b0e4956612a7690f02611e
    contract_hash: 2a9bfe59b870b62ebf6d959c8c73966b5cfa2301e93494b0a36f736272247960
    binding_hash: 942851d8de53637f3c2656e598622eafc009520b0bcb21c79f5c75158f545ecd
    fingerprint: 259d022c2078d8e7a28ff3fa4ad146bf1c25a256b1282d985b76fd15aecb220b
    fingerprint_components:
      contract: 2a9bfe59b870b62ebf6d959c8c73966b5cfa2301e93494b0a36f736272247960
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
      - symbol_id: SYM-e2e-test-change-to-proof-eval-live
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---

Runs the change-to-proof evaluator entry point live against the public held-out gold corpus and asserts the deterministic metric contract.
