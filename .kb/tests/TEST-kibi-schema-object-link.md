---
title: 'Consumer test: schema object links through the real CLI'
status: active
sourceFile: packages/cli/tests/consumer/sql-schema-object-links.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-consumer-sql-schema-object-links
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T10:09:01.999Z'
id: TEST-kibi-schema-object-link
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9e4e701c1f649c3eddf951a1
    test_id: TEST-kibi-schema-object-link
    scope: end_to_end
    outcome: passed
    code_snapshot: cde0ff45536176ec5c7a5925bd86a086cc04381094eb8cccb4f9c0f02162b463
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T12:48:41.140Z'
    finished_at: '2026-12-31T13:19:15.439Z'
    artifact_digest: 689a382312879c30fe0993151adb9299eb070ced8ab442285c772550a0e2e108
    contract_hash: 3e0926041411ffe0be3f6e1368a1ad5269eeee5aab8e992d0b3b382c2f3c09e3
    binding_hash: d635c1d36cf4015793ae8935ce7e2c197b2606ac8ecb5df01832171dd593ff58
    fingerprint: 9213750dd13edffdea149e5dbe7b038f859b0c14ef51cc889893d7e563b83c85
    fingerprint_components:
      contract: 3e0926041411ffe0be3f6e1368a1ad5269eeee5aab8e992d0b3b382c2f3c09e3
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
      - symbol_id: SYM-test-cli-consumer-sql-schema-object-links
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Given migrations that create a policy, when the agent links a requirement to that policy by name, then the link is recorded on the migration that last changed it, and a misspelled name is refused with the nearest names.
