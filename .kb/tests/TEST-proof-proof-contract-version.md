---
title: The proof contract version shall be kibi.proof-contract.v1, by a regex proof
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
    - symbol_id: SYM-proof-proof-contract-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-proof-contract-version
  proves:
    - CLAIM-C6F779A76BBB4581
origin:
  kind: agent
  recorded_at: '2026-10-28T10:54:11.658Z'
id: TEST-proof-proof-contract-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-26aaef5f9e2860852587e0cd
    test_id: TEST-proof-proof-contract-version
    scope: unit
    outcome: passed
    code_snapshot: 1f9f3f1b851e9e39c43f2339d14b0283060e14a838ec7fdfa7ab61db8d52ba2f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T08:25:15.290Z'
    finished_at: '2026-12-31T08:35:19.092Z'
    artifact_digest: b4f95c919f3f69bc9364332c620da78e60cf15918d042305bb1e0b7ff0d897f4
    contract_hash: df4d7c89a0a63d35dbce47bd4bbd0cbc054f7dc49f645c7eb28576ce3822c0de
    binding_hash: d84934d55934e9ef35e6d6a9a9be84b80b8a428a60a5e656a10eaf52a0b8641b
    fingerprint: e6e5932ee212aacaf13b4d940bdf2974409b8aeb1543f5b1cd2d42066c9b5a14
    fingerprint_components:
      contract: df4d7c89a0a63d35dbce47bd4bbd0cbc054f7dc49f645c7eb28576ce3822c0de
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
      - symbol_id: SYM-proof-proof-contract-version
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
      test_id: TEST-proof-proof-contract-version
      pattern:
        symbol_id: SYM-proof-contract-version
        type: string
        value: kibi.proof-contract.v1
    certificate_digest: 23b171c696a0e9c74ef731e650383f12cbf28619c62570c8b216a6f2759e5c12
    claim_bindings:
      - claim_key: CLAIM-C6F779A76BBB4581
        requirement_id: REQ-kibi-proof-protocol-versions
        fact_id: FACT-proof-contract-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.proof-contract.v1
---
Proves that the proof contract version shall be kibi.proof-contract.v1, against the code Kibi reads at ingest.