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
    line: 146
title: Consumer CLI sync follows the files again after writes by kibi upsert, delete, apply-plan and prove are reverted
status: passing
origin:
  kind: agent
  ref: https://github.com/Looted/kibi/pull/1263
  recorded_at: '2026-12-26T10:07:19.840Z'
verification_scope: end_to_end
verification_perspective: consumer
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c9873e42e351a45746d813d6
    test_id: TEST-kibi-sync-after-reverted-write-cli
    scope: end_to_end
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:34:41.261Z'
    finished_at: '2026-12-30T18:05:55.610Z'
    artifact_digest: d7d30f1dfb9a7c038dfab77cd9e38f0c839b955575c22c1d8e16613a0a92b951
    contract_hash: 56cd1e84888609a7e55c7081e082f6634c21e36014ba2f81cafb87d203ea0627
    binding_hash: c32f05ff613bb235aa8d4c272a68d5f30bce827390383ad1280f060b91a6bfb9
    fingerprint: 7f27102d2fafb0888a17b22cdeec821b0b6700d25b1644dd91696e4206cc6ff0
    fingerprint_components:
      contract: 56cd1e84888609a7e55c7081e082f6634c21e36014ba2f81cafb87d203ea0627
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 264b33a82e47c3c7e0ac7a8d64de7552cac8fc17e85e35ba2a0c7ed179ebde86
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