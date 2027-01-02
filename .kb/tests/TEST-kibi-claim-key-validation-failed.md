---
title: An empty claim subject or property key fails with VALIDATION_FAILED
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T23:23:58.518Z'
id: TEST-kibi-claim-key-validation-failed
type: test
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-claim-key-validation-failed
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4515d57be79da8f9283e49cf
    test_id: TEST-kibi-claim-key-validation-failed
    scope: end_to_end
    outcome: passed
    code_snapshot: 48a9104cbe9b9c0a1ce3e5e0ef9554fe7b3faa37a9b7bf36829acc2ed992d306
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T02:01:25.922Z'
    finished_at: '2027-01-02T02:01:35.623Z'
    artifact_digest: b1a5d478193659aa1c79741e4a81578d377ba6414e89271133e7da18abcf3c60
    contract_hash: 35e9a6f782b85050407318cbf090f8f30d59ececead6c6b980bc566f7871ce4b
    binding_hash: 7bfbc40c0abc01f5b9dc95893660c7d450c2099cf4ca41b39f16fee04357ba83
    fingerprint: 3bd3ab0b53cccb7e6df19619883724d8a6c31c4c0b1c371e4449ca16ab190108
    fingerprint_components:
      contract: 35e9a6f782b85050407318cbf090f8f30d59ececead6c6b980bc566f7871ce4b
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
      - symbol_id: SYM-test-kibi-claim-key-validation-failed
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the kibi binary with a claim key that has no usable characters and asserts the VALIDATION_FAILED answer and a rejected event; calls both claim key normalizers with such a value and asserts the code.