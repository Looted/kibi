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
  recorded_at: '2026-12-31T15:18:27.867Z'
id: TEST-kibi-schema-object-link
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3509cca57ef6e1777dcb8267
    test_id: TEST-kibi-schema-object-link
    scope: end_to_end
    outcome: passed
    code_snapshot: 0c2a8e1509ed7c9b51c76b895a73ec19605d1a884345c4cb3e779c0a1cabbe6e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T13:31:53.499Z'
    finished_at: '2026-12-31T13:33:06.776Z'
    artifact_digest: 5b733da39ac5b3ee67f197f02467de5d435385742f18162fbe1ea76e2e125ed4
    contract_hash: 3e0926041411ffe0be3f6e1368a1ad5269eeee5aab8e992d0b3b382c2f3c09e3
    binding_hash: 9d0a9e7d88b4be0a1ecebc58f8f75f86f0450c8a37b3e66ef3f8ad4992f4b1df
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
