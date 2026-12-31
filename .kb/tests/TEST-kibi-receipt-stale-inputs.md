---
title: Receipts go stale when an import or proof step changes
status: active
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-receipt-stale-inputs
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T23:10:14.635Z'
id: TEST-kibi-receipt-stale-inputs
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-609066486853149f8e5fcff2
    test_id: TEST-kibi-receipt-stale-inputs
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:25:04.310Z'
    finished_at: '2026-12-31T17:55:37.296Z'
    artifact_digest: 906bb92f8e0578c34e27d038b235591942d8a7c562f1f8ade2251a2770543c7d
    contract_hash: 0aa22678d347d51e2aecb63a22b6d8663cff3f6fdfaed8d92b0fbef8eda3f95e
    binding_hash: 540e456641f9e39fcd3287621e7e43f29359fbe560855b8f058c2650a6df421f
    fingerprint: 93cd55f33a5319cc9049429173aa652ba78cce6e9697cac466af3bc928d0fcf7
    fingerprint_components:
      contract: 0aa22678d347d51e2aecb63a22b6d8663cff3f6fdfaed8d92b0fbef8eda3f95e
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
      - symbol_id: SYM-test-kibi-receipt-stale-inputs
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves through the built CLI that a passing receipt goes stale when a file the proved code imports or reads changes, or the test's proof steps change, and stays current when nothing it depends on changes. A receipt that stays current after such a change reports a claim as proven on code that no longer exists.