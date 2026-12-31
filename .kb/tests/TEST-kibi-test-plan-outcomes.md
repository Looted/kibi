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
    receipt_id: PR-be3a9571f9314d1eca54b5db
    test_id: TEST-kibi-test-plan-outcomes
    scope: end_to_end
    outcome: passed
    code_snapshot: b293605acbe162620635815b2169dc64a1a53b2270b06fec545a022146e24b5e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T01:37:42.078Z'
    finished_at: '2026-12-31T01:37:52.542Z'
    artifact_digest: 20e6723c337b12132a180237927af5a861ee2e6c3ffdc81ec27362fe026393ff
    contract_hash: 2d9e83167e16de52dc9c384cd5de7468f3867f469a628fd7bb29cd882b1f1bd2
    binding_hash: b95ab1a4bdcf0429e2628df2b6aea388cf3c65ac1469bb1dde44408f980dd871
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