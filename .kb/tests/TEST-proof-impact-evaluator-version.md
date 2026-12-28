---
title: The impact evaluator version shall be kibi.impact-evaluator.v1, by a regex proof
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
    - symbol_id: SYM-proof-impact-evaluator-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-impact-stage-e-impact-evaluator-version
  proves:
    - CLAIM-5857985CFA6DB752
origin:
  kind: agent
  recorded_at: '2026-10-28T17:32:55.184Z'
id: TEST-proof-impact-evaluator-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3a82427cc0a4fc0e4fc23d87
    test_id: TEST-proof-impact-evaluator-version
    scope: unit
    outcome: passed
    code_snapshot: 24e867c476f8e5e74424820e14aadb416a530e404c214aa1fc4575126c37a357
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T04:47:34.393Z'
    finished_at: '2026-12-28T05:02:38.191Z'
    artifact_digest: dcfaed03a296c679bc940fa2d008e6525f2b75c6b58a6adb1712c9f0775f9c30
    contract_hash: 29add23bdf95847b9e614016133ca79e39ef0ab69abd4d0df1d9c4adacfd8c13
    binding_hash: 53e022744a0fe07c14a80dcf20fe027357deec6858fe480b120e8c87a7e3720e
    fingerprint: a5eb94bdc4178e088bbbad4bec042fabfd217e326859f53f85903ed4ff8593d0
    fingerprint_components:
      contract: 29add23bdf95847b9e614016133ca79e39ef0ab69abd4d0df1d9c4adacfd8c13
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
      - symbol_id: SYM-proof-impact-evaluator-version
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
      test_id: TEST-proof-impact-evaluator-version
      pattern:
        symbol_id: SYM-impact-stage-e-impact-evaluator-version
        type: string
        value: kibi.impact-evaluator.v1
    certificate_digest: 80e6fe8194260a515ee33400065796190aa1088d3e38ee913f6c21b49d35dba1
    claim_bindings:
      - claim_key: CLAIM-5857985CFA6DB752
        requirement_id: REQ-impact-review-identifiers
        fact_id: FACT-impact-evaluator-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.impact-evaluator.v1
---
Proves that the impact evaluator version shall be kibi.impact-evaluator.v1, against the code Kibi reads at ingest.