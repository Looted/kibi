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
    receipt_id: PR-bef46d8069920f92705a2eae
    test_id: TEST-kibi-symbol-value-ids
    scope: unit
    outcome: passed
    code_snapshot: 73b204f62dd642c278a4e54fbe2f4c6270223b8c0478e0fe8527d2aebc4979a7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T10:59:50.566Z'
    finished_at: '2027-01-01T11:22:04.305Z'
    artifact_digest: 58a2ed122babda95e1eb8a582defebfa47eb00ec416483027ae9c10be9ddeacd
    contract_hash: 1b42e299ce36735eb41663695c430cb038c7574018f6bd27c2c8edbb914596c3
    binding_hash: 5fc9234a238e838e13e8f43fd786e2ddd393326021c4d6ff3a1aa09f6ec73c13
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
