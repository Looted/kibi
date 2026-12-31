---
title: The kb_search meaning weight is 0.5, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-search-meaning-weight
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-const-meaning-weight
  proves:
    - CLAIM-70305D5C0ABA4A52
origin:
  kind: agent
  recorded_at: '2026-11-25T19:27:08.884Z'
id: TEST-proof-search-meaning-weight
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b43ed3ab8c2325088065c6fc
    test_id: TEST-proof-search-meaning-weight
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: bc2e76e8eeaaedf75809c7215b2b39dac3b0b7100578136c90bb3c42a83df11d
    binding_hash: ae66abd46f99c27178fcc7b1d3c85800b5bf7fb2dc7383c30769d32d026cba2a
    fingerprint: 551015698d6f766e771ee6940e92a82b40f8909fa8a04da7c2adc43ca1a7298c
    fingerprint_components:
      contract: bc2e76e8eeaaedf75809c7215b2b39dac3b0b7100578136c90bb3c42a83df11d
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
      - symbol_id: SYM-proof-search-meaning-weight
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-search-meaning-weight
      variable: meaning_weight
      value_type: real
      assumptions:
        - operator: eq
          value: 0.5
      claim:
        operator: eq
        value: 0.5
    certificate_digest: 3bfd44e5e96d278f805e83a63148174a0a32554c6e944bf797e364995f5e6215
    claim_bindings:
      - claim_key: CLAIM-70305D5C0ABA4A52
        requirement_id: REQ-search-meaning-limits
        fact_id: FACT-search-meaning-limits-meaning-weight
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 0.5
          value_type: real
          variable: meaning_weight
---
Writes the arithmetic certificate meaningWeightCertificate in packages/cli/tests/proofs/claims/search-meaning-limits.proof.test.ts: it assumes the value SYM-const-meaning-weight holds and claims the bound of FACT-search-meaning-limits-meaning-weight. Kibi reads the constant again at ingest and re-checks the certificate.