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
    receipt_id: PR-4424ca3b1829fb1c0a19e970
    test_id: TEST-proof-plan-apply-result-version
    scope: unit
    outcome: passed
    code_snapshot: 43e8a9c0fdbbdc5e67736d4d878997c759b2d8a8b357d0476db241ada69f0c22
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T16:45:13.415Z'
    finished_at: '2026-12-21T16:57:37.558Z'
    artifact_digest: 437c83da1eae6c0d0d75e163fe7d0194f8b6ac70797acbbae9d6efabebdb13d0
    contract_hash: 09d884ebf78eba8f4bc661a48759f1749ffd2e93db6085e0789b6dd5be5a8342
    binding_hash: 988a9b0e00add5bdeaa13d7f05fdecef70ddc2b68b8604497e931fb98e3257b6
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