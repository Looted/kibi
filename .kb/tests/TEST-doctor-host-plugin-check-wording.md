---
title: doctor names the OpenCode plugin check and the hosts it does not version-check
status: pending
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-doctor-host-plugin-check
      target: default
    - symbol_id: SYM-test-doctor-mutation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:06:30.816Z'
id: TEST-doctor-host-plugin-check-wording
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-965e2a198bc92be2648a8d38
    test_id: TEST-doctor-host-plugin-check-wording
    scope: unit
    outcome: passed
    code_snapshot: 26bc1c23cb9ed7555c09431a867d1f4e0974e8f8049cb54a4b5d773949defd16
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T15:37:30.059Z'
    finished_at: '2026-12-31T15:49:43.011Z'
    artifact_digest: 74a80708e50d3843c7accc9b9af5a3a62bf01470c4182bbda6780d4ebe7a6356
    contract_hash: e3815f614ea0d0775fae0a0944caf120dfa8e039a5fa6eefff959c2caee11d84
    binding_hash: aed5bcb02a23dbf8cd15c50dfa9bc026e7cdd53af71cb4e6d3b5877d6c785d3b
    fingerprint: dad9deaf4d6c41cabb6a2bb267265f92b664ead88b4ba252ab3ffcbd65348351
    fingerprint_components:
      contract: e3815f614ea0d0775fae0a0944caf120dfa8e039a5fa6eefff959c2caee11d84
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
      - symbol_id: SYM-test-doctor-host-plugin-check
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-doctor-mutation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves the wording of the doctor host plugin check, which names the OpenCode plugin and says which hosts are not version-checked.