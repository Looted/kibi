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
    receipt_id: PR-bf3da4d1bd79eb666a83911e
    test_id: TEST-proof-branch-store-not-compiled-code
    scope: unit
    outcome: passed
    code_snapshot: 3b48ec20b546353a08268ef73d8f23655891bb0daeb5d73ea01858404caaca01
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-16T04:46:35.329Z'
    finished_at: '2026-12-16T05:04:32.961Z'
    artifact_digest: e923f3ca80424ee20f79674b243b77f2d7f1a91f534220a26934ff2fded6becd
    contract_hash: 52424034408fdf53afa51010ff0f53fe1ca49e0b8932c8a75b7f0310d8ed0271
    binding_hash: 2e0500062f6a964abf12692e17e02675cf0c13edefe6d860acc1637f17de4e6f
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