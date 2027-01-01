---
title: An unreferenced firm decision shall be reported as decision-firm-unreferenced, by a regex proof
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
    - symbol_id: SYM-proof-rule-decision-firm-unreferenced
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-decision-firmness-firm-unreferenced-rule
  proves:
    - CLAIM-216BC6F5EBF739D9
origin:
  kind: agent
  recorded_at: '2026-10-29T16:38:34.681Z'
id: TEST-proof-rule-decision-firm-unreferenced
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-42789d7462059d2502a8ac67
    test_id: TEST-proof-rule-decision-firm-unreferenced
    scope: unit
    outcome: passed
    code_snapshot: 994748885f12d132d56b38af24650412c188616c269cb1b2ee3c508333353e7f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T13:47:30.973Z'
    finished_at: '2027-01-01T14:02:32.534Z'
    artifact_digest: 3c2ef17144a6ee043332b5785b454687d965897037583efafbca73def17949f0
    contract_hash: 576638a337129c9d9999624f92286e5654f8d11ae50aed7019ab32912ca983c8
    binding_hash: d6201c614dcf85efd8f4b9816bca93237a8a13f4e5ca8b72b81a0154f183d90e
    fingerprint: fc63a2b55296e522d835bd03353ab0795da4267ab414d619c46c347c6dd9a740
    fingerprint_components:
      contract: 576638a337129c9d9999624f92286e5654f8d11ae50aed7019ab32912ca983c8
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
      - symbol_id: SYM-proof-rule-decision-firm-unreferenced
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
      test_id: TEST-proof-rule-decision-firm-unreferenced
      pattern:
        symbol_id: SYM-decision-firmness-firm-unreferenced-rule
        type: string
        value: decision-firm-unreferenced
    certificate_digest: 9aedb6a5c84cfdee8240f4f54ce19a343449386214d69328bbcd9c9c473b0122
    claim_bindings:
      - claim_key: CLAIM-216BC6F5EBF739D9
        requirement_id: REQ-kb-decision-firmness-rule-names
        fact_id: FACT-rule-decision-firm-unreferenced
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: decision-firm-unreferenced
---
Proves that an unreferenced firm decision shall be reported as decision-firm-unreferenced, against the code Kibi reads at ingest.