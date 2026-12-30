---
id: TEST-kibi-check-proof-evidence-cli
title: Consumer CLI check drops coverage_depth_review once kibi prove records a passing e2e receipt
status: passing
priority: must
created_at: 2026-10-21T12:59:56.000Z
updated_at: 2026-10-21T12:59:56.000Z
tags:
  - proof
  - receipts
  - diagnostics
  - coverage
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
links:
  - type: validates
    target: SCEN-kibi-proof-aware-quality-diagnostics
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-check-proof-evidence-cli
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-kibi-check-proof-evidence-cli
    target: default
    native_id: packages/cli/tests/consumer/check-proof-evidence.test.ts::kibi check proof evidence through the kibi CLI::a current passing e2e receipt clears coverage_depth_review in kibi check
    source_file: packages/cli/tests/consumer/check-proof-evidence.test.ts
    line: 132
origin:
  kind: agent
  recorded_at: '2026-10-21T12:59:56.000Z'
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8d08e0c2c19951c9afa68866
    test_id: TEST-kibi-check-proof-evidence-cli
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:42.500Z'
    finished_at: '2026-12-30T04:50:52.804Z'
    artifact_digest: 118c5414b44b3121b01fdb014a858bd863858f8a9c367d0f1e76c01c44bfc310
    contract_hash: 29b14547910cae3a8d6a3b2bae1423f510045c2bd20a4685fecb80d1f041f168
    binding_hash: 6148635e61b7195df03d21a0222729e70bdf484a15a7c347026d6be1e37433a9
    fingerprint: bc87bd142060642b5e8b9b96eedccabcd858017ec4b61c4e7b312ee8462f5848
    fingerprint_components:
      contract: 29b14547910cae3a8d6a3b2bae1423f510045c2bd20a4685fecb80d1f041f168
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 2b8a4fa3e01ac2430fc669e958e8bd451d504f46c0c48e67d5162440f4a0fe8b
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-kibi-check-proof-evidence-cli
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---

Drives `kibi check`, `kibi prove` and `kibi coverage` through the built `kibi` binary against a fixture requirement whose only scenario test is still `status: active` (`packages/cli/tests/consumer/check-proof-evidence.test.ts`).

- Before any receipt, `kibi check` lists `coverage_depth_review` for the requirement and its evidence carries the proof status `kibi coverage` reports.
- After `kibi prove` records a current passing end-to-end receipt, coverage reports the passing-e2e stage as passed and `kibi check` no longer lists `coverage_depth_review` for the requirement.
