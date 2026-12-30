---
title: Consumer CLI keeps only the newest and deciding proof receipts and fails only the test that owns a failing step
status: passing
priority: must
tags:
  - proof
  - receipts
  - compaction
  - attribution
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-proof-receipt-compaction-cli
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-kibi-proof-receipt-compaction-cli
    target: default
    native_id: packages/cli/tests/consumer/proof-receipt-compaction.test.ts::proof receipt compaction through the kibi CLI::ingest keeps only the newest and deciding receipts of every kibi prove run
    source_file: packages/cli/tests/consumer/proof-receipt-compaction.test.ts
    line: 249
origin:
  kind: agent
  recorded_at: '2026-10-04T05:29:55.515Z'
id: TEST-kibi-proof-receipt-compaction-cli
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1a822d6fad0945a7401bd1b5
    test_id: TEST-kibi-proof-receipt-compaction-cli
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:53.355Z'
    finished_at: '2026-12-30T02:59:23.819Z'
    artifact_digest: fb77e7e1099f1b30e34a9b4567163ae3e8c11e56f15f08e7849ea3c5f90eb310
    contract_hash: 5e7b235b6806e8520a2b113b947fef56dc1bc93c8fcfb32859fdf6089a19e33a
    binding_hash: 91da6b64e806096e7281aee86df77213f800483127dbc5bea9dd7ba40b1abce9
    fingerprint: 8a3140b9aacd3e49932dfdf3ef35ab4f5ef88640d5ffddc43c18223a80398d39
    fingerprint_components:
      contract: 5e7b235b6806e8520a2b113b947fef56dc1bc93c8fcfb32859fdf6089a19e33a
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 045e00f9772e3c2a64f8d8df76c3e5287f259e43e91784c9894c58f918f44628
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-kibi-proof-receipt-compaction-cli
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# Consumer CLI keeps only the newest and deciding proof receipts and fails only the test that owns a failing step

Drives `kibi prove`, `kibi proof compact` and `kibi coverage` through the built `kibi` binary against a fixture command integration (`packages/cli/tests/consumer/proof-receipt-compaction.test.ts`).

- Across pass, pass, fail, fail, pass runs, ingest keeps only the newest receipt and the last passing one, rewriting only the receipts block of the test document.
- With a per-test report, a failing step fails only the test that owns it; a failure that cannot be attributed fails every selected test and says why.
- `kibi proof compact` shortens a long history to its newest and deciding receipts without changing what coverage reports, and a second run removes nothing.
