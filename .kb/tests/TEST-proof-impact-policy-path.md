---
title: The impact policy file shall be .kibi/impact-policy.json, by a regex proof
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
    - symbol_id: SYM-proof-impact-policy-path
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-impact-stage-e-impact-policy-path
  proves:
    - CLAIM-FF8C4B4F98821E01
origin:
  kind: agent
  recorded_at: '2026-10-28T17:32:00.167Z'
id: TEST-proof-impact-policy-path
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c801ee813f2ef68e93b81564
    test_id: TEST-proof-impact-policy-path
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: 868558bc37fd13e025b7834c9530601b62aa519c43545d44e54068388f5b08bb
    binding_hash: a53796836c4c92d5b124cd883342aeeb8441c68bcc31b3743a3e7d55d2224f65
    fingerprint: cd401d5d0a9b4d6b6c34ad7fa9f02e7b885aa82a6cad0b4bbb77907a181f1471
    fingerprint_components:
      contract: 868558bc37fd13e025b7834c9530601b62aa519c43545d44e54068388f5b08bb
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
      - symbol_id: SYM-proof-impact-policy-path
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
      test_id: TEST-proof-impact-policy-path
      pattern:
        symbol_id: SYM-impact-stage-e-impact-policy-path
        type: string
        value: .kibi/impact-policy.json
    certificate_digest: e15945fd9ec7177d1f1f8f868af8fb741fef793130f6222f9f5794323061b96d
    claim_bindings:
      - claim_key: CLAIM-FF8C4B4F98821E01
        requirement_id: REQ-impact-review-identifiers
        fact_id: FACT-impact-policy-path
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kibi/impact-policy.json
---
Proves that the impact policy file shall be .kibi/impact-policy.json, against the code Kibi reads at ingest.