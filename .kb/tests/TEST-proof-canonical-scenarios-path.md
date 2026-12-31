---
title: The canonical scenarios path shall be .kb/scenarios, by a regex proof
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
    - symbol_id: SYM-proof-canonical-scenarios-path
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-canonical-CANONICAL_ENTITY_PATHS
    export: CANONICAL_ENTITY_PATHS.scenarios
  proves:
    - CLAIM-2A79EAA4A7A13052
origin:
  kind: agent
  recorded_at: '2026-10-28T22:34:33.219Z'
id: TEST-proof-canonical-scenarios-path
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-34e4548f79eff258aba33dc5
    test_id: TEST-proof-canonical-scenarios-path
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:06:42.106Z'
    finished_at: '2026-12-30T22:43:46.709Z'
    artifact_digest: 4566ada3a5b733c5e2779befbbe86beea6383b41be8bb3325ee34df0ba57dc3a
    contract_hash: 6bfe6f52ebeb1591c88b5aa0abf20479e49f4868bdfd464a9890f3a3ed3ebfd0
    binding_hash: 6d338a181aa2c06ec486015be5bd9ac87a7fa7016425de93d48d2717a1c20572
    fingerprint: f775d89c31bd434796e8130f61c3b9a1ce4bde872a431373833a036685ba8f1b
    fingerprint_components:
      contract: 6bfe6f52ebeb1591c88b5aa0abf20479e49f4868bdfd464a9890f3a3ed3ebfd0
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
      - symbol_id: SYM-proof-canonical-scenarios-path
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
      test_id: TEST-proof-canonical-scenarios-path
      pattern:
        symbol_id: SYM-canonical-CANONICAL_ENTITY_PATHS
        type: string
        value: .kb/scenarios
    certificate_digest: 4b4163b571386f718b27e9ef36cb9cc59dac081dae65aedab34f95279a5c784e
    claim_bindings:
      - claim_key: CLAIM-2A79EAA4A7A13052
        requirement_id: REQ-cli-kb-entity-paths
        fact_id: FACT-canonical-scenarios-path
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kb/scenarios
---
Proves that the canonical scenarios path shall be .kb/scenarios, against the code Kibi reads at ingest.