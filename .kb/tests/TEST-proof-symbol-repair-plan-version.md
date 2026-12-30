---
title: The symbol repair plan version shall be kibi.symbol-repair-plan.v1, by a regex proof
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
    - symbol_id: SYM-proof-symbol-repair-plan-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-symbol-repair-plan-version
  proves:
    - CLAIM-BC7A149A10F9A5EA
origin:
  kind: agent
  recorded_at: '2026-10-28T17:46:20.677Z'
id: TEST-proof-symbol-repair-plan-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5aba8cbd9a904e3b1908ac68
    test_id: TEST-proof-symbol-repair-plan-version
    scope: unit
    outcome: passed
    code_snapshot: 57e27edd64edd18c9c5379e4567c51e3f12fe98b74ba2922578e7909ade4b69c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T07:34:05.034Z'
    finished_at: '2026-12-30T07:59:34.327Z'
    artifact_digest: 0f047cd48409cbe85a88a6baa474b860b04678f546a83c2e5c1e94fcb809492f
    contract_hash: 7360ef11be87b0bfe9df8ffb8428d80b0f6b50ce466941a2262c0217fed86a7f
    binding_hash: 7283357589609ab837eca3b392905771533cb58acabd06ba4f5ad6119ba913cc
    fingerprint: 796d29fe1e5f0ad50312339c3a465e9cd00bef455ed4707feb89d6a9355d1cda
    fingerprint_components:
      contract: 7360ef11be87b0bfe9df8ffb8428d80b0f6b50ce466941a2262c0217fed86a7f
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
      - symbol_id: SYM-proof-symbol-repair-plan-version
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
      test_id: TEST-proof-symbol-repair-plan-version
      pattern:
        symbol_id: SYM-symbol-repair-plan-version
        type: string
        value: kibi.symbol-repair-plan.v1
    certificate_digest: e0260fbccf1b0a2253c2224c2df292df734e1552ea527f44da95dab41fc38e77
    claim_bindings:
      - claim_key: CLAIM-BC7A149A10F9A5EA
        requirement_id: REQ-kibi-plan-document-versions
        fact_id: FACT-symbol-repair-plan-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.symbol-repair-plan.v1
---
Proves that the symbol repair plan version shall be kibi.symbol-repair-plan.v1, against the code Kibi reads at ingest.