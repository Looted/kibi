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
    receipt_id: PR-33261c1c2ff217fec9dd714b
    test_id: TEST-proof-signoff-questions-fence
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: c36cc4e8d12e4ad87975e120e2864a9b6e4f735e409babc8f8ec8fb27d1b8cb4
    binding_hash: c48e4a9e1c8a0e6348ad687a3d8c51c067ae1875995297fc933ef09093ea5a04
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