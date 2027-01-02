---
title: The symbol granularity violation code shall be SYMBOL_GRANULARITY_VIOLATION, by a regex proof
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
    - symbol_id: SYM-proof-granularity-violation-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-SYMBOL-GRANULARITY-VIOLATION
  proves:
    - CLAIM-117ABEF987E239AF
origin:
  kind: agent
  recorded_at: '2026-10-28T19:10:57.647Z'
id: TEST-proof-granularity-violation-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6c362210c7cfd1f758186459
    test_id: TEST-proof-granularity-violation-code
    scope: unit
    outcome: passed
    code_snapshot: b13117e1c9656d58f72b093f8767c50fe39cab125a708151a23fc4aec807aaa9
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T01:32:49.588Z'
    finished_at: '2027-01-02T02:39:35.473Z'
    artifact_digest: 24dcd89ace650cce9ccb97d55f93105f231bd1a9a2feb2f1a1228b7c1cd9355d
    contract_hash: 86c2b07c80610d1a5a7362b2a1cd8d276be669b5323070cabca84a029ea79e75
    binding_hash: d130b7391acc8d1dd8f4a296753e768709a4741dd0cc7006d4cd894d5ca66eb7
    fingerprint: e21143549379ea54f39e27591f5c16ce4210e83a227716e5a9da850d12f21cad
    fingerprint_components:
      contract: 86c2b07c80610d1a5a7362b2a1cd8d276be669b5323070cabca84a029ea79e75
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
      - symbol_id: SYM-proof-granularity-violation-code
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
      test_id: TEST-proof-granularity-violation-code
      pattern:
        symbol_id: SYM-SYMBOL-GRANULARITY-VIOLATION
        type: string
        value: SYMBOL_GRANULARITY_VIOLATION
    certificate_digest: 9a2da9b60ab2340353afa471184a41180936aefe7f47f2ae8805c31dc886a50d
    claim_bindings:
      - claim_key: CLAIM-117ABEF987E239AF
        requirement_id: REQ-symbol-granularity-vocabulary
        fact_id: FACT-granularity-violation-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: SYMBOL_GRANULARITY_VIOLATION
---
Proves that the symbol granularity violation code shall be SYMBOL_GRANULARITY_VIOLATION, against the code Kibi reads at ingest.