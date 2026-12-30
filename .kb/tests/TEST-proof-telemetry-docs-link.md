---
title: The Kibi telemetry documentation page shall be https://getkibi.dev/guide/telemetry.html, by a regex proof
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
    - symbol_id: SYM-proof-telemetry-docs-link
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  proves:
    - CLAIM-0A65DD2D26EA4ACC
  pattern_source:
    symbol_id: SYM-const-telemetry-docs-url
origin:
  kind: agent
  recorded_at: '2026-10-30T19:42:34.762Z'
id: TEST-proof-telemetry-docs-link
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8a3632de70362c0c44df2dd4
    test_id: TEST-proof-telemetry-docs-link
    scope: unit
    outcome: passed
    code_snapshot: 5d2777a9ec86638fbd418dd5d918fd7198780a200c2bc128dcfb45cb34950c8a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T03:56:40.804Z'
    finished_at: '2026-12-30T04:55:51.159Z'
    artifact_digest: 13a7b5db11e1aed2273e8605b0810be4b5a9bd2c8f8754abdd99016e39693e0e
    contract_hash: ae5b4265630303ccc8776aa56ddbbd7c53774d24dc2473112747a3eb16ddccd9
    binding_hash: ea4ebbe82598ea4d0604286fdfad0364773449ccd14d551e7c39a30664f4039d
    fingerprint: 328a80d393578984f52cfe0013c6286b8bb6639bfd2681cf27997561b16a29a1
    fingerprint_components:
      contract: ae5b4265630303ccc8776aa56ddbbd7c53774d24dc2473112747a3eb16ddccd9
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
      - symbol_id: SYM-proof-telemetry-docs-link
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
      test_id: TEST-proof-telemetry-docs-link
      pattern:
        symbol_id: SYM-const-telemetry-docs-url
        type: string
        value: https://getkibi.dev/guide/telemetry.html
    certificate_digest: b2a393aa01c53f4546a71d0d3e409c43cdae2ca7158ac5b760d41ae838677650
    claim_bindings:
      - claim_key: CLAIM-0A65DD2D26EA4ACC
        requirement_id: REQ-telemetry-docs-link
        fact_id: FACT-telemetry-docs-link
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: https://getkibi.dev/guide/telemetry.html
---
Proves that the Kibi telemetry documentation page shall be https://getkibi.dev/guide/telemetry.html, against the code Kibi reads at ingest.