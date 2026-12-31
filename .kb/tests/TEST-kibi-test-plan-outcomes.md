---
title: Test plan outcomes consumer test
status: active
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-test-plan-outcomes
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T23:09:53.517Z'
id: TEST-kibi-test-plan-outcomes
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-95053d39b22c9cc108e19332
    test_id: TEST-kibi-test-plan-outcomes
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: 2d9e83167e16de52dc9c384cd5de7468f3867f469a628fd7bb29cd882b1f1bd2
    binding_hash: 1676857ff220369ae7d3ecc5e7d6302cf70098e0a03a9843a5241a4c5d130521
    fingerprint: 334c063852004d4177f2621beb45f0a0694141077bc7e8ec525b1f9cca2aa7ec
    fingerprint_components:
      contract: 2d9e83167e16de52dc9c384cd5de7468f3867f469a628fd7bb29cd882b1f1bd2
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
      - symbol_id: SYM-test-kibi-test-plan-outcomes
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves through the built CLI that a derived test plan expects no success that another current requirement refuses, and never both success and refusal under the same assumed facts. A plan that did would ask for tests no implementation can pass.