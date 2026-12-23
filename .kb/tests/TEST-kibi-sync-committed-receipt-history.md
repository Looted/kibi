---
title: kibi sync checks a test's receipts against the last commit
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-sync-committed-receipt-history
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-22T21:19:19.549Z'
id: TEST-kibi-sync-committed-receipt-history
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-140f3e6875154d56cc4eb309
    test_id: TEST-kibi-sync-committed-receipt-history
    scope: end_to_end
    outcome: passed
    code_snapshot: da5c2c2ec68eab6d1d1f477560c70643e4bb7ad6b217ef467e67bc68b2516a85
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-23T18:45:41.753Z'
    finished_at: '2026-12-23T18:46:07.711Z'
    artifact_digest: 45691229691a47abc9d1029ec6ddb8a4a7cd160577f43b34c04240eb6d8ed684
    contract_hash: b24f983313752fde8e411130aeee0cfdb42e32a0914ba1c85bdc021f8c1d5f30
    binding_hash: 67e09160cb888a8cc88ff27105958a98e6caade026911a8e412169c9e7b02fc0
    fingerprint: 87decbc13abbbf77d042188430b3ae337215d5b09af4a8c653b6a2b92f1bcd7f
    fingerprint_components:
      contract: b24f983313752fde8e411130aeee0cfdb42e32a0914ba1c85bdc021f8c1d5f30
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
      - symbol_id: SYM-test-kibi-sync-committed-receipt-history
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs kibi sync in a consumer repository after receipts are discarded or rewritten, because a fault in this check either blocks every later sync or lets committed proof history change unnoticed.
