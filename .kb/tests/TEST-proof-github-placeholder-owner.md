---
title: The placeholder repository owner shall be OWNER, by a regex proof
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
    - symbol_id: SYM-proof-github-placeholder-owner
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-github-placeholder-owner
  proves:
    - CLAIM-BA364427D4A651C8
origin:
  kind: agent
  recorded_at: '2026-10-29T10:20:22.867Z'
id: TEST-proof-github-placeholder-owner
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0836642a90da6ff03e223c2a
    test_id: TEST-proof-github-placeholder-owner
    scope: unit
    outcome: passed
    code_snapshot: 24e867c476f8e5e74424820e14aadb416a530e404c214aa1fc4575126c37a357
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T04:47:34.393Z'
    finished_at: '2026-12-28T05:02:38.191Z'
    artifact_digest: dcfaed03a296c679bc940fa2d008e6525f2b75c6b58a6adb1712c9f0775f9c30
    contract_hash: 78a33649190f8305341923cc92bdadbf88b08754e85a342ecd85ba6342e36c66
    binding_hash: cfaf145e9c38f8176c6fcdf7b0fb8a83c87d4b3a9285fadc9ff880261630ce41
    fingerprint: fc521e033e4aa67a80a310b23d35aa57b5e2c0cf7ca7dad1e041bc5d24abf748
    fingerprint_components:
      contract: 78a33649190f8305341923cc92bdadbf88b08754e85a342ecd85ba6342e36c66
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
      - symbol_id: SYM-proof-github-placeholder-owner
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
      test_id: TEST-proof-github-placeholder-owner
      pattern:
        symbol_id: SYM-cli-github-placeholder-owner
        type: string
        value: OWNER
    certificate_digest: 45bfb977fa6b9303281ea69e210157a39ed46b9344b364bb430ccfb6caa5d340
    claim_bindings:
      - claim_key: CLAIM-BA364427D4A651C8
        requirement_id: REQ-kibi-github-report-settings
        fact_id: FACT-github-placeholder-owner
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: OWNER
---
Proves that the placeholder repository owner shall be OWNER, against the code Kibi reads at ingest.