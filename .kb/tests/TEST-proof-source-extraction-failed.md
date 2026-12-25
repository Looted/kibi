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
    receipt_id: PR-7a62d2bb4ce1662469da629c
    test_id: TEST-proof-source-extraction-failed
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: e11872da2268b81ed46d8986801f26a8dd0b8ca4980fa3dcb37581739c5d810b
    binding_hash: e35169377055a5bd64356cbe50db48d3285e9bf25ce98fc8c95b2e0e58c4654a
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