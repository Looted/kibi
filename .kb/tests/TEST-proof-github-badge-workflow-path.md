---
title: The Kibi badge workflow shall be written to .github/workflows/kibi-badge.yml, by a regex proof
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
    - symbol_id: SYM-proof-github-badge-workflow-path
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-github-badge-workflow-relpath
  proves:
    - CLAIM-8B3298DD4D426818
origin:
  kind: agent
  recorded_at: '2026-10-29T10:18:45.655Z'
id: TEST-proof-github-badge-workflow-path
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d9806b68ac5ee9fd0cd73ff6
    test_id: TEST-proof-github-badge-workflow-path
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: a3b95d3b99679f5f1cea7e6292ce40764e538af949e97419c196a913abccbeb1
    binding_hash: 0d03cab3ebaa00294a648063370b7834c860d0f592a2e504a1daf049f7184283
    fingerprint: fdfb8f9e00f44322a30d9c28eca1466eead31b65efc58b7c7e079d8504c63717
    fingerprint_components:
      contract: a3b95d3b99679f5f1cea7e6292ce40764e538af949e97419c196a913abccbeb1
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
      - symbol_id: SYM-proof-github-badge-workflow-path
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
      test_id: TEST-proof-github-badge-workflow-path
      pattern:
        symbol_id: SYM-cli-github-badge-workflow-relpath
        type: string
        value: .github/workflows/kibi-badge.yml
    certificate_digest: 4ff044bd4ae0a85654e973fb4cffaf3e5d75d763d002874cf99fb89ca3fce00a
    claim_bindings:
      - claim_key: CLAIM-8B3298DD4D426818
        requirement_id: REQ-kibi-github-report-settings
        fact_id: FACT-github-badge-workflow-path
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .github/workflows/kibi-badge.yml
---
Proves that the Kibi badge workflow shall be written to .github/workflows/kibi-badge.yml, against the code Kibi reads at ingest.