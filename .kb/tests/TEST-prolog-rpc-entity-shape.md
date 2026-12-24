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
    receipt_id: PR-65c51390212d6ed67ef3239a
    test_id: TEST-prolog-rpc-entity-shape
    scope: end_to_end
    outcome: passed
    code_snapshot: b21f5ffaecb410a46009beb9a2c627e0e95e75db0c77fec4b84c8001ca01dbc8
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T23:44:06.518Z'
    finished_at: '2026-12-23T23:44:06.944Z'
    artifact_digest: 71c867927c513ede01361a91afb131e8ba656e2d8963690d1b496c1808edb05e
    contract_hash: c38fcf6d81bce5ad2fd61dbfa47061f6325f949cbc2d6a851f2beece046717d9
    binding_hash: 264824895f694c1ece2a10290a540441838c2a6a65326309fef63351f8b35b7f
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