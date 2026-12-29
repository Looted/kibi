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
    receipt_id: PR-6a8cc05f79bcf92134702ec3
    test_id: TEST-engine-legacy-windows-sidecars
    scope: unit
    outcome: passed
    code_snapshot: 57b80fe0b8e3c58ad04b41e8c0c438236eaad9baef427dc72433e28e536f5339
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T17:37:41.998Z'
    finished_at: '2026-12-29T18:19:42.941Z'
    artifact_digest: 8c5d43ee9d3832325e2f1d9cb13f9211beb3d086f765f7bd306c940f3712eb97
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
