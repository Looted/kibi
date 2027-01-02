---
title: Staged migrations are judged against linked schema objects through the real CLI
status: active
sourceFile: packages/cli/tests/consumer/sql-schema-object-gate.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-consumer-sql-schema-object-gate
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T16:23:28.948Z'
id: TEST-kibi-staged-schema-object-gate
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-24fa0c86e24a4b62bcb0575e
    test_id: TEST-kibi-staged-schema-object-gate
    scope: end_to_end
    outcome: passed
    code_snapshot: 7eaf833f32cb4c9c6502c8bb6bee7adb1dc6c30e22f282c78bcc3927b971b557
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T01:25:16.906Z'
    finished_at: '2027-01-02T01:30:44.786Z'
    artifact_digest: 13c14f131ed4abc3356187588239018068d792e1ebf521c1e93fd872d6f1cf16
    contract_hash: fe90f3f497849caae0334f223725510b87112192fef78ececd810cf1c2e0b6f8
    binding_hash: c2f3e809243d02cd6dd26d1924f368aac0f886f2df5db0609cf94702389188ed
    fingerprint: 18cb7d9b1de502509c3f283feca6de2bde02295d542e5d48497b936a2c2fc1b9
    fingerprint_components:
      contract: fe90f3f497849caae0334f223725510b87112192fef78ececd810cf1c2e0b6f8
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
      - symbol_id: SYM-test-cli-consumer-sql-schema-object-gate
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Given a firm requirement linked to a policy, when a staged migration changes or drops the policy or does not run, then the check blocks until the change is answered, and a change that keeps the policy passes. A commit that removes or swaps the schema plugin is judged with the base's, and a change in one of two entries that share a file is noticed.