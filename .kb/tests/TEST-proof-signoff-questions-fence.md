---
title: The signoff questions fence shall be kibi-questions, by a regex proof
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
    - symbol_id: SYM-proof-signoff-questions-fence
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-signoff-model-signoff-fences
    export: SIGNOFF_FENCES.questions
  proves:
    - CLAIM-67426D4B8A8EC1F8
origin:
  kind: agent
  recorded_at: '2026-10-29T10:47:03.287Z'
id: TEST-proof-signoff-questions-fence
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-164fb2f92322ba9700f74173
    test_id: TEST-proof-signoff-questions-fence
    scope: unit
    outcome: passed
    code_snapshot: ed0e56098e6ed8ea2fb7092e8b1e7e56bf9207162795f0e3b9a2ddb91a4ae4ec
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T02:13:07.971Z'
    finished_at: '2026-12-26T02:14:34.419Z'
    artifact_digest: 4e9cb2458d1aadc3efbdad4db43d523a825ebb15a066f6c95c56b58c42e11830
    contract_hash: c36cc4e8d12e4ad87975e120e2864a9b6e4f735e409babc8f8ec8fb27d1b8cb4
    binding_hash: 76c7b7cf83fba2a22e5e50bc0f4a562d276427d7d3995fbe55c4ae63f3918691
    fingerprint: 58b20f0fc3c1862a39d3ad62a09d887b745294add661594eeddbb4e88298be85
    fingerprint_components:
      contract: c36cc4e8d12e4ad87975e120e2864a9b6e4f735e409babc8f8ec8fb27d1b8cb4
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
      - symbol_id: SYM-proof-signoff-questions-fence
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
      test_id: TEST-proof-signoff-questions-fence
      pattern:
        symbol_id: SYM-cli-signoff-model-signoff-fences
        type: string
        value: kibi-questions
    certificate_digest: b8f73f9a93d7e24247f023fc7bd0ebe3284e76640477e4793316f1f639940097
    claim_bindings:
      - claim_key: CLAIM-67426D4B8A8EC1F8
        requirement_id: REQ-kibi-signoff-fences
        fact_id: FACT-signoff-questions-fence
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi-questions
---
Proves that the signoff questions fence shall be kibi-questions, against the code Kibi reads at ingest.