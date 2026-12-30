---
title: The placeholder repository name shall be REPOSITORY, by a regex proof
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
    - symbol_id: SYM-proof-github-placeholder-repo
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-github-placeholder-repo
  proves:
    - CLAIM-3CE88F3B9079CA71
origin:
  kind: agent
  recorded_at: '2026-10-29T10:20:55.048Z'
id: TEST-proof-github-placeholder-repo
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-fbc3aebb5c72e2d08732060a
    test_id: TEST-proof-github-placeholder-repo
    scope: unit
    outcome: passed
    code_snapshot: 57e27edd64edd18c9c5379e4567c51e3f12fe98b74ba2922578e7909ade4b69c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T07:34:05.034Z'
    finished_at: '2026-12-30T07:59:34.327Z'
    artifact_digest: 0f047cd48409cbe85a88a6baa474b860b04678f546a83c2e5c1e94fcb809492f
    contract_hash: 57b933026ba5226e730d85a551e55bb71f6f74b80844da31410ab8bffbfee1f6
    binding_hash: d370cc53a6732554b9c47e9b005009188f598e48eba5997fa24cfc5d613e0732
    fingerprint: 01860fe7cf79fc9420e1c22a5daf63b415c11320dab3da607537b923c34ea4c4
    fingerprint_components:
      contract: 57b933026ba5226e730d85a551e55bb71f6f74b80844da31410ab8bffbfee1f6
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
      - symbol_id: SYM-proof-github-placeholder-repo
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
      test_id: TEST-proof-github-placeholder-repo
      pattern:
        symbol_id: SYM-cli-github-placeholder-repo
        type: string
        value: REPOSITORY
    certificate_digest: 7fbc66b9b5f61c2b530341bb379c167146843f21adf8cc40a6e5541bcf4436f9
    claim_bindings:
      - claim_key: CLAIM-3CE88F3B9079CA71
        requirement_id: REQ-kibi-github-report-settings
        fact_id: FACT-github-placeholder-repo
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: REPOSITORY
---
Proves that the placeholder repository name shall be REPOSITORY, against the code Kibi reads at ingest.