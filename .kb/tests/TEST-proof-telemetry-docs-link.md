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
    receipt_id: PR-14097313d89aa30d0ba2e810
    test_id: TEST-proof-telemetry-docs-link
    scope: unit
    outcome: passed
    code_snapshot: 54ebe14f0895752bbf9acd484f17174c3a6a1a550658b6aa356a075d5986d4b0
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-21T04:45:54.978Z'
    finished_at: '2026-12-21T04:46:51.545Z'
    artifact_digest: 4cc725af871895c7ef4faa94f440e9e0b95d11c46d2a84cc0bcb3125e027e1bb
    contract_hash: ae5b4265630303ccc8776aa56ddbbd7c53774d24dc2473112747a3eb16ddccd9
    binding_hash: 4347562d154403d35e1e8373c660c5239887174b9b0101463aa6aec3ee139e02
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