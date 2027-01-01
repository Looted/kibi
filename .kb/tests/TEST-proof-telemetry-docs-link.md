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
    receipt_id: PR-85cfdeb91aa74cc5ff107c6b
    test_id: TEST-proof-telemetry-docs-link
    scope: unit
    outcome: passed
    code_snapshot: e47dcff6a6e414276fd140fe5f62b1498ad9199126e6de40930dd1649c06f15a
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T16:04:06.035Z'
    finished_at: '2027-01-01T16:16:09.538Z'
    artifact_digest: 3ffa2f45bdde0a38dafa4afbd8f75a6e0299873c56690ae42932c4f77ef15b02
    contract_hash: ae5b4265630303ccc8776aa56ddbbd7c53774d24dc2473112747a3eb16ddccd9
    binding_hash: ee8c301a0b466b93f3bd732ab7ce4c542ad9f083c931ada7785d5665c52e9453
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