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
    receipt_id: PR-db36ee6af29afdcce7b9eed0
    test_id: TEST-doctor-host-plugin-check-wording
    scope: unit
    outcome: passed
    code_snapshot: 9a325c7818d908f735a624d867a0375f81e05a09842100964fa5b95415095777
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T12:52:57.463Z'
    finished_at: '2026-12-31T12:53:01.798Z'
    artifact_digest: 468fc5cd48e2151e80f5b45b4909ebf3f3d0d0a38ee6c603aff1ee2382d72e1c
    contract_hash: e3815f614ea0d0775fae0a0944caf120dfa8e039a5fa6eefff959c2caee11d84
    binding_hash: b83c120e41eb2ca480f827b0c7cbeee8c838617ddc34e3c82a0d7d1f44370609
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