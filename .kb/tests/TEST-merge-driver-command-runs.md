---
title: hooks install sets the merge driver only to a command that runs and doctor reports one that does not
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-hooks-install-sets-merge-driver
      target: default
    - symbol_id: SYM-test-doctor-merge-driver-hint
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:06:11.041Z'
id: TEST-merge-driver-command-runs
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bfd2798a720a836e9e3f0f1d
    test_id: TEST-merge-driver-command-runs
    scope: end_to_end
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:26.805Z'
    finished_at: '2026-12-31T11:00:16.912Z'
    artifact_digest: fc67b8bc29ef5cb048cb3a25b39a8fb0ff52c9e9d5d35fa5b9d325cbc4ef60a9
    contract_hash: eac541e5a95b53c98f000188cefc57c0df514b94afd19ded588afd7dca358de3
    binding_hash: a5db4ed1d90a6556a3e83e9f2fa59c179e5c91b92cdea4d352aca0834d4ab795
    fingerprint: 40b7443fed1e518bec0ddef2f2691a604913a921fe1c11cef4b965dc98d4b2a1
    fingerprint_components:
      contract: eac541e5a95b53c98f000188cefc57c0df514b94afd19ded588afd7dca358de3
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
      - symbol_id: SYM-test-hooks-install-sets-merge-driver
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-doctor-merge-driver-hint
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that the merge driver is set only to a command that runs, that a member folder binary is used when the root has none, and that doctor reports a driver that does not run.