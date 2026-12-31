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
    receipt_id: PR-22a23724459a6eebbeaac0b2
    test_id: TEST-search-notes-code-predating-record
    scope: end_to_end
    outcome: passed
    code_snapshot: b97456035b21287e45893efd2b1f6ac94101b051cad3d8bf5898217c7c8cb1f4
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T21:19:40.392Z'
    finished_at: '2026-12-31T22:26:43.085Z'
    artifact_digest: 4590057a1fc9f57dc40290aecf85980d555adf131aaae753620f401addaa8ca0
    contract_hash: e6f59cbee2070f04bd8203e00e5d765bfca4a39d80a1171c59f8edc4da10ca69
    binding_hash: c922897e4c68cacb3bf4ff6b0791131704551fac326f813e50f0d86449ba3e8d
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
