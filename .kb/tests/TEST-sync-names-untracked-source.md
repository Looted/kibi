---
title: sync, status and kb_search name an authored source git does not track
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-untracked-authored-sources
      target: default
    - symbol_id: SYM-test-kibi-source-quarantine-unit
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:05:06.505Z'
id: TEST-sync-names-untracked-source
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c123000140dee4c149cd67d7
    test_id: TEST-sync-names-untracked-source
    scope: end_to_end
    outcome: passed
    code_snapshot: a028b7bf8a24ae1497dd20c2f42fbbe7238907f0d2b45654bf21563fee8b9b86
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T16:49:15.166Z'
    finished_at: '2027-01-01T17:49:27.029Z'
    artifact_digest: 38f1a9bbffa882eb746cb62e30a55068a5ff515d6622d20e0a095bfcc6d28e1c
    contract_hash: 09a1f7c9d3aef85184a4610f3b52dc5b7f590752ebc2b198dce138ae3ab3d03a
    binding_hash: b6bc8767d4e5d52709be1d3a8f401a39c277d6ba7adc35d4c44c14b335fdde1e
    fingerprint: 8944ce27dee2b8889440dcfa820d81e9cf89ace687e22c429fa02c73a8c94c48
    fingerprint_components:
      contract: 09a1f7c9d3aef85184a4610f3b52dc5b7f590752ebc2b198dce138ae3ab3d03a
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
      - symbol_id: SYM-test-untracked-authored-sources
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-kibi-source-quarantine-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that an authored source git does not track is named by sync, status and kb_search with the git add remedy.