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
    receipt_id: PR-7ffa801db492c39ab0146a6d
    test_id: TEST-kibi-symbol-value-ids
    scope: end_to_end
    outcome: passed
    code_snapshot: 48a9104cbe9b9c0a1ce3e5e0ef9554fe7b3faa37a9b7bf36829acc2ed992d306
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T02:15:21.873Z'
    finished_at: '2027-01-02T02:15:27.414Z'
    artifact_digest: 73a92049a043af791ac8a84633d368b9d8c455ce258b8b15684fd7f01d7a9fc8
    contract_hash: 1b42e299ce36735eb41663695c430cb038c7574018f6bd27c2c8edbb914596c3
    binding_hash: 6264c844f44f5cddfa7e0146c031c10673a7bb30eb30a2cdbcfe69ceaa1841af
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
