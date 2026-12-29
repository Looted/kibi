---
title: CLI source relationship parity unit contract
status: passing
tags:
  - cli
  - relationships
  - parity
  - unit
verification_scope: unit
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-unit-test-cli-source-relationship-parity-unit
      target: default
  success_policy: all_required_first_attempt
verification_perspective: internal
id: TEST-cli-source-relationship-parity-unit
type: test
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c4470e10b9885c1c3f679db8
    test_id: TEST-cli-source-relationship-parity-unit
    scope: unit
    outcome: passed
    code_snapshot: 57b80fe0b8e3c58ad04b41e8c0c438236eaad9baef427dc72433e28e536f5339
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T17:37:41.998Z'
    finished_at: '2026-12-29T18:19:42.941Z'
    artifact_digest: 8c5d43ee9d3832325e2f1d9cb13f9211beb3d086f765f7bd306c940f3712eb97
    contract_hash: c69cdfb08b304d35127be49d6048cff6b3d05ed83fb38bb6b6705404808f2c7b
    binding_hash: 111b9eb3fffa6313b3280624cc9901cb75d8499cce1e371e756e0ef9abb9eb79
    fingerprint: 04086ed65e033b0ab966768bd3ff3c1afa98100c2ac8be45d8fcbac223a24f36
    fingerprint_components:
      contract: c69cdfb08b304d35127be49d6048cff6b3d05ed83fb38bb6b6705404808f2c7b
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
      - symbol_id: SYM-unit-test-cli-source-relationship-parity-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Directly exercises compiled relationship row parsing, the structural parity record contract, authored-to-compiled loss detection, and runtime-only reverse-ownership handling.