---
title: RPC entity shape tests
status: active
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-22T22:57:35.054Z'
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-prolog-rpc-entity-shape
      target: default
  success_policy: all_required_first_attempt
id: TEST-prolog-rpc-entity-shape
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-694292c10a9f4dcf92aa6c33
    test_id: TEST-prolog-rpc-entity-shape
    scope: end_to_end
    outcome: passed
    code_snapshot: dc2661619af11fa3347d5d1b3052faf13cb881eda0622e5e7fceb866c450ce9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T15:33:40.195Z'
    finished_at: '2026-12-30T16:26:23.321Z'
    artifact_digest: 82b676f7c9d0a16968f4bc2a1330ff585998ecaf0fa15e6993e522220f512e13
    contract_hash: c38fcf6d81bce5ad2fd61dbfa47061f6325f949cbc2d6a851f2beece046717d9
    binding_hash: d479260d587fba58f7e3cbe2e3ca8875b456b52bd4daea9b1745b52dc8da084b
    fingerprint: f8f8a8c1b8f8989a7d48b21b8b3676513f2e19db51308a3d567891aa56358286
    fingerprint_components:
      contract: c38fcf6d81bce5ad2fd61dbfa47061f6325f949cbc2d6a851f2beece046717d9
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
      - symbol_id: SYM-test-prolog-rpc-entity-shape
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Calls the RPC dispatcher on a journaled store: a requirement with several links of one type is returned by get_entity and list_entities with each relationship property as a list of target ids. A false pass would be a test whose entities hold at most one link of each type. Reason not stated by a requester.