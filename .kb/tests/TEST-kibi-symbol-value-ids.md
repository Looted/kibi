---
title: Values that differ only in symbols get their own ids
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-symbol-value-ids
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T09:51:37.410Z'
id: TEST-kibi-symbol-value-ids
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3b1ca06638f49f853fb9d0aa
    test_id: TEST-kibi-symbol-value-ids
    scope: end_to_end
    outcome: passed
    code_snapshot: c48278b1fb144057fcfc47a43698b56be720695288a9f4050988888450b93a39
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T11:31:41.923Z'
    finished_at: '2027-01-01T11:31:46.877Z'
    artifact_digest: ba1e0c659b435722e1d0d2eadcabfce45f3668e69fbe6854d1a0c5d1978efaf6
    contract_hash: 1b42e299ce36735eb41663695c430cb038c7574018f6bd27c2c8edbb914596c3
    binding_hash: 7f02b0d877dea8fbacfd75797ab42fd6c4af40349ed935f76edf49b8f6935f47
    fingerprint: 9bc1da657a54175706e919e6f33004c04b1e6d2144850874638bd89e628c4bea
    fingerprint_components:
      contract: 1b42e299ce36735eb41663695c430cb038c7574018f6bd27c2c8edbb914596c3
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
      - symbol_id: SYM-test-kibi-symbol-value-ids
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Consumer test that models claims through kibi model and checks that values differing only in symbols get different fact ids.
