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
    receipt_id: PR-b1fa4c3ddefbf3b10da836ea
    test_id: TEST-proof-plan-apply-result-version
    scope: unit
    outcome: passed
    code_snapshot: 994748885f12d132d56b38af24650412c188616c269cb1b2ee3c508333353e7f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T13:47:30.973Z'
    finished_at: '2027-01-01T14:02:32.534Z'
    artifact_digest: 3c2ef17144a6ee043332b5785b454687d965897037583efafbca73def17949f0
    contract_hash: 09d884ebf78eba8f4bc661a48759f1749ffd2e93db6085e0789b6dd5be5a8342
    binding_hash: 14dc14b095877cc2568b8305ca115c95fe3d3ed86b9083949ef99028e24916cb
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