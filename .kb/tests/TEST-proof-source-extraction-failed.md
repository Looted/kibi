---
title: The failed source extraction code shall be source_extraction_failed, by a regex proof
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
    - symbol_id: SYM-proof-source-extraction-failed
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-sync-source-extraction-failed-code
  proves:
    - CLAIM-0874142625D2A148
origin:
  kind: agent
  recorded_at: '2026-10-28T19:08:32.676Z'
id: TEST-proof-source-extraction-failed
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-451829dc4d2e0e7fdd8ec9b1
    test_id: TEST-proof-source-extraction-failed
    scope: unit
    outcome: passed
    code_snapshot: 5c7fb107db84cea6481f8e1b4bdd34b15ab962dc9f5992a5c9312461db51a92a
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-15T04:51:06.721Z'
    finished_at: '2026-12-15T05:05:56.964Z'
    artifact_digest: 7ecf5e669e44bb9a5e48335d39e55e447b68c27f0439132a8ce7fa4bbbf0be1e
    contract_hash: e11872da2268b81ed46d8986801f26a8dd0b8ca4980fa3dcb37581739c5d810b
    binding_hash: 6583ada2baa1ec0285584056a6b9d3a4df2ed5a930ac1460f26d02d6a9a90962
    fingerprint: a5380d448abfb3a4295628c78e3f786e138df02fea2a0e85998409a78fbad9dc
    fingerprint_components:
      contract: e11872da2268b81ed46d8986801f26a8dd0b8ca4980fa3dcb37581739c5d810b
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
      - symbol_id: SYM-proof-source-extraction-failed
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
      test_id: TEST-proof-source-extraction-failed
      pattern:
        symbol_id: SYM-sync-source-extraction-failed-code
        type: string
        value: source_extraction_failed
    certificate_digest: 0f06963f3501a35479403c80293439f371d8785e52c9eab1aac740a91818a01b
    claim_bindings:
      - claim_key: CLAIM-0874142625D2A148
        requirement_id: REQ-uncompiled-source-code
        fact_id: FACT-source-extraction-failed
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: source_extraction_failed
---
Proves that the failed source extraction code shall be source_extraction_failed, against the code Kibi reads at ingest.