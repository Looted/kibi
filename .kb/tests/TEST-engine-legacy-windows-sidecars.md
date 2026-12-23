---
title: Windows clients wait for the sidecar files of the previous release
status: pending
priority: should
verification_scope: unit
origin:
  kind: agent
  recorded_at: '2026-12-22T21:39:07.683Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-engine-legacy-windows-sidecars
      target: default
  success_policy: all_required_first_attempt
id: TEST-engine-legacy-windows-sidecars
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b8d17916c209fe706e318b9c
    test_id: TEST-engine-legacy-windows-sidecars
    scope: unit
    outcome: passed
    code_snapshot: 0f59b9587c312210605ad99d6a33da9918b7bcbfbe0568acc9d4ec1eec79168a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T04:45:37.642Z'
    finished_at: '2026-12-23T04:45:37.858Z'
    artifact_digest: def3ee6a7dfcc2f3fc1a426cae6c421120c599b1f95f773de26d9e803438804c
    contract_hash: 80c692a838ea58e386f5671f0fb3e2f800b27abb8bceb1db2d353f14b569c0c8
    binding_hash: ef05dea47e86bcba609e22a3388e693048a98cce73460c2cf4a565e3b1dac8f1
    fingerprint: cbe45db43bb0e1a98eb1c36a209001d2b0e4b64c57f154b6c03e1405600334b2
    fingerprint_components:
      contract: 80c692a838ea58e386f5671f0fb3e2f800b27abb8bceb1db2d353f14b569c0c8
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
      - symbol_id: SYM-test-engine-legacy-windows-sidecars
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
A daemon of the previous release on Windows keeps its PID file under another name; a client that missed it would start a second writer while that daemon still saves.
