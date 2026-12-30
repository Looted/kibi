---
title: The freshness resync step code shall be freshness_resync, by a regex proof
status: passing
tags:
  - proof
  - certificate
  - regex
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-freshness-resync-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-migration-plan-freshness-resync
  proves:
    - CLAIM-C5952505804918D0
origin:
  kind: agent
  recorded_at: '2026-10-28T18:54:37.815Z'
id: TEST-proof-freshness-resync-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-77d1912d9a695aad9ffc9f55
    test_id: TEST-proof-freshness-resync-code
    scope: unit
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:41.507Z'
    finished_at: '2026-12-30T04:52:53.313Z'
    artifact_digest: 35520612d183de039599a945b0be7cc2354ebd47d2ce595c47edadc0d6c53d7d
    contract_hash: 33e117f0bb38704527074a415382d2168f7f51dcc35b81f6046e46439b8e1b75
    binding_hash: 557b92fd7b0c2a9deb768fc30b9dc5c1a203f75f4a9d33e870bb4134b47f3f14
    fingerprint: 6ca12d50ceb83767fb2996052b1756ac98181b61473d7a51a3aa63635d4b8641
    fingerprint_components:
      contract: 33e117f0bb38704527074a415382d2168f7f51dcc35b81f6046e46439b8e1b75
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
      - symbol_id: SYM-proof-freshness-resync-code
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: regex
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: regex
      test_id: TEST-proof-freshness-resync-code
      pattern:
        symbol_id: SYM-migration-plan-freshness-resync
        type: string
        value: freshness_resync
    certificate_digest: 81730f32ed7dc74878a58aa8c8779fba86650e4c15e33768b58308f26c5e272e
    claim_bindings:
      - claim_key: CLAIM-C5952505804918D0
        requirement_id: REQ-agent-migration-plan-codes
        fact_id: FACT-freshness-resync-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: freshness_resync
---
Proves that the freshness resync step code shall be freshness_resync, against the code Kibi reads at ingest.