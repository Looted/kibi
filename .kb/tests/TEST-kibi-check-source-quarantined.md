---
title: kb_check, the staged gate, kb_status and doctor report a quarantined source tests
status: passing
priority: must
tags:
  - sync
  - quarantine
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-check-staged-quarantine-integration
      target: default
    - symbol_id: SYM-test-kibi-source-quarantine-unit
      target: default
    - symbol_id: SYM-test-packed-source-quarantine
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-14T11:13:18.216Z'
id: TEST-kibi-check-source-quarantined
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0edd94f4f2a00ce0b0a12a3a
    test_id: TEST-kibi-check-source-quarantined
    scope: end_to_end
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 30eb2863c0f7bc9d8bc64a5662c37dd1255258403040ab1969a76cf2af01455d
    binding_hash: 80773ccfec821c96e6797364365c881f16af310908498f729d6735525244ca6e
    fingerprint: f390e46f9c2772bd05bb9db01a9bac17e31ca5048bcac7d5f4df2f31722752ee
    fingerprint_components:
      contract: 30eb2863c0f7bc9d8bc64a5662c37dd1255258403040ab1969a76cf2af01455d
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
      - symbol_id: SYM-test-kibi-check-staged-quarantine-integration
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
      - symbol_id: SYM-test-packed-source-quarantine
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Tests quarantine a source and run kibi check and the staged gate: each quarantined source is a blocking source-quarantined violation naming the source, its code and its fix, the staged gate blocks a commit that does not touch it, kb_status reports a stale reason, and kibi doctor lists the source.