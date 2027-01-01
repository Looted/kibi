---
title: 'Consumer test: Search and query note code older than a firm record'
status: active
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-25T12:43:44.344Z'
id: TEST-search-notes-code-predating-record
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-code-predates-record
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b02ad8a9e8ba12c3b435fb79
    test_id: TEST-search-notes-code-predating-record
    scope: end_to_end
    outcome: passed
    code_snapshot: 4cd350792df71c5e27b907468067ba1e117891a610916cb99a55b45d0db24cfb
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T18:05:33.936Z'
    finished_at: '2027-01-01T18:19:43.572Z'
    artifact_digest: 983aa1b6a26468bbe79c8c1778d4edf2235fcc90e78c0aeda1ce1e52a9f70789
    contract_hash: e6f59cbee2070f04bd8203e00e5d765bfca4a39d80a1171c59f8edc4da10ca69
    binding_hash: ce7de3ecb0f92538e6ef6081feaafae628f482d129105961dc27f964b338eb1d
    fingerprint: 044be96f8ab5bf6d2355e592f204c7529f9308670507155079df267eec3712d3
    fingerprint_components:
      contract: e6f59cbee2070f04bd8203e00e5d765bfca4a39d80a1171c59f8edc4da10ca69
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
      - symbol_id: SYM-test-code-predates-record
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/code-predates-record.test.ts, which builds a repository where the code was committed before the requirement was recorded and drives the CLI JSON routes. It would pass falsely if the record were committed with the code.
