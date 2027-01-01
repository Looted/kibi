---
title: The proof integration setup step shall be proof_integration_configure, by a regex proof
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
    - symbol_id: SYM-proof-integration-configure-step
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-proof-integration-configure
  proves:
    - CLAIM-69759DA98345DD8E
origin:
  kind: agent
  recorded_at: '2026-10-28T21:20:42.542Z'
id: TEST-proof-integration-configure-step
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-56fd70a4f604d87e3bde87d9
    test_id: TEST-proof-integration-configure-step
    scope: unit
    outcome: passed
    code_snapshot: 994748885f12d132d56b38af24650412c188616c269cb1b2ee3c508333353e7f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T13:47:30.973Z'
    finished_at: '2027-01-01T14:02:32.534Z'
    artifact_digest: 3c2ef17144a6ee043332b5785b454687d965897037583efafbca73def17949f0
    contract_hash: 2a55750779fe393193e4743e6695a1d35b627ba7f555483593f26cdc770b368b
    binding_hash: d4d51d0812252cd5317be79c319f4f94e9968886cd5c3691f8415933d21194e0
    fingerprint: 2a6f9d2bb99e877d2b4051ea9313dbbfa963aeaa3dfe33683804b400d5a8b141
    fingerprint_components:
      contract: 2a55750779fe393193e4743e6695a1d35b627ba7f555483593f26cdc770b368b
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
      - symbol_id: SYM-proof-integration-configure-step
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
      test_id: TEST-proof-integration-configure-step
      pattern:
        symbol_id: SYM-const-proof-integration-configure
        type: string
        value: proof_integration_configure
    certificate_digest: ada25c527c2af70890e48b0d49a702f24d730cbf073c67d24073175d98a10d48
    claim_bindings:
      - claim_key: CLAIM-69759DA98345DD8E
        requirement_id: REQ-kibi-proof-receipt-format
        fact_id: FACT-integration-configure-step
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: proof_integration_configure
---
Proves that the proof integration setup step shall be proof_integration_configure, against the code Kibi reads at ingest.