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
    receipt_id: PR-c7c671f3a02d96bae63b0d23
    test_id: TEST-kibi-sync-committed-receipt-history
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:52.599Z'
    finished_at: '2026-12-30T03:00:57.462Z'
    artifact_digest: 08c643936baedb961b29932a17c278c1817fdfc346046d0f0895f4596c7de782
    contract_hash: b24f983313752fde8e411130aeee0cfdb42e32a0914ba1c85bdc021f8c1d5f30
    binding_hash: 47abb97c1a1587b8abe9eb5c66dd01f86f9b0ad9a452dc3fc5d3a65f6c41eb55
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
