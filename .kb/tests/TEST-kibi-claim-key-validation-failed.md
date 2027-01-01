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
    receipt_id: PR-5b684f96a00c2ad0e6e4d23f
    test_id: TEST-kibi-claim-key-validation-failed
    scope: end_to_end
    outcome: passed
    code_snapshot: ea725aaec15c966edd90f039628bc76a079d2dc625014c50a30946c11fb034f9
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T14:01:02.322Z'
    finished_at: '2027-01-01T14:01:08.647Z'
    artifact_digest: 83dd279130e9b89c9192f315841784a6f59651f6f2ab2e0c7da77304da08956f
    contract_hash: 35e9a6f782b85050407318cbf090f8f30d59ececead6c6b980bc566f7871ce4b
    binding_hash: 89d4a1794cc2006a6b789ba89ce605585196e9c45fbbbb39d5f0e5853bdf08e0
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