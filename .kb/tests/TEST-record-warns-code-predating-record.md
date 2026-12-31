---
title: "Consumer test: Writes warn when a related firm rule's code predates its record"
status: active
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-25T12:43:58.681Z'
id: TEST-record-warns-code-predating-record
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
    receipt_id: PR-94d3948de13ab1cfabe54968
    test_id: TEST-record-warns-code-predating-record
    scope: end_to_end
    outcome: passed
    code_snapshot: cde0ff45536176ec5c7a5925bd86a086cc04381094eb8cccb4f9c0f02162b463
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T12:48:41.140Z'
    finished_at: '2026-12-31T13:19:15.439Z'
    artifact_digest: 689a382312879c30fe0993151adb9299eb070ced8ab442285c772550a0e2e108
    contract_hash: e6f59cbee2070f04bd8203e00e5d765bfca4a39d80a1171c59f8edc4da10ca69
    binding_hash: b5e16db1b90305bf66d132fc00f3811a1d4e8e57469004b8cf3475b970409518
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
