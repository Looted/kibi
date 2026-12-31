---
title: CLI error envelope retryability tests
status: passing
priority: must
tags:
  - cli
  - errors
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-11-16T14:40:49.907Z'
id: TEST-cli-rejection-not-retryable
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-rejection-not-retryable
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4ef0fb4a8009aaf5d1f779c4
    test_id: TEST-cli-rejection-not-retryable
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:20:55.814Z'
    finished_at: '2026-12-31T21:48:22.097Z'
    artifact_digest: 29d88580a5e1875bdf4078c9fb24dd4fe53f5fdb1ab17936ce6c61cde01d4b99
    contract_hash: e991b1c148dac0fe24f2309cc4f946a0f8e2aa60a95f065b0856df76175fe173
    binding_hash: 879a9e6067f972936a7467acd8e912adda8f78ea514e951c13cf8a3cf479f59c
    fingerprint: aea76b0c6fa52a03963275da65739690774d5e3db26d0e1e61659746d59f3a18
    fingerprint_components:
      contract: e991b1c148dac0fe24f2309cc4f946a0f8e2aa60a95f065b0856df76175fe173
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
      - symbol_id: SYM-test-cli-rejection-not-retryable
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The CLI protocol tests (packages/cli/tests/cli-protocol-mutation.test.ts) run stubbed operations through executeOperation and assert the printed error envelope: a KB rejection, thrown directly or as the cause of a wrapping error, and an OperationError refusal such as SOURCE_PATH_INVALID report retryable false, PROTOCOL_VALIDATION_FAILED reports retryable false, and a plain unexplained error or a non-Error throw reports retryable true. The error tests (packages/cli/tests/cli-errors.test.ts) assert OperationError is not retryable unless told so, codedErrorOf reads a bundled OperationError copy without a retryable field as not retryable, and isKbRejection finds a rejection through up to five wrapping causes. The proof explain tests (packages/cli/tests/operations-mutation/proof/explain.test.ts) assert PROLOG_UNAVAILABLE is not retryable.

A false pass would be a test that checks only the error code or message, since every rejection reports OPERATION_FAILED and only the retryable flag tells the agent not to resend the call.