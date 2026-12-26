---
title: The plan apply result version shall be kibi.plan-apply-result.v1, by a regex proof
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
    - symbol_id: SYM-proof-plan-apply-result-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-kibi-cli-src-operations-planning-apply-plan-ts-plan-apply-result-version
  proves:
    - CLAIM-3CBF895C02EDE2BB
origin:
  kind: agent
  recorded_at: '2026-10-28T17:45:41.302Z'
id: TEST-proof-plan-apply-result-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0318c6c05803dc03137c15a5
    test_id: TEST-proof-plan-apply-result-version
    scope: unit
    outcome: passed
    code_snapshot: 6eab86fcd24320ce7de4d7a6584dab996ebaa66f30fe1a195f305d53faeff37e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T01:16:02.345Z'
    finished_at: '2026-12-26T02:07:34.273Z'
    artifact_digest: 13959864c888d4bf1fb15e51fcda17e1ecbf8e94b7258d234483aa778c6abfb8
    contract_hash: 09d884ebf78eba8f4bc661a48759f1749ffd2e93db6085e0789b6dd5be5a8342
    binding_hash: c816da119171ffd4d90f1a43bb8e289923057fcf9d5fe42cacf2c74658d9e31b
    fingerprint: df93d4a531deab2fe4ff3b408d75f2cae2abefeff445e3ab7d4cd3d7be5f0a7c
    fingerprint_components:
      contract: 09d884ebf78eba8f4bc661a48759f1749ffd2e93db6085e0789b6dd5be5a8342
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
      - symbol_id: SYM-proof-plan-apply-result-version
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
      test_id: TEST-proof-plan-apply-result-version
      pattern:
        symbol_id: SYM-kibi-cli-src-operations-planning-apply-plan-ts-plan-apply-result-version
        type: string
        value: kibi.plan-apply-result.v1
    certificate_digest: 5cc1f057a2ed9369176b11b11ce523576ad887f004adb6842c149c54c7bd97f4
    claim_bindings:
      - claim_key: CLAIM-3CBF895C02EDE2BB
        requirement_id: REQ-kibi-plan-document-versions
        fact_id: FACT-plan-apply-result-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.plan-apply-result.v1
---
Proves that the plan apply result version shall be kibi.plan-apply-result.v1, against the code Kibi reads at ingest.