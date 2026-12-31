---
title: The uncompiled branch store code shall be branch_store_not_compiled, by a regex proof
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
    - symbol_id: SYM-proof-branch-store-not-compiled-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-branch-store-not-compiled
  proves:
    - CLAIM-D88F66E3CFF971F6
origin:
  kind: agent
  recorded_at: '2026-10-28T20:43:11.699Z'
id: TEST-proof-branch-store-not-compiled-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-093a80165cd675c0d71050aa
    test_id: TEST-proof-branch-store-not-compiled-code
    scope: unit
    outcome: passed
    code_snapshot: 9a325c7818d908f735a624d867a0375f81e05a09842100964fa5b95415095777
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T13:13:38.500Z'
    finished_at: '2026-12-31T13:13:38.971Z'
    artifact_digest: 6a35393c1d39768ea3d7ddf6f215a5cd52799e7b54bdf16a0d636730b0fccfc8
    contract_hash: 52424034408fdf53afa51010ff0f53fe1ca49e0b8932c8a75b7f0310d8ed0271
    binding_hash: f056ec776faed87c36e5a88ab09bd7dc2d2ded1324da6543b8378f876ec18a83
    fingerprint: a091d23a8e705936c3d12bf28bbe135cc830a3e6ea4073826934e9bc6bdedab8
    fingerprint_components:
      contract: 52424034408fdf53afa51010ff0f53fe1ca49e0b8932c8a75b7f0310d8ed0271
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
      - symbol_id: SYM-proof-branch-store-not-compiled-code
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
      test_id: TEST-proof-branch-store-not-compiled-code
      pattern:
        symbol_id: SYM-const-branch-store-not-compiled
        type: string
        value: branch_store_not_compiled
    certificate_digest: 4abab526b75c7170c79e2d45000814b3925148f04619aa3ac98baad1ed6309c2
    claim_bindings:
      - claim_key: CLAIM-D88F66E3CFF971F6
        requirement_id: REQ-branch-store-settings
        fact_id: FACT-branch-store-not-compiled-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: branch_store_not_compiled
---
Proves that the uncompiled branch store code shall be branch_store_not_compiled, against the code Kibi reads at ingest.