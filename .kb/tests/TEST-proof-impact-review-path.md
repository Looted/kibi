---
title: The impact review file shall be .kibi/impact-review.json, by a regex proof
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
    - symbol_id: SYM-proof-impact-review-path
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-impact-review-path
  proves:
    - CLAIM-88D4AA7291A107CB
origin:
  kind: agent
  recorded_at: '2026-10-28T21:00:40.634Z'
id: TEST-proof-impact-review-path
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-41afb9d120552fcebfe3a935
    test_id: TEST-proof-impact-review-path
    scope: unit
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: 77d30bcba18c52c4207c2085c7374e5897dac094a92fcfaffdcef4032c254c60
    binding_hash: bc52501ea8950befd27effffaf88073edb862de2988bbeafe6c8739480d41772
    fingerprint: 5f8ff91996e08dc4fe85f1b6c6c46fce4372eed59bc08a97b0384e3f27bebd9c
    fingerprint_components:
      contract: 77d30bcba18c52c4207c2085c7374e5897dac094a92fcfaffdcef4032c254c60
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
      - symbol_id: SYM-proof-impact-review-path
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
      test_id: TEST-proof-impact-review-path
      pattern:
        symbol_id: SYM-const-impact-review-path
        type: string
        value: .kibi/impact-review.json
    certificate_digest: 6a65c5edb19f1bb67c97a90bd28030d0e25a04c61eaf935cbd5f1470fe715dc1
    claim_bindings:
      - claim_key: CLAIM-88D4AA7291A107CB
        requirement_id: REQ-impact-review-file
        fact_id: FACT-impact-review-path
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kibi/impact-review.json
---
Proves that the impact review file shall be .kibi/impact-review.json, against the code Kibi reads at ingest.