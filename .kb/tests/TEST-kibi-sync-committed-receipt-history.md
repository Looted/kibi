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
    receipt_id: PR-a52e1835aa4f679c3f8f4d45
    test_id: TEST-kibi-sync-committed-receipt-history
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:20:55.814Z'
    finished_at: '2026-12-31T21:48:22.097Z'
    artifact_digest: 29d88580a5e1875bdf4078c9fb24dd4fe53f5fdb1ab17936ce6c61cde01d4b99
    contract_hash: b24f983313752fde8e411130aeee0cfdb42e32a0914ba1c85bdc021f8c1d5f30
    binding_hash: fa525a82d8733bf788fe48c535f4adc5c302e52c6ccbf8fdb6a2d2567375d76a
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
