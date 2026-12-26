---
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-sync-after-reverted-write-cli
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-kibi-sync-after-reverted-write-cli
    target: default
    native_id: packages/cli/tests/consumer/store-freshness.test.ts::kibi sync after a write it did not compile::drops an approval that was written and then reverted
    source_file: packages/cli/tests/consumer/store-freshness.test.ts
    line: 54
title: Consumer CLI sync drops a written approval, symbol and relationship once their files are reverted
status: passing
origin:
  kind: import
  ref: packages/cli/src/utils/store-writes.ts
  recorded_at: '2026-12-26T01:18:45.746Z'
verification_scope: end_to_end
verification_perspective: consumer
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8d2f19e10349dc08db535445
    test_id: TEST-kibi-sync-after-reverted-write-cli
    scope: end_to_end
    outcome: passed
    code_snapshot: 0c3c93a903b9bf56bd0ab8fe91ebe143f806255c14520f649f823697eb500b0c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T08:59:08.618Z'
    finished_at: '2026-12-26T08:59:41.031Z'
    artifact_digest: 37616a0aa76ed55a96d422fd5ffe485cf61eb2d736e396dfd883ab78dd8ba439
    contract_hash: 56cd1e84888609a7e55c7081e082f6634c21e36014ba2f81cafb87d203ea0627
    binding_hash: 52658ca6c4d1d2a83fdc586e4260e3f07eb2f6600918016329841151d8e7eaf8
    fingerprint: bb4836929a1dca844a4d3652c67268f8c878188fdf3d230876c946aa13d4b0a5
    fingerprint_components:
      contract: 56cd1e84888609a7e55c7081e082f6634c21e36014ba2f81cafb87d203ea0627
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 5f4456784cfbe51d9f014a7c97a54b90f0a13fb50034d23d3002091cc3630af4
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-kibi-sync-after-reverted-write-cli
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
id: TEST-kibi-sync-after-reverted-write-cli
type: test
---
Recorded with the fix for a plain sync that kept a written approval after its file was reverted. Reason: the compiled store must follow the authored files. Source: packages/cli/tests/consumer/store-freshness.test.ts.